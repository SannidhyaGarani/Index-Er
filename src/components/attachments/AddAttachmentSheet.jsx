import React, { useState, useRef } from 'react';
import { BottomSheet } from '../common/BottomSheet';
import { useHospital } from '../../context/HospitalContext';
import {
  ATTACHMENT_CATEGORIES
} from '../../utils/attachmentPermissions';
import {
  validateClinicalFile,
  uploadAttachmentComplete
} from '../../services/attachmentsService';
import { enqueueOfflineUpload } from '../../services/offlineAttachmentQueue';
import {
  Camera,
  Image as ImageIcon,
  FileText,
  X,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  WifiOff,
  Loader2,
  Upload
} from 'lucide-react';

export const AddAttachmentSheet = ({ isOpen, onClose, patient, onQueuedOrUploaded }) => {
  const { showToast } = useHospital();

  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const pdfInputRef = useRef(null);

  // Selected items: { id, file, title, previewUrl, isPdf, progress, status: 'ready'|'uploading'|'done'|'error'|'cancelled', error, controller }
  const [items, setItems] = useState([]);
  const [category, setCategory] = useState('Lab Report');
  const [reportDate, setReportDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  const resetAndClose = () => {
    items.forEach((it) => {
      if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
      if (it.controller) it.controller.abort();
    });
    setItems([]);
    setNote('');
    setTagsInput('');
    setIsUploading(false);
    onClose();
  };

  const handleFilesAdded = (e) => {
    const selected = Array.from(e.target.files || []);
    e.target.value = '';
    if (selected.length === 0) return;

    const next = [];
    for (const file of selected) {
      const err = validateClinicalFile(file);
      if (err) {
        showToast(err, 'error');
        continue;
      }
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const baseTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      next.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        title: baseTitle || file.name,
        previewUrl: isPdf ? null : URL.createObjectURL(file),
        isPdf,
        progress: 0,
        status: 'ready',
        error: null,
        controller: null
      });
    }

    setItems((prev) => [...prev, ...next]);
  };

  const updateItem = (id, patch) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const removeItem = (id) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      if (target?.controller) target.controller.abort();
      return prev.filter((i) => i.id !== id);
    });
  };

  const parsedTags = tagsInput
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  const uploadSingleItem = async (item) => {
    const controller = new AbortController();
    updateItem(item.id, { status: 'uploading', progress: 5, error: null, controller });

    try {
      await uploadAttachmentComplete({
        patientId: patient.id,
        file: item.file,
        category,
        title: item.title || item.file.name,
        note,
        reportDate,
        tags: parsedTags,
        onProgress: (pct) => updateItem(item.id, { progress: pct }),
        signal: controller.signal
      });
      updateItem(item.id, { status: 'done', progress: 100, controller: null });
      return true;
    } catch (err) {
      const cancelled = controller.signal.aborted;
      updateItem(item.id, {
        status: cancelled ? 'cancelled' : 'error',
        error: err?.message || 'Upload failed',
        controller: null
      });
      return false;
    }
  };

  const handleStartUpload = async (e) => {
    e.preventDefault();
    if (items.length === 0) {
      showToast('Select at least one photo or PDF report first.', 'error');
      return;
    }

    // Offline queueing path
    if (!navigator.onLine) {
      try {
        setIsUploading(true);
        for (const item of items.filter((i) => i.status !== 'done')) {
          await enqueueOfflineUpload({
            patientId: patient.id,
            departmentId: patient.departmentId,
            category,
            title: item.title || item.file.name,
            note: note.trim(),
            reportDate,
            tags: parsedTags,
            fileName: item.file.name,
            mimeType: item.file.type || 'application/octet-stream',
            sizeBytes: item.file.size,
            fileBlob: item.file
          });
        }
        showToast(
          `${items.length} file(s) saved to offline upload queue`,
          'info',
          'Will auto-upload automatically once internet reconnects.'
        );
        if (onQueuedOrUploaded) onQueuedOrUploaded();
        resetAndClose();
      } catch (err) {
        showToast(err?.message || 'Failed to queue files offline', 'error');
      } finally {
        setIsUploading(false);
      }
      return;
    }

    setIsUploading(true);
    const pendingItems = items.filter((it) => it.status === 'ready' || it.status === 'error' || it.status === 'cancelled');
    let successCount = 0;

    for (const item of pendingItems) {
      const ok = await uploadSingleItem(item);
      if (ok) successCount++;
    }

    setIsUploading(false);

    if (successCount > 0 && successCount === pendingItems.length) {
      showToast(`${successCount} ${category} uploaded successfully`, 'success');
      if (onQueuedOrUploaded) onQueuedOrUploaded();
      resetAndClose();
    } else if (successCount > 0) {
      showToast(`${successCount} uploaded, some failed — tap Retry on failed files`, 'info');
      if (onQueuedOrUploaded) onQueuedOrUploaded();
    }
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={resetAndClose}
      title="Add Report / Clinical Attachment"
      subtitle={`${patient?.name} (${patient?.erNo || patient?.erNumber}) • Private Encrypted S3`}
    >
      <form onSubmit={handleStartUpload} className="space-y-4">
        {!navigator.onLine && (
          <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2 font-semibold">
            <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
            <span>You are currently offline. Files will be queued locally and auto-uploaded upon reconnection.</span>
          </div>
        )}

        {/* Hidden Inputs */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFilesAdded}
          className="hidden"
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFilesAdded}
          className="hidden"
        />
        <input
          ref={pdfInputRef}
          type="file"
          accept="application/pdf"
          multiple
          onChange={handleFilesAdded}
          className="hidden"
        />

        {/* Large Mobile-First Capture Buttons */}
        <div className="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            disabled={isUploading}
            onClick={() => cameraInputRef.current?.click()}
            className="p-3 rounded-2xl border-2 border-medical-500/40 bg-medical-50/70 dark:bg-medical-950/50 text-medical-700 dark:text-medical-300 flex flex-col items-center justify-center gap-1.5 min-h-[76px] active:scale-[0.98] transition-all"
          >
            <Camera className="w-5 h-5" />
            <span className="text-[11px] font-bold text-center leading-tight">Take Photo</span>
          </button>

          <button
            type="button"
            disabled={isUploading}
            onClick={() => galleryInputRef.current?.click()}
            className="p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-200 flex flex-col items-center justify-center gap-1.5 min-h-[76px] active:scale-[0.98] transition-all"
          >
            <ImageIcon className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <span className="text-[11px] font-bold text-center leading-tight">Gallery</span>
          </button>

          <button
            type="button"
            disabled={isUploading}
            onClick={() => pdfInputRef.current?.click()}
            className="p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-200 flex flex-col items-center justify-center gap-1.5 min-h-[76px] active:scale-[0.98] transition-all"
          >
            <FileText className="w-5 h-5 text-red-600 dark:text-red-400" />
            <span className="text-[11px] font-bold text-center leading-tight">Choose PDF</span>
          </button>
        </div>

        {/* Selected File Previews & Per-file Title Editing */}
        {items.length > 0 && (
          <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
            {items.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-start gap-3"
              >
                <div className="w-14 h-14 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 overflow-hidden shrink-0 flex items-center justify-center">
                  {item.isPdf ? (
                    <FileText className="w-7 h-7 text-red-500" />
                  ) : (
                    <img src={item.previewUrl} alt="Preview" className="w-full h-full object-cover" />
                  )}
                </div>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <input
                    type="text"
                    disabled={item.status === 'uploading' || item.status === 'done'}
                    value={item.title}
                    onChange={(e) => updateItem(item.id, { title: e.target.value })}
                    placeholder="Report Title"
                    className="w-full px-2.5 py-1.5 text-xs font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[34px]"
                  />

                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span>
                      {item.isPdf ? 'PDF' : 'Image (Auto-compressed)'} • {Math.round(item.file.size / 1024)} KB
                    </span>
                    {item.status === 'done' && (
                      <span className="text-emerald-600 font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Uploaded
                      </span>
                    )}
                    {(item.status === 'error' || item.status === 'cancelled') && (
                      <button
                        type="button"
                        onClick={() => uploadSingleItem(item)}
                        className="text-medical-600 font-bold flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" /> Retry
                      </button>
                    )}
                  </div>

                  {item.status === 'uploading' && (
                    <div className="space-y-1">
                      <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-medical-600 transition-all duration-150"
                          style={{ width: `${item.progress}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-bold text-medical-600">
                        <span>{item.progress < 25 ? 'Compressing...' : `Uploading ${item.progress}%`}</span>
                        <button
                          type="button"
                          onClick={() => item.controller?.abort()}
                          className="text-red-500"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {item.error && (
                    <p className="text-[10px] text-red-600 font-semibold flex items-center gap-1">
                      <AlertCircle className="w-3 h-3 shrink-0" />
                      {item.error}
                    </p>
                  )}
                </div>

                {item.status !== 'uploading' && item.status !== 'done' && (
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    className="p-1.5 text-slate-400 hover:text-red-500 min-h-[36px] min-w-[36px] flex items-center justify-center"
                    aria-label="Remove file"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Shared Metadata Form */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Report Category *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
            >
              {ATTACHMENT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Report / Test Date *
            </label>
            <input
              type="date"
              required
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
            Clinical Note / Impression (Optional)
          </label>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Stat bedside CXR showing right lower zone consolidation"
            className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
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
            placeholder="e.g. stat, chest, admission, pre-op"
            className="w-full px-3.5 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
          />
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
          <button
            type="button"
            onClick={resetAndClose}
            className="px-4 py-2.5 text-xs font-bold rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isUploading || items.length === 0}
            className="flex items-center gap-1.5 px-6 py-2.5 text-xs font-bold rounded-xl bg-medical-600 hover:bg-medical-700 text-white shadow-md min-h-[44px] disabled:opacity-50"
          >
            {isUploading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Uploading...</span>
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                <span>
                  {!navigator.onLine
                    ? `Queue Offline (${items.length})`
                    : `Upload ${items.length > 0 ? `(${items.length})` : ''}`}
                </span>
              </>
            )}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
};
