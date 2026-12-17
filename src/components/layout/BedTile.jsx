import React from 'react';
import { Bed, User, Activity, AlertCircle } from 'lucide-react';
import { TRIAGE_CONFIG } from '../common/TriageBadge';

export const BedTile = ({ bed, onSelectPatient, onAssignBed }) => {
  const isOccupied = bed.status === 'Occupied';
  const isCleaning = bed.status === 'Cleaning';
  const isAvailable = bed.status === 'Available';

  const triageColor = bed.triage ? (TRIAGE_CONFIG[bed.triage]?.hex || '#1b8ea8') : null;

  return (
    <div
      onClick={() => {
        if (isOccupied && bed.patientId) {
          onSelectPatient(bed.patientId);
        } else if (isAvailable) {
          onAssignBed(bed);
        }
      }}
      className={`relative p-3.5 rounded-2xl border-2 transition-all duration-150 min-h-[96px] flex flex-col justify-between cursor-pointer active:scale-[0.98] ${
        isOccupied
          ? 'bg-white dark:bg-slate-900 shadow-sm hover:shadow-md'
          : isCleaning
          ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800/60'
          : 'bg-slate-50/60 dark:bg-slate-800/30 border-dashed border-slate-300 dark:border-slate-700 hover:border-medical-500'
      }`}
      style={{
        borderLeftColor: triageColor || undefined,
        borderLeftWidth: triageColor ? '6px' : undefined
      }}
    >
      {/* Top: Bed Code & Status Pill */}
      <div className="flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <Bed className={`w-4 h-4 ${isOccupied ? 'text-medical-600 dark:text-medical-400' : 'text-slate-400'}`} />
          <span className="font-bold text-xs text-slate-900 dark:text-white">
            {bed.code}
          </span>
        </div>
        <span
          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
            isOccupied
              ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
              : isCleaning
              ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
              : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {bed.status}
        </span>
      </div>

      {/* Middle/Bottom: Patient Name or Availability info */}
      <div className="mt-2">
        {isOccupied ? (
          <div>
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
              {bed.patientName || 'Occupied Patient'}
            </p>
            <div className="flex items-center gap-1 mt-0.5">
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: triageColor || '#16a34a' }}
              />
              <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                {bed.triage} Category
              </span>
            </div>
          </div>
        ) : isCleaning ? (
          <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">
            Sterilization in progress
          </p>
        ) : (
          <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
            Tap to assign patient
          </p>
        )}
      </div>
    </div>
  );
};

