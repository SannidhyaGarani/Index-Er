const DB_NAME = 'index_er_offline_attachments';
const STORE_NAME = 'upload_queue';

export interface QueuedAttachmentItem {
  queueId: string;
  patientId: string;
  departmentId: string;
  category: string;
  title: string;
  note: string;
  reportDate: string;
  tags: string[];
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  fileBlob: Blob;
  status: 'waiting' | 'uploading' | 'failed';
  error?: string;
  queuedAt: string;
}

function openQueueDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'queueId' });
        store.createIndex('patientId', 'patientId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOfflineUpload(item: Omit<QueuedAttachmentItem, 'queueId' | 'queuedAt' | 'status'>) {
  const db = await openQueueDb();
  const fullItem: QueuedAttachmentItem = {
    ...item,
    queueId: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    status: 'waiting',
    queuedAt: new Date().toISOString()
  };

  return new Promise<QueuedAttachmentItem>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(fullItem);
    tx.oncomplete = () => resolve(fullItem);
    tx.onerror = () => reject(tx.error);
  });
}

export async function listQueuedUploads(patientId?: string): Promise<QueuedAttachmentItem[]> {
  if (typeof indexedDB === 'undefined') return [];
  const db = await openQueueDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = patientId ? store.index('patientId').getAll(patientId) : store.getAll();
    req.onsuccess = () => resolve((req.result || []) as QueuedAttachmentItem[]);
    req.onerror = () => reject(req.error);
  });
}

export async function updateQueuedUploadStatus(
  queueId: string,
  status: QueuedAttachmentItem['status'],
  error?: string
) {
  const db = await openQueueDb();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const getReq = store.get(queueId);
    getReq.onsuccess = () => {
      if (getReq.result) {
        store.put({ ...getReq.result, status, error: error || undefined });
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function removeQueuedUpload(queueId: string) {
  const db = await openQueueDb();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(queueId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
