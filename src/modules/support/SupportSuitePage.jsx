import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, limit } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useHospital } from '../../context/HospitalContext';
import { BottomSheet } from '../../components/common/BottomSheet';
import { Utensils, ShieldCheck, Ambulance, Activity, Bug, Archive, Plus } from 'lucide-react';

const TABS = [
  { id: 'dietary', col: 'dietOrders', label: 'Dietary & Kitchen', icon: Utensils },
  { id: 'cssd', col: 'cssdCycles', label: 'CSSD Sterilisation', icon: ShieldCheck },
  { id: 'mortuary', col: 'mortuaryRegister', label: 'Mortuary & MLC', icon: Archive },
  { id: 'ambulance', col: 'ambulanceTrips', label: 'Ambulance Fleet', icon: Ambulance },
  { id: 'physio_dialysis', col: 'therapySessions', label: 'Physio & Dialysis', icon: Activity },
  { id: 'infection_control', col: 'haiSurveillance', label: 'Infection Control', icon: Bug }
];

export const SupportSuitePage = () => {
  const { showToast } = useHospital();
  const [activeTab, setActiveTab] = useState('dietary');
  const [items, setItems] = useState([]);
  const [isOpen, setIsOpen] = useState(false);

  const [uhid, setUhid] = useState('');
  const [title, setTitle] = useState('');
  const [dietType, setDietType] = useState('Diabetic');
  const [ward, setWard] = useState('Medicine Ward A');
  const [chemInd, setChemInd] = useState('pass');
  const [bioInd, setBioInd] = useState('pass');
  const [isMlc, setIsMlc] = useState(false);
  const [policeNoc, setPoliceNoc] = useState(false);
  const [handoverReq, setHandoverReq] = useState(false);
  const [vehicleNo, setVehicleNo] = useState('MP-09-AB-1080');
  const [odoStart, setOdoStart] = useState(12000);
  const [odoEnd, setOdoEnd] = useState(12018);
  const [serviceType, setServiceType] = useState('Dialysis');
  const [haiType, setHaiType] = useState('CAUTI');
  const [isolationType, setIsolationType] = useState('Contact');

  const meta = TABS.find((t) => t.id === activeTab);

  useEffect(() => {
    const q = query(collection(db, meta.col), limit(50));
    return onSnapshot(q, (s) => setItems(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => setItems([]));
  }, [meta.col]);

  const submit = async (e) => {
    e.preventDefault();
    let payload = {};
    if (activeTab === 'dietary') payload = { dietType, ward, active: true };
    if (activeTab === 'cssd') payload = { cycleType: 'steam_autoclave', chemicalIndicator: chemInd, biologicalIndicator: bioInd };
    if (activeTab === 'mortuary') payload = { isMlc, policeNocReceived: policeNoc, handoverRequested: handoverReq };
    if (activeTab === 'ambulance') payload = { vehicleNo, odometerStart: Number(odoStart), odometerEnd: Number(odoEnd) };
    if (activeTab === 'physio_dialysis') payload = { serviceType, status: 'scheduled' };
    if (activeTab === 'infection_control') payload = { haiType, isolationType, ward };

    try {
      const res = await callFunction('supportCreateEntry', { category: activeTab, uhid: uhid.trim().toUpperCase(), title, payload });
      showToast(activeTab === 'cssd' ? `Cycle saved (${res.released ? 'RELEASED' : 'HELD — Indicator Failed'})` : `${meta.label} entry recorded`, 'success');
      setIsOpen(false);
      setTitle('');
    } catch (err) {
      showToast(err?.message || 'Save failed', 'error');
    }
  };

  // Kitchen meal count summary for Dietary tab
  const kitchenCounts = activeTab === 'dietary'
    ? items.reduce((acc, i) => {
        if (i.active !== false && i.dietType && i.dietType !== 'NPO') acc[i.dietType] = (acc[i.dietType] || 0) + 1;
        return acc;
      }, {})
    : {};

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14 text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white">Clinical Support Suite</h1>
          <p className="text-slate-500">Dietary, CSSD, Mortuary/MLC, Ambulance, Physiotherapy/Dialysis &amp; Infection Control (HAI)</p>
        </div>
        <button onClick={() => setIsOpen(true)} className="px-4 py-2.5 rounded-2xl bg-medical-600 text-white font-bold flex items-center gap-1 min-h-[44px]">
          <Plus className="w-4 h-4" /> Add {meta.label.split(' ')[0]}
        </button>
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

      {activeTab === 'dietary' && Object.keys(kitchenCounts).length > 0 && (
        <div className="flex flex-wrap gap-2 p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200">
          <span className="font-bold text-amber-800 dark:text-amber-300">Kitchen Meal Slip Totals:</span>
          {Object.entries(kitchenCounts).map(([diet, cnt]) => (
            <span key={diet} className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 font-bold border border-amber-200">{diet}: {cnt}</span>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {items.map((item) => (
          <div key={item.id} className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
            <p className="font-bold text-sm">{item.title}</p>
            {item.uhid && <p className="font-mono text-indigo-600">{item.uhid}</p>}
            {activeTab === 'dietary' && <p className="text-slate-500">{item.dietType} • {item.ward}</p>}
            {activeTab === 'cssd' && <p className={`font-bold ${item.released ? 'text-emerald-600' : 'text-red-600'}`}>Chem: {item.chemicalIndicator} | Bio: {item.biologicalIndicator} • {item.released ? 'RELEASED' : 'QUARANTINED'}</p>}
            {activeTab === 'mortuary' && <p className="text-slate-500">{item.isMlc ? 'MLC Case' : 'Non-MLC'} • NOC: {item.policeNocReceived ? 'Received' : 'Pending'}</p>}
            {activeTab === 'ambulance' && <p className="text-slate-500">{item.vehicleNo} • Distance: {item.distanceKm ?? 0} km</p>}
            {activeTab === 'physio_dialysis' && <p className="text-slate-500">{item.serviceType} • {item.status}</p>}
            {activeTab === 'infection_control' && <p className="font-bold text-rose-600">{item.haiType} • Isolation: {item.isolationType} ({item.ward})</p>}
          </div>
        ))}
        {items.length === 0 && <div className="p-8 text-center text-slate-400 bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-300 md:col-span-3">No {meta.label} records yet.</div>}
      </div>

      <BottomSheet isOpen={isOpen} onClose={() => setIsOpen(false)} title={`New ${meta.label} Record`}>
        <form onSubmit={submit} className="space-y-2.5">
          <input required placeholder="Title / Summary / Set Name *" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          {activeTab !== 'cssd' && <input placeholder="UHID (optional for fleet)" value={uhid} onChange={(e) => setUhid(e.target.value)} className="w-full px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />}

          {activeTab === 'dietary' && (
            <div className="grid grid-cols-2 gap-2">
              <select value={dietType} onChange={(e) => setDietType(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
                <option>Regular</option><option>Diabetic</option><option>Renal</option><option>Low Salt</option><option>Soft / Liquid</option><option>NPO</option>
              </select>
              <input placeholder="Ward" value={ward} onChange={(e) => setWard(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            </div>
          )}

          {activeTab === 'cssd' && (
            <div className="grid grid-cols-2 gap-2">
              <select value={chemInd} onChange={(e) => setChemInd(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
                <option value="pass">Chemical: Pass</option><option value="fail">Chemical: Fail</option>
              </select>
              <select value={bioInd} onChange={(e) => setBioInd(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
                <option value="pass">Biological: Pass</option><option value="pending">Biological: Pending</option><option value="fail">Biological: Fail</option>
              </select>
            </div>
          )}

          {activeTab === 'mortuary' && (
            <div className="space-y-1.5">
              <label className="flex items-center gap-2 font-bold"><input type="checkbox" checked={isMlc} onChange={(e) => setIsMlc(e.target.checked)} /> MLC Case</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={policeNoc} onChange={(e) => setPoliceNoc(e.target.checked)} /> Police NOC / PM clearance received</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={handoverReq} onChange={(e) => setHandoverReq(e.target.checked)} /> Request immediate handover</label>
            </div>
          )}

          {activeTab === 'ambulance' && (
            <div className="grid grid-cols-3 gap-2">
              <input placeholder="Vehicle No" value={vehicleNo} onChange={(e) => setVehicleNo(e.target.value)} className="px-2 py-2 rounded-xl border border-slate-300 bg-transparent" />
              <input type="number" placeholder="Odo Start" value={odoStart} onChange={(e) => setOdoStart(e.target.value)} className="px-2 py-2 rounded-xl border border-slate-300 bg-transparent" />
              <input type="number" placeholder="Odo End" value={odoEnd} onChange={(e) => setOdoEnd(e.target.value)} className="px-2 py-2 rounded-xl border border-slate-300 bg-transparent" />
            </div>
          )}

          {activeTab === 'physio_dialysis' && (
            <select value={serviceType} onChange={(e) => setServiceType(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
              <option>Dialysis</option><option>Physiotherapy</option>
            </select>
          )}

          {activeTab === 'infection_control' && (
            <div className="grid grid-cols-2 gap-2">
              <select value={haiType} onChange={(e) => setHaiType(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
                <option>CLABSI</option><option>CAUTI</option><option>VAP</option><option>SSI</option><option>MDRO</option>
              </select>
              <select value={isolationType} onChange={(e) => setIsolationType(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
                <option>Contact</option><option>Droplet</option><option>Airborne</option>
              </select>
            </div>
          )}

          <button type="submit" className="w-full py-3 rounded-2xl bg-medical-600 text-white font-bold min-h-[44px]">Save Record</button>
        </form>
      </BottomSheet>
    </div>
  );
};
