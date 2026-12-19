import imageCompression from 'browser-image-compression';
import { collection, onSnapshot, orderBy, query, where } from '../firebase/firestore';
import { callFunction } from '../firebase/functions';
import { db } from '../firebase/config';
import { AttachmentCategory, AttachmentDoc } from '../utils/attachmentPermissions';

const ALLOWED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'pdf'];
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

// Ephemeral in-memory ONLY cache for presigned GET URLs (never saved to disk or localStorage)
const ephemeralUrlCache = new Map<string, { url: string; expiresAt: number }>();

export function clearEphemeralUrlCache() {
  ephemeralUrlCache.clear();
}

export function validateClinicalFile(file: File): string | null {
  if (!file) return 'No file selected.';
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return `Unsupported file "${file.name}". Allowed: JPG, PNG, WEBP, HEIC, PDF.`;
  }
  if (file.size <= 0) return `"${file.name}" is empty.`;
  if (file.size > MAX_UPLOAD_BYTES * 2) {
    // Allow slightly larger raw phone photos before compression, fail cleanly after compression if > 10MB
    return `"${file.name}" is too large (>20 MB raw).`;
  }
  if (ext === 'pdf' && file.size > MAX_UPLOAD_BYTES) {
    return `PDF "${file.name}" exceeds the 10 MB limit.`;
  }
  return null;
}

export async function prepareClinicalUpload(
  file: File,
  onCompressProgress?: (pct: number) => void
): Promise<{ mainFile: File; thumbFile: File | null; mimeType: string }> {
  const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (isPdf) {
    return { mainFile: file, thumbFile: null, mimeType: 'application/pdf' };
  }

  // Compress image (fixes EXIF orientation, max ~1600px, quality 0.8, target < 1.5 MB)
  const compressedBlob = await imageCompression(file, {
    maxSizeMB: 1.4,
    maxWidthOrHeight: 1600,
    initialQuality: 0.8,
    useWebWorker: true,
    exifOrientation: 1,
    onProgress: onCompressProgress
  });

  const mainFile = new File([compressedBlob], file.name, {
    type: compressedBlob.type || file.type || 'image/jpeg'
  });

  if (mainFile.size > MAX_UPLOAD_BYTES) {
    throw new Error(`Compressed image "${file.name}" still exceeds 10 MB limit.`);
  }

  let thumbFile: File | null = null;
  try {
    const thumbBlob = await imageCompression(mainFile, {
      maxSizeMB: 0.12,
      maxWidthOrHeight: 360,
      initialQuality: 0.72,
      fileType: 'image/webp',
      useWebWorker: true
    });
    thumbFile = new File([thumbBlob], `thumb-${file.name}.webp`, { type: 'image/webp' });
  } catch {
    thumbFile = null;
  }

  return {
    mainFile,
    thumbFile,
    mimeType: mainFile.type
  };
}

