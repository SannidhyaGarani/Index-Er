import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { doc, onSnapshot } from '../../firebase/firestore';
import { db } from '../../firebase/config';

/**
 * Public read-only waiting room TV queue screen.
 * PRIVACY RULE: Displays token numbers & room numbers ONLY — zero patient names or UHIDs.
 */
export const OpdTvQueuePage = () => {
  const { deptId = 'dept-med' } = useParams();
  const [queue, setQueue] = useState({ nowServing: [], waiting: [], date: '' });

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'publicOpdQueue', deptId), (snap) => {
      if (snap.exists()) setQueue(snap.data());
    });
    return () => unsub();
  }, [deptId]);

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6 sm:p-10 flex flex-col gap-8">
      <header className="flex items-center justify-between border-b border-slate-800 pb-5">
        <div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight">INDEX SUPERSPECIALITY HOSPITAL</h1>
          <p className="text-teal-400 text-sm sm:text-base font-bold mt-1 uppercase">
            OPD Token Queue • {deptId.replace('dept-', '').toUpperCase()} • {queue.date || new Date().toISOString().slice(0, 10)}
          </p>
        </div>
        <span className="px-4 py-2 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold text-sm">
          LIVE
        </span>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 flex-1">
        <section className="rounded-3xl bg-emerald-950/40 border border-emerald-700/50 p-6 space-y-4">
          <h2 className="text-xl font-black text-emerald-300 uppercase tracking-wider">Now Serving</h2>
          {(queue.nowServing || []).length === 0 ? (
            <p className="text-slate-400 text-lg">No active tokens right now.</p>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              {queue.nowServing.map((t) => (
                <div key={t.token} className="rounded-2xl bg-emerald-600/25 border border-emerald-500 p-5 text-center">
                  <p className="text-4xl font-black font-mono text-white">{t.token}</p>
                  <p className="text-xs font-bold text-emerald-200 mt-1 uppercase">{t.room}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-3xl bg-slate-900 border border-slate-800 p-6 space-y-4">
          <h2 className="text-xl font-black text-amber-300 uppercase tracking-wider">Waiting Tokens</h2>
          {(queue.waiting || []).length === 0 ? (
            <p className="text-slate-400 text-lg">Queue is clear.</p>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              {queue.waiting.map((t) => (
                <div key={t.token} className="rounded-2xl bg-slate-800 border border-slate-700 p-4 text-center">
                  <p className="text-2xl font-black font-mono text-amber-300">{t.token}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{t.room}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
      <footer className="text-xs text-slate-500 text-center">
        Privacy-safe display: token numbers only (no patient names).
      </footer>
    </div>
  );
};
