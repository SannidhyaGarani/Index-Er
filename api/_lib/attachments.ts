import crypto from 'node:crypto';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectsCommand,
  ListObjectVersionsCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ensureAdmin, FieldValue, getDeployEnv } from './firebaseAdmin';
import { requireActiveUser, type AuthCaller, type RpcContext } from './auth';
import { writeAuditLog } from './audit';
import { RpcError } from './errors';
import { enforceRateLimit } from './rateLimit';
import {
  abortMultipartUploadSchema,
  completeMultipartUploadSchema,
  confirmReplaceSchema,
  confirmUploadSchema,
  deleteAttachmentSchema,
  getReplaceUrlSchema,
  getUploadUrlSchema,
  getViewUrlSchema,
  initMultipartUploadSchema,
  parseInput,
  permanentlyDeleteSchema,
  relayUploadSchema,
  restoreAttachmentSchema,
  updateAttachmentMetaSchema
} from './schemas';

const MB = 1024 * 1024;
const CATEGORY_MAX_BYTES: Record<string, number> = {
  'DICOM Export': 150 * MB,
  'CT/MRI': 100 * MB,
  'X-Ray': 30 * MB,
  USG: 30 * MB,
  'Lab Report': 20 * MB,
  'Discharge Summary': 20 * MB,
  'MLC/Police Document': 20 * MB,
  'Referral Letter': 15 * MB,
  'Consent Form': 15 * MB,
  ECG: 15 * MB,
  Prescription: 10 * MB,
  'Medication Chart': 10 * MB,
  'Diagnosis/Clinical Photo': 10 * MB,
  'ID/Insurance': 10 * MB,
  Other: 15 * MB
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heic',
  pdf: 'application/pdf',
  dcm: 'application/dicom',
  zip: 'application/zip'
};

const MAX_ACTIVE_ATTACHMENTS = 50;
const EDIT_REPLACE_WINDOW_MS = 60 * 60 * 1000;
const DELETE_WINDOW_MS = 30 * 60 * 1000;

