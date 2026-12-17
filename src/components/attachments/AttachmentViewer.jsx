import React, { useState, useEffect, useRef } from 'react';
import { getPresignedAttachmentUrl } from '../../services/attachmentsService';
import { useHospital } from '../../context/HospitalContext';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Download,
  Share2,
  Info,
  ChevronLeft,
  ChevronRight,
  History,
  Loader2,
  ShieldAlert
} from 'lucide-react';

export const AttachmentViewer = ({
  isOpen,
  onClose,
  patient,
  attachments,
  initialAttachment,
  openInfoInitially = false,
  onRequestDownload
}) => {
  const { showToast } = useHospital();

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedVersion, setSelectedVersion] = useState(null);
  const [viewUrl, setViewUrl] = useState(null);
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [showInfo, setShowInfo] = useState(openInfoInitially);

  // Touch gestures (swipe & pinch-to-zoom)
  const touchStartX = useRef(null);
  const pinchStartDist = useRef(null);
  const pinchStartZoom = useRef(1);

  useEffect(() => {
    if (isOpen && initialAttachment && attachments.length > 0) {
      const idx = attachments.findIndex((a) => a.attachmentId === initialAttachment.attachmentId);
      setCurrentIndex(idx >= 0 ? idx : 0);
      setSelectedVersion(null);
      setZoom(1);
      setRotation(0);
      setShowInfo(openInfoInitially);
    }
  }, [isOpen, initialAttachment, attachments, openInfoInitially]);

  const currentAttachment = attachments[currentIndex];

  useEffect(() => {
    if (!isOpen || !currentAttachment) return;
    let cancelled = false;

    const loadUrl = async () => {
      try {
        setLoadingUrl(true);
        const url = await getPresignedAttachmentUrl({
          patientId: currentAttachment.patientId,
          attachmentId: currentAttachment.attachmentId,
          version: selectedVersion || undefined
        });
        if (!cancelled) setViewUrl(url);
      } catch (err) {
        if (!cancelled) showToast(err?.message || 'Unable to load attachment', 'error');
      } finally {
        if (!cancelled) setLoadingUrl(false);
      }
    };

    loadUrl();
    return () => {
      cancelled = true;
    };
  }, [isOpen, currentAttachment?.attachmentId, selectedVersion]);

  if (!isOpen || !currentAttachment) return null;

  const isPdf = currentAttachment.mimeType === 'application/pdf';
  const activeVersionNum = selectedVersion || currentAttachment.version;

  const goPrev = () => {
    setSelectedVersion(null);
    setZoom(1);
    setRotation(0);
    setCurrentIndex((i) => (i > 0 ? i - 1 : attachments.length - 1));
  };

  const goNext = () => {
    setSelectedVersion(null);
    setZoom(1);
    setRotation(0);
    setCurrentIndex((i) => (i < attachments.length - 1 ? i + 1 : 0));
  };

  const handleTouchStart = (e) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDist.current = Math.hypot(dx, dy);
      pinchStartZoom.current = zoom;
    } else if (e.touches.length === 1 && zoom === 1) {
      touchStartX.current = e.touches[0].clientX;
    }
  };

  const handleTouchMove = (e) => {
    if (e.touches.length === 2 && pinchStartDist.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const nextZoom = Math.min(4, Math.max(1, pinchStartZoom.current * (dist / pinchStartDist.current)));
      setZoom(Number(nextZoom.toFixed(2)));
    }
  };

  const handleTouchEnd = (e) => {
    pinchStartDist.current = null;
    if (touchStartX.current !== null && e.changedTouches.length === 1 && zoom === 1 && attachments.length > 1) {
      const delta = e.changedTouches[0].clientX - touchStartX.current;
      if (delta > 65) goPrev();
      else if (delta < -65) goNext();
    }
    touchStartX.current = null;
  };

  const handleShare = async () => {
    if (!navigator.share) {
      showToast('Native Share is not supported on this browser — use Download Copy instead.', 'info');
      return;
    }
    try {
      await navigator.share({
        title: `${currentAttachment.category}: ${currentAttachment.title}`,
        text: `Confidential Patient Report — ${patient.name} (${patient.erNo}). Open securely inside IndexER HMS.`
      });
    } catch {
      // cancelled share
    }
  };

  const allVersions = [
    {
      version: currentAttachment.version,
      fileName: currentAttachment.fileName,
      replacedAt: currentAttachment.updatedAt?.toDate
        ? currentAttachment.updatedAt.toDate().toLocaleString()
        : 'Current Version',
      replacedBy: currentAttachment.updatedBy || currentAttachment.uploadedBy,
      isCurrent: true
    },
    ...[...(currentAttachment.versionHistory || [])].reverse().map((v) => ({
      ...v,
      isCurrent: false
    }))
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col">
      {/* Sticky Top Patient Identification Banner (Never confuse patients!) */}
      <div className="px-3 sm:px-5 py-2.5 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-black text-sm sm:text-base text-white truncate">{patient.name}</span>
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-red-600 text-white">
              {patient.erNo || patient.erNumber}
            </span>
            <span className="text-[11px] font-semibold text-medical-300">
              • {currentAttachment.category} (v{activeVersionNum})
            </span>
          </div>
          <p className="text-[11px] text-slate-400 truncate">
            {currentAttachment.title} • Report Date: {currentAttachment.reportDate}
          </p>
        </div>

        <button
          onClick={onClose}
          className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
          aria-label="Close viewer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Content Stage */}
      <div className="flex-1 flex overflow-hidden relative">
        <div
          className="flex-1 flex items-center justify-center overflow-auto relative select-none touch-pan-y"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          {loadingUrl ? (
            <div className="flex flex-col items-center gap-2 text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-medical-400" />
              <span className="text-xs font-semibold">Fetching encrypted temporary view URL...</span>
            </div>
          ) : !viewUrl ? (
            <div className="text-xs text-red-400 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4" />
              <span>Failed to load preview URL.</span>
            </div>
          ) : isPdf ? (
            <iframe
              src={viewUrl}
              title={currentAttachment.title}
              className="w-full h-full bg-white"
            />
          ) : (
            <img
              src={viewUrl}
              alt={currentAttachment.title}
              style={{
                transform: `scale(${zoom}) rotate(${rotation}deg)`,
                transition: 'transform 0.15s ease-out'
              }}
              className="max-h-full max-w-full object-contain"
            />
          )}

          {attachments.length > 1 && (
            <>
              <button
                onClick={goPrev}
                className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 p-3 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-slate-700"
                aria-label="Previous report"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                onClick={goNext}
                className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 p-3 rounded-full bg-slate-900/80 hover:bg-slate-800 border border-slate-700"
                aria-label="Next report"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>

        {/* Collapsible Info & Version History Drawer */}
        {showInfo && (
          <div className="w-80 bg-slate-900 border-l border-slate-800 p-4 overflow-y-auto space-y-4 text-xs shrink-0">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <span className="font-bold uppercase tracking-wider text-slate-300">Report Metadata</span>
              <button onClick={() => setShowInfo(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div>
                <span className="text-slate-400 block">Title:</span>
                <span className="font-bold text-white">{currentAttachment.title}</span>
              </div>
              <div>
                <span className="text-slate-400 block">Category &amp; Date:</span>
                <span className="font-semibold">
                  {currentAttachment.category} • {currentAttachment.reportDate}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Uploaded By:</span>
                <span className="font-semibold">{currentAttachment.uploadedBy?.name}</span>
              </div>
              {currentAttachment.note && (
                <div>
                  <span className="text-slate-400 block">Clinical Note:</span>
                  <p className="text-slate-200 mt-0.5">{currentAttachment.note}</p>
                </div>
              )}
              {currentAttachment.tags?.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {currentAttachment.tags.map((tg) => (
                    <span key={tg} className="px-2 py-0.5 rounded-full bg-slate-800 text-medical-300 text-[10px]">
                      #{tg}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Version History */}
            <div className="pt-3 border-t border-slate-800 space-y-2">
              <span className="font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-medical-400" />
                Version History ({allVersions.length})
              </span>
              <div className="space-y-1.5">
                {allVersions.map((ver) => {
                  const isActive = activeVersionNum === ver.version;
                  return (
                    <button
                      key={ver.version}
                      onClick={() => setSelectedVersion(ver.isCurrent ? null : ver.version)}
                      className={`w-full p-2.5 rounded-xl border text-left transition-colors ${
                        isActive
                          ? 'bg-medical-950 border-medical-500 text-white'
                          : 'bg-slate-800/60 border-slate-700 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold">v{ver.version}</span>
                        <span className="text-[10px] text-slate-400">
                          {ver.isCurrent ? 'Current' : 'Archived'}
                        </span>
                      </div>
                      <p className="text-[11px] truncate mt-0.5">{ver.fileName}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        {ver.replacedBy?.name} • {String(ver.replacedAt || '').slice(0, 16)}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Controls Toolbar */}
      <div className="px-3 sm:px-5 py-2.5 bg-slate-900/95 border-t border-slate-800 flex items-center justify-between gap-2 flex-wrap shrink-0">
        <div className="flex items-center gap-1.5">
          {!isPdf && (
            <>
              <button
                onClick={() => setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 min-h-[44px] min-w-[44px] flex items-center justify-center"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="text-xs font-mono font-bold px-1.5">{Math.round(zoom * 100)}%</span>
              <button
                onClick={() => setZoom((z) => Math.min(4, Number((z + 0.5).toFixed(1))))}
                className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 min-h-[44px] min-w-[44px] flex items-center justify-center"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 min-h-[44px] min-w-[44px] flex items-center justify-center"
                aria-label="Rotate"
              >
                <RotateCw className="w-4 h-4" />
              </button>
            </>
          )}
          <span className="text-[11px] text-slate-400 font-mono ml-2">
            {currentIndex + 1} / {attachments.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowInfo((s) => !s)}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 min-h-[44px] ${
              showInfo ? 'bg-medical-600 text-white' : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
            }`}
          >
            <Info className="w-4 h-4" />
            <span className="hidden xs:inline">Info &amp; History</span>
          </button>

          <button
            onClick={handleShare}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 min-h-[44px]"
          >
            <Share2 className="w-4 h-4" />
            <span className="hidden sm:inline">Share</span>
          </button>

          <button
            onClick={() => onRequestDownload(currentAttachment, activeVersionNum)}
            className="px-3.5 py-2 rounded-xl bg-medical-600 hover:bg-medical-700 text-white text-xs font-bold flex items-center gap-1.5 min-h-[44px]"
          >
            <Download className="w-4 h-4" />
            <span>Download</span>
          </button>
        </div>
      </div>
    </div>
  );
};
