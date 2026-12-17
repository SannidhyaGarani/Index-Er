import React from 'react';

export const StatCard = ({
  title,
  value,
  subtext,
  icon: Icon,
  variant = 'default',
  highlight = false,
  badge = null,
  onClick
}) => {
  const variantStyles = {
    default: 'bg-white/90 dark:bg-slate-900/90 border-slate-200/80 dark:border-slate-800/80 text-slate-900 dark:text-white',
    critical: 'bg-red-50/90 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-950 dark:text-red-100',
    teal: 'bg-medical-50/90 dark:bg-medical-950/40 border-medical-200 dark:border-medical-900/60 text-medical-950 dark:text-medical-100',
    blue: 'bg-blue-50/90 dark:bg-blue-950/40 border-blue-200 dark:border-blue-900/60 text-blue-950 dark:text-blue-100',
    green: 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-950 dark:text-emerald-100'
  };

  const iconColors = {
    default: 'text-medical-600 dark:text-medical-400 bg-medical-50 dark:bg-medical-950/60',
    critical: 'text-red-600 dark:text-red-400 bg-red-100 dark:bg-red-900/50',
    teal: 'text-medical-600 dark:text-medical-400 bg-medical-100 dark:bg-medical-900/50',
    blue: 'text-blue-600 dark:text-blue-400 bg-blue-100 dark:bg-blue-900/50',
    green: 'text-emerald-600 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-900/50'
  };

  return (
    <div
      onClick={onClick}
      className={`relative p-2.5 sm:p-3.5 rounded-2xl border backdrop-blur-sm transition-all duration-150 ${variantStyles[variant]} ${
        onClick ? 'cursor-pointer active:scale-[0.98] hover:shadow-md' : 'shadow-xs'
      } ${highlight ? 'ring-2 ring-red-500/80 dark:ring-red-500/70 shadow-sm shadow-red-500/10 animate-pulse-subtle' : ''}`}
    >
      <div className="flex items-start justify-between gap-1.5">
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="text-[10px] sm:text-xs font-bold text-slate-500 dark:text-slate-400 tracking-wider uppercase truncate">
            {title}
          </p>
          <div className="flex items-baseline gap-1.5">
            <span className="text-xl sm:text-2xl font-black tracking-tight leading-none">
              {value}
            </span>
            {badge && (
              <span className="text-[9px] sm:text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                {badge}
              </span>
            )}
          </div>
          {subtext && (
            <p className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 font-medium truncate pt-0.5">
              {subtext}
            </p>
          )}
        </div>
        {Icon && (
          <div className={`p-1.5 sm:p-2.5 rounded-xl ${iconColors[variant]} shrink-0`}>
            <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </div>
        )}
      </div>
    </div>
  );
};