function createS3Client() {
  const bucket = String(process.env.S3_BUCKET || '').trim();
  const region = String(process.env.S3_REGION || 'ap-south-1').trim();
  const accessKeyId = String(process.env.AWS_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = String(process.env.AWS_SECRET_ACCESS_KEY || '').trim();
  const kmsKeyId = String(process.env.S3_KMS_KEY_ID || '').trim();

  if (!bucket || !accessKeyId || !secretAccessKey) {
    throw new RpcError(
      'failed-precondition',
      'AWS S3 environment variables (S3_BUCKET, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY) are not configured.'
    );
  }

  return {
    bucket,
    region,
    kmsKeyId,
    client: new S3Client({
      region,
      followRegionRedirects: true,
      credentials: { accessKeyId, secretAccessKey }
    })
  };
}

function encryptionParams(kmsKeyId: string) {
  // Only sign KMS headers into PutObject when an explicit KMS key ID is configured.
  // Otherwise return {} so the S3 bucket's default encryption (SSE-S3 AES256 or bucket KMS)
  // applies automatically without causing 403 SignatureDoesNotMatch on browser presigned PUTs.
  if (kmsKeyId) {
    return { ServerSideEncryption: 'aws:kms' as const, SSEKMSKeyId: kmsKeyId };
  }
  return {};
}

function sanitizeFileName(rawName: string): string {
  const base = String(rawName || 'file')
    .trim()
    .replace(/[/\\?%*:|"<>]/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'report';
}

function slugCategory(category: string): string {
  return category.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'other';
}

function buildS3Key(params: { uhid: string; encounterId: string; category: string; ext: string }): string {
  const env = getDeployEnv();
  const safeUhid = params.uhid.replace(/[^a-zA-Z0-9_-]/g, '_');
  const safeEnc = params.encounterId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const cat = slugCategory(params.category);
  const id = crypto.randomUUID();
  return `${env}/${safeUhid}/${safeEnc}/${cat}/${id}${params.ext ? `.${params.ext}` : ''}`;
}

function resolveCanonicalMime(fileName: string, claimedMime: string): { mime: string; ext: string } {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  const canonical = EXT_TO_MIME[ext];
  if (!canonical) {
    throw new RpcError(
      'invalid-argument',
      'Unsupported file extension. Allowed: jpg, jpeg, png, webp, heic, pdf, dcm, zip.'
    );
  }
  const normalizedClaim = String(claimedMime || '').toLowerCase().trim();
  if (normalizedClaim) {
    const isCompatible =
      normalizedClaim === canonical ||
      (canonical === 'image/jpeg' && normalizedClaim === 'image/jpg') ||
      (canonical === 'image/heic' && normalizedClaim === 'image/heif') ||
      (canonical === 'application/dicom' && (normalizedClaim === 'application/octet-stream' || normalizedClaim === 'application/dicom')) ||
      (canonical === 'application/zip' && normalizedClaim.includes('zip')) ||
      (canonical.startsWith('image/') && normalizedClaim.startsWith('image/'));
    if (!isCompatible) {
      throw new RpcError('invalid-argument', 'File extension does not match its content type.');
    }
  }
  return { mime: canonical, ext };
}

function assertCategorySize(category: string, sizeBytes: number) {
  const limit = CATEGORY_MAX_BYTES[category] || 15 * MB;
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > limit) {
    throw new RpcError(
      'invalid-argument',
      `File size exceeds limit for "${category}" (max ${Math.round(limit / MB)} MB).`
    );
  }
}

/**
 * Virus-scan hook placeholder (plug in ClamAV container / GuardDuty Malware Protection
 * S3 event webhook in production; returns clean by default).
 */
async function runVirusScanHook(_s3Key: string, _mimeType: string): Promise<{ status: 'clean' | 'pending' | 'infected' }> {
  return { status: 'clean' };
}

async function loadAndAuthorizePatient(patientId: string, caller: AuthCaller) {
  const { adminDb } = ensureAdmin();
  const snap = await adminDb.collection('patients').doc(patientId).get();
  if (!snap.exists) throw new RpcError('not-found', 'Patient record not found.');
  const p = snap.data()!;
  if (p.isDeleted) throw new RpcError('not-found', 'Patient record has been deleted.');
  if (caller.role !== 'superAdmin' && caller.departmentId !== p.departmentId) {
    throw new RpcError('permission-denied', 'Cross-department patient access denied.');
  }
  return { patientData: p };
}

function assertCanModifyAttachment(
  caller: AuthCaller,
  patientData: any,
  attData: any,
  mode: 'edit' | 'replace' | 'delete'
) {
  if (caller.role === 'superAdmin') return;
  if (caller.role === 'hod') {
    if (caller.departmentId !== patientData.departmentId) {
      throw new RpcError('permission-denied', 'HOD cannot modify another department attachment.');
    }
    return;
  }
  if (patientData.isClosed) {
    throw new RpcError('failed-precondition', 'Case is closed. Staff cannot modify attachments.');
  }
  if (attData.uploadedBy?.uid !== caller.uid) {
    throw new RpcError('permission-denied', 'Users can only modify their own uploads.');
  }
  const uploadedMs = attData.uploadedAt?.toDate ? attData.uploadedAt.toDate().getTime() : 0;
  const limitMs = mode === 'delete' ? DELETE_WINDOW_MS : EDIT_REPLACE_WINDOW_MS;
  const mins = mode === 'delete' ? 30 : 60;
  if (uploadedMs === 0 || Date.now() - uploadedMs > limitMs) {
    throw new RpcError(
      'permission-denied',
      `Time window expired (${mins} minutes after upload). Ask HOD to perform this change.`
    );
  }
}

async function verifyS3ObjectExists(key: string) {
  const { client, bucket } = createS3Client();
  try {
    const res = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return { exists: true, contentLength: Number(res.ContentLength || 0) };
  } catch {
    return { exists: false, contentLength: 0 };
  }
}

async function appendPatientTimelineAndActivity(params: {
  patientId: string;
  departmentId: string;
  patientName: string;
  erNumber?: string | null;
  uhid?: string | null;
  caller: AuthCaller;
  noteText: string;
  activityText: string;
}) {
  const { adminDb } = ensureAdmin();
  await Promise.all([
    adminDb.collection('patients').doc(params.patientId).collection('notes').add({
      text: params.noteText,
      author: `${params.caller.name} (${params.caller.designation || params.caller.role})`,
      createdBy: params.caller.uid,
      createdAt: FieldValue.serverTimestamp()
    }),
    adminDb.collection('activity').add({
      departmentId: params.departmentId,
      text: params.activityText,
      authorName: params.caller.name,
      patientId: params.patientId,
      patientName: params.patientName,
      patientER: params.erNumber || null,
      uhid: params.uhid || null,
      type: 'attachment',
      actorUid: params.caller.uid,
      createdAt: FieldValue.serverTimestamp()
    }),
    adminDb.collection('patients').doc(params.patientId).update({ updatedAt: FieldValue.serverTimestamp() })
  ]);
}

export async function handleGetUploadUrl(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant', 'pg', 'staff'] });
  await enforceRateLimit(caller.uid, 'getUploadUrl', 40, 60);
  const data = parseInput(getUploadUrlSchema, raw);
  const { adminDb } = ensureAdmin();

  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  if ((caller.role === 'staff' || caller.role === 'pg') && patientData.isClosed) {
    throw new RpcError('failed-precondition', 'Case is closed. Cannot add attachments.');
  }

  assertCategorySize(data.category, data.sizeBytes);
  const sanitized = sanitizeFileName(data.fileName);
  const { mime: verifiedMime, ext } = resolveCanonicalMime(sanitized, data.mimeType);

  const activeCount = await adminDb
    .collection('patients')
    .doc(data.patientId)
    .collection('attachments')
    .where('status', '==', 'active')
    .count()
    .get();
  if (activeCount.data().count >= MAX_ACTIVE_ATTACHMENTS) {
    throw new RpcError('resource-exhausted', `Maximum ${MAX_ACTIVE_ATTACHMENTS} active attachments reached.`);
  }

  const effectiveUhid = data.uhid || patientData.uhid || data.patientId;
  const effectiveEncounterId = data.encounterId || patientData.encounterId || data.patientId;

  const attRef = adminDb.collection('patients').doc(data.patientId).collection('attachments').doc();
  const s3Key = buildS3Key({ uhid: effectiveUhid, encounterId: effectiveEncounterId, category: data.category, ext });
  const thumbKey =
    data.hasThumb && verifiedMime.startsWith('image/') && data.thumbSizeBytes > 0
      ? buildS3Key({ uhid: effectiveUhid, encounterId: effectiveEncounterId, category: `${data.category}-thumb`, ext: 'webp' })
      : null;

  await attRef.set({
    attachmentId: attRef.id,
    patientId: data.patientId,
    uhid: effectiveUhid,
    encounterId: effectiveEncounterId,
    departmentId: patientData.departmentId,
    category: data.category,
    title: sanitized,
    note: '',
    reportDate: new Date().toISOString().slice(0, 10),
    s3Key,
    thumbKey,
    fileName: sanitized,
    mimeType: verifiedMime,
    sizeBytes: data.sizeBytes,
    encryption: process.env.S3_KMS_KEY_ID?.trim() ? 'aws:kms' : 'bucket-default',
    virusScanStatus: 'pending',
    version: 1,
    versionHistory: [],
    tags: [],
    status: 'pending',
    uploadedBy: { uid: caller.uid, name: caller.name },
    uploadedAt: FieldValue.serverTimestamp(),
    updatedBy: null,
    updatedAt: FieldValue.serverTimestamp(),
    deletedBy: null,
    deletedAt: null,
    deleteReason: null
  });

  const { client, bucket, kmsKeyId } = createS3Client();
  const uploadUrl = await getSignedUrl(
    client,
    new PutObjectCommand({ Bucket: bucket, Key: s3Key, ContentType: verifiedMime, ...encryptionParams(kmsKeyId) }),
    { expiresIn: 600 }
  );
  const thumbUploadUrl = thumbKey
    ? await getSignedUrl(
        client,
        new PutObjectCommand({ Bucket: bucket, Key: thumbKey, ContentType: 'image/webp', ...encryptionParams(kmsKeyId) }),
        { expiresIn: 600 }
      )
    : null;

  await writeAuditLog(adminDb, {
    departmentId: patientData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'ATTACHMENT_UPLOAD_URL_ISSUED',
    entity: `patients/${data.patientId}/attachments`,
    entityId: attRef.id,
    requestId: ctx.requestId,
    uhid: effectiveUhid,
    encounterId: effectiveEncounterId,
    patientId: data.patientId,
    patientName: patientData.demographics?.name,
    patientER: patientData.erNumber,
    details: `Issued presigned KMS PUT URL for ${sanitized} (${data.category})`
  });

  return {
    attachmentId: attRef.id,
    uploadUrl,
    thumbUploadUrl,
    s3Key: caller.role === 'superAdmin' ? s3Key : undefined
  };
}

export async function handleRelayUpload(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant', 'pg', 'staff'] });
  const data = parseInput(relayUploadSchema, raw);
  const { adminDb } = ensureAdmin();

  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  const attRef = adminDb.collection('patients').doc(data.patientId).collection('attachments').doc(data.attachmentId);
  const attSnap = await attRef.get();
  if (!attSnap.exists) throw new RpcError('not-found', 'Attachment slot not found.');
  const att = attSnap.data()!;

  if ((caller.role === 'staff' || caller.role === 'pg') && att.uploadedBy?.uid !== caller.uid && !data.isReplace) {
    throw new RpcError('permission-denied', 'Cannot upload to another user slot.');
  }
  if (data.isReplace) assertCanModifyAttachment(caller, patientData, att, 'replace');
  else if (att.status !== 'pending') throw new RpcError('failed-precondition', 'Attachment is not pending.');

  const targetKey = data.isReplace ? att.pendingReplace?.s3Key : att.s3Key;
  const targetThumbKey = data.isReplace ? att.pendingReplace?.thumbKey : att.thumbKey;
  const targetMime = data.isReplace ? att.pendingReplace?.mimeType : att.mimeType;
  if (!targetKey) throw new RpcError('failed-precondition', 'Missing S3 target key.');

  const mainBuffer = Buffer.from(data.fileBase64, 'base64');
  if (mainBuffer.byteLength === 0 || mainBuffer.byteLength > 4 * MB) {
    throw new RpcError('invalid-argument', 'Relay upload supports files up to 3 MB; use multipart upload for larger files.');
  }

  const { client, bucket, kmsKeyId } = createS3Client();
  await client.send(
    new PutObjectCommand({ Bucket: bucket, Key: targetKey, Body: mainBuffer, ContentType: targetMime, ...encryptionParams(kmsKeyId) })
  );

  if (targetThumbKey && data.thumbBase64) {
    try {
      const thumbBuf = Buffer.from(data.thumbBase64, 'base64');
      if (thumbBuf.byteLength > 0 && thumbBuf.byteLength <= MB) {
        await client.send(
          new PutObjectCommand({ Bucket: bucket, Key: targetThumbKey, Body: thumbBuf, ContentType: 'image/webp', ...encryptionParams(kmsKeyId) })
        );
      }
    } catch {
      // Non-fatal thumbnail failure
    }
  }

  return { uploaded: true, attachmentId: data.attachmentId };
}

export async function handleInitMultipartUpload(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant', 'pg', 'staff'] });
  await enforceRateLimit(caller.uid, 'initMultipartUpload', 20, 60);
  const data = parseInput(initMultipartUploadSchema, raw);
  const { adminDb } = ensureAdmin();

  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  assertCategorySize(data.category, data.sizeBytes);

  const sanitized = sanitizeFileName(data.fileName);
  const { mime: verifiedMime, ext } = resolveCanonicalMime(sanitized, data.mimeType);
  const effectiveUhid = data.uhid || patientData.uhid || data.patientId;
  const effectiveEncounterId = data.encounterId || patientData.encounterId || data.patientId;

  const attRef = adminDb.collection('patients').doc(data.patientId).collection('attachments').doc();
  const s3Key = buildS3Key({ uhid: effectiveUhid, encounterId: effectiveEncounterId, category: data.category, ext });

  const { client, bucket, kmsKeyId } = createS3Client();
  const mp = await client.send(
    new CreateMultipartUploadCommand({
      Bucket: bucket,
      Key: s3Key,
      ContentType: verifiedMime,
      ...encryptionParams(kmsKeyId)
    })
  );
  if (!mp.UploadId) throw new RpcError('internal', 'Failed to initialize S3 multipart upload.');

  const partUrls: Array<{ partNumber: number; url: string }> = [];
  for (let partNumber = 1; partNumber <= data.partCount; partNumber++) {
    const url = await getSignedUrl(
      client,
      new UploadPartCommand({ Bucket: bucket, Key: s3Key, UploadId: mp.UploadId, PartNumber: partNumber }),
      { expiresIn: 600 }
    );
    partUrls.push({ partNumber, url });
  }

  await attRef.set({
    attachmentId: attRef.id,
    patientId: data.patientId,
    uhid: effectiveUhid,
    encounterId: effectiveEncounterId,
    departmentId: patientData.departmentId,
    category: data.category,
    title: sanitized,
    note: '',
    reportDate: new Date().toISOString().slice(0, 10),
    s3Key,
    thumbKey: null,
    fileName: sanitized,
    mimeType: verifiedMime,
    sizeBytes: data.sizeBytes,
    multipartUploadId: mp.UploadId,
    encryption: kmsKeyId ? 'aws:kms' : 'bucket-default',
    virusScanStatus: 'pending',
    version: 1,
    versionHistory: [],
    tags: [],
    status: 'pending',
    uploadedBy: { uid: caller.uid, name: caller.name },
    uploadedAt: FieldValue.serverTimestamp(),
    updatedBy: null,
    updatedAt: FieldValue.serverTimestamp(),
    deletedBy: null,
    deletedAt: null,
    deleteReason: null
  });

  await writeAuditLog(adminDb, {
    departmentId: patientData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'ATTACHMENT_MULTIPART_INIT',
    entity: `patients/${data.patientId}/attachments`,
    entityId: attRef.id,
    requestId: ctx.requestId,
    uhid: effectiveUhid,
    encounterId: effectiveEncounterId,
    details: `Started multipart upload (${data.partCount} parts, ${data.sizeBytes} bytes) for ${sanitized}`
  });

  return { attachmentId: attRef.id, uploadId: mp.UploadId, partUrls };
}

export async function handleCompleteMultipartUpload(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant', 'pg', 'staff'] });
  const data = parseInput(completeMultipartUploadSchema, raw);
  const { adminDb } = ensureAdmin();

  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  const attRef = adminDb.collection('patients').doc(data.patientId).collection('attachments').doc(data.attachmentId);
  const attSnap = await attRef.get();
  if (!attSnap.exists) throw new RpcError('not-found', 'Attachment slot not found.');
  const att = attSnap.data()!;

  const { client, bucket } = createS3Client();
  await client.send(
    new CompleteMultipartUploadCommand({
      Bucket: bucket,
      Key: att.s3Key,
      UploadId: data.uploadId,
      MultipartUpload: {
        Parts: data.parts
          .slice()
          .sort((a, b) => a.partNumber - b.partNumber)
          .map((p) => ({ PartNumber: p.partNumber, ETag: p.etag }))
      }
    })
  );

  const scan = await runVirusScanHook(att.s3Key, att.mimeType);
  const finalTitle = data.title || att.fileName;
  const reportDate = data.reportDate || new Date().toISOString().slice(0, 10);

  await attRef.update({
    status: scan.status === 'infected' ? 'quarantined' : 'active',
    virusScanStatus: scan.status,
    title: finalTitle,
    note: data.note,
    reportDate,
    tags: data.tags,
    multipartUploadId: FieldValue.delete(),
    updatedBy: { uid: caller.uid, name: caller.name },
    updatedAt: FieldValue.serverTimestamp()
  });

  await appendPatientTimelineAndActivity({
    patientId: data.patientId,
    departmentId: patientData.departmentId,
    patientName: patientData.demographics?.name || 'Patient',
    erNumber: patientData.erNumber,
    uhid: att.uhid,
    caller,
    noteText: `Uploaded ${att.category} (multipart): "${finalTitle}"`,
    activityText: `added ${att.category} ("${finalTitle}")`
  });

  await writeAuditLog(adminDb, {
    departmentId: patientData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'ATTACHMENT_MULTIPART_COMPLETED',
    entity: `patients/${data.patientId}/attachments`,
    entityId: data.attachmentId,
    requestId: ctx.requestId,
    uhid: att.uhid,
    encounterId: att.encounterId,
    after: { title: finalTitle, category: att.category, virusScanStatus: scan.status }
  });

  return { attachmentId: data.attachmentId, status: scan.status === 'infected' ? 'quarantined' : 'active' };
}

export async function handleAbortMultipartUpload(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(abortMultipartUploadSchema, raw);
  const { adminDb } = ensureAdmin();

  await loadAndAuthorizePatient(data.patientId, caller);
  const attRef = adminDb.collection('patients').doc(data.patientId).collection('attachments').doc(data.attachmentId);
  const attSnap = await attRef.get();
  if (!attSnap.exists) return { aborted: true };
  const att = attSnap.data()!;

  try {
    const { client, bucket } = createS3Client();
    await client.send(new AbortMultipartUploadCommand({ Bucket: bucket, Key: att.s3Key, UploadId: data.uploadId }));
  } catch {
    // Already aborted/expired
  }
  await attRef.delete();
  return { aborted: true };
}

export async function handleConfirmUpload(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant', 'pg', 'staff'] });
  const data = parseInput(confirmUploadSchema, raw);
  const { adminDb } = ensureAdmin();

  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  const attRef = adminDb.collection('patients').doc(data.patientId).collection('attachments').doc(data.attachmentId);
  const attSnap = await attRef.get();
  if (!attSnap.exists) throw new RpcError('not-found', 'Attachment document not found.');
  const att = attSnap.data()!;

  if ((caller.role === 'staff' || caller.role === 'pg') && att.uploadedBy?.uid !== caller.uid) {
    throw new RpcError('permission-denied', 'Cannot confirm another user upload.');
  }
  if (att.status !== 'pending') throw new RpcError('failed-precondition', 'Attachment is already confirmed.');

  const head = await verifyS3ObjectExists(att.s3Key);
  if (!head.exists) throw new RpcError('failed-precondition', 'Uploaded object not found in private S3 bucket.');
  if (Math.abs(head.contentLength - Number(att.sizeBytes)) > 64) {
    throw new RpcError('failed-precondition', 'Uploaded object size mismatch.');
  }

  const scan = await runVirusScanHook(att.s3Key, att.mimeType);
  const finalTitle = data.title || att.fileName;
  const reportDate = data.reportDate || new Date().toISOString().slice(0, 10);

  await attRef.update({
    status: scan.status === 'infected' ? 'quarantined' : 'active',
    virusScanStatus: scan.status,
    title: finalTitle,
    note: data.note,
    reportDate,
    tags: data.tags,
    updatedBy: { uid: caller.uid, name: caller.name },
    updatedAt: FieldValue.serverTimestamp()
  });

  await appendPatientTimelineAndActivity({
    patientId: data.patientId,
    departmentId: patientData.departmentId,
    patientName: patientData.demographics?.name || 'Patient',
    erNumber: patientData.erNumber,
    uhid: att.uhid,
    caller,
    noteText: `Uploaded ${att.category}: "${finalTitle}" (Report Date: ${reportDate})${data.note ? ` — ${data.note}` : ''}.`,
    activityText: `added ${att.category} ("${finalTitle}") for ${patientData.demographics?.name}`
  });

  await writeAuditLog(adminDb, {
    departmentId: patientData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'ATTACHMENT_CONFIRMED',
    entity: `patients/${data.patientId}/attachments`,
    entityId: data.attachmentId,
    requestId: ctx.requestId,
    uhid: att.uhid,
    encounterId: att.encounterId,
    patientId: data.patientId,
    patientName: patientData.demographics?.name,
    patientER: patientData.erNumber,
    after: { title: finalTitle, category: att.category, reportDate, virusScanStatus: scan.status }
  });

  return { attachmentId: data.attachmentId, status: scan.status === 'infected' ? 'quarantined' : 'active' };
}

export async function handleGetViewUrl(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant', 'pg', 'staff'] });
  const data = parseInput(getViewUrlSchema, raw);
  const { adminDb } = ensureAdmin();

  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  const attSnap = await adminDb.collection('patients').doc(data.patientId).collection('attachments').doc(data.attachmentId).get();
  if (!attSnap.exists) throw new RpcError('not-found', 'Attachment not found.');
  const att = attSnap.data()!;

  if (att.status === 'deleted' && caller.role !== 'superAdmin' && caller.role !== 'hod') {
    throw new RpcError('permission-denied', 'Deleted attachment cannot be viewed.');
  }
  if (att.status === 'pending') throw new RpcError('failed-precondition', 'Attachment upload is still pending.');

  let targetKey = att.s3Key;
  let targetFileName = att.fileName;
  if (data.thumb && att.thumbKey && !data.version) {
    targetKey = att.thumbKey;
  } else if (data.version && data.version !== att.version) {
    const hist = (att.versionHistory || []).find((v: any) => Number(v.version) === data.version);
    if (!hist) throw new RpcError('not-found', `Version v${data.version} not found.`);
    targetKey = hist.s3Key;
    targetFileName = hist.fileName || att.fileName;
  }

  const { client, bucket } = createS3Client();
  const viewUrl = await getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: bucket,
      Key: targetKey,
      ResponseContentDisposition: data.download
        ? `attachment; filename="${String(targetFileName).replace(/"/g, '')}"`
        : undefined
    }),
    { expiresIn: 600 }
  );

  // Audit EVERY view and download (including thumbnails) for healthcare compliance
  await writeAuditLog(adminDb, {
    departmentId: patientData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: data.download
      ? 'ATTACHMENT_DOWNLOADED'
      : data.thumb
      ? 'ATTACHMENT_THUMB_VIEWED'
      : 'ATTACHMENT_VIEWED',
    entity: `patients/${data.patientId}/attachments`,
    entityId: data.attachmentId,
    requestId: ctx.requestId,
    uhid: att.uhid || null,
    encounterId: att.encounterId || null,
    patientId: data.patientId,
    patientName: patientData.demographics?.name,
    patientER: patientData.erNumber,
    details: `${data.download ? 'Downloaded' : data.thumb ? 'Previewed' : 'Viewed'} ${att.category} "${att.title}"`
  });

  return { viewUrl, expiresIn: 600 };
}

