import React, { useState, useEffect } from 'react';
import { BottomSheet } from '../common/BottomSheet';
import { useHospital } from '../../context/HospitalContext';
import {
  softDeleteAttachment,
  permanentlyDeleteAttachment
} from '../../services/attachmentsService';
import { AlertTriangle, Trash2 } from 'lucide-react';

export const DeleteAttachmentDialog = ({
  isOpen,
  onClose,
  attachment,
  mode = 'soft' // 'soft' | 'permanent'
}) => {
  const { showToast } = useHospital();

  const [reason, setReason] = useState('');
  const [confirmName, setConfirmName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setConfirmName('');
    }
  }, [isOpen]);

  if (!attachment) return null;

  const presetReasons = [
    'Uploaded to wrong patient',
    'Blurry / unreadable scan',
    'Duplicate file upload',
    'Superseded by corrected report'
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      if (mode === 'permanent') {
        await permanentlyDeleteAttachment({
          patientId: attachment.patientId,
          attachmentId: attachment.attachmentId,
          confirmFileName: confirmName.trim()
        });
        showToast(`Permanently purged "${attachment.title}" and all S3 versions`, 'info');
      } else {
        await softDeleteAttachment({
          patientId: attachment.patientId,
          attachmentId: attachment.attachmentId,
          reason: reason.trim()
        });
        showToast(`Soft-deleted "${attachment.title}" (HOD can restore)`, 'info');
      }
      onClose();
    } catch (err) {
      showToast(err?.message || 'Delete action failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'permanent' ? 'Permanently Purge Attachment' : 'Delete Report / Attachment'}
      subtitle={attachment.title}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === 'permanent' ? (
          <>
            <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-300 dark:border-red-900 text-xs text-red-900 dark:text-red-200 flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
              <div>
                <p className="font-bold">Irreversible Super Admin Purge</p>
                <p className="mt-0.5">
                  This permanently removes the Firestore metadata AND purges all S3 versions ({attachment.version} version(s)) from AWS ap-south-1.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Type exact file name to confirm: <span className="font-mono text-red-600">{attachment.fileName}</span>
              </label>
              <input
                type="text"
                required
                value={confirmName}
                onChange={(e) => setConfirmName(e.target.value)}
                placeholder={attachment.fileName}
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-red-300 dark:border-red-800 bg-white dark:bg-slate-800 min-h-[44px]"
              />
            </div>
          </>
        ) : (
          <>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Soft delete hides this report from standard staff views while preserving the private S3 file and audit history. Your HOD can restore it if needed.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                Reason for Deletion * (Required)
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {presetReasons.map((r) => (
                  <button
                    type="button"
                    key={r}
                    onClick={() => setReason(r)}
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                      reason === r
                        ? 'bg-red-600 text-white border-red-600'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
              <input
                type="text"
                required
                minLength={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Enter deletion reason..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
              />
            </div>
          </>
        )}

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="px-4 py-2.5 text-xs font-bold text-slate-500 min-h-[44px]">
            Cancel
          </button>
          <button
            type="submit"
            disabled={
              submitting ||
              (mode === 'permanent' ? confirmName.trim() !== attachment.fileName : reason.trim().length < 3)
            }
            className="flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold rounded-xl bg-red-600 hover:bg-red-700 text-white min-h-[44px] disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" />
            <span>
              {submitting ? 'Processing...' : mode === 'permanent' ? 'Purge Permanently' : 'Confirm Soft Delete'}
            </span>
          </button>
        </div>
      </form>
    </BottomSheet>
  );
};
