import React from 'react';

export const TRIAGE_CONFIG = {
  Red: {
    label: 'Red (P1 - Critical)',
    short: 'P1 - Critical',
    bg: 'bg-red-500/10 dark:bg-red-500/20',
    text: 'text-red-700 dark:text-red-400',
    border: 'border-red-500',
    dot: 'bg-red-500 animate-pulse',
    hex: '#dc2626'
  },
  Orange: {
    label: 'Orange (P2 - Very Urgent)',
    short: 'P2 - Very Urgent',
    bg: 'bg-orange-500/10 dark:bg-orange-500/20',
    text: 'text-orange-700 dark:text-orange-400',
    border: 'border-orange-500',
    dot: 'bg-orange-500',
    hex: '#ea580c'
  },
  Yellow: {
    label: 'Yellow (P3 - Urgent)',
    short: 'P3 - Urgent',
    bg: 'bg-amber-500/10 dark:bg-amber-500/20',
    text: 'text-amber-800 dark:text-amber-400',
    border: 'border-amber-500',
    dot: 'bg-amber-500',
    hex: '#ca8a04'
  },
  Green: {
    label: 'Green (P4 - Non-Urgent)',
    short: 'P4 - Non-Urgent',
    bg: 'bg-emerald-500/10 dark:bg-emerald-500/20',
    text: 'text-emerald-700 dark:text-emerald-400',
    border: 'border-emerald-500',
    dot: 'bg-emerald-500',
    hex: '#16a34a'
  },
  Black: {
    label: 'Black (Deceased / Expectant)',
    short: 'Deceased',
    bg: 'bg-slate-700/10 dark:bg-slate-700/30',
    text: 'text-slate-700 dark:text-slate-300',
    border: 'border-slate-700',
    dot: 'bg-slate-700 dark:bg-slate-400',
    hex: '#334155'
  }
};

export const TriageBadge = ({ category = 'Green', size = 'md', showDot = true, short = false }) => {
  const config = TRIAGE_CONFIG[category] || TRIAGE_CONFIG.Green;

  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5 gap-1 font-medium',
    md: 'text-xs px-2.5 py-1 gap-1.5 font-semibold',
    lg: 'text-sm px-3.5 py-1.5 gap-2 font-bold'
  };

  return (
    <span className={`inline-flex items-center rounded-full border border-current/20 ${config.bg} ${config.text} ${sizeClasses[size]}`}>
      {showDot && (
        <span className={`w-2 h-2 rounded-full ${config.dot}`} />
      )}
      <span>{short ? config.short : config.label}</span>
    </span>
  );
};