export async function handleUpdateAttachmentMeta(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(updateAttachmentMetaSchema, raw);
  const { adminDb } = ensureAdmin();

  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  const attRef = adminDb.collection('patients').doc(data.patientId).collection('attachments').doc(data.attachmentId);
  const attSnap = await attRef.get();
  if (!attSnap.exists) throw new RpcError('not-found', 'Attachment not found.');
  const att = attSnap.data()!;
  if (att.status !== 'active') throw new RpcError('failed-precondition', 'Only active attachments can be edited.');
  assertCanModifyAttachment(caller, patientData, att, 'edit');

  const after = { category: data.category, title: data.title, note: data.note, reportDate: data.reportDate || att.reportDate, tags: data.tags };
  await attRef.update({ ...after, updatedBy: { uid: caller.uid, name: caller.name }, updatedAt: FieldValue.serverTimestamp() });
  await appendPatientTimelineAndActivity({
    patientId: data.patientId,
    departmentId: patientData.departmentId,
    patientName: patientData.demographics?.name || 'Patient',
    erNumber: patientData.erNumber,
    uhid: att.uhid,
    caller,
    noteText: `Updated attachment metadata for "${after.title}" (${after.category}).`,
    activityText: `edited ${after.category} ("${after.title}")`
  });
  await writeAuditLog(adminDb, {
    departmentId: patientData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'ATTACHMENT_METADATA_UPDATED',
    entity: `patients/${data.patientId}/attachments`,
    entityId: data.attachmentId,
    requestId: ctx.requestId,
    uhid: att.uhid,
    encounterId: att.encounterId,
    after
  });
  return { attachmentId: data.attachmentId, updated: true };
}

