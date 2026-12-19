import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, limit } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useHospital } from '../../context/HospitalContext';
import { BottomSheet } from '../../components/common/BottomSheet';
import { Droplets, Plus, ShieldAlert, ArrowRightLeft, RotateCcw } from 'lucide-react';

const GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const BloodBankPage = () => {
  const { showToast } = useHospital();
  const [units, setUnits] = useState([]);
  const [reactions, setReactions] = useState([]);
  const [isDonateOpen, setIsDonateOpen] = useState(false);
  const [issueTarget, setIssueTarget] = useState(null);
  const [reactTarget, setReactTarget] = useState(null);

  const [donorName, setDonorName] = useState('');
  const [age, setAge] = useState(28);
  const [mobile, setMobile] = useState('');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [bagNo, setBagNo] = useState('');
  const [donationDate, setDonationDate] = useState(new Date().toISOString().slice(0, 10));
  const [ttiReactive, setTtiReactive] = useState(false);

  const [patientUhid, setPatientUhid] = useState('');
  const [patientName, setPatientName] = useState('');
  const [recipientGroup, setRecipientGroup] = useState('O+');
  const [indication, setIndication] = useState('Acute anaemia');

  const [reactionType, setReactionType] = useState('febrile');
  const [severity, setSeverity] = useState('mild');
  const [symptoms, setSymptoms] = useState('');
  const [actionTaken, setActionTaken] = useState('Transfusion stopped, vitals monitored');

  useEffect(() => {
    const u1 = onSnapshot(query(collection(db, 'bloodUnits'), limit(80)), (s) => setUnits(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u2 = onSnapshot(query(collection(db, 'bloodReactions'), limit(30)), (s) => setReactions(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    return () => { u1(); u2(); };
  }, []);

  const today = new Date().toISOString().slice(0, 10);
  const availableCount = units.filter((u) => u.status === 'available').length;
  const nearExpiryCount = units.filter((u) => u.status === 'available' && u.expiryDate && (new Date(u.expiryDate) - new Date(today)) / 86400000 <= 7).length;

  const submitDonation = async (e) => {
    e.preventDefault();
    try {
      const screening = {
        hiv: ttiReactive ? 'reactive' : 'non_reactive',
        hbv: 'non_reactive',
        hcv: 'non_reactive',
        syphilis: 'non_reactive',
        malaria: 'non_reactive'
      };
      const res = await callFunction('bloodRegisterDonation', {
        donorName, age: Number(age), mobile, bloodGroup, donationDate, bagNo, screening,
        separateComponents: ['PRBC', 'FFP', 'Platelets']
      });
      showToast(res.screeningClear ? `Separated into ${res.unitIds.length} component units` : 'TTI reactive — donor bag quarantined', res.screeningClear ? 'success' : 'error');
      setIsDonateOpen(false);
    } catch (err) {
      showToast(err?.message || 'Donation failed', 'error');
    }
  };

  const submitIssue = async (e) => {
    e.preventDefault();
    if (!issueTarget) return;
    try {
      await callFunction('bloodIssueUnit', {
        unitId: issueTarget.id, patientUhid: patientUhid.trim().toUpperCase(), patientName,
        recipientGroup, crossMatchStatus: 'compatible', indication
      });
      showToast(`Issued ${issueTarget.bagNo} atomically`, 'success');
      setIssueTarget(null);
    } catch (err) {
      showToast(err?.message || 'Issue blocked (compatibility/status)', 'error');
    }
  };

  const handleReturn = async (u) => {
    const reason = window.prompt('Reason for unit return:');
    if (!reason) return;
    try {
      await callFunction('bloodReturnUnit', { unitId: u.id, reason, quarantine: true });
      showToast('Unit returned & quarantined for inspection', 'success');
    } catch (err) {
      showToast(err?.message || 'Return failed', 'error');
    }
  };

  const submitReaction = async (e) => {
    e.preventDefault();
    if (!reactTarget) return;
    try {
      await callFunction('bloodLogReaction', {
        unitId: reactTarget.id, patientUhid: reactTarget.issuedToUhid || 'UNKNOWN',
        reactionType, severity, symptoms, actionTaken
      });
      showToast('Transfusion reaction logged & alerted', 'success');
      setReactTarget(null);
    } catch (err) {
      showToast(err?.message || 'Reaction log failed', 'error');
    }
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14 text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Droplets className="w-6 h-6 text-red-600" /> Blood Bank &amp; Transfusion Medicine
          </h1>
          <p className="text-slate-500">Donor register, TTI screening, component separation, expiry alerts, cross-match issue &amp; reaction log</p>
        </div>
        <button onClick={() => setIsDonateOpen(true)} className="px-4 py-2.5 rounded-2xl bg-red-600 text-white font-bold flex items-center gap-1 min-h-[44px]">
          <Plus className="w-4 h-4" /> Log Donation
        </button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-slate-500">Available Units</p><p className="text-xl font-black text-emerald-600">{availableCount}</p></div>
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200"><p className="text-amber-600 font-bold">Expiring &le;7 Days</p><p className="text-xl font-black text-amber-600">{nearExpiryCount}</p></div>
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-red-200"><p className="text-red-600 font-bold">Reactions Logged</p><p className="text-xl font-black text-red-600">{reactions.length}</p></div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {units.map((u) => {
          const isExp = u.expiryDate && u.expiryDate < today;
          return (
            <div key={u.id} className={`p-4 rounded-3xl bg-white dark:bg-slate-900 border ${isExp ? 'border-red-400' : 'border-slate-200 dark:border-slate-800'} space-y-2`}>
              <div className="flex justify-between items-center">
                <span className="font-black text-base text-red-600">{u.bloodGroup} <span className="text-xs font-bold text-slate-600 dark:text-slate-300">• {u.component}</span></span>
                <span className={`uppercase text-[10px] font-bold px-2 py-0.5 rounded ${u.status === 'available' ? 'bg-emerald-100 text-emerald-700' : u.status === 'issued' ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-700'}`}>{u.status}</span>
              </div>
              <p className="font-mono text-[11px] text-slate-500">Bag: {u.bagNo} | Exp: {u.expiryDate} {isExp && '(EXPIRED)'}</p>
              {u.issuedToUhid && <p className="text-[11px] font-bold text-indigo-600">Issued to {u.issuedToName} ({u.issuedToUhid})</p>}
              <div className="flex gap-1.5 pt-1">
                {u.status === 'available' && !isExp && (
                  <button onClick={() => { setIssueTarget(u); setRecipientGroup(u.bloodGroup); }} className="flex-1 py-1.5 rounded-xl bg-red-600 text-white font-bold flex items-center justify-center gap-1"><ArrowRightLeft className="w-3.5 h-3.5" /> Issue</button>
                )}
                {u.status === 'issued' && (
                  <>
                    <button onClick={() => handleReturn(u)} className="flex-1 py-1.5 rounded-xl border border-slate-300 font-bold flex items-center justify-center gap-1"><RotateCcw className="w-3.5 h-3.5" /> Return</button>
                    <button onClick={() => setReactTarget(u)} className="flex-1 py-1.5 rounded-xl border border-red-300 text-red-600 font-bold flex items-center justify-center gap-1"><ShieldAlert className="w-3.5 h-3.5" /> Reaction</button>
                  </>
                )}
              </div>
            </div>
          );
        })}
        {units.length === 0 && <div className="p-8 text-center text-slate-400 bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-300 md:col-span-3">No blood component units in inventory yet.</div>}
      </div>

      <BottomSheet isOpen={isDonateOpen} onClose={() => setIsDonateOpen(false)} title="Register Donation & Screen">
        <form onSubmit={submitDonation} className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="Donor Name *" value={donorName} onChange={(e) => setDonorName(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input required type="number" min={18} max={65} placeholder="Age" value={age} onChange={(e) => setAge(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input required placeholder="Mobile *" value={mobile} onChange={(e) => setMobile(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <select value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">{GROUPS.map((g) => <option key={g}>{g}</option>)}</select>
            <input required placeholder="Bag No *" value={bagNo} onChange={(e) => setBagNo(e.target.value)} className="px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
            <input required type="date" value={donationDate} onChange={(e) => setDonationDate(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          </div>
          <label className="flex items-center gap-2 text-red-600 font-bold"><input type="checkbox" checked={ttiReactive} onChange={(e) => setTtiReactive(e.target.checked)} /> Simulate TTI Reactive (quarantine test)</label>
          <button type="submit" className="w-full py-3 rounded-2xl bg-red-600 text-white font-bold min-h-[44px]">Screen &amp; Separate Components</button>
        </form>
      </BottomSheet>

      <BottomSheet isOpen={Boolean(issueTarget)} onClose={() => setIssueTarget(null)} title={`Cross-match & Issue ${issueTarget?.bagNo || ''}`}>
        <form onSubmit={submitIssue} className="space-y-2.5">
          <input required placeholder="Recipient UHID *" value={patientUhid} onChange={(e) => setPatientUhid(e.target.value)} className="w-full px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
          <input required placeholder="Recipient Name *" value={patientName} onChange={(e) => setPatientName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <select value={recipientGroup} onChange={(e) => setRecipientGroup(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">{GROUPS.map((g) => <option key={g}>{g}</option>)}</select>
          <input required placeholder="Indication *" value={indication} onChange={(e) => setIndication(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <button type="submit" className="w-full py-3 rounded-2xl bg-red-600 text-white font-bold min-h-[44px]">Confirm Compatible Issue</button>
        </form>
      </BottomSheet>

      <BottomSheet isOpen={Boolean(reactTarget)} onClose={() => setReactTarget(null)} title="Log Transfusion Reaction">
        <form onSubmit={submitReaction} className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <select value={reactionType} onChange={(e) => setReactionType(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
              <option value="febrile">Febrile</option><option value="allergic">Allergic</option><option value="haemolytic">Haemolytic</option><option value="taco">TACO</option><option value="trali">TRALI</option><option value="other">Other</option>
            </select>
            <select value={severity} onChange={(e) => setSeverity(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
              <option value="mild">Mild</option><option value="moderate">Moderate</option><option value="severe">Severe</option>
            </select>
          </div>
          <textarea required rows={2} placeholder="Symptoms observed *" value={symptoms} onChange={(e) => setSymptoms(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <textarea required rows={2} placeholder="Action taken *" value={actionTaken} onChange={(e) => setActionTaken(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <button type="submit" className="w-full py-3 rounded-2xl bg-red-700 text-white font-bold min-h-[44px]">Report Reaction</button>
        </form>
      </BottomSheet>
    </div>
  );
};
