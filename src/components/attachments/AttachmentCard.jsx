import React, { useState, useEffect, useRef } from 'react';
import { getPresignedAttachmentUrl } from '../../services/attachmentsService';
import { formatRelativeTime } from '../../hooks/useActivityFeed';
import {
  FileText,
  MoreVertical,
  Download,
  Edit3,
  RefreshCw,
  Trash2,
  RotateCcw,
  History,
  Eye,
  Lock,
  Image as ImageIcon
} from 'lucide-react';

export const AttachmentCard = ({
  attachment,
  permissions,
  viewMode = 'grid',
  onView,
  onEdit,
  onReplace,
  onDownload,
  onDelete,
  onRestore,
  onPermanentDelete
}) => {
  const [thumbUrl, setThumbUrl] = useState(null);
  const [thumbLoading, setThumbLoading] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const cardRef = useRef(null);

  const isPdf = attachment.mimeType === 'application/pdf';
  const isDeleted = attachment.status === 'deleted';

  // Lazy-load presigned thumbnail URL when card becomes visible
  useEffect(() => {
    if (isPdf || thumbUrl) return;
    let cancelled = false;

    const loadThumb = async () => {
      try {
        setThumbLoading(true);
        const url = await getPresignedAttachmentUrl({
          patientId: attachment.patientId,
          attachmentId: attachment.attachmentId,
          thumb: Boolean(attachment.thumbKey)
        });
        if (!cancelled) setThumbUrl(url);
      } catch {
        // Ignore silent thumb load failure; fallback icon stays visible
      } finally {
        if (!cancelled) setThumbLoading(false);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadThumb();
          observer.disconnect();
        }
      },
      { rootMargin: '120px' }
    );

    if (cardRef.current) observer.observe(cardRef.current);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [attachment.patientId, attachment.attachmentId, attachment.thumbKey, attachment.version, isPdf, thumbUrl]);

  // Reset thumbUrl when version changes so v2 thumbnail loads cleanly
  useEffect(() => {
    setThumbUrl(null);
  }, [attachment.version]);

  const handleThumbError = async () => {
    // Auto-refresh expired thumbnail URL cleanly
    try {
      const fresh = await getPresignedAttachmentUrl({
        patientId: attachment.patientId,
        attachmentId: attachment.attachmentId,
        thumb: Boolean(attachment.thumbKey)
      });
      setThumbUrl(fresh);
    } catch {
      setThumbUrl(null);
    }
  };

  const uploadedLabel = formatRelativeTime(attachment.uploadedAt);

  const actionMenu = (
    <div className="relative">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setMenuOpen((prev) => !prev);
        }}
        className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px] min-w-[44px] flex items-center justify-center"
        aria-label="Attachment actions"
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {menuOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 top-10 w-52 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-1.5 z-30 text-xs"
        >
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onView(attachment, false);
            }}
            className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left font-semibold min-h-[40px]"
          >
            <Eye className="w-4 h-4 text-medical-600" />
            <span>Open Viewer</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onView(attachment, true);
            }}
            className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left font-semibold min-h-[40px]"
          >
            <History className="w-4 h-4 text-slate-500" />
            <span>Version History (v{attachment.version})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              onDownload(attachment);
            }}
            className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left font-semibold min-h-[40px]"
          >
            <Download className="w-4 h-4 text-slate-600" />
            <span>Download Copy</span>
          </button>

          {permissions.canEdit && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onEdit(attachment);
              }}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left font-semibold min-h-[40px]"
            >
              <span className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-blue-600" />
                Edit Details
              </span>
              {permissions.editMinutesLeft > 0 && (
                <span className="text-[10px] text-slate-400">{permissions.editMinutesLeft}m</span>
              )}
            </button>
          )}

          {permissions.canReplace && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onReplace(attachment);
              }}
              className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left font-semibold min-h-[40px]"
            >
              <RefreshCw className="w-4 h-4 text-amber-600" />
              <span>Replace File (New Ver)</span>
            </button>
          )}

          {permissions.canSoftDelete && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onDelete(attachment);
              }}
              className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 text-left font-semibold min-h-[40px]"
            >
              <span className="flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                Delete
              </span>
              {permissions.deleteMinutesLeft > 0 && (
                <span className="text-[10px] opacity-70">{permissions.deleteMinutesLeft}m</span>
              )}
            </button>
          )}

          {permissions.canRestore && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onRestore(attachment);
              }}
              className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-600 text-left font-semibold min-h-[40px]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Restore Report</span>
            </button>
          )}

          {permissions.canPermanentDelete && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onPermanentDelete(attachment);
              }}
              className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl hover:bg-red-100 dark:hover:bg-red-950 text-red-700 dark:text-red-400 text-left font-bold min-h-[40px]"
            >
              <Trash2 className="w-4 h-4" />
              <span>Purge Permanently</span>
            </button>
          )}
        </div>
      )}
    </div>
  );

  if (viewMode === 'list') {
    return (
      <div
        ref={cardRef}
        onClick={() => onView(attachment, false)}
        className={`p-3 rounded-2xl bg-white dark:bg-slate-900 border flex items-center gap-3 cursor-pointer hover:shadow-sm transition-all ${
          isDeleted
            ? 'border-red-300 dark:border-red-900/60 opacity-75'
            : 'border-slate-200 dark:border-slate-800'
        }`}
      >
        <div className="w-14 h-14 rounded-xl bg-slate-100 dark:bg-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
          {isPdf ? (
            <FileText className="w-6 h-6 text-red-600" />
          ) : thumbUrl ? (
            <img src={thumbUrl} alt={attachment.title} onError={handleThumbError} className="w-full h-full object-cover" />
          ) : (
            <ImageIcon className={`w-6 h-6 text-slate-400 ${thumbLoading ? 'animate-pulse' : ''}`} />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-medical-50 dark:bg-medical-950/60 text-medical-700 dark:text-medical-300">
              {attachment.category}
            </span>
            {attachment.version > 1 && (
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300">
                v{attachment.version}
              </span>
            )}
            {isDeleted && (
              <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-red-600 text-white">DELETED</span>
            )}
            {permissions.isLockedByClosedCase && (
              <Lock className="w-3 h-3 text-slate-400" title="Case Closed (Read-only)" />
            )}
          </div>
          <h4 className="font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate mt-1">
            {attachment.title}
          </h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            Report: {attachment.reportDate} • {attachment.uploadedBy?.name} • {uploadedLabel}
          </p>
        </div>

        {actionMenu}
      </div>
    );
  }

  return (
    <div
      ref={cardRef}
      onClick={() => onView(attachment, false)}
      className={`rounded-2xl bg-white dark:bg-slate-900 border overflow-visible cursor-pointer hover:shadow-md transition-all flex flex-col ${
        isDeleted
          ? 'border-red-300 dark:border-red-900/60 opacity-80'
          : 'border-slate-200 dark:border-slate-800'
      }`}
    >
      {/* Thumbnail Preview Area */}
      <div className="relative h-36 bg-slate-100 dark:bg-slate-800/80 rounded-t-2xl overflow-hidden flex items-center justify-center">
        {isPdf ? (
          <div className="flex flex-col items-center gap-1.5">
            <FileText className="w-10 h-10 text-red-600 dark:text-red-400" />
            <span className="text-[10px] font-mono font-bold text-slate-500 uppercase">PDF Document</span>
          </div>
        ) : thumbUrl ? (
          <img
            src={thumbUrl}
            alt={attachment.title}
            onError={handleThumbError}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="flex flex-col items-center gap-1">
            <ImageIcon className={`w-8 h-8 text-slate-400 ${thumbLoading ? 'animate-pulse' : ''}`} />
            {thumbLoading && <span className="text-[10px] text-slate-400">Loading...</span>}
          </div>
        )}

        <div className="absolute top-2 left-2 flex items-center gap-1 flex-wrap">
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-900/80 text-white backdrop-blur-xs">
            {attachment.category}
          </span>
          {attachment.version > 1 && (
            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-amber-500 text-white">
              v{attachment.version}
            </span>
          )}
        </div>

        {isDeleted && (
          <span className="absolute bottom-2 left-2 text-[10px] font-bold px-2 py-0.5 rounded bg-red-600 text-white">
            DELETED
          </span>
        )}
      </div>

      {/* Metadata Body */}
      <div className="p-3 flex items-start justify-between gap-1">
        <div className="min-w-0 flex-1">
          <h4 className="font-bold text-xs text-slate-900 dark:text-white truncate">{attachment.title}</h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
            {attachment.reportDate}
          </p>
          <p className="text-[10px] text-slate-400 truncate mt-0.5">
            {attachment.uploadedBy?.name} • {uploadedLabel}
          </p>
        </div>

        {actionMenu}
      </div>
    </div>
  );
};