export async function handleGetReplaceUrl(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(getReplaceUrlSchema, raw);
  const { adminDb } = ensureAdmin();

  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  const attRef = adminDb.collection('patients').doc(data.patientId).collection('attachments').doc(data.attachmentId);
  const attSnap = await attRef.get();
  if (!attSnap.exists) throw new RpcError('not-found', 'Attachment not found.');
  const att = attSnap.data()!;
  if (att.status !== 'active') throw new RpcError('failed-precondition', 'Only active attachments can be replaced.');
  assertCanModifyAttachment(caller, patientData, att, 'replace');
  assertCategorySize(att.category, data.sizeBytes);

  const sanitized = sanitizeFileName(data.fileName);
  const { mime: verifiedMime, ext } = resolveCanonicalMime(sanitized, data.mimeType);
  const nextVersion = Number(att.version || 1) + 1;
  const nextS3Key = buildS3Key({ uhid: att.uhid || data.patientId, encounterId: att.encounterId || data.patientId, category: att.category, ext });
  const nextThumbKey =
    data.hasThumb && verifiedMime.startsWith('image/') && data.thumbSizeBytes > 0
      ? buildS3Key({ uhid: att.uhid || data.patientId, encounterId: att.encounterId || data.patientId, category: `${att.category}-thumb`, ext: 'webp' })
      : null;

  await attRef.update({
    pendingReplace: {
      version: nextVersion,
      s3Key: nextS3Key,
      thumbKey: nextThumbKey,
      fileName: sanitized,
      mimeType: verifiedMime,
      sizeBytes: data.sizeBytes,
      requestedBy: { uid: caller.uid, name: caller.name },
      requestedAt: new Date().toISOString()
    }
  });

  const { client, bucket, kmsKeyId } = createS3Client();
  const uploadUrl = await getSignedUrl(
    client,
    new PutObjectCommand({ Bucket: bucket, Key: nextS3Key, ContentType: verifiedMime, ...encryptionParams(kmsKeyId) }),
    { expiresIn: 600 }
  );
  const thumbUploadUrl = nextThumbKey
    ? await getSignedUrl(
        client,
        new PutObjectCommand({ Bucket: bucket, Key: nextThumbKey, ContentType: 'image/webp', ...encryptionParams(kmsKeyId) }),
        { expiresIn: 600 }
      )
    : null;

  return { attachmentId: data.attachmentId, nextVersion, uploadUrl, thumbUploadUrl };
}

