import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useHospital } from '../context/HospitalContext';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../context/LanguageContext';
import { usePatient } from '../hooks/usePatient';
import { useVitals } from '../hooks/useVitals';
import { useMedications } from '../hooks/useMedications';
import { useOrders } from '../hooks/useOrders';
import { useNotes } from '../hooks/useNotes';
import { useAttachments } from '../hooks/useAttachments';
import {
  updatePatientStatus,
  recordOutcomeTransaction,
  reopenClosedCase,
  softDeletePatient
} from '../services/patientService';
import { addPatientVitals } from '../services/vitalsService';
import { addPatientMedication } from '../services/medicationService';
import { addPatientOrder, updateOrderStatusCallable } from '../services/orderService';
import { addPatientNote } from '../services/noteService';
import { TriageBadge } from '../components/common/TriageBadge';
import { StatusBadge } from '../components/common/StatusBadge';
import { BottomSheet } from '../components/common/BottomSheet';
import { ConfirmationDialog } from '../components/common/ConfirmationDialog';
import { VitalsChart } from '../components/patient/VitalsChart';
import { MedicationTable } from '../components/patient/MedicationTable';
import { InvestigationOrders } from '../components/patient/InvestigationOrders';
import { NotesTimeline } from '../components/patient/NotesTimeline';
import { PrintableDischargeModal } from '../components/patient/PrintableDischargeModal';
import { UpdateTriageModal } from '../components/patient/UpdateTriageModal';
import { AttachmentsTab } from '../components/attachments/AttachmentsTab';
import { AddAttachmentSheet } from '../components/attachments/AddAttachmentSheet';
import {
  ArrowLeft,
  Clock,
  Bed,
  ShieldAlert,
  Activity,
  HeartPulse,
  Pill,
  Microscope,
  FileText,
  LogOut,
  Plus,
  Send,
  Printer,
  Lock,
  Phone,
  User,
  Unlock,
  Trash2,
  Paperclip,
  ExternalLink
} from 'lucide-react';

