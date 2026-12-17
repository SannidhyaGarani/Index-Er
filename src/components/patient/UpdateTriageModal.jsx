import React, { useState, useEffect } from 'react';
import { useHospital } from '../../context/HospitalContext';
import { useAuth } from '../../hooks/useAuth';
import { useBeds } from '../../hooks/useBeds';
import { updatePatientTriage } from '../../services/patientService';
import { BottomSheet } from '../common/BottomSheet';
import { TriageBadge } from '../common/TriageBadge';
import { ShieldCheck, Check } from 'lucide-react';

export const UpdateTriageModal = ({ isOpen, onClose, patient }) => {
  const { showToast } = useHospital();
  const { currentUser } = useAuth();
  const { beds } = useBeds(patient?.departmentId || currentUser?.departmentId);

  const [selectedTriage, setSelectedTriage] = useState(patient?.triageCategory || 'Yellow');
  const [reason, setReason] = useState('');
  const [newBedId, setNewBedId] = useState(patient?.bedId || '');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (patient) {
      setSelectedTriage(patient.triageCategory || patient.triage || 'Yellow');
      setReason('');
      setNewBedId(patient.bedId || '');
    }
  }, [patient, isOpen]);

  if (!patient) return null;

  const triageOptions = [
    {
      category: 'Red',
      code: 'P1',
      title: 'Red (P1 - Critical)',
      desc: 'Immediate life-threatening. Shock, airway compromise, severe polytrauma, GCS < 9.',
      color: 'bg-red-600',
      border: 'border-red-500',
      lightBg: 'bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200'
    },
    {
      category: 'Orange',
      code: 'P2',
      title: 'Orange (P2 - Very Urgent)',
      desc: 'High risk of rapid deterioration. Severe pain, high fever, poisoning, acute bleed.',
      color: 'bg-orange-500',
      border: 'border-orange-500',
      lightBg: 'bg-orange-50 dark:bg-orange-950/40 text-orange-900 dark:text-orange-200'
    },
    {
      category: 'Yellow',
      code: 'P3',
      title: 'Yellow (P3 - Urgent)',
      desc: 'Stable with moderate distress. Renal colic, fractures, dehydration, controlled vitals.',
      color: 'bg-amber-500',
      border: 'border-amber-500',
      lightBg: 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
    },
    {
      category: 'Green',
      code: 'P4',
      title: 'Green (P4 - Non-Urgent)',
      desc: 'Minor trauma, mild viral illness, simple sprains, chronic issues without alarm signs.',
      color: 'bg-emerald-600',
      border: 'border-emerald-500',
      lightBg: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
    },
    {
      category: 'Black',
      code: 'P5',
      title: 'Black (Deceased / Expectant)',
      desc: 'Arrived pulseless, unresponsive to resuscitation, or declared Brought In Dead (BID).',
      color: 'bg-slate-700',
      border: 'border-slate-700',
      lightBg: 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
    }
  ];

  const presetReasons = [
    'Deteriorating vitals / desaturation',
    'Hemodynamically stabilized post-Rx',
    'Drop in GCS / Altered sensorium',
    'Severe acute abdomen / Peritonitis signs',
    'Airway compromise / Bronchospasm',
    'Routine clinical reassessment'
  ];

  const availableBeds = beds.filter((b) => !b.patientId || b.patientId === patient.id);

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      const chosenBed = beds.find((b) => b.id === newBedId);
      const bedChanged = newBedId && newBedId !== patient.bedId;
      await updatePatientTriage(
        patient,
        currentUser,
        selectedTriage,
        reason,
        bedChanged ? newBedId : null,
        bedChanged ? chosenBed?.label || chosenBed?.code || null : null
      );
      showToast(`Triage updated to ${selectedTriage} Category`, 'success');
      if (selectedTriage === 'Red' || selectedTriage === 'Orange') {
        showToast(
          `WhatsApp alert queued: "${patient.name} elevated to ${selectedTriage.toUpperCase()}"`,
          'whatsapp'
        );
      }
      onClose();
    } catch (err) {
      showToast(err?.message || 'Unable to update triage', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      title="Update Triage Priority Category"
      subtitle={`Re-triaging ${patient.name} (${patient.erNo || patient.erNumber})`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between text-xs">
          <div>
            <span className="text-slate-400 block text-[10px]">Current Triage Priority:</span>
            <div className="flex items-center gap-1.5 mt-0.5">
              <TriageBadge category={patient.triageCategory || patient.triage} size="sm" />
              {patient.bed && (
                <span className="font-bold text-slate-700 dark:text-slate-300">• Bed {patient.bed}</span>
              )}
            </div>
          </div>
          <div className="text-right">
            <span className="text-slate-400 block text-[10px]">Staff on duty:</span>
            <span className="font-bold text-medical-600 dark:text-medical-400">{currentUser?.name}</span>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
            Select New Triage Category *
          </label>
          <div className="space-y-2">
            {triageOptions.map((opt) => {
              const isSelected = selectedTriage === opt.category;
              return (
                <div
                  key={opt.category}
                  onClick={() => setSelectedTriage(opt.category)}
                  className={`p-3 rounded-2xl border-2 cursor-pointer transition-all ${
                    isSelected
                      ? `${opt.border} ${opt.lightBg} shadow-sm ring-2 ring-current/20 scale-[1.01]`
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={`w-3.5 h-3.5 rounded-full ${opt.color} shrink-0`} />
                      <span className="font-black text-xs sm:text-sm">{opt.title}</span>
                    </div>
                    {isSelected && (
                      <span className="w-5 h-5 rounded-full bg-medical-600 text-white flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed pl-5">
                    {opt.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
            Clinical Reason for Re-Triage
          </label>
          <div className="flex gap-1.5 flex-wrap mb-2">
            {presetReasons.map((preset) => (
              <button
                type="button"
                key={preset}
                onClick={() => setReason(preset)}
                className={`text-[10px] font-semibold px-2.5 py-1 rounded-full border transition-all ${
                  reason === preset
                    ? 'bg-medical-600 text-white border-medical-600'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Or type specific clinical findings (e.g. SpO2 dropped to 84%, RR 36)..."
            className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
            Bed / Bay Transfer (Optional)
          </label>
          <select
            value={newBedId}
            onChange={(e) => setNewBedId(e.target.value)}
            className="w-full px-3.5 py-2.5 text-xs sm:text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
          >
            <option value={patient.bedId || ''}>
              Keep Current Bed ({patient.bed || 'Triage Area'})
            </option>
            {availableBeds.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label || b.code} ({b.area})
              </option>
            ))}
          </select>
        </div>

        <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 text-xs text-blue-900 dark:text-blue-200 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
          <span>Authorized for all ER staff (PGs, Nurses, Consultants, HOD) for emergency reassessment.</span>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 text-xs font-bold rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 text-xs font-bold rounded-xl bg-medical-600 hover:bg-medical-700 text-white shadow-md min-h-[44px] disabled:opacity-60"
          >
            {submitting ? 'Updating...' : 'Apply Triage Update'}
          </button>
        </div>
      </form>
    </BottomSheet>
  );
};