export async function handleConfirmReplace(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(confirmReplaceSchema, raw);
  const { adminDb } = ensureAdmin();

  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  const attRef = adminDb.collection('patients').doc(data.patientId).collection('attachments').doc(data.attachmentId);
  const attSnap = await attRef.get();
  if (!attSnap.exists) throw new RpcError('not-found', 'Attachment not found.');
  const att = attSnap.data()!;
  assertCanModifyAttachment(caller, patientData, att, 'replace');

  const pending = att.pendingReplace;
  if (!pending?.s3Key) throw new RpcError('failed-precondition', 'No pending replacement found.');
  const head = await verifyS3ObjectExists(pending.s3Key);
  if (!head.exists) throw new RpcError('failed-precondition', 'Replacement object not found in S3.');

  const previousEntry = {
    version: Number(att.version || 1),
    s3Key: att.s3Key,
    thumbKey: att.thumbKey || null,
    fileName: att.fileName,
    mimeType: att.mimeType,
    sizeBytes: att.sizeBytes,
    replacedAt: new Date().toISOString(),
    replacedBy: { uid: caller.uid, name: caller.name }
  };

  await attRef.update({
    s3Key: pending.s3Key,
    thumbKey: pending.thumbKey || null,
    fileName: pending.fileName,
    mimeType: pending.mimeType,
    sizeBytes: pending.sizeBytes,
    version: pending.version,
    versionHistory: [...(att.versionHistory || []), previousEntry],
    pendingReplace: FieldValue.delete(),
    updatedBy: { uid: caller.uid, name: caller.name },
    updatedAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: patientData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'ATTACHMENT_REPLACED',
    entity: `patients/${data.patientId}/attachments`,
    entityId: data.attachmentId,
    requestId: ctx.requestId,
    uhid: att.uhid,
    encounterId: att.encounterId,
    details: `Replaced attachment "${att.title}" with v${pending.version}`
  });

  return { attachmentId: data.attachmentId, version: pending.version };
}

