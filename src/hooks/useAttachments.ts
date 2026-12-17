import { useState, useEffect, useCallback } from 'react';
import {
  subscribePatientAttachments,
  uploadAttachmentComplete
} from '../services/attachmentsService';
import {
  listQueuedUploads,
  updateQueuedUploadStatus,
  removeQueuedUpload,
  QueuedAttachmentItem
} from '../services/offlineAttachmentQueue';
import { AttachmentCategory, AttachmentDoc } from '../utils/attachmentPermissions';

export const useAttachments = (patientId?: string, includeDeleted = false) => {
  const [attachments, setAttachments] = useState<AttachmentDoc[]>([]);
  const [queuedUploads, setQueuedUploads] = useState<QueuedAttachmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshQueue = useCallback(async () => {
    if (!patientId) {
      setQueuedUploads([]);
      return;
    }
    try {
      const items = await listQueuedUploads(patientId);
      setQueuedUploads(items);
    } catch {
      setQueuedUploads([]);
    }
  }, [patientId]);

  useEffect(() => {
    if (!patientId) {
      setAttachments([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsub = subscribePatientAttachments(
      patientId,
      includeDeleted,
      (list) => {
        setAttachments(list);
        setError(null);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );

    refreshQueue();
    return () => unsub();
  }, [patientId, includeDeleted, refreshQueue]);

  // Process offline upload queue automatically when online
  const processOfflineQueue = useCallback(async () => {
    if (!patientId || !navigator.onLine) return;
    const pending = await listQueuedUploads(patientId);
    const candidates = pending.filter((q) => q.status === 'waiting' || q.status === 'failed');

    for (const item of candidates) {
      try {
        await updateQueuedUploadStatus(item.queueId, 'uploading');
        await refreshQueue();
        const fileObj = new File([item.fileBlob], item.fileName, { type: item.mimeType });
        await uploadAttachmentComplete({
          patientId: item.patientId,
          file: fileObj,
          category: item.category as AttachmentCategory,
          title: item.title,
          note: item.note,
          reportDate: item.reportDate,
          tags: item.tags
        });
        await removeQueuedUpload(item.queueId);
      } catch (err: any) {
        await updateQueuedUploadStatus(item.queueId, 'failed', err?.message || 'Retry failed');
      } finally {
        await refreshQueue();
      }
    }
  }, [patientId, refreshQueue]);

  useEffect(() => {
    const handleOnline = () => {
      processOfflineQueue();
    };
    window.addEventListener('online', handleOnline);
    if (navigator.onLine && queuedUploads.some((q) => q.status === 'waiting')) {
      processOfflineQueue();
    }
    return () => window.removeEventListener('online', handleOnline);
  }, [processOfflineQueue, queuedUploads]);

  const cancelQueuedItem = async (queueId: string) => {
    await removeQueuedUpload(queueId);
    await refreshQueue();
  };

  const activeCount = attachments.filter((a) => a.status === 'active').length;

  return {
    attachments,
    activeCount,
    queuedUploads,
    loading,
    error,
    refreshQueue,
    processOfflineQueue,
    cancelQueuedItem
  };
};
