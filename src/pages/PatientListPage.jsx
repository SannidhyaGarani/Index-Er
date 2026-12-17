import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../context/LanguageContext';
import { usePaginatedPatients } from '../hooks/usePatients';
import { PatientCard } from '../components/patient/PatientCard';
import { UpdateTriageModal } from '../components/patient/UpdateTriageModal';
import { Search, Plus, HeartPulse, RefreshCw } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';

export const PatientListPage = () => {
  const { currentUser } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedFilter, setSelectedFilter] = useState(() => {
    return searchParams.get('triage') || searchParams.get('filter') || 'All';
  });
  const [sortBy, setSortBy] = useState('arrival_asc');
  const [selectedTriagePatient, setSelectedTriagePatient] = useState(null);

  const serverFilter =
    selectedFilter === 'MyPatients' ? 'All' : selectedFilter;

  const { patients, loading, loadingMore, hasMore, error, loadMore, refresh } = usePaginatedPatients(
    currentUser?.departmentId,
    serverFilter,
    20
  );

  const filterChips = [
    { id: 'All', label: 'All Patients' },
    { id: 'Red', label: 'Red (Critical)' },
    { id: 'Orange', label: 'Orange' },
    { id: 'Yellow', label: 'Yellow' },
    { id: 'Green', label: 'Green' },
    { id: 'MLC', label: 'MLC Cases' },
    { id: 'MyPatients', label: 'My Patients' },
    { id: 'Observation', label: 'Observation' },
    { id: 'Outcomes', label: 'Outcomes' }
  ];

  const filteredPatients = patients.filter((patient) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      !q ||
      (patient.name || '').toLowerCase().includes(q) ||
      (patient.erNo || '').toLowerCase().includes(q) ||
      (patient.chiefComplaint || '').toLowerCase().includes(q) ||
      (patient.bed && patient.bed.toLowerCase().includes(q)) ||
      (patient.assignedPg || '').toLowerCase().includes(q);

    if (!matchesSearch) return false;

    if (selectedFilter === 'MyPatients') {
      return (
        patient.assignedPgUid === currentUser?.uid ||
        (patient.assignedPg || '').toLowerCase().includes((currentUser?.name || '').toLowerCase())
      );
    }

    return true;
  });

  const sortedPatients = [...filteredPatients].sort((a, b) => {
    if (sortBy === 'arrival_desc') {
      return (b.minutesInER || 0) - (a.minutesInER || 0);
    } else if (sortBy === 'arrival_asc') {
      return (a.minutesInER || 0) - (b.minutesInER || 0);
    } else if (sortBy === 'triage') {
      const order = { Red: 1, Orange: 2, Yellow: 3, Green: 4, Black: 5 };
      return (order[a.triageCategory] || 99) - (order[b.triageCategory] || 99);
    }
    return 0;
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:ring-2 focus:ring-medical-500 shadow-xs min-h-[44px]"
          />
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="px-3 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-300 min-h-[44px] hidden sm:block"
        >
          <option value="arrival_asc">Recently Arrived</option>
          <option value="arrival_desc">Time in ER (Longest First)</option>
          <option value="triage">Triage Priority (Red First)</option>
        </select>

        <button
          onClick={refresh}
          className="p-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 min-h-[44px] min-w-[44px] flex items-center justify-center"
          title="Refresh patient list"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>

        <button
          onClick={() => navigate('/add-patient')}
          className="hidden sm:flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-medical-600 hover:bg-medical-700 text-white font-bold text-xs shadow-sm min-h-[44px]"
        >
          <Plus className="w-4 h-4" />
          <span>New Patient</span>
        </button>
      </div>

      <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 -mx-2 px-2 sm:mx-0 sm:px-0">
        {filterChips.map((chip) => {
          const isSelected = selectedFilter === chip.id;
          return (
            <button
              key={chip.id}
              onClick={() => {
                setSelectedFilter(chip.id);
                setSearchParams(chip.id === 'All' ? {} : { filter: chip.id });
              }}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-bold transition-all min-h-[38px] ${
                isSelected
                  ? 'bg-medical-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50'
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 font-semibold">
          Error loading patients: {error}
        </div>
      )}

      <div className="flex items-center justify-between text-xs text-slate-500 font-semibold px-1">
        <span>
          Showing <span className="text-slate-900 dark:text-white font-bold">{sortedPatients.length}</span> patients
        </span>
        {selectedFilter !== 'All' && (
          <button
            onClick={() => {
              setSelectedFilter('All');
              setSearchParams({});
            }}
            className="text-medical-600 dark:text-medical-400 hover:underline"
          >
            Clear Filter
          </button>
        )}
      </div>

      <UpdateTriageModal
        isOpen={!!selectedTriagePatient}
        onClose={() => {
          setSelectedTriagePatient(null);
          refresh();
        }}
        patient={selectedTriagePatient}
      />

      {loading ? (
        <div className="space-y-3 animate-pulse">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
      ) : sortedPatients.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-3">
          <HeartPulse className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">
            No patients found matching filters
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Try adjusting your search terms or clearing your triage filter chips.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {sortedPatients.map((patient) => (
            <PatientCard
              key={patient.id}
              patient={patient}
              onUpdateTriage={(p) => setSelectedTriagePatient(p)}
            />
          ))}

          {hasMore && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                onClick={loadMore}
                disabled={loadingMore}
                className="px-6 py-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-medical-600 dark:text-medical-400 hover:bg-slate-50 min-h-[44px] disabled:opacity-50"
              >
                {loadingMore ? 'Loading more...' : 'Load More Patients'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