export async function handleDeleteAttachment(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(deleteAttachmentSchema, raw);
  const { adminDb } = ensureAdmin();

  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  const attRef = adminDb.collection('patients').doc(data.patientId).collection('attachments').doc(data.attachmentId);
  const attSnap = await attRef.get();
  if (!attSnap.exists) throw new RpcError('not-found', 'Attachment not found.');
  const att = attSnap.data()!;
  if (att.status === 'deleted') throw new RpcError('failed-precondition', 'Attachment is already deleted.');
  assertCanModifyAttachment(caller, patientData, att, 'delete');

  await attRef.update({
    status: 'deleted',
    deletedBy: { uid: caller.uid, name: caller.name },
    deletedAt: FieldValue.serverTimestamp(),
    deleteReason: data.reason,
    updatedBy: { uid: caller.uid, name: caller.name },
    updatedAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: patientData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'ATTACHMENT_SOFT_DELETED',
    entity: `patients/${data.patientId}/attachments`,
    entityId: data.attachmentId,
    requestId: ctx.requestId,
    uhid: att.uhid,
    encounterId: att.encounterId,
    after: { status: 'deleted', deleteReason: data.reason }
  });

  return { attachmentId: data.attachmentId, status: 'deleted' };
}

export async function handleRestoreAttachment(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod'] });
  const data = parseInput(restoreAttachmentSchema, raw);
  const { adminDb } = ensureAdmin();

  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  const attRef = adminDb.collection('patients').doc(data.patientId).collection('attachments').doc(data.attachmentId);
  const attSnap = await attRef.get();
  if (!attSnap.exists) throw new RpcError('not-found', 'Attachment not found.');
  const att = attSnap.data()!;
  if (att.status !== 'deleted') throw new RpcError('failed-precondition', 'Only deleted attachments can be restored.');

  await attRef.update({
    status: 'active',
    deletedBy: null,
    deletedAt: null,
    deleteReason: null,
    updatedBy: { uid: caller.uid, name: caller.name },
    updatedAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: patientData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'ATTACHMENT_RESTORED',
    entity: `patients/${data.patientId}/attachments`,
    entityId: data.attachmentId,
    requestId: ctx.requestId,
    uhid: att.uhid,
    encounterId: att.encounterId
  });

  return { attachmentId: data.attachmentId, status: 'active' };
}

