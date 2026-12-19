import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, query, limit } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useHospital } from '../../context/HospitalContext';
import { Scissors, Plus } from 'lucide-react';
import { BottomSheet } from '../../components/common/BottomSheet';

export const OtPage = () => {
  const { showToast } = useHospital();
  const [cases, setCases] = useState([]);
  const [isBookOpen, setIsBookOpen] = useState(false);
  const [active, setActive] = useState(null);

  const [uhid, setUhid] = useState('');
  const [patientName, setPatientName] = useState('');
  const [theatre, setTheatre] = useState('OT-1');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('11:00');
  const [procedure, setProcedure] = useState('');
  const [surgeonName, setSurgeonName] = useState('');
  const [anaesthetistName, setAnaesthetistName] = useState('');
  const [priority, setPriority] = useState('elective');

  const [opNote, setOpNote] = useState('');
  const [implantItem, setImplantItem] = useState('');
  const [implantBatch, setImplantBatch] = useState('');

  useEffect(() => {
    const q = query(collection(db, 'otCases'), limit(40));
    return onSnapshot(q, (snap) => setCases(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
  }, []);

  const bookCase = async (e) => {
    e.preventDefault();
    try {
      await callFunction('otSchedule', { uhid: uhid.trim().toUpperCase(), patientName, theatre, date, startTime, endTime, procedure, surgeonName, anaesthetistName, priority });
      showToast('OT slot booked', 'success');
      setIsBookOpen(false);
    } catch (err) {
      showToast(err?.message || 'OT booking failed', 'error');
    }
  };

  const toggleWho = async (c, key) => {
    const next = { signIn: Boolean(c.who?.signIn), timeOut: Boolean(c.who?.timeOut), signOut: Boolean(c.who?.signOut), [key]: !c.who?.[key] };
    await callFunction('otUpdateCase', { otCaseId: c.id, who: next });
    setActive({ ...c, who: next });
  };

  const completeCase = async () => {
    if (!active) return;
    try {
      await callFunction('otUpdateCase', {
        otCaseId: active.id,
        status: 'completed',
        operationNote: opNote.trim() || undefined,
        implants: implantItem ? [{ item: implantItem, batchNo: implantBatch || 'BATCH-NA', qty: 1, unitPrice: 0 }] : undefined
      });
      showToast('OT case completed & operation note signed', 'success');
      setActive(null);
      setOpNote('');
      setImplantItem('');
    } catch (err) {
      showToast(err?.message || 'Completion blocked — finish WHO checklist', 'error');
    }
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14 text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Scissors className="w-6 h-6 text-indigo-600" /> Operation Theatre (OT)
          </h1>
          <p className="text-slate-500">Conflict-checked scheduling, WHO checklist, anaesthesia/op notes, batch implants &amp; utilisation</p>
        </div>
        <button onClick={() => setIsBookOpen(true)} className="px-4 py-2.5 rounded-2xl bg-indigo-600 text-white font-bold flex items-center gap-1 min-h-[44px]">
          <Plus className="w-4 h-4" /> Book OT
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {cases.map((c) => (
          <div key={c.id} className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
            <div className="flex justify-between font-bold">
              <span className="font-mono text-indigo-600">{c.theatre} • {c.startTime}-{c.endTime}</span>
              <span className="uppercase text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{c.status}</span>
            </div>
            <p className="font-bold text-sm">{c.procedure}</p>
            <p className="text-slate-500">{c.patientName} ({c.uhid}) • {c.date}</p>
            <p className="text-[11px] text-slate-500">Surgeon: {c.surgeonName} | Anaes: {c.anaesthetistName}</p>
            <div className="flex gap-1 text-[10px] font-bold">
              {['signIn', 'timeOut', 'signOut'].map((k) => (
                <span key={k} className={`px-2 py-0.5 rounded ${c.who?.[k] ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{k}</span>
              ))}
            </div>
            <button onClick={() => setActive(c)} className="w-full py-2 rounded-xl border border-indigo-300 text-indigo-700 font-bold">Open WHO / Op Note</button>
          </div>
        ))}
      </div>

      <BottomSheet isOpen={isBookOpen} onClose={() => setIsBookOpen(false)} title="Schedule OT Case">
        <form onSubmit={bookCase} className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="UHID *" value={uhid} onChange={(e) => setUhid(e.target.value)} className="px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
            <input required placeholder="Patient Name *" value={patientName} onChange={(e) => setPatientName(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <select value={theatre} onChange={(e) => setTheatre(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
              <option>OT-1</option><option>OT-2</option><option>OT-3</option><option>OT-4</option><option>Emergency OT</option>
            </select>
            <select value={priority} onChange={(e) => setPriority(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
              <option value="elective">Elective</option><option value="urgent">Urgent</option><option value="emergency">Emergency</option>
            </select>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <div className="flex gap-1">
              <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-1/2 px-2 py-2 rounded-xl border border-slate-300 bg-transparent" />
              <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="w-1/2 px-2 py-2 rounded-xl border border-slate-300 bg-transparent" />
            </div>
            <input required placeholder="Surgeon Name *" value={surgeonName} onChange={(e) => setSurgeonName(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input required placeholder="Anaesthetist *" value={anaesthetistName} onChange={(e) => setAnaesthetistName(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          </div>
          <input required placeholder="Procedure Name *" value={procedure} onChange={(e) => setProcedure(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <button type="submit" className="w-full py-3 rounded-2xl bg-indigo-600 text-white font-bold min-h-[44px]">Book OT Slot</button>
        </form>
      </BottomSheet>

      <BottomSheet isOpen={Boolean(active)} onClose={() => setActive(null)} title={active ? `${active.theatre} — ${active.procedure}` : 'OT Case'}>
        {active && (
          <div className="space-y-3">
            <p className="font-bold">WHO Surgical Safety Checklist</p>
            <div className="flex gap-2">
              {['signIn', 'timeOut', 'signOut'].map((k) => (
                <button key={k} type="button" onClick={() => toggleWho(active, k)} className={`flex-1 py-2 rounded-xl font-bold capitalize ${active.who?.[k] ? 'bg-emerald-600 text-white' : 'border border-slate-300'}`}>
                  {k}
                </button>
              ))}
            </div>
            <textarea rows={3} placeholder="Operation Note (signed on completion)..." value={opNote} onChange={(e) => setOpNote(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Implant / Consumable" value={implantItem} onChange={(e) => setImplantItem(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
              <input placeholder="Batch Number" value={implantBatch} onChange={(e) => setImplantBatch(e.target.value)} className="px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
            </div>
            <button type="button" onClick={completeCase} className="w-full py-3 rounded-2xl bg-emerald-600 text-white font-bold min-h-[44px]">Complete Case &amp; Sign Op Note</button>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
