import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useHospital } from '../context/HospitalContext';
import { useLanguage } from '../context/LanguageContext';
import { useActivePatients } from '../hooks/usePatients';
import { TriageBadge } from '../components/common/TriageBadge';
import { StatusBadge } from '../components/common/StatusBadge';
import { Send, FileDown, MessageSquare } from 'lucide-react';

export const ShiftHandoverPage = () => {
  const { showToast } = useHospital();
  const { currentUser } = useAuth();
  const { t } = useLanguage();

  const deptId = currentUser?.departmentId === 'ALL' ? 'dept-er' : currentUser?.departmentId;
  const { patients: activePatients, loading } = useActivePatients(deptId);

  const [outgoingShift] = useState('Evening Shift (14:00 - 20:00)');
  const [incomingShift] = useState('Night Shift (20:00 - 08:00)');
  const [selectedConsultant] = useState('Dr. Deepak Sharma (HOD)');

  const criticalCount = activePatients.filter((p) => p.triageCategory === 'Red').length;
  const mlcCount = activePatients.filter((p) => p.isMLC).length;

  const handleGeneratePDF = () => {
    window.print();
    showToast('Shift Handover print dialog opened', 'success');
  };

  const handleShareWhatsApp = () => {
    const summaryLines = [
      `*INDEX ER SHIFT HANDOVER*`,
      `Active: ${activePatients.length} | Critical P1: ${criticalCount} | MLC: ${mlcCount}`,
      ...activePatients
        .slice(0, 10)
        .map((p) => `• ${p.bed || 'ER'} | ${p.erNo} | ${p.triageCategory} | ${p.status} (${p.provisionalDiagnosis})`)
    ].join('\n');

    if (navigator.clipboard) {
      navigator.clipboard.writeText(summaryLines).catch(() => {});
    }
    showToast('Handover summary copied for ER WhatsApp Group', 'whatsapp', 'Recipient: Index-ER-Consultants-Indore');
  };

  return (
    <div className="space-y-4 max-w-4xl mx-auto pb-14">
      <div className="bg-gradient-to-r from-medical-900 to-teal-900 text-white rounded-3xl p-5 sm:p-6 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-white/20 text-white mb-2">
              <Send className="w-3.5 h-3.5" />
              <span>Shift Handover Protocol</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">Clinical Shift Handover Roster</h1>
            <p className="text-xs text-medical-200 mt-1">
              Active Inpatients: <strong className="text-white">{activePatients.length}</strong> • Critical:{' '}
              <strong className="text-white">{criticalCount}</strong> • MLC:{' '}
              <strong className="text-white">{mlcCount}</strong>
            </p>
          </div>

          <div className="flex items-center gap-2 print:hidden">
            <button
              onClick={handleGeneratePDF}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white text-medical-950 font-bold text-xs shadow-md hover:bg-slate-50 transition-colors min-h-[44px]"
            >
              <FileDown className="w-4 h-4" />
              <span>{t('generateHandoverPDF')}</span>
            </button>
            <button
              onClick={handleShareWhatsApp}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs shadow-md transition-colors min-h-[44px]"
            >
              <MessageSquare className="w-4 h-4" />
              <span>{t('shareWhatsApp')}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 pt-4 border-t border-medical-800/80 text-xs">
          <div>
            <span className="text-medical-200 block">Relieving Shift:</span>
            <span className="font-bold">{outgoingShift}</span>
          </div>
          <div>
            <span className="text-medical-200 block">Incoming Shift:</span>
            <span className="font-bold">{incomingShift}</span>
          </div>
          <div>
            <span className="text-medical-200 block">Duty Consultant:</span>
            <span className="font-bold">{selectedConsultant}</span>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 px-1">
          Inpatient Handover Docket ({activePatients.length} Patients)
        </h2>

        {loading ? (
          <div className="space-y-3 animate-pulse">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-32 rounded-3xl bg-slate-200 dark:bg-slate-800" />
            ))}
          </div>
        ) : activePatients.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
            No active ER patients for handover.
          </div>
        ) : (
          activePatients.map((patient) => {
            const isCritical = patient.triageCategory === 'Red' || patient.status === 'Critical';
            return (
              <div
                key={patient.id}
                className={`p-4 rounded-3xl bg-white dark:bg-slate-900 border transition-all ${
                  isCritical ? 'border-red-300 dark:border-red-900/60 shadow-xs' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-slate-400">{patient.erNo}</span>
                      {patient.bed && (
                        <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {patient.bed}
                        </span>
                      )}
                      <TriageBadge category={patient.triageCategory} size="sm" short />
                      <StatusBadge status={patient.status} size="sm" />
                      {patient.isMLC && (
                        <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-red-600 text-white">MLC</span>
                      )}
                    </div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white mt-1.5">
                      {patient.name} ({patient.age}y / {patient.gender === 'Male' ? 'M' : 'F'})
                    </h3>
                  </div>

                  <div className="text-right text-xs">
                    <span className="text-slate-400 block font-mono">Time in ER: {patient.minutesInER}m</span>
                    <span className="font-semibold text-medical-600 dark:text-medical-400">
                      PG: {patient.assignedPg}
                    </span>
                  </div>
                </div>

                <div className="mt-3 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 text-xs space-y-1.5">
                  <div>
                    <span className="font-semibold text-slate-500 dark:text-slate-400">Diagnosis: </span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">{patient.provisionalDiagnosis}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-500 dark:text-slate-400">Latest Vitals: </span>
                    <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                      BP {patient.vitals?.bp} • HR {patient.vitals?.pulse} bpm • SpO2 {patient.vitals?.spo2}% • GCS{' '}
                      {patient.vitals?.gcs}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
