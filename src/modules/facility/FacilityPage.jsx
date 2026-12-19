import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, limit } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useHospital } from '../../context/HospitalContext';
import { BottomSheet } from '../../components/common/BottomSheet';
import { Wrench, Sparkles, Shield, Shirt, Truck, Cpu, Plus, CheckCircle2 } from 'lucide-react';

const TABS = [
  { id: 'housekeeping', col: 'housekeepingTasks', label: 'Housekeeping & Beds', icon: Sparkles },
  { id: 'biomed', col: 'biomedRecords', label: 'Biomedical', icon: Cpu },
  { id: 'maint', col: 'maintWorkOrders', label: 'Maintenance & Fire', icon: Wrench },
  { id: 'security', col: 'securityLogs', label: 'Security & MLC Gate', icon: Shield },
  { id: 'laundry', col: 'laundryLinenLogs', label: 'Laundry & Linen', icon: Shirt },
  { id: 'transport', col: 'transportFuelLogs', label: 'Transport & Fuel', icon: Truck }
];

export const FacilityPage = () => {
  const { showToast } = useHospital();
  const [activeTab, setActiveTab] = useState('housekeeping');
  const [rows, setRows] = useState([]);
  const [isOpen, setIsOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [bedId, setBedId] = useState('');
  const [bmwColor, setBmwColor] = useState('Yellow');
  const [issuedCount, setIssuedCount] = useState(40);
  const [returnedCount, setReturnedCount] = useState(38);
  const [vehicleNo, setVehicleNo] = useState('MP-09-AB-1080');
  const [fuelLitres, setFuelLitres] = useState(25);
  const [mlcRefNo, setMlcRefNo] = useState('');

  const meta = TABS.find((t) => t.id === activeTab);

  useEffect(() => {
    return onSnapshot(query(collection(db, meta.col), limit(50)), (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => setRows([]));
  }, [meta.col]);

  const submit = async (e) => {
    e.preventDefault();
    let payload = {};
    if (activeTab === 'housekeeping') payload = { bedId, bmwBagColor: bmwColor, status: 'pending' };
    if (activeTab === 'laundry') payload = { issuedCount: Number(issuedCount), returnedCount: Number(returnedCount) };
    if (activeTab === 'transport') payload = { vehicleNo, fuelLitres: Number(fuelLitres) };
    if (activeTab === 'security') payload = { mlcRefNo, type: mlcRefNo ? 'mlc_police_intimation' : 'visitor_vehicle' };

    try {
      await callFunction('facilityLogEntry', { department: activeTab, title, payload });
      showToast(`${meta.label} entry saved`, 'success');
      setIsOpen(false);
      setTitle('');
    } catch (err) {
      showToast(err?.message || 'Save failed', 'error');
    }
  };

  const closeHkTask = async (task) => {
    try {
      const res = await callFunction('hkCloseTask', { taskId: task.id, checklistCompleted: true });
      showToast(res.bedFreed ? `Task closed — Bed ${task.bedId} is now AVAILABLE` : 'Cleaning task closed', 'success');
    } catch (err) {
      showToast(err?.message || 'Failed to close task', 'error');
    }
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14 text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white">Facility &amp; Support Departments</h1>
          <p className="text-slate-500">Biomedical, Maintenance/Fire, Housekeeping (bed release), Security/MLC gate, Laundry &amp; Transport</p>
        </div>
        <button onClick={() => setIsOpen(true)} className="px-4 py-2.5 rounded-2xl bg-medical-600 text-white font-bold flex items-center gap-1 min-h-[44px]"><Plus className="w-4 h-4" /> Log {meta.label.split(' ')[0]}</button>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.id} onClick={() => setActiveTab(t.id)} className={`px-3 py-2 rounded-xl font-bold whitespace-nowrap flex items-center gap-1.5 min-h-[40px] ${activeTab === t.id ? 'bg-medical-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'}`}>
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {rows.map((r) => (
          <div key={r.id} className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex justify-between items-start gap-2">
              <p className="font-bold text-sm">{r.title}</p>
              <span className={`uppercase text-[10px] font-bold px-2 py-0.5 rounded ${r.status === 'completed' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>{r.status}</span>
            </div>
            {r.bedId && <p className="font-mono text-indigo-600">Bed: {r.bedId} {r.bedFreed ? '→ AVAILABLE' : '(cleaning)'}</p>}
            {activeTab === 'laundry' && <p className="text-slate-500">Issued {r.issuedCount} / Returned {r.returnedCount} (Pending: {r.pendingCount})</p>}
            {activeTab === 'transport' && <p className="text-slate-500">{r.vehicleNo} • Fuel: {r.fuelLitres} L</p>}
            {r.mlcRefNo && <p className="text-red-600 font-bold">MLC Ref: {r.mlcRefNo}</p>}
            {activeTab === 'housekeeping' && r.status !== 'completed' && (
              <button onClick={() => closeHkTask(r)} className="w-full py-2 rounded-xl bg-emerald-600 text-white font-bold flex items-center justify-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Complete &amp; Free Bed</button>
            )}
          </div>
        ))}
        {rows.length === 0 && <div className="p-8 text-center text-slate-400 bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-300 md:col-span-3">No {meta.label} entries yet.</div>}
      </div>

      <BottomSheet isOpen={isOpen} onClose={() => setIsOpen(false)} title={`Log ${meta.label}`}>
        <form onSubmit={submit} className="space-y-2.5">
          <input required placeholder="Title / Task / Asset *" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          {activeTab === 'housekeeping' && (
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Bed ID (opt. for waste)" value={bedId} onChange={(e) => setBedId(e.target.value)} className="px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
              <select value={bmwColor} onChange={(e) => setBmwColor(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900"><option>Yellow</option><option>Red</option><option>White</option><option>Blue</option></select>
            </div>
          )}
          {activeTab === 'laundry' && (
            <div className="grid grid-cols-2 gap-2">
              <input type="number" placeholder="Issued" value={issuedCount} onChange={(e) => setIssuedCount(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
              <input type="number" placeholder="Returned" value={returnedCount} onChange={(e) => setReturnedCount(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            </div>
          )}
          {activeTab === 'transport' && (
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Vehicle No" value={vehicleNo} onChange={(e) => setVehicleNo(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
              <input type="number" placeholder="Fuel (L)" value={fuelLitres} onChange={(e) => setFuelLitres(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            </div>
          )}
          {activeTab === 'security' && <input placeholder="ER MLC Police Intimation Ref (opt.)" value={mlcRefNo} onChange={(e) => setMlcRefNo(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />}
          <button type="submit" className="w-full py-3 rounded-2xl bg-medical-600 text-white font-bold min-h-[44px]">Save</button>
        </form>
      </BottomSheet>
    </div>
  );
};
