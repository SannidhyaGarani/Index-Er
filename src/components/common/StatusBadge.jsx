import React from 'react';

export const STATUS_CONFIG = {
  'Critical': {
    bg: 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-300 dark:border-red-800',
    dot: 'bg-red-500 animate-pulse'
  },
  'Deteriorating': {
    bg: 'bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 border-orange-300 dark:border-orange-800',
    dot: 'bg-orange-500'
  },
  'Under Observation': {
    bg: 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800',
    dot: 'bg-amber-500'
  },
  'Improving': {
    bg: 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-800',
    dot: 'bg-blue-500'
  },
  'Stable': {
    bg: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
    dot: 'bg-emerald-500'
  },
  'Shifted to OT': {
    bg: 'bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-800',
    dot: 'bg-purple-500'
  },
  'Awaiting Bed': {
    bg: 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800',
    dot: 'bg-indigo-500'
  },
  'Discharged': {
    bg: 'bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border-teal-300 dark:border-teal-800',
    dot: 'bg-teal-500'
  },
  'Admitted': {
    bg: 'bg-cyan-100 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 border-cyan-300 dark:border-cyan-800',
    dot: 'bg-cyan-500'
  },
  'Referred': {
    bg: 'bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-300 dark:border-sky-800',
    dot: 'bg-sky-500'
  },
  'LAMA / DAMA': {
    bg: 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800',
    dot: 'bg-rose-500'
  },
  'Absconded': {
    bg: 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700',
    dot: 'bg-slate-500'
  },
  'Deceased': {
    bg: 'bg-zinc-200 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border-zinc-400 dark:border-zinc-700',
    dot: 'bg-zinc-700'
  }
};

export const StatusBadge = ({ status = 'Under Observation', size = 'sm' }) => {
  const config = STATUS_CONFIG[status] || STATUS_CONFIG['Under Observation'];

  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${config.bg}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${config.dot}`} />
      <span>{status}</span>
    </span>
  );
};