export function uploadBinaryToS3(
  presignedUrl: string,
  file: File | Blob,
  contentType: string,
  onProgress?: (pct: number) => void,
  signal?: AbortSignal
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    const abortHandler = () => {
      xhr.abort();
      reject(new Error('Upload cancelled by user.'));
    };
    if (signal) {
      if (signal.aborted) {
        reject(new Error('Upload cancelled.'));
        return;
      }
      signal.addEventListener('abort', abortHandler, { once: true });
    }

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };

    xhr.onload = () => {
      if (signal) signal.removeEventListener('abort', abortHandler);
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`S3 upload failed (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      if (signal) signal.removeEventListener('abort', abortHandler);
      reject(new Error('Network error during S3 upload.'));
    };

    xhr.open('PUT', presignedUrl, true);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.send(file);
  });
}

async function fileToBase64(file: Blob): Promise<string> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function uploadWithRelayFallback(params: {
  patientId: string;
  attachmentId: string;
  uploadUrl: string;
  thumbUploadUrl: string | null;
  mainFile: Blob;
  thumbFile: Blob | null;
  mimeType: string;
  isReplace?: boolean;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}) {
  try {
    await uploadBinaryToS3(
      params.uploadUrl,
      params.mainFile,
      params.mimeType,
      params.onProgress,
      params.signal
    );

    if (params.thumbUploadUrl && params.thumbFile) {
      try {
        await uploadBinaryToS3(params.thumbUploadUrl, params.thumbFile, 'image/webp', undefined, params.signal);
      } catch {
        // Non-fatal thumbnail upload failure
      }
    }
  } catch (err: any) {
    const msg = String(err?.message || '');
    const isNetworkOrCors = msg.includes('Network error') || msg.includes('HTTP 403');
    // Fallback via /api/rpc relay for files up to 3 MB (fits Vercel 4.5 MB limit) when S3 CORS isn't configured yet
    if (!isNetworkOrCors || params.mainFile.size > 3 * 1024 * 1024) {
      throw err;
    }

    const fileBase64 = await fileToBase64(params.mainFile);
    const thumbBase64 = params.thumbFile ? await fileToBase64(params.thumbFile) : null;
    await callFunction('relayUpload', {
      patientId: params.patientId,
      attachmentId: params.attachmentId,
      fileBase64,
      thumbBase64,
      isReplace: Boolean(params.isReplace)
    });
    if (params.onProgress) params.onProgress(100);
  }
}

const MULTIPART_THRESHOLD = 5 * 1024 * 1024;
const PART_SIZE = 5 * 1024 * 1024;

async function uploadPartWithRetry(url: string, chunk: Blob, maxRetries = 3, signal?: AbortSignal): Promise<string> {
  let lastErr: any;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, { method: 'PUT', body: chunk, signal });
      if (!res.ok) throw new Error(`Part upload failed (HTTP ${res.status})`);
      const etag = res.headers.get('ETag') || res.headers.get('etag') || '';
      if (!etag) throw new Error('Missing ETag header from S3 (ensure CORS ExposeHeaders includes ETag).');
      return etag.replace(/"/g, '');
    } catch (err) {
      if (signal?.aborted) throw new Error('Upload cancelled by user.');
      lastErr = err;
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 400 * attempt));
      }
    }
  }
  throw lastErr || new Error('Multipart upload failed after retries.');
}

async function uploadMultipartComplete(params: {
  patientId: string;
  encounterId?: string;
  uhid?: string;
  file: File;
  mimeType: string;
  category: AttachmentCategory;
  title: string;
  note: string;
  reportDate: string;
  tags: string[];
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}): Promise<{ attachmentId: string }> {
  const partCount = Math.ceil(params.file.size / PART_SIZE);
  const init = await callFunction<
    any,
    { attachmentId: string; uploadId: string; partUrls: Array<{ partNumber: number; url: string }> }
  >('initMultipartUpload', {
    patientId: params.patientId,
    encounterId: params.encounterId,
    uhid: params.uhid,
    fileName: params.file.name,
    mimeType: params.mimeType,
    sizeBytes: params.file.size,
    category: params.category,
    partCount
  });

  try {
    const completedParts: Array<{ partNumber: number; etag: string }> = [];
    for (let i = 0; i < init.partUrls.length; i++) {
      const { partNumber, url } = init.partUrls[i];
      const start = (partNumber - 1) * PART_SIZE;
      const end = Math.min(start + PART_SIZE, params.file.size);
      const etag = await uploadPartWithRetry(url, params.file.slice(start, end), 3, params.signal);
      completedParts.push({ partNumber, etag });
      if (params.onProgress) {
        params.onProgress(10 + Math.round(((i + 1) / partCount) * 80));
      }
    }

    await callFunction('completeMultipartUpload', {
      patientId: params.patientId,
      attachmentId: init.attachmentId,
      uploadId: init.uploadId,
      parts: completedParts,
      title: params.title.trim() || params.file.name,
      note: params.note.trim(),
      reportDate: params.reportDate,
      tags: params.tags
    });
    if (params.onProgress) params.onProgress(100);
    return { attachmentId: init.attachmentId };
  } catch (err) {
    callFunction('abortMultipartUpload', {
      patientId: params.patientId,
      attachmentId: init.attachmentId,
      uploadId: init.uploadId
    }).catch(() => {});
    throw err;
  }
}

export async function uploadAttachmentComplete(params: {
  patientId: string;
  encounterId?: string;
  uhid?: string;
  file: File;
  category: AttachmentCategory;
  title: string;
  note: string;
  reportDate: string;
  tags: string[];
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}): Promise<{ attachmentId: string }> {
  // Large files (> 5 MB: large PDFs, CT/MRI, DICOM exports) use S3 multipart upload with retry
  if (params.file.size > MULTIPART_THRESHOLD) {
    const inferredMime = params.file.type || (params.file.name.toLowerCase().endsWith('.dcm') ? 'application/dicom' : 'application/pdf');
    return uploadMultipartComplete({
      ...params,
      mimeType: inferredMime
    });
  }

  const { mainFile, thumbFile, mimeType } = await prepareClinicalUpload(params.file, (p) => {
    if (params.onProgress) params.onProgress(Math.round(p * 0.2));
  });

  if (params.signal?.aborted) throw new Error('Upload cancelled.');

  const slot = await callFunction<
    any,
    { attachmentId: string; uploadUrl: string; thumbUploadUrl: string | null }
  >('getUploadUrl', {
    patientId: params.patientId,
    encounterId: params.encounterId,
    uhid: params.uhid,
    fileName: mainFile.name,
    mimeType,
    sizeBytes: mainFile.size,
    category: params.category,
    hasThumb: Boolean(thumbFile),
    thumbSizeBytes: thumbFile?.size || 0
  });

  await uploadWithRelayFallback({
    patientId: params.patientId,
    attachmentId: slot.attachmentId,
    uploadUrl: slot.uploadUrl,
    thumbUploadUrl: slot.thumbUploadUrl,
    mainFile,
    thumbFile,
    mimeType,
    isReplace: false,
    onProgress: (pct) => {
      if (params.onProgress) params.onProgress(20 + Math.round(pct * 0.7));
    },
    signal: params.signal
  });

  await callFunction('confirmUpload', {
    patientId: params.patientId,
    attachmentId: slot.attachmentId,
    title: params.title.trim() || mainFile.name,
    note: params.note.trim(),
    reportDate: params.reportDate,
    tags: params.tags
  });

  if (params.onProgress) params.onProgress(100);
  return { attachmentId: slot.attachmentId };
}

export async function replaceAttachmentComplete(params: {
  patientId: string;
  attachmentId: string;
  file: File;
  onProgress?: (pct: number) => void;
  signal?: AbortSignal;
}): Promise<{ version: number }> {
  const { mainFile, thumbFile, mimeType } = await prepareClinicalUpload(params.file, (p) => {
    if (params.onProgress) params.onProgress(Math.round(p * 0.2));
  });

  const slot = await callFunction<
    any,
    { attachmentId: string; nextVersion: number; uploadUrl: string; thumbUploadUrl: string | null }
  >('getReplaceUrl', {
    patientId: params.patientId,
    attachmentId: params.attachmentId,
    fileName: mainFile.name,
    mimeType,
    sizeBytes: mainFile.size,
    hasThumb: Boolean(thumbFile),
    thumbSizeBytes: thumbFile?.size || 0
  });

  await uploadWithRelayFallback({
    patientId: params.patientId,
    attachmentId: params.attachmentId,
    uploadUrl: slot.uploadUrl,
    thumbUploadUrl: slot.thumbUploadUrl,
    mainFile,
    thumbFile,
    mimeType,
    isReplace: true,
    onProgress: (pct) => {
      if (params.onProgress) params.onProgress(20 + Math.round(pct * 0.7));
    },
    signal: params.signal
  });

  const res = await callFunction<any, { attachmentId: string; version: number }>('confirmReplace', {
    patientId: params.patientId,
    attachmentId: params.attachmentId
  });

  // Invalidate cached URLs for this attachment
  for (const key of ephemeralUrlCache.keys()) {
    if (key.startsWith(`${params.patientId}:${params.attachmentId}:`)) {
      ephemeralUrlCache.delete(key);
    }
  }

  if (params.onProgress) params.onProgress(100);
  return { version: res.version };
}

export async function getPresignedAttachmentUrl(params: {
  patientId: string;
  attachmentId: string;
  version?: number;
  thumb?: boolean;
  download?: boolean;
}): Promise<string> {
  const cacheKey = `${params.patientId}:${params.attachmentId}:${params.version || 'cur'}:${
    params.thumb ? 'thumb' : 'full'
  }`;

  if (!params.download) {
    const cached = ephemeralUrlCache.get(cacheKey);
    // Refresh automatically if < 45s remain before 10-min expiry
    if (cached && cached.expiresAt - Date.now() > 45000) {
      return cached.url;
    }
  }

  const res = await callFunction<any, { viewUrl: string; expiresIn: number }>('getViewUrl', params);

  if (!params.download) {
    ephemeralUrlCache.set(cacheKey, {
      url: res.viewUrl,
      expiresAt: Date.now() + (res.expiresIn || 600) * 1000
    });
  }

  return res.viewUrl;
}

export async function updateAttachmentMetadata(payload: {
  patientId: string;
  attachmentId: string;
  category: AttachmentCategory;
  title: string;
  note: string;
  reportDate: string;
  tags: string[];
}) {
  return callFunction('updateAttachmentMeta', payload);
}

export async function softDeleteAttachment(payload: {
  patientId: string;
  attachmentId: string;
  reason: string;
}) {
  return callFunction('deleteAttachment', payload);
}

export async function restoreAttachment(payload: { patientId: string; attachmentId: string }) {
  return callFunction('restoreAttachment', payload);
}

export async function permanentlyDeleteAttachment(payload: {
  patientId: string;
  attachmentId: string;
  confirmFileName: string;
}) {
  return callFunction('permanentlyDelete', payload);
}

export function subscribePatientAttachments(
  patientId: string,
  includeDeleted: boolean,
  callback: (items: AttachmentDoc[]) => void,
  onError?: (err: Error) => void
) {
  if (!patientId) {
    callback([]);
    return () => {};
  }

  const ref = collection(db, 'patients', patientId, 'attachments');
  const q = query(ref);

  return onSnapshot(
    q,
    (snap) => {
      const allowed = includeDeleted ? ['active', 'deleted'] : ['active'];
      const list = snap.docs
        .map((d) => ({
          attachmentId: d.id,
          ...d.data()
        })) as AttachmentDoc[];

      const filtered = list
        .filter((item) => allowed.includes(item.status))
        .sort((a: any, b: any) => {
          const at = a.uploadedAt?.toMillis ? a.uploadedAt.toMillis() : 0;
          const bt = b.uploadedAt?.toMillis ? b.uploadedAt.toMillis() : 0;
          return bt - at;
        });

      callback(filtered);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}
