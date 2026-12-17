import React, { useState, useEffect } from 'react';
import { BottomSheet } from '../common/BottomSheet';
import { useHospital } from '../../context/HospitalContext';
import {
  ATTACHMENT_CATEGORIES
} from '../../utils/attachmentPermissions';
import {
  updateAttachmentMetadata,
  replaceAttachmentComplete,
  validateClinicalFile
} from '../../services/attachmentsService';
import { Save, RefreshCw, Upload, Loader2 } from 'lucide-react';

export const EditAttachmentSheet = ({
  isOpen,
  onClose,
  attachment,
  initialMode = 'edit'
}) => {
  const { showToast } = useHospital();

  const [mode, setMode] = useState(initialMode); // 'edit' | 'replace'
  const [category, setCategory] = useState('Lab Report');
  const [title, setTitle] = useState('');
  const [reportDate, setReportDate] = useState('');
  const [note, setNote] = useState('');
  const [tagsInput, setTagsInput] = useState('');

  const [replaceFile, setReplaceFile] = useState(null);
  const [progress, setProgress] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (attachment && isOpen) {
      setMode(initialMode);
      setCategory(attachment.category);
      setTitle(attachment.title || '');
      setReportDate(attachment.reportDate || new Date().toISOString().slice(0, 10));
      setNote(attachment.note || '');
      setTagsInput((attachment.tags || []).join(', '));
      setReplaceFile(null);
      setProgress(0);
    }
  }, [attachment, isOpen, initialMode]);

  if (!attachment) return null;

  const handleMetaSubmit = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await updateAttachmentMetadata({
        patientId: attachment.patientId,
        attachmentId: attachment.attachmentId,
        category,
        title: title.trim(),
        note: note.trim(),
        reportDate,
        tags: tagsInput
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      });
      showToast('Report details updated', 'success');
      onClose();
    } catch (err) {
      showToast(err?.message || 'Unable to update report', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleReplaceSubmit = async (e) => {
    e.preventDefault();
    if (!replaceFile) return;

    const errMsg = validateClinicalFile(replaceFile);
    if (errMsg) {
      showToast(errMsg, 'error');
      return;
    }

    try {
      setSaving(true);
      const res = await replaceAttachmentComplete({
        patientId: attachment.patientId,
        attachmentId: attachment.attachmentId,
        file: replaceFile,
        onProgress: setProgress
      });
      showToast(`Uploaded v${res.version} (previous version preserved in history)`, 'success');
      onClose();
    } catch (err) {
      showToast(err?.message || 'Failed to replace attachment', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title={mode === 'replace' ? 'Upload New Version' : 'Edit Report Metadata'}
      subtitle={`${attachment.title} (Current v${attachment.version})`}
    >
      <div className="space-y-4">
        <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold">
          <button
            type="button"
            onClick={() => setMode('edit')}
            className={`flex-1 py-2 rounded-lg transition-all ${
              mode === 'edit' ? 'bg-white dark:bg-slate-900 shadow-xs text-slate-900 dark:text-white' : 'text-slate-500'
            }`}
          >
            Edit Details
          </button>
          <button
            type="button"
            onClick={() => setMode('replace')}
            className={`flex-1 py-2 rounded-lg transition-all ${
              mode === 'replace' ? 'bg-white dark:bg-slate-900 shadow-xs text-slate-900 dark:text-white' : 'text-slate-500'
            }`}
          >
            Replace File (v{attachment.version + 1})
          </button>
        </div>

        {mode === 'edit' ? (
          <form onSubmit={handleMetaSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Title *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Category *</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
                >
                  {ATTACHMENT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Report Date</label>
                <input
                  type="date"
                  value={reportDate}
                  onChange={(e) => setReportDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Clinical Note</label>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Tags (comma separated)
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
              />
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
              <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-bold text-slate-500 min-h-[44px]">
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-1.5 px-5 py-2 text-xs font-bold rounded-xl bg-medical-600 text-white min-h-[44px] disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleReplaceSubmit} className="space-y-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Replacing uploads v{attachment.version + 1} to private S3 while preserving v{attachment.version} in version history.
            </p>

            <label className="block p-5 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl text-center cursor-pointer hover:border-medical-500">
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={(e) => setReplaceFile(e.target.files?.[0] || null)}
                className="hidden"
              />
              <Upload className="w-6 h-6 text-slate-400 mx-auto mb-1.5" />
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {replaceFile ? replaceFile.name : 'Tap to choose replacement Photo or PDF'}
              </p>
            </label>

            {saving && (
              <div className="space-y-1">
                <div className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div className="h-full bg-medical-600 transition-all" style={{ width: `${progress}%` }} />
                </div>
                <p className="text-[11px] font-bold text-medical-600 text-center">Uploading new version {progress}%...</p>
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
              <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-bold text-slate-500 min-h-[44px]">
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !replaceFile}
                className="flex items-center gap-1.5 px-5 py-2 text-xs font-bold rounded-xl bg-amber-600 hover:bg-amber-700 text-white min-h-[44px] disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                <span>{saving ? 'Replacing...' : `Upload v${attachment.version + 1}`}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </BottomSheet>
  );
};
