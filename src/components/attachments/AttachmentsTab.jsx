import React, { useState, useMemo } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useHospital } from '../../context/HospitalContext';
import { useAttachments } from '../../hooks/useAttachments';
import {
  ATTACHMENT_CATEGORIES,
  getAttachmentPermissions
} from '../../utils/attachmentPermissions';
import {
  getPresignedAttachmentUrl,
  restoreAttachment
} from '../../services/attachmentsService';
import { AttachmentCard } from './AttachmentCard';
import { AddAttachmentSheet } from './AddAttachmentSheet';
import { AttachmentViewer } from './AttachmentViewer';
import { EditAttachmentSheet } from './EditAttachmentSheet';
import { DeleteAttachmentDialog } from './DeleteAttachmentDialog';
import { ConfirmationDialog } from '../common/ConfirmationDialog';
import {
  Plus,
  Search,
  LayoutGrid,
  List,
  FolderOpen,
  Clock,
  RotateCcw,
  X,
  Lock,
  ShieldCheck
} from 'lucide-react';

export const AttachmentsTab = ({ patient }) => {
  const { currentUser } = useAuth();
  const { showToast } = useHospital();

  const basePerms = getAttachmentPermissions(currentUser, patient);
  const {
    attachments,
    queuedUploads,
    loading,
    error,
    refreshQueue,
    processOfflineQueue,
    cancelQueuedItem
  } = useAttachments(patient?.id, basePerms.canViewDeleted);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [sortBy, setSortBy] = useState('uploaded_desc'); // uploaded_desc | report_desc
  const [viewMode, setViewMode] = useState('grid');
  const [showDeletedOnly, setShowDeletedOnly] = useState(false);

  // Modals & Drawers
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [viewerState, setViewerState] = useState({ isOpen: false, item: null, openInfo: false });
  const [editState, setEditState] = useState({ isOpen: false, item: null, mode: 'edit' });
  const [deleteState, setDeleteState] = useState({ isOpen: false, item: null, mode: 'soft' });
  const [downloadConfirm, setDownloadConfirm] = useState({ isOpen: false, item: null, version: null });

  const filtered = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    const list = attachments.filter((item) => {
      if (showDeletedOnly) {
        if (item.status !== 'deleted') return false;
      } else {
        if (item.status !== 'active') return false;
      }

      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;

      if (q) {
        const matchTitle = (item.title || '').toLowerCase().includes(q);
        const matchNote = (item.note || '').toLowerCase().includes(q);
        const matchTags = (item.tags || []).some((tg) => tg.toLowerCase().includes(q));
        if (!matchTitle && !matchNote && !matchTags) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'report_desc') {
        return String(b.reportDate || '').localeCompare(String(a.reportDate || ''));
      }
      const aTime = a.uploadedAt?.toDate ? a.uploadedAt.toDate().getTime() : 0;
      const bTime = b.uploadedAt?.toDate ? b.uploadedAt.toDate().getTime() : 0;
      return bTime - aTime;
    });
  }, [attachments, showDeletedOnly, selectedCategory, searchTerm, sortBy]);

  const deletedCount = attachments.filter((a) => a.status === 'deleted').length;

  const handleRestore = async (att) => {
    try {
      await restoreAttachment({ patientId: att.patientId, attachmentId: att.attachmentId });
      showToast(`Restored "${att.title}"`, 'success');
    } catch (err) {
      showToast(err?.message || 'Unable to restore', 'error');
    }
  };

  const handleConfirmedDownload = async () => {
    const { item, version } = downloadConfirm;
    if (!item) return;
    try {
      const url = await getPresignedAttachmentUrl({
        patientId: item.patientId,
        attachmentId: item.attachmentId,
        version: version || undefined,
        download: true
      });
      const a = document.createElement('a');
      a.href = url;
      a.download = item.fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast(`Downloading ${item.fileName}`, 'success');
    } catch (err) {
      showToast(err?.message || 'Download failed', 'error');
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Toolbar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-medical-600" />
            Clinical Reports &amp; Attachments ({attachments.filter((a) => a.status === 'active').length}/30)
          </h3>
          {basePerms.isLockedByClosedCase && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-1 mt-0.5">
              <Lock className="w-3 h-3" /> Case is closed — view only for staff.
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {basePerms.canViewDeleted && (
            <button
              type="button"
              onClick={() => setShowDeletedOnly((s) => !s)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border min-h-[38px] ${
                showDeletedOnly
                  ? 'bg-red-600 text-white border-red-600'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              Deleted ({deletedCount})
            </button>
          )}

          {basePerms.canAdd && (
            <button
              type="button"
              onClick={() => setIsAddOpen(true)}
              className="flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-bold bg-medical-600 hover:bg-medical-700 text-white shadow-sm min-h-[40px]"
            >
              <Plus className="w-4 h-4" />
              <span>Add Report</span>
            </button>
          )}
        </div>
      </div>

      {/* Offline Queue Banner */}
      {queuedUploads.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-amber-600" />
              Waiting to Upload ({queuedUploads.length} queued offline)
            </span>
            <button
              type="button"
              onClick={processOfflineQueue}
              className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold text-[11px] flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" /> Sync Now
            </button>
          </div>
          {queuedUploads.map((q) => (
            <div key={q.queueId} className="flex items-center justify-between bg-white/70 dark:bg-slate-900/60 p-2 rounded-xl">
              <span className="truncate font-semibold">
                {q.title} ({q.category}) — <span className="uppercase font-mono text-[10px]">{q.status}</span>
              </span>
              <button
                type="button"
                onClick={() => cancelQueuedItem(q.queueId)}
                className="text-red-500 p-1"
                aria-label="Cancel queued upload"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Search, Sort & Grid/List Switcher */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by title, note, or tag..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-h-[40px]"
          />
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="px-2.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-h-[40px]"
        >
          <option value="uploaded_desc">Uploaded (Newest)</option>
          <option value="report_desc">Report Date (Newest)</option>
        </select>

        <div className="flex bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`p-2 rounded-lg ${viewMode === 'grid' ? 'bg-white dark:bg-slate-900 shadow-xs' : 'text-slate-500'}`}
            aria-label="Grid view"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`p-2 rounded-lg ${viewMode === 'list' ? 'bg-white dark:bg-slate-900 shadow-xs' : 'text-slate-500'}`}
            aria-label="List view"
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Category Chips */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {['All', ...ATTACHMENT_CATEGORIES].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold min-h-[34px] ${
              selectedCategory === cat
                ? 'bg-medical-600 text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs font-semibold">
          {error}
        </div>
      )}

      {/* Gallery / List Content */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 animate-pulse">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-44 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-10 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-2">
          <FolderOpen className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
            {showDeletedOnly ? 'No deleted reports found' : 'No reports or attachments yet'}
          </p>
          <p className="text-xs text-slate-500">
            {basePerms.canAdd
              ? 'Tap "Add Report" to capture an ECG, X-Ray, Lab Report, or PDF directly to encrypted S3.'
              : 'Reports uploaded for this patient will appear here.'}
          </p>
        </div>
      ) : (
        <div
          className={
            viewMode === 'grid'
              ? 'grid grid-cols-2 sm:grid-cols-3 gap-3'
              : 'space-y-2.5'
          }
        >
          {filtered.map((att) => {
            const itemPerms = getAttachmentPermissions(currentUser, patient, att);
            return (
              <AttachmentCard
                key={att.attachmentId}
                attachment={att}
                permissions={itemPerms}
                viewMode={viewMode}
                onView={(item, openInfo) => setViewerState({ isOpen: true, item, openInfo })}
                onEdit={(item) => setEditState({ isOpen: true, item, mode: 'edit' })}
                onReplace={(item) => setEditState({ isOpen: true, item, mode: 'replace' })}
                onDownload={(item) => setDownloadConfirm({ isOpen: true, item, version: null })}
                onDelete={(item) => setDeleteState({ isOpen: true, item, mode: 'soft' })}
                onRestore={handleRestore}
                onPermanentDelete={(item) => setDeleteState({ isOpen: true, item, mode: 'permanent' })}
              />
            );
          })}
        </div>
      )}

      {/* Sheets & Dialogs */}
      <AddAttachmentSheet
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        patient={patient}
        onQueuedOrUploaded={refreshQueue}
      />

      <AttachmentViewer
        isOpen={viewerState.isOpen}
        onClose={() => setViewerState({ isOpen: false, item: null, openInfo: false })}
        patient={patient}
        attachments={filtered}
        initialAttachment={viewerState.item}
        openInfoInitially={viewerState.openInfo}
        onRequestDownload={(item, version) => setDownloadConfirm({ isOpen: true, item, version })}
      />

      <EditAttachmentSheet
        isOpen={editState.isOpen}
        onClose={() => setEditState({ isOpen: false, item: null, mode: 'edit' })}
        attachment={editState.item}
        initialMode={editState.mode}
      />

      <DeleteAttachmentDialog
        isOpen={deleteState.isOpen}
        onClose={() => setDeleteState({ isOpen: false, item: null, mode: 'soft' })}
        attachment={deleteState.item}
        mode={deleteState.mode}
      />

      {/* Privacy Notice Before Downloading Patient Record */}
      <ConfirmationDialog
        isOpen={downloadConfirm.isOpen}
        onClose={() => setDownloadConfirm({ isOpen: false, item: null, version: null })}
        onConfirm={handleConfirmedDownload}
        title="Confidential Patient Data Notice"
        message={`This file (${downloadConfirm.item?.title || 'report'}) contains confidential patient medical data for ${patient.name} (${patient.erNo}). All downloads are audit-logged. Proceed to download?`}
        confirmText="Acknowledge & Download"
        isDanger={false}
      />
    </div>
  );
};
