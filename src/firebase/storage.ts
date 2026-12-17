import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { storage } from './config';

const ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf'
];
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const uploadPatientAttachment = async (
  patientId: string,
  file: File,
  uploadedBy: string,
  onProgress?: (pct: number) => void
) => {
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error('Only JPEG, PNG, WEBP images and PDF files are allowed.');
  }
  if (file.size > MAX_SIZE_BYTES) {
    throw new Error('File exceeds the 10 MB maximum upload limit.');
  }

  const safeName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const storageRef = ref(storage, `patients/${patientId}/${safeName}`);
  const uploadTask = uploadBytesResumable(storageRef, file, {
    contentType: file.type,
    customMetadata: { uploadedBy }
  });

  return new Promise<{
    name: string;
    url: string;
    contentType: string;
    size: number;
    uploadedBy: string;
    uploadedAt: string;
  }>((resolve, reject) => {
    uploadTask.on(
      'state_changed',
      (snapshot) => {
        if (onProgress) {
          const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          onProgress(pct);
        }
      },
      (error) => reject(error),
      async () => {
        const url = await getDownloadURL(uploadTask.snapshot.ref);
        resolve({
          name: file.name,
          url,
          contentType: file.type,
          size: file.size,
          uploadedBy,
          uploadedAt: new Date().toISOString()
        });
      }
    );
  });
};

export { storage };
