import React, { useState } from 'react';
import { Pill, Plus, CheckCircle, Clock, AlertTriangle } from 'lucide-react';
import { BottomSheet } from '../common/BottomSheet';

export const MedicationTable = ({ medications, onAddMedication }) => {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [route, setRoute] = useState('IV');
  const [status, setStatus] = useState('Given');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;

    onAddMedication({
      name,
      dose,
      route,
      status
    });

    setName('');
    setDose('');
    setIsAddOpen(false);
  };

  const getStatusBadge = (medStatus) => {
    switch (medStatus) {
      case 'Given':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
            <CheckCircle className="w-3 h-3" /> Given
          </span>
        );
      case 'Ongoing':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
            <Clock className="w-3 h-3 animate-spin" /> Ongoing
          </span>
        );
      case 'Due':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 animate-pulse">
            <Clock className="w-3 h-3" /> Due Soon
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
            {medStatus}
          </span>
        );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
          <Pill className="w-4 h-4 text-medical-600 dark:text-medical-400" />
          Medication Administration Chart
        </h4>
        <button
          onClick={() => setIsAddOpen(true)}
          className="flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-medical-600 hover:bg-medical-700 text-white shadow-sm transition-colors min-h-[38px]"
        >
          <Plus className="w-4 h-4" />
          <span>Add Drug</span>
        </button>
      </div>

      {medications.length === 0 ? (
        <div className="p-8 text-center text-slate-400 text-sm bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          No medications charted yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {medications.map((med) => (
            <div
              key={med.id}
              className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shadow-xs"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h5 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {med.name}
                  </h5>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {med.route}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Dose: <span className="font-semibold text-slate-700 dark:text-slate-200">{med.dose}</span> • Time: {med.time}
                </p>
                {med.givenBy && med.givenBy !== '-' && (
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Given by: {med.givenBy}
                  </p>
                )}
              </div>

              <div className="shrink-0 text-right">
                {getStatusBadge(med.status)}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Medication BottomSheet */}
      <BottomSheet
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        title="Chart New Medication"
        subtitle="Emergency drug administration record"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Medication Name (e.g. Inj. Noradrenaline, Tab. Aspirin) *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Drug name..."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-medical-500 min-h-[44px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Dose & Frequency *
              </label>
              <input
                type="text"
                required
                value={dose}
                onChange={(e) => setDose(e.target.value)}
                placeholder="e.g. 1g IV stat, 4mcg/min"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-medical-500 min-h-[44px]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Route
              </label>
              <select
                value={route}
                onChange={(e) => setRoute(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-medical-500 min-h-[44px]"
              >
                <option value="IV">IV (Intravenous)</option>
                <option value="Oral">Oral</option>
                <option value="IM">IM (Intramuscular)</option>
                <option value="SC">SC (Subcutaneous)</option>
                <option value="Nebulizer">Nebulization</option>
                <option value="Central Line">Central Line</option>
                <option value="Topical">Topical</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Initial Status
            </label>
            <div className="grid grid-cols-3 gap-2">
              {['Given', 'Ongoing', 'Due'].map((st) => (
                <button
                  type="button"
                  key={st}
                  onClick={() => setStatus(st)}
                  className={`py-2 px-3 text-xs font-bold rounded-xl border min-h-[44px] transition-all ${
                    status === st
                      ? 'bg-medical-600 text-white border-medical-600 shadow'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setIsAddOpen(false)}
              className="px-4 py-2.5 text-xs font-bold rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 text-xs font-bold rounded-xl bg-medical-600 hover:bg-medical-700 text-white shadow min-h-[44px]"
            >
              Save Medication
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
};

