import React from 'react';
import { useNavigate } from 'react-router-dom';
import { TriageBadge, TRIAGE_CONFIG } from '../common/TriageBadge';
import { StatusBadge } from '../common/StatusBadge';
import { Clock, ShieldAlert, Bed, User, ChevronRight, AlertTriangle } from 'lucide-react';

export const PatientCard = ({ patient, isPinned = false, onUpdateTriage }) => {
  const navigate = useNavigate();

  const triageColor = TRIAGE_CONFIG[patient.triageCategory]?.hex || '#16a34a';
  const isCritical = patient.triageCategory === 'Red' || patient.status === 'Critical';

  // Format arrival time difference
  const formatTimeAgo = (minutes) => {
    if (minutes < 60) return `${minutes}m ago`;
    const hrs = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hrs}h ${mins}m ago`;
  };

  return (
    <div
      onClick={() => navigate(`/patients/${patient.id}`)}
      className={`relative bg-white dark:bg-slate-900 rounded-2xl border transition-all duration-150 p-4 cursor-pointer active:scale-[0.99] hover:shadow-md ${
        isCritical
          ? 'border-red-300 dark:border-red-900/60 shadow-sm'
          : 'border-slate-200 dark:border-slate-800'
      } ${isPinned ? 'ring-2 ring-red-500/50' : ''}`}
      style={{
        borderLeftColor: triageColor,
        borderLeftWidth: '6px'
      }}
    >
      {/* Top row: ER Number, MLC Tag, Triage & Status */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-mono text-xs font-bold text-slate-500 dark:text-slate-400">
            {patient.erNo}
          </span>
          {patient.isMLC && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-red-600 text-white tracking-wide shadow-xs">
              <ShieldAlert className="w-3 h-3" />
              MLC
            </span>
          )}
          {patient.bed && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              <Bed className="w-3 h-3 text-slate-500" />
              {patient.bed}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (onUpdateTriage) onUpdateTriage(patient);
            }}
            className="group flex items-center hover:opacity-90 hover:scale-105 active:scale-95 transition-all cursor-pointer"
            title="Click to update triage priority category"
          >
            <TriageBadge category={patient.triageCategory} size="sm" short />
          </button>
          <StatusBadge status={patient.status} size="sm" />
        </div>
      </div>

      {/* Middle row: Patient Name, Age/Sex, Chief Complaint */}
      <div className="mt-2.5">
        <div className="flex items-baseline justify-between">
          <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-medical-600 transition-colors flex items-center gap-1.5">
            {patient.name}
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              ({patient.age}y / {patient.gender === 'Male' ? 'M' : patient.gender === 'Female' ? 'F' : 'O'})
            </span>
          </h3>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 font-medium line-clamp-1 mt-1">
          <span className="font-semibold text-slate-500 dark:text-slate-400">Chief Complaint: </span>
          {patient.chiefComplaint}
        </p>
      </div>

      {/* Bottom row: Arrival Time, Assigned Doctor & Vitals pill */}
      <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-1 font-medium">
          <Clock className="w-3.5 h-3.5 text-slate-400" />
          <span>{formatTimeAgo(patient.minutesInER)}</span>
        </div>

        <div className="flex items-center gap-1.5 font-medium truncate max-w-[170px]">
          <User className="w-3.5 h-3.5 text-medical-600 dark:text-medical-400 shrink-0" />
          <span className="truncate">{patient.assignedPg}</span>
        </div>

        {patient.vitals && (
          <div className="hidden xs:flex items-center gap-2 font-mono text-[11px] font-semibold">
            <span className={patient.vitals.pulse > 110 ? 'text-red-600 font-bold' : ''}>
              HR {patient.vitals.pulse}
            </span>
            <span>•</span>
            <span className={patient.vitals.spo2 < 92 ? 'text-red-600 font-bold' : ''}>
              SpO2 {patient.vitals.spo2}%
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

