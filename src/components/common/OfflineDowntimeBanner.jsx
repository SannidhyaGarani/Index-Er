import React, { useEffect, useState } from 'react';
import { WifiOff, RefreshCw, AlertTriangle, Printer } from 'lucide-react';
import { loadOfflineQueue } from '../../services/offlineDowntimeQueue';

export const OfflineDowntimeBanner = ({ onSync }) => {
  const [online, setOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [queue, setQueue] = useState(() => loadOfflineQueue());

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    const timer = setInterval(() => setQueue(loadOfflineQueue()), 5000);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
      clearInterval(timer);
    };
  }, []);

  const pending = queue.filter((q) => q.status === 'queued').length;
  const failed = queue.filter((q) => q.status === 'failed').length;

  if (online && pending === 0 && failed === 0) return null;

  return (
    <div
      role="alert"
      className={`px-4 py-2 text-xs font-bold flex flex-wrap items-center justify-between gap-2 ${
        failed > 0
          ? 'bg-red-600 text-white'
          : !online
          ? 'bg-amber-500 text-slate-950'
          : 'bg-blue-600 text-white'
      }`}
    >
      <div className="flex items-center gap-2">
        {failed > 0 ? <AlertTriangle className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
        <span>
          {!online && 'OFFLINE DOWNTIME MODE — Showing cached read-only ward view. '}
          {pending > 0 && `${pending} entry/entries queued for sync. `}
          {failed > 0 && `${failed} sync failure(s) require retry — nothing was hidden!`}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => window.print()}
          className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 flex items-center gap-1"
        >
          <Printer className="w-3.5 h-3.5" /> Print Roster
        </button>
        {online && onSync && (
          <button
            type="button"
            onClick={onSync}
            className="px-2.5 py-1 rounded-lg bg-white text-slate-900 flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Sync Now
          </button>
        )}
      </div>
    </div>
  );
};
