import React from 'react';
import { useNavigate } from 'react-router-dom';
import { HeartPulse, Bed, ChevronRight, Activity } from 'lucide-react';

export const CriticalPatientsStrip = ({ patients }) => {
  const navigate = useNavigate();

  const criticalList = patients.filter(
    (p) => p.triageCategory === 'Red' || p.status === 'Critical'
  );

  if (criticalList.length === 0) return null;

  return (
    <div className="space-y-1.5 sm:space-y-2">
      <div className="flex items-center justify-between px-0.5">
        <div className="flex items-center gap-1.5">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-600" />
          </span>
          <h2 className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-red-600 dark:text-red-400 flex items-center gap-1.5">
            <span>Critical Watchlist</span>
            <span className="px-1.5 py-0.2 rounded-full bg-red-100 dark:bg-red-950/80 text-red-700 dark:text-red-300 font-mono text-[10px]">
              {criticalList.length} P1
            </span>
          </h2>
        </div>
        <span className="text-[10px] text-slate-400 font-medium">
          Swipe cards →
        </span>
      </div>

      {/* Touch-Friendly Compact Snap Horizontal Scroll Strip */}
      <div className="flex gap-2 sm:gap-3 overflow-x-auto no-scrollbar pb-1 -mx-2 px-2 sm:mx-0 sm:px-0 snap-x snap-mandatory">
        {criticalList.map((patient) => {
          const hrAbnormal = patient.vitals?.pulse > 110 || patient.vitals?.pulse < 55;
          const spo2Abnormal = patient.vitals?.spo2 && patient.vitals?.spo2 < 92;

          return (
            <div
              key={patient.id}
              onClick={() => navigate(`/patients/${patient.id}`)}
              className="snap-start shrink-0 w-[235px] sm:w-[280px] p-2.5 sm:p-3 rounded-2xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/60 shadow-xs hover:shadow-md cursor-pointer transition-all duration-150 active:scale-[0.98] flex flex-col justify-between"
            >
              <div>
                {/* Header: ER No, Bed, and Heart indicator */}
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5">
                    {patient.bed && (
                      <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-red-600 text-white font-mono shadow-xs">
                        {patient.bed}
                      </span>
                    )}
                    <span className="text-[10px] font-mono font-bold text-slate-400">
                      {patient.erNo}
                    </span>
                  </div>

                  <div className="w-5 h-5 rounded-full bg-red-50 dark:bg-red-950/80 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                    <HeartPulse className="w-3 h-3 animate-pulse" />
                  </div>
                </div>

                {/* Patient Name & Age/Gender */}
                <div className="mt-1.5">
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate leading-tight">
                    {patient.name}
                    <span className="text-[10px] font-normal text-slate-400 ml-1">
                      {patient.age}y/{patient.gender[0]}
                    </span>
                  </h4>
                  <p className="text-[10px] sm:text-xs text-slate-600 dark:text-slate-300 font-medium line-clamp-1 mt-0.5">
                    {patient.chiefComplaint}
                  </p>
                </div>
              </div>

              {/* Compact Vitals Telemetry Bar */}
              <div className="mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[10px] font-mono font-bold">
                <span className="text-slate-600 dark:text-slate-300">
                  {patient.vitals?.bp || '-'}
                </span>
                <span className={hrAbnormal ? 'text-red-600 dark:text-red-400 font-black' : 'text-slate-600 dark:text-slate-300'}>
                  HR {patient.vitals?.pulse || '-'}
                </span>
                <span className={spo2Abnormal ? 'text-red-600 dark:text-red-400 font-black' : 'text-emerald-600 dark:text-emerald-400'}>
                  SpO2 {patient.vitals?.spo2 ? `${patient.vitals.spo2}%` : '-'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
