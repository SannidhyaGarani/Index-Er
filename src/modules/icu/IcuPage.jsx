import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, query, limit } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useHospital } from '../../context/HospitalContext';
import { HeartPulse } from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip } from 'recharts';

const NICU_SAMPLE = [
  { day: 'D1', weightKg: 1.85 },
  { day: 'D4', weightKg: 1.79 },
  { day: 'D7', weightKg: 1.92 },
  { day: 'D14', weightKg: 2.18 }
];

export const IcuPage = () => {
  const { showToast } = useHospital();
  const [unit, setUnit] = useState('ICU');
  const [uhid, setUhid] = useState('');
  const [entryType, setEntryType] = useState('ventilator');
  const [note, setNote] = useState('');
  const [entries, setEntries] = useState([]);

  // Score calculator
  const [eye, setEye] = useState(4);
  const [verbal, setVerbal] = useState(5);
  const [motor, setMotor] = useState(6);
  const [pao2Fio2, setPao2Fio2] = useState(280);
  const [platelets, setPlatelets] = useState(110);
  const [vapChecked, setVapChecked] = useState({ headEnd30: false, oralCare: false, sedationVacation: false });
  const [clabsiChecked, setClabsiChecked] = useState({ handHygiene: false, chgPrep: false, dailyReview: false });
  const [cautiChecked, setCautiChecked] = useState({ closedSystem: false, belowBladder: false, dailyNeed: false });

  useEffect(() => {
    const q = query(collection(db, 'icuEntries'), limit(40));
    return onSnapshot(q, (snap) => setEntries(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
  }, []);

  const gcsTotal = Number(eye) + Number(verbal) + Number(motor);
  const sofaQuick = (pao2Fio2 < 200 ? 3 : pao2Fio2 < 300 ? 2 : 1) + (platelets < 100 ? 2 : platelets < 150 ? 1 : 0);

  const saveEntry = async (e) => {
    e.preventDefault();
    try {
      await callFunction('icuAddEntry', {
        uhid: uhid.trim().toUpperCase(),
        unit,
        entryType,
        data:
          entryType === 'bundle'
            ? { vap: vapChecked, clabsi: clabsiChecked, cauti: cautiChecked }
            : entryType === 'scores'
            ? { gcs: gcsTotal, sofaQuick, pao2Fio2, platelets }
            : { summary: note }
      });
      showToast(`${unit} ${entryType} entry recorded`, 'success');
      setNote('');
    } catch (err) {
      showToast(err?.message || 'Save failed', 'error');
    }
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14 text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <HeartPulse className="w-6 h-6 text-red-600" /> Critical Care (ICU / NICU / PICU / CCU / HDU)
          </h1>
          <p className="text-slate-500">Hourly flowsheets, ventilator &amp; infusion logs, GCS/SOFA/APACHE II/Apgar, bundles &amp; family updates</p>
        </div>
        <select value={unit} onChange={(e) => setUnit(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold">
          <option>ICU</option><option>NICU</option><option>PICU</option><option>CCU</option><option>HDU</option>
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form onSubmit={saveEntry} className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-3">
          <h2 className="font-bold text-sm">Record Critical Care Entry</h2>
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="Patient UHID *" value={uhid} onChange={(e) => setUhid(e.target.value)} className="px-3 py-2 font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            <select value={entryType} onChange={(e) => setEntryType(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
              <option value="flowsheet">Hourly Flowsheet</option>
              <option value="ventilator">Ventilator Settings</option>
              <option value="infusion">Infusion / Syringe Pump</option>
              <option value="lines_tubes">Lines &amp; Tubes</option>
              <option value="scores">Scores (GCS/SOFA/APACHE II/Apgar)</option>
              <option value="bundle">VAP / CLABSI / CAUTI Bundle</option>
              <option value="family_update">Family Update Log</option>
            </select>
          </div>

          {entryType === 'scores' && (
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 space-y-2">
              <p className="font-bold">GCS: <span className="text-red-600">{gcsTotal}/15</span> • Quick SOFA: <span className="text-medical-600">{sofaQuick}</span></p>
              <div className="grid grid-cols-3 gap-2">
                <label>E<input type="number" min={1} max={4} value={eye} onChange={(e) => setEye(Number(e.target.value))} className="w-full px-2 py-1 border rounded" /></label>
                <label>V<input type="number" min={1} max={5} value={verbal} onChange={(e) => setVerbal(Number(e.target.value))} className="w-full px-2 py-1 border rounded" /></label>
                <label>M<input type="number" min={1} max={6} value={motor} onChange={(e) => setMotor(Number(e.target.value))} className="w-full px-2 py-1 border rounded" /></label>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label>PaO2/FiO2<input type="number" value={pao2Fio2} onChange={(e) => setPao2Fio2(Number(e.target.value))} className="w-full px-2 py-1 border rounded" /></label>
                <label>Platelets<input type="number" value={platelets} onChange={(e) => setPlatelets(Number(e.target.value))} className="w-full px-2 py-1 border rounded" /></label>
              </div>
            </div>
          )}

          {entryType === 'bundle' && (
            <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/40 text-[11px]">
              <div>
                <p className="font-bold mb-1">VAP Bundle</p>
                <label className="flex gap-1"><input type="checkbox" checked={vapChecked.headEnd30} onChange={(e) => setVapChecked({ ...vapChecked, headEnd30: e.target.checked })} /> HOB 30°</label>
                <label className="flex gap-1"><input type="checkbox" checked={vapChecked.oralCare} onChange={(e) => setVapChecked({ ...vapChecked, oralCare: e.target.checked })} /> CHG Oral</label>
                <label className="flex gap-1"><input type="checkbox" checked={vapChecked.sedationVacation} onChange={(e) => setVapChecked({ ...vapChecked, sedationVacation: e.target.checked })} /> Sedation break</label>
              </div>
              <div>
                <p className="font-bold mb-1">CLABSI</p>
                <label className="flex gap-1"><input type="checkbox" checked={clabsiChecked.handHygiene} onChange={(e) => setClabsiChecked({ ...clabsiChecked, handHygiene: e.target.checked })} /> Hand wash</label>
                <label className="flex gap-1"><input type="checkbox" checked={clabsiChecked.chgPrep} onChange={(e) => setClabsiChecked({ ...clabsiChecked, chgPrep: e.target.checked })} /> CHG prep</label>
                <label className="flex gap-1"><input type="checkbox" checked={clabsiChecked.dailyReview} onChange={(e) => setClabsiChecked({ ...clabsiChecked, dailyReview: e.target.checked })} /> Line review</label>
              </div>
              <div>
                <p className="font-bold mb-1">CAUTI</p>
                <label className="flex gap-1"><input type="checkbox" checked={cautiChecked.closedSystem} onChange={(e) => setCautiChecked({ ...cautiChecked, closedSystem: e.target.checked })} /> Closed drain</label>
                <label className="flex gap-1"><input type="checkbox" checked={cautiChecked.belowBladder} onChange={(e) => setCautiChecked({ ...cautiChecked, belowBladder: e.target.checked })} /> Below bladder</label>
                <label className="flex gap-1"><input type="checkbox" checked={cautiChecked.dailyNeed} onChange={(e) => setCautiChecked({ ...cautiChecked, dailyNeed: e.target.checked })} /> Need check</label>
              </div>
            </div>
          )}

          {entryType !== 'scores' && entryType !== 'bundle' && (
            <textarea rows={3} required placeholder="e.g. Mode SIMV, FiO2 45%, PEEP 8, TV 420 mL / Noradrenaline 0.1 mcg/kg/min..." value={note} onChange={(e) => setNote(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
          )}

          <button type="submit" className="w-full py-3 rounded-2xl bg-red-600 text-white font-bold min-h-[44px]">Save Append-Only Entry</button>
        </form>

        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-2">
            <h2 className="font-bold text-sm">NICU Growth Trend (Weight kg)</h2>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={NICU_SAMPLE}>
                  <XAxis dataKey="day" fontSize={11} />
                  <YAxis domain={[1.5, 2.5]} fontSize={11} />
                  <Tooltip />
                  <Line type="monotone" dataKey="weightKg" stroke="#0284c7" strokeWidth={2.5} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 p-4 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-2 max-h-60 overflow-y-auto">
            <p className="font-bold text-sm">Recent Entries ({entries.length})</p>
            {entries.map((e) => (
              <div key={e.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50">
                <span className="font-mono font-bold text-red-600">{e.unit} • {e.entryType}</span> — <span className="font-mono">{e.uhid}</span>
                <p className="text-slate-500 truncate">{e.data?.summary || JSON.stringify(e.data)}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
