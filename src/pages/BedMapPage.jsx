import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useHospital } from '../context/HospitalContext';
import { useBeds } from '../hooks/useBeds';
import { useActivePatients } from '../hooks/usePatients';
import { assignBedTransaction, setBedStatus } from '../services/bedService';
import { BedTile } from '../components/layout/BedTile';
import { BottomSheet } from '../components/common/BottomSheet';
import { Grid, UserPlus, Sparkles } from 'lucide-react';

export const BedMapPage = () => {
  const { currentUser } = useAuth();
  const { showToast } = useHospital();
  const navigate = useNavigate();

  const deptId = currentUser?.departmentId === 'ALL' ? 'dept-er' : currentUser?.departmentId;
  const { beds, loading } = useBeds(deptId);
  const { patients: activePatients } = useActivePatients(deptId);

  const [selectedCategory, setSelectedCategory] = useState('All');
  const [assignModalBed, setAssignModalBed] = useState(null);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [saving, setSaving] = useState(false);

  const categories = [
    { id: 'All', label: `All Beds (${beds.length})` },
    { id: 'Resus', label: `Resuscitation (${beds.filter((b) => b.area === 'Resus').length})` },
    { id: 'Red Zone', label: `Red Zone (${beds.filter((b) => b.area === 'Red Zone').length})` },
    { id: 'Yellow Zone', label: `Yellow Zone (${beds.filter((b) => b.area === 'Yellow Zone').length})` },
    { id: 'Observation', label: `Observation (${beds.filter((b) => b.area === 'Observation').length})` }
  ];

  const filteredBeds =
    selectedCategory === 'All' ? beds : beds.filter((b) => b.area === selectedCategory);

  const occupiedCount = beds.filter((b) => b.status === 'Occupied').length;
  const availableCount = beds.filter((b) => b.status === 'Available').length;
  const cleaningCount = beds.filter((b) => b.status === 'Cleaning').length;

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!assignModalBed || !selectedPatientId) return;
    const targetPatient = activePatients.find((p) => p.id === selectedPatientId);
    if (!targetPatient) return;

    try {
      setSaving(true);
      await assignBedTransaction(
        assignModalBed.id,
        targetPatient.id,
        targetPatient.name,
        targetPatient.triageCategory
      );
      showToast(`Assigned ${targetPatient.name} to ${assignModalBed.label || assignModalBed.code}`, 'success');
      setAssignModalBed(null);
      setSelectedPatientId('');
    } catch (err) {
      showToast(err?.message || 'Unable to assign bed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCleaning = async () => {
    if (!assignModalBed) return;
    const nextStatus = assignModalBed.status === 'Cleaning' ? 'Available' : 'Cleaning';
    await setBedStatus(assignModalBed.id, nextStatus);
    showToast(`${assignModalBed.label || assignModalBed.code} marked ${nextStatus}`, 'info');
    setAssignModalBed(null);
  };

  return (
    <div className="space-y-4 max-w-5xl mx-auto pb-14">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Grid className="w-6 h-6 text-medical-600 dark:text-medical-400" />
            Emergency Department Bed Visual Map
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Real-time transactional occupancy across Resuscitation, Red, Yellow &amp; Observation bays
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-bold">
          <span className="px-3 py-1.5 rounded-xl bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800">
            {occupiedCount} Occupied
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
            {availableCount} Available
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            {cleaningCount} Cleaning
          </span>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setSelectedCategory(cat.id)}
            className={`shrink-0 px-4 py-2 rounded-xl text-xs font-bold transition-all min-h-[40px] ${
              selectedCategory === cat.id
                ? 'bg-medical-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 animate-pulse">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          {filteredBeds.map((bed) => (
            <BedTile
              key={bed.id}
              bed={bed}
              onSelectPatient={(patientId) => navigate(`/patients/${patientId}`)}
              onAssignBed={(b) => setAssignModalBed(b)}
            />
          ))}
        </div>
      )}

      <BottomSheet
        isOpen={!!assignModalBed}
        onClose={() => setAssignModalBed(null)}
        title={`Bed ${assignModalBed?.label || assignModalBed?.code || ''}`}
        subtitle={`Zone: ${assignModalBed?.area || ''}`}
      >
        <div className="space-y-4">
          <form onSubmit={handleAssignSubmit} className="space-y-3">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              Assign Active ER Patient to This Bed
            </label>
            <select
              required
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
            >
              <option value="">-- Select Patient --</option>
              {activePatients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.erNo}) • {p.triageCategory} • Current: {p.bed || 'Unassigned'}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-medical-600 hover:bg-medical-700 text-white text-xs font-bold min-h-[44px] disabled:opacity-60"
            >
              {saving ? 'Assigning Bed...' : 'Confirm Bed Assignment'}
            </button>
          </form>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleToggleCleaning}
              className="flex-1 py-2.5 px-3 rounded-xl border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center justify-center gap-1.5 min-h-[44px]"
            >
              <Sparkles className="w-4 h-4" />
              <span>{assignModalBed?.status === 'Cleaning' ? 'Mark Available' : 'Mark Cleaning'}</span>
            </button>
            <button
              type="button"
              onClick={() => navigate(`/add-patient?bedId=${assignModalBed?.id}`)}
              className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 min-h-[44px]"
            >
              <UserPlus className="w-4 h-4" />
              <span>New Patient Here</span>
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
};