export const PatientDetailPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useHospital();
  const { currentUser, can } = useAuth();
  const { t } = useLanguage();

  const { patient, loading: patientLoading, error: patientError } = usePatient(id);
  const { vitals } = useVitals(id);
  const { medications } = useMedications(id);
  const { orders } = useOrders(id);
  const { notes } = useNotes(id);
  const { activeCount: reportsCount, refreshQueue } = useAttachments(id, false);

  const [activeTab, setActiveTab] = useState('overview');
  const [isQuickAddReportOpen, setIsQuickAddReportOpen] = useState(false);
  const [isStatusSheetOpen, setIsStatusSheetOpen] = useState(false);
  const [isTriageModalOpen, setIsTriageModalOpen] = useState(false);
  const [newStatus, setNewStatus] = useState('Stable');
  const [statusNote, setStatusNote] = useState('');

  // Vitals form
  const [isAddVitalsOpen, setIsAddVitalsOpen] = useState(false);
  const [newBp, setNewBp] = useState('120/80');
  const [newPulse, setNewPulse] = useState('80');
  const [newSpo2, setNewSpo2] = useState('98');
  const [newTemp, setNewTemp] = useState('98.4');
  const [newRr, setNewRr] = useState('18');

  // Outcome fields
  const [outcomeType, setOutcomeType] = useState('Discharge');
  const [outcomeSummary, setOutcomeSummary] = useState('');
  const [outcomeAdvice, setOutcomeAdvice] = useState('');
  const [outcomeFollowUp, setOutcomeFollowUp] = useState('');
  const [outcomeWard, setOutcomeWard] = useState('General Medicine Ward 3');
  const [outcomeBed, setOutcomeBed] = useState('Bed 14');
  const [outcomeHospital, setOutcomeHospital] = useState('MY Hospital, Indore');
  const [outcomeReason, setOutcomeReason] = useState('');
  const [outcomeAmbulance, setOutcomeAmbulance] = useState('108 ACLS Ambulance');
  const [outcomeDeathCause, setOutcomeDeathCause] = useState('Cardio-respiratory arrest');
  const [outcomeIsBid, setOutcomeIsBid] = useState(false);
  const [outcomePostmortem, setOutcomePostmortem] = useState(false);
  const [isOutcomeConfirmOpen, setIsOutcomeConfirmOpen] = useState(false);
  const [isDischargePrintOpen, setIsDischargePrintOpen] = useState(false);

  // Reopen & Soft Delete
  const [isReopenOpen, setIsReopenOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);

  if (patientLoading) {
    return (
      <div className="space-y-4 max-w-4xl mx-auto animate-pulse">
        <div className="h-32 rounded-3xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-64 rounded-3xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (patientError || !patient || patient.isDeleted) {
    return (
      <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-3">
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">
          {patientError || 'Patient record not found'}
        </h3>
        <button
          onClick={() => navigate('/patients')}
          className="px-4 py-2 bg-medical-600 text-white rounded-xl text-xs font-bold"
        >
          Return to Patient List
        </button>
      </div>
    );
  }

  const isClosedCase = Boolean(patient.isClosed);

  const handleStatusSubmit = async (e) => {
    e.preventDefault();
    try {
      await updatePatientStatus(patient, currentUser, newStatus, statusNote);
      showToast(`Status updated to ${newStatus}`, 'success', 'Update sent to HOD on WhatsApp');
      setIsStatusSheetOpen(false);
      setStatusNote('');
    } catch (err) {
      showToast(err?.message || 'Unable to update status', 'error');
    }
  };

  const handleVitalsSubmit = async (e) => {
    e.preventDefault();
    try {
      await addPatientVitals(patient.id, patient.departmentId, patient.name, patient.erNumber, currentUser, {
        bp: newBp,
        pulse: Number(newPulse),
        spo2: Number(newSpo2),
        temp: Number(newTemp),
        rr: Number(newRr)
      });
      showToast('Vitals recorded successfully', 'success');
      setIsAddVitalsOpen(false);
    } catch (err) {
      showToast(err?.message || 'Failed to save vitals', 'error');
    }
  };

  const handleConfirmOutcome = async () => {
    try {
      await recordOutcomeTransaction(patient, currentUser, {
        type: outcomeType,
        summary: outcomeSummary,
        advice: outcomeAdvice,
        followUp: outcomeFollowUp,
        ward: outcomeWard,
        bedNo: outcomeBed,
        hospital: outcomeHospital,
        reason: outcomeReason,
        ambulance: outcomeAmbulance,
        cause: outcomeDeathCause,
        declaredBy: currentUser.name,
        isBid: outcomeIsBid,
        postmortem: outcomePostmortem
      });
      showToast(`Outcome recorded: ${outcomeType}`, 'success');
      if (outcomeType === 'Discharge') {
        setIsDischargePrintOpen(true);
      }
    } catch (err) {
      showToast(err?.message || 'Failed to record outcome', 'error');
    }
  };

  const handleReopenCase = async (e) => {
    e.preventDefault();
    try {
      await reopenClosedCase(patient, currentUser, reopenReason);
      showToast('Case reopened for active ER care', 'info');
      setIsReopenOpen(false);
      setReopenReason('');
    } catch (err) {
      showToast(err?.message || 'Unable to reopen case', 'error');
    }
  };

  const handleSoftDelete = async () => {
    try {
      await softDeletePatient(patient);
      showToast(`Archived/deleted ${patient.erNumber}`, 'info');
      navigate('/patients');
    } catch (err) {
      showToast(err?.message || 'Unable to soft-delete record', 'error');
    }
  };

  const tabs = [
    { id: 'overview', label: t('overview'), icon: FileText },
    { id: 'vitals', label: t('vitals'), icon: HeartPulse },
    { id: 'meds', label: t('medications'), icon: Pill },
    { id: 'orders', label: t('orders'), icon: Microscope },
    { id: 'reports', label: 'Reports', icon: Paperclip, badge: reportsCount },
    { id: 'notes', label: t('timeline'), icon: Activity },
    { id: 'outcome', label: t('outcome'), icon: LogOut }
  ];

  const mergedPatientForPrint = {
    ...patient,
    medications
  };

  return (
    <div className="space-y-4 max-w-4xl mx-auto pb-16">
      <PrintableDischargeModal
        isOpen={isDischargePrintOpen}
        onClose={() => setIsDischargePrintOpen(false)}
        patient={mergedPatientForPrint}
      />

      <UpdateTriageModal
        isOpen={isTriageModalOpen}
        onClose={() => setIsTriageModalOpen(false)}
        patient={patient}
      />

      <AddAttachmentSheet
        isOpen={isQuickAddReportOpen}
        onClose={() => setIsQuickAddReportOpen(false)}
        patient={patient}
        onQueuedOrUploaded={refreshQueue}
      />

      {/* Sticky Top Bar */}
      <div className="sticky top-14 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-3 sm:p-4 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-md">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              onClick={() => navigate('/patients')}
              className="p-2 -ml-1 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label="Back to patients"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <div>
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">{patient.name}</h1>
                <span className="text-xs font-semibold text-slate-500">
                  ({patient.age}y / {patient.gender === 'Male' ? 'M' : patient.gender === 'Female' ? 'F' : 'O'})
                </span>
                <span className="font-mono text-xs font-bold text-slate-400">{patient.erNo}</span>
              </div>

              <div className="flex items-center gap-2 mt-1 text-xs text-slate-500 flex-wrap">
                {patient.bed && (
                  <span className="inline-flex items-center gap-1 font-bold text-slate-700 dark:text-slate-300">
                    <Bed className="w-3.5 h-3.5 text-medical-600" />
                    {patient.bed}
                  </span>
                )}
                <span>•</span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  {patient.minutesInER} min in ER
                </span>
                {patient.isMLC && (
                  <span className="px-1.5 py-0.2 rounded bg-red-600 text-white text-[10px] font-bold">MLC</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <button
              type="button"
              disabled={isClosedCase}
              onClick={() => setIsTriageModalOpen(true)}
              className="group flex items-center gap-1 p-0.5 rounded-full hover:ring-2 hover:ring-medical-500/50 transition-all cursor-pointer disabled:cursor-default"
              title="Click to update triage priority category"
            >
              <TriageBadge category={patient.triageCategory} size="sm" />
            </button>

            <StatusBadge status={patient.status} size="sm" />

            {!isClosedCase && (
              <div className="flex items-center gap-1 sm:gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsTriageModalOpen(true)}
                  className="px-2.5 py-1.5 rounded-xl border border-medical-500/40 bg-medical-50/70 dark:bg-medical-950/60 text-medical-700 dark:text-medical-300 text-xs font-bold hover:bg-medical-100 dark:hover:bg-medical-900/40 transition-colors min-h-[38px] flex items-center gap-1"
                >
                  <Activity className="w-3.5 h-3.5 text-medical-600 dark:text-medical-400" />
                  <span>Re-triage</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsStatusSheetOpen(true)}
                  className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-medical-600 hover:bg-medical-700 text-white text-xs font-bold shadow-sm transition-colors min-h-[38px]"
                >
                  {t('updateStatus')}
                </button>
              </div>
            )}

            {patient.outcome?.type === 'Discharge' && (
              <button
                onClick={() => setIsDischargePrintOpen(true)}
                className="flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold min-h-[40px]"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Summary</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex gap-1 overflow-x-auto no-scrollbar pt-3 mt-3 border-t border-slate-100 dark:border-slate-800">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap min-h-[40px] transition-all ${
                  isActive
                    ? 'bg-medical-50 dark:bg-medical-950/60 text-medical-700 dark:text-medical-300 border border-medical-200 dark:border-medical-800'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold bg-medical-600 text-white">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          {isClosedCase && (
            <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 text-xs flex-wrap">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-slate-500" />
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  Case Closed / Final Disposition: {patient.status}
                </span>
              </div>
              <div className="flex items-center gap-3">
                {patient.outcome?.type === 'Discharge' && (
                  <button
                    onClick={() => setIsDischargePrintOpen(true)}
                    className="font-bold text-medical-600 hover:underline"
                  >
                    View Discharge Summary
                  </button>
                )}
                {can('REOPEN_CLOSED_CASE') && (
                  <button
                    onClick={() => setIsReopenOpen(true)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500 text-white font-bold"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Reopen Case (HOD)</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Triage Priority Reassessment Card */}
          <div className="p-4 rounded-3xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Assigned Triage Priority Category
              </span>
              <div className="flex items-center gap-2 mt-1">
                <TriageBadge category={patient.triageCategory} size="md" />
                {patient.triageReason && (
                  <span className="text-xs text-slate-500 font-medium hidden sm:inline truncate max-w-xs">
                    • {patient.triageReason}
                  </span>
                )}
              </div>
            </div>
            {!isClosedCase && (
              <button
                type="button"
                onClick={() => setIsTriageModalOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold hover:border-medical-500 shadow-xs min-h-[40px] flex items-center gap-1.5 shrink-0"
              >
                <Activity className="w-3.5 h-3.5 text-medical-600 dark:text-medical-400" />
                <span>Re-triage Patient</span>
              </button>
            )}
          </div>

          {/* Clinical Snapshot */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Provisional Diagnosis
              </span>
              <p className="text-base font-bold text-slate-900 dark:text-white">{patient.provisionalDiagnosis}</p>
            </div>

            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                Chief Complaint &amp; Presentation
              </span>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
                {patient.chiefComplaint}
              </p>
              {patient.hpi && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{patient.hpi}</p>}
            </div>

            <div className="grid grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div>
                <span className="text-slate-400 block font-semibold mb-0.5">Known Allergies:</span>
                <span className="font-bold text-red-600 dark:text-red-400">
                  {patient.allergies?.join(', ') || 'No known allergies'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block font-semibold mb-0.5">Comorbidities:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {patient.comorbidities?.join(', ') || 'None'}
                </span>
              </div>
            </div>
          </div>

          {/* Vitals Quick Banner */}
          {patient.vitals && (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Latest Vitals Snapshot
                </span>
                <button
                  onClick={() => setActiveTab('vitals')}
                  className="text-xs font-bold text-medical-600 hover:underline"
                >
                  View Trends →
                </button>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
                <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
                  <span className="text-[10px] text-slate-400 block font-semibold">BP</span>
                  <span className="text-sm font-bold font-mono text-slate-800 dark:text-slate-100">
                    {patient.vitals.bp}
                  </span>
                </div>
                <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
                  <span className="text-[10px] text-slate-400 block font-semibold">Heart Rate</span>
                  <span
                    className={`text-sm font-bold font-mono ${
                      patient.vitals.pulse > 115 ? 'text-red-600' : 'text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {patient.vitals.pulse} bpm
                  </span>
                </div>
                <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
                  <span className="text-[10px] text-slate-400 block font-semibold">SpO2</span>
                  <span
                    className={`text-sm font-bold font-mono ${
                      patient.vitals.spo2 < 92 ? 'text-red-600' : 'text-emerald-600'
                    }`}
                  >
                    {patient.vitals.spo2}%
                  </span>
                </div>
                <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
                  <span className="text-[10px] text-slate-400 block font-semibold">Temp</span>
                  <span className="text-sm font-bold font-mono text-slate-800 dark:text-slate-100">
                    {patient.vitals.temp} °F
                  </span>
                </div>
                <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
                  <span className="text-[10px] text-slate-400 block font-semibold">Resp Rate</span>
                  <span className="text-sm font-bold font-mono text-slate-800 dark:text-slate-100">
                    {patient.vitals.rr}/min
                  </span>
                </div>
                <div className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60">
                  <span className="text-[10px] text-slate-400 block font-semibold">RBS</span>
                  <span className="text-sm font-bold font-mono text-slate-800 dark:text-slate-100">
                    {patient.vitals.rbs || '-'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Reports & S3 Attachments Quick Card */}
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 text-xs">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Paperclip className="w-4 h-4 text-medical-600" />
                Clinical Reports &amp; Scans ({reportsCount})
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('reports')}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-200 min-h-[36px]"
                >
                  View Gallery
                </button>
                {(!isClosedCase || can('REOPEN_CLOSED_CASE')) && (
                  <button
                    type="button"
                    onClick={() => setIsQuickAddReportOpen(true)}
                    className="px-3.5 py-1.5 rounded-xl bg-medical-600 text-white font-bold min-h-[36px]"
                  >
                    + Add Report
                  </button>
                )}
              </div>
            </div>
            <p className="text-slate-500 dark:text-slate-400">
              ECG strips, X-Rays, CT/MRI scans, lab reports &amp; MLC documents are stored in encrypted private S3 (ap-south-1).
            </p>
          </div>

          {patient.isMLC && patient.mlcDetails && (
            <div className="bg-red-50/60 dark:bg-red-950/30 rounded-3xl p-5 border border-red-200 dark:border-red-900/50 space-y-2 text-xs">
              <h4 className="font-bold text-red-900 dark:text-red-200 flex items-center gap-1.5 uppercase tracking-wider">
                <ShieldAlert className="w-4 h-4 text-red-600" />
                Medico-Legal Documentation
              </h4>
              <div className="grid grid-cols-2 gap-2 text-slate-700 dark:text-slate-300">
                <div>
                  <span className="text-slate-400 block">MLC Registration No:</span>
                  <span className="font-mono font-bold text-red-700 dark:text-red-300">
                    {patient.mlcDetails.mlcNumber}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Police Station:</span>
                  <span className="font-bold">{patient.mlcDetails.policeStation}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">FIR / GD No:</span>
                  <span>{patient.mlcDetails.firNo || 'GD Pending'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Brought By:</span>
                  <span>{patient.mlcDetails.broughtBy}</span>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200 dark:border-slate-800 text-xs space-y-2">
              <span className="font-bold text-slate-400 uppercase tracking-wider block">Assigned ER Team</span>
              <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-medical-600" />
                PG Resident: {patient.assignedPg}
              </p>
              <p className="text-slate-600 dark:text-slate-400">
                Consultant / HOD on Duty: {patient.consultant || 'Dr. Deepak Sharma'}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200 dark:border-slate-800 text-xs space-y-2">
              <span className="font-bold text-slate-400 uppercase tracking-wider block">Attendant / Contact</span>
              <p className="font-bold text-slate-900 dark:text-white">
                {patient.attendant?.name} ({patient.attendant?.relation})
              </p>
              <p className="text-slate-600 dark:text-slate-400 flex items-center gap-1 font-mono">
                <Phone className="w-3 h-3 text-slate-400" />
                {patient.attendant?.mobile || patient.mobile}
              </p>
            </div>
          </div>

          {can('SOFT_DELETE_PATIENT') && (
            <div className="flex justify-end pt-2">
              <button
                onClick={() => setIsDeleteConfirmOpen(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 border border-red-200 dark:border-red-900/50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Archive / Soft Delete Record</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: VITALS & TRENDS */}
      {activeTab === 'vitals' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Vitals Monitoring &amp; Trend Analytics
            </h3>
            {!isClosedCase && (
              <button
                onClick={() => setIsAddVitalsOpen(true)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-medical-600 hover:bg-medical-700 text-white min-h-[38px]"
              >
                <Plus className="w-4 h-4" />
                <span>Record New Vitals</span>
              </button>
            )}
          </div>

          <VitalsChart vitalsHistory={vitals} />

          <BottomSheet
            isOpen={isAddVitalsOpen}
            onClose={() => setIsAddVitalsOpen(false)}
            title="Record Emergency Vitals"
            subtitle="Updates hemodynamic charts and logs audit trail"
          >
            <form onSubmit={handleVitalsSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">BP (mmHg)</label>
                  <input
                    type="text"
                    required
                    value={newBp}
                    onChange={(e) => setNewBp(e.target.value)}
                    placeholder="120/80"
                    className="w-full px-3 py-2 text-sm font-mono font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Pulse (bpm)</label>
                  <input
                    type="number"
                    required
                    value={newPulse}
                    onChange={(e) => setNewPulse(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">SpO2 (%)</label>
                  <input
                    type="number"
                    required
                    value={newSpo2}
                    onChange={(e) => setNewSpo2(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">Temp (°F)</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={newTemp}
                    onChange={(e) => setNewTemp(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">RR (/min)</label>
                  <input
                    type="number"
                    required
                    value={newRr}
                    onChange={(e) => setNewRr(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddVitalsOpen(false)}
                  className="px-4 py-2 text-xs font-bold rounded-xl text-slate-500 min-h-[44px]"
                >
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 text-xs font-bold rounded-xl bg-medical-600 text-white min-h-[44px]">
                  Save Vitals
                </button>
              </div>
            </form>
          </BottomSheet>
        </div>
      )}

      {/* TAB 3: MEDICATIONS */}
      {activeTab === 'meds' && (
        <MedicationTable
          medications={medications}
          onAddMedication={async (med) => {
            if (isClosedCase) return;
            await addPatientMedication(patient.id, patient.departmentId, patient.name, patient.erNumber, currentUser, med);
            showToast(`Medication ${med.name} charted`, 'success');
          }}
        />
      )}

      {/* TAB 4: ORDERS */}
      {activeTab === 'orders' && (
        <InvestigationOrders
          orders={orders}
          isClosed={isClosedCase}
          onAddOrder={async (order) => {
            await addPatientOrder(patient.id, patient.departmentId, patient.name, patient.erNumber, currentUser, order);
            showToast(`Order placed: ${order.name}`, 'success');
          }}
          onAdvanceOrderStatus={async (orderId, nextStatus, resultNote) => {
            await updateOrderStatusCallable(patient.id, orderId, nextStatus, resultNote);
            showToast(`Order marked ${nextStatus}`, 'success');
          }}
        />
      )}

      {/* TAB 4b: REPORTS & ATTACHMENTS (PRIVATE S3) */}
      {activeTab === 'reports' && <AttachmentsTab patient={patient} />}

      {/* TAB 5: NOTES & TIMELINE */}
      {activeTab === 'notes' && (
        <NotesTimeline
          notes={notes}
          onAddNote={async (text) => {
            if (isClosedCase) return;
            await addPatientNote(patient.id, patient.departmentId, patient.name, patient.erNumber, currentUser, text);
            showToast('Clinical progress note saved', 'success');
          }}
        />
      )}

      {/* TAB 6: OUTCOME */}
      {activeTab === 'outcome' && (
        <div className="space-y-4">
          {isClosedCase ? (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Lock className="w-4 h-4" />
                  Final Outcome Locked: {patient.status}
                </span>
                {can('REOPEN_CLOSED_CASE') && (
                  <button
                    onClick={() => setIsReopenOpen(true)}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 text-white font-bold"
                  >
                    Reopen Case (HOD)
                  </button>
                )}
              </div>
              <p className="text-slate-700 dark:text-slate-300 font-medium">
                {patient.outcome?.summary || patient.outcome?.cause || patient.outcome?.reason || 'Case closed.'}
              </p>
              <p className="text-slate-400 font-mono">
                Recorded by {patient.outcome?.byName || patient.outcome?.declaredBy} on {patient.outcome?.date}
              </p>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 space-y-4">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                Disposition &amp; Outcome Decision
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select outcome category for this patient. Every outcome requires confirmation, locks the case, and releases the bed atomically.
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {[
                  { type: 'Discharge', label: 'Discharge Home', desc: 'Summary & Rx' },
                  { type: 'Admit', label: 'Admit Inpatient/ICU', desc: 'Ward transfer' },
                  { type: 'Refer', label: 'Refer Higher Centre', desc: 'Ambulance transfer' },
                  { type: 'LAMA', label: 'LAMA / DAMA', desc: 'Against advice' },
                  { type: 'Absconded', label: 'Absconded', desc: 'Police intimation' },
                  { type: 'Death', label: 'Death / BID', desc: 'Death declaration' }
                ].map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => setOutcomeType(item.type)}
                    className={`p-3 rounded-2xl border-2 text-left transition-all min-h-[64px] ${
                      outcomeType === item.type
                        ? 'border-medical-600 bg-medical-50/50 dark:bg-medical-950/40'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60'
                    }`}
                  >
                    <span className="font-bold text-xs text-slate-900 dark:text-white block">{item.label}</span>
                    <span className="text-[10px] text-slate-500">{item.desc}</span>
                  </button>
                ))}
              </div>

              {outcomeType === 'Discharge' && (
                <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Discharge Summary &amp; ER Course
                    </label>
                    <textarea
                      rows={3}
                      value={outcomeSummary}
                      onChange={(e) => setOutcomeSummary(e.target.value)}
                      placeholder="Patient hemodynamically stable..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Discharge Advice</label>
                      <input
                        type="text"
                        value={outcomeAdvice}
                        onChange={(e) => setOutcomeAdvice(e.target.value)}
                        placeholder="Oral Rx & red flag signs..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[40px]"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Follow-up Date</label>
                      <input
                        type="date"
                        value={outcomeFollowUp}
                        onChange={(e) => setOutcomeFollowUp(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[40px]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {outcomeType === 'Admit' && (
                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Admitting Ward / ICU
                    </label>
                    <input
                      type="text"
                      value={outcomeWard}
                      onChange={(e) => setOutcomeWard(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[40px]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Bed Number</label>
                    <input
                      type="text"
                      value={outcomeBed}
                      onChange={(e) => setOutcomeBed(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[40px]"
                    />
                  </div>
                </div>
              )}

              {outcomeType === 'Refer' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Receiving Hospital</label>
                    <input
                      type="text"
                      value={outcomeHospital}
                      onChange={(e) => setOutcomeHospital(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[40px]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Referral Reason</label>
                    <input
                      type="text"
                      value={outcomeReason}
                      onChange={(e) => setOutcomeReason(e.target.value)}
                      placeholder="e.g. Super-specialty intervention"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[40px]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Ambulance Mode</label>
                    <input
                      type="text"
                      value={outcomeAmbulance}
                      onChange={(e) => setOutcomeAmbulance(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[40px]"
                    />
                  </div>
                </div>
              )}

              {(outcomeType === 'LAMA' || outcomeType === 'Absconded') && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Documentation &amp; Police Intimation Notes
                  </label>
                  <textarea
                    rows={2}
                    value={outcomeReason}
                    onChange={(e) => setOutcomeReason(e.target.value)}
                    placeholder="Document risk explanation, witness signature or absconded time..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </div>
              )}

              {outcomeType === 'Death' && (
                <div className="space-y-3 pt-3 border-t border-red-200 dark:border-red-900 text-xs">
                  <div>
                    <label className="block font-bold text-red-900 dark:text-red-200 mb-1">Cause of Death *</label>
                    <input
                      type="text"
                      value={outcomeDeathCause}
                      onChange={(e) => setOutcomeDeathCause(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-red-300 dark:border-red-800 bg-white dark:bg-slate-800 min-h-[40px]"
                    />
                  </div>
                  <div className="flex items-center gap-6">
                    <label className="flex items-center gap-2 font-semibold">
                      <input
                        type="checkbox"
                        checked={outcomeIsBid}
                        onChange={(e) => setOutcomeIsBid(e.target.checked)}
                      />
                      <span>Brought In Dead (DOA/BID)</span>
                    </label>
                    <label className="flex items-center gap-2 font-semibold">
                      <input
                        type="checkbox"
                        checked={outcomePostmortem}
                        onChange={(e) => setOutcomePostmortem(e.target.checked)}
                      />
                      <span>Post-Mortem / Police MLC Required</span>
                    </label>
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsOutcomeConfirmOpen(true)}
                  className="px-5 py-2.5 rounded-xl bg-medical-600 hover:bg-medical-700 text-white font-bold text-xs min-h-[44px]"
                >
                  Record {outcomeType}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <ConfirmationDialog
        isOpen={isOutcomeConfirmOpen}
        onClose={() => setIsOutcomeConfirmOpen(false)}
        onConfirm={handleConfirmOutcome}
        title={`Confirm Patient ${outcomeType}?`}
        message={`This will record the final disposition for ${patient.name} (${patient.erNo}), lock the record, and release Bed ${patient.bed || 'Area'}.`}
        confirmText={`Confirm ${outcomeType}`}
        isDanger={outcomeType === 'Death'}
      />

      <ConfirmationDialog
        isOpen={isDeleteConfirmOpen}
        onClose={() => setIsDeleteConfirmOpen(false)}
        onConfirm={handleSoftDelete}
        title="Soft-Delete Patient Record?"
        message={`This sets isDeleted=true for ${patient.name} (${patient.erNo}) and preserves audit history. Only HOD/SuperAdmin can perform this action.`}
        confirmText="Archive / Soft Delete"
        isDanger
      />

      {/* HOD Reopen Case Modal */}
      <BottomSheet
        isOpen={isReopenOpen}
        onClose={() => setIsReopenOpen(false)}
        title="Reopen Closed ER Case"
        subtitle="Requires mandatory clinical/audit reason"
      >
        <form onSubmit={handleReopenCase} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Reason for Reopening *
            </label>
            <textarea
              rows={3}
              required
              minLength={5}
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="e.g. Patient returned within 6 hours with acute chest pain"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsReopenOpen(false)}
              className="px-4 py-2 text-xs font-bold rounded-xl text-slate-500 min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-xs font-bold rounded-xl bg-amber-600 text-white min-h-[44px]"
            >
              Reopen &amp; Audit
            </button>
          </div>
        </form>
      </BottomSheet>

      {/* Update Status BottomSheet */}
      <BottomSheet
        isOpen={isStatusSheetOpen}
        onClose={() => setIsStatusSheetOpen(false)}
        title="Update Patient Clinical Status"
        subtitle="Sends WhatsApp alert to HOD and logs clinical activity"
      >
        <form onSubmit={handleStatusSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {[
              'Stable',
              'Under Observation',
              'Improving',
              'Deteriorating',
              'Critical',
              'Shifted to OT',
              'Awaiting Bed'
            ].map((st) => (
              <button
                type="button"
                key={st}
                onClick={() => setNewStatus(st)}
                className={`p-3 text-xs font-bold rounded-2xl border text-left min-h-[46px] transition-all ${
                  newStatus === st
                    ? 'border-medical-600 bg-medical-50 dark:bg-medical-950/40 text-medical-700 dark:text-medical-300 shadow-sm'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Clinical Justification / Note (Optional)
            </label>
            <input
              type="text"
              value={statusNote}
              onChange={(e) => setStatusNote(e.target.value)}
              placeholder="e.g. SpO2 improved to 98% post nebulization"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
            />
          </div>

          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <Send className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Update sent to HOD on WhatsApp automatically.</span>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsStatusSheetOpen(false)}
              className="px-4 py-2 text-xs font-bold rounded-xl text-slate-500 min-h-[44px]"
            >
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 text-xs font-bold rounded-xl bg-medical-600 text-white min-h-[44px]">
              Confirm Status Update
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
};
