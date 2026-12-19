import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, limit } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useHospital } from '../../context/HospitalContext';
import { BottomSheet } from '../../components/common/BottomSheet';
import { ShieldCheck, Plus, CheckCircle2 } from 'lucide-react';

export const TpaPage = () => {
  const { showToast } = useHospital();
  const [claims, setClaims] = useState([]);
  const [isNewOpen, setIsNewOpen] = useState(false);
  const [settleTarget, setSettleTarget] = useState(null);

  const [uhid, setUhid] = useState('');
  const [patientName, setPatientName] = useState('');
  const [payerName, setPayerName] = useState('Ayushman Bharat PM-JAY');
  const [scheme, setScheme] = useState('PM-JAY');
  const [policyNo, setPolicyNo] = useState('');
  const [estimatedAmount, setEstimatedAmount] = useState(25000);
  const [settledAmount, setSettledAmount] = useState(22000);
  const [tdsDeducted, setTdsDeducted] = useState(1000);

  useEffect(() => {
    return onSnapshot(query(collection(db, 'tpaClaims'), limit(50)), (s) => setClaims(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
  }, []);

  const now = Date.now();
  const ageing = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
  claims.forEach((c) => {
    if (c.status === 'settled' || c.status === 'rejected') return;
    const days = Math.max(0, Math.floor((now - new Date(c.submittedAtIso || now).getTime()) / 86400000));
    if (days <= 30) ageing['0-30'] += 1;
    else if (days <= 60) ageing['31-60'] += 1;
    else if (days <= 90) ageing['61-90'] += 1;
    else ageing['90+'] += 1;
  });

  const submitClaim = async (e) => {
    e.preventDefault();
    try {
      const res = await callFunction('tpaCreateClaim', {
        uhid: uhid.trim().toUpperCase(), patientName, payerName, scheme, policyNo, estimatedAmount: Number(estimatedAmount)
      });
      showToast(`Pre-auth ${res.claimNo} raised`, 'success');
      setIsNewOpen(false);
    } catch (err) {
      showToast(err?.message || 'Failed to create pre-auth', 'error');
    }
  };

  const advance = async (c, status, extra = {}) => {
    try {
      await callFunction('tpaUpdateClaim', { claimId: c.id, status, ...extra });
      showToast(`Claim moved to ${status}`, 'success');
    } catch (err) {
      showToast(err?.message || 'Update failed', 'error');
    }
  };

  const submitSettle = async (e) => {
    e.preventDefault();
    if (!settleTarget) return;
    await advance(settleTarget, 'settled', {
      claimedAmount: Number(settleTarget.claimedAmount || settleTarget.estimatedAmount),
      settledAmount: Number(settledAmount),
      tdsDeducted: Number(tdsDeducted)
    });
    setSettleTarget(null);
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14 text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2"><ShieldCheck className="w-6 h-6 text-indigo-600" /> Insurance, TPA &amp; Government Schemes</h1>
          <p className="text-slate-500">Pre-auth, enhancements, PM-JAY / CGHS packages, S3 checklist, settlement reconciliation &amp; ageing</p>
        </div>
        <button onClick={() => setIsNewOpen(true)} className="px-4 py-2.5 rounded-2xl bg-indigo-600 text-white font-bold flex items-center gap-1 min-h-[44px]"><Plus className="w-4 h-4" /> New Pre-Auth</button>
      </div>

      <div className="grid grid-cols-4 gap-2">
        {Object.entries(ageing).map(([bucket, cnt]) => (
          <div key={bucket} className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
            <p className="text-slate-500">{bucket} days</p>
            <p className="text-lg font-black text-indigo-600">{cnt}</p>
          </div>
        ))}
      </div>

      <div className="space-y-2.5">
        {claims.map((c) => (
          <div key={c.id} className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="font-bold text-sm">{c.claimNo} • {c.patientName} ({c.uhid})</p>
              <p className="text-slate-500">{c.payerName} ({c.scheme}) • Est/Claimed ₹{c.claimedAmount} • Policy: {c.policyNo}</p>
              {c.reconciliation && <p className="text-[11px] font-bold text-emerald-700">Settled ₹{c.reconciliation.settledAmount} | TDS ₹{c.reconciliation.tds} | Short ₹{c.reconciliation.shortPayment}</p>}
            </div>
            <div className="flex flex-wrap gap-1.5 items-center">
              <span className="uppercase text-[10px] font-bold px-2 py-1 rounded bg-indigo-50 text-indigo-700">{c.status}</span>
              {c.status === 'preauth_requested' && <button onClick={() => advance(c, 'preauth_approved', { approvedAmount: c.estimatedAmount })} className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold">Approve</button>}
              {c.status === 'preauth_approved' && <button onClick={() => advance(c, 'claim_submitted')} className="px-3 py-1.5 rounded-xl bg-blue-600 text-white font-bold">Submit Claim</button>}
              {c.status === 'claim_submitted' && <button onClick={() => setSettleTarget(c)} className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-bold flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Reconcile</button>}
            </div>
          </div>
        ))}
      </div>

      <BottomSheet isOpen={isNewOpen} onClose={() => setIsNewOpen(false)} title="Create Pre-Authorisation Request">
        <form onSubmit={submitClaim} className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="UHID *" value={uhid} onChange={(e) => setUhid(e.target.value)} className="px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
            <input required placeholder="Patient Name *" value={patientName} onChange={(e) => setPatientName(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input required placeholder="Payer / TPA *" value={payerName} onChange={(e) => setPayerName(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <select value={scheme} onChange={(e) => setScheme(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900"><option>PM-JAY</option><option>CGHS/ECHS</option><option>TPA</option><option>Corporate</option></select>
            <input required placeholder="Policy / Card No *" value={policyNo} onChange={(e) => setPolicyNo(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input type="number" placeholder="Estimate ₹" value={estimatedAmount} onChange={(e) => setEstimatedAmount(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          </div>
          <button type="submit" className="w-full py-3 rounded-2xl bg-indigo-600 text-white font-bold min-h-[44px]">Raise Pre-Auth</button>
        </form>
      </BottomSheet>

      <BottomSheet isOpen={Boolean(settleTarget)} onClose={() => setSettleTarget(null)} title={`Reconcile Settlement — ${settleTarget?.claimNo || ''}`}>
        <form onSubmit={submitSettle} className="space-y-2.5">
          <label className="space-y-1 block"><span>Settled Amount ₹</span><input type="number" value={settledAmount} onChange={(e) => setSettledAmount(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" /></label>
          <label className="space-y-1 block"><span>TDS Deducted ₹</span><input type="number" value={tdsDeducted} onChange={(e) => setTdsDeducted(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" /></label>
          <button type="submit" className="w-full py-3 rounded-2xl bg-emerald-600 text-white font-bold min-h-[44px]">Confirm Reconciliation</button>
        </form>
      </BottomSheet>
    </div>
  );
};