export async function handlePermanentlyDelete(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin'] });
  await enforceRateLimit(caller.uid, 'permanentlyDelete', 15, 60);
  const data = parseInput(permanentlyDeleteSchema, raw);
  const { adminDb } = ensureAdmin();

  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  const attRef = adminDb.collection('patients').doc(data.patientId).collection('attachments').doc(data.attachmentId);
  const attSnap = await attRef.get();
  if (!attSnap.exists) throw new RpcError('not-found', 'Attachment not found.');
  const att = attSnap.data()!;

  if (data.confirmFileName !== att.fileName) {
    throw new RpcError('invalid-argument', `Type "${att.fileName}" exactly to permanently delete.`);
  }

  const keysToDelete = Array.from(
    new Set(
      [
        att.s3Key,
        att.thumbKey,
        ...(att.versionHistory || []).flatMap((h: any) => [h.s3Key, h.thumbKey])
      ].filter(Boolean)
    )
  ) as string[];

  const { client, bucket } = createS3Client();
  const objects: Array<{ Key: string; VersionId?: string }> = [];
  for (const key of keysToDelete) {
    try {
      const listed = await client.send(new ListObjectVersionsCommand({ Bucket: bucket, Prefix: key }));
      for (const v of listed.Versions || []) if (v.Key === key) objects.push({ Key: key, VersionId: v.VersionId });
      for (const dm of listed.DeleteMarkers || []) if (dm.Key === key) objects.push({ Key: key, VersionId: dm.VersionId });
    } catch {
      objects.push({ Key: key });
    }
  }
  if (objects.length === 0) keysToDelete.forEach((Key) => objects.push({ Key }));

  for (let i = 0; i < objects.length; i += 1000) {
    await client.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: objects.slice(i, i + 1000), Quiet: true } }));
  }

  await attRef.delete();

  await writeAuditLog(adminDb, {
    departmentId: patientData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'ATTACHMENT_PERMANENTLY_DELETED',
    entity: `patients/${data.patientId}/attachments`,
    entityId: data.attachmentId,
    requestId: ctx.requestId,
    uhid: att.uhid,
    encounterId: att.encounterId,
    details: `Permanently purged "${att.fileName}" (${objects.length} S3 object versions)`
  });

  return { attachmentId: data.attachmentId, deletedVersions: objects.length, permanentlyDeleted: true };
}
