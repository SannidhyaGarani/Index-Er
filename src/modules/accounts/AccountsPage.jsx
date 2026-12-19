import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, limit } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useHospital } from '../../context/HospitalContext';
import { BottomSheet } from '../../components/common/BottomSheet';
import { Landmark, Plus, Download, Calculator } from 'lucide-react';

export const AccountsPage = () => {
  const { showToast } = useHospital();
  const [tab, setTab] = useState('journals');
  const [journals, setJournals] = useState([]);
  const [payouts, setPayouts] = useState([]);
  const [claims, setClaims] = useState([]);
  const [modal, setModal] = useState(null);

  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [costCentre, setCostCentre] = useState('CC-MED-01');
  const [narration, setNarration] = useState('IPD settlement receipt');
  const [amount, setAmount] = useState(25000);
  const [doctorName, setDoctorName] = useState('');
  const [dept, setDept] = useState('Cardiology');
  const [grossBilled, setGrossBilled] = useState(200000);
  const [sharePct, setSharePct] = useState(30);

  useEffect(() => {
    const u1 = onSnapshot(query(collection(db, 'journalEntries'), limit(60)), (s) => setJournals(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u2 = onSnapshot(query(collection(db, 'doctorPayouts'), limit(40)), (s) => setPayouts(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u3 = onSnapshot(query(collection(db, 'tpaClaims'), limit(40)), (s) => setClaims(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    return () => { u1(); u2(); u3(); };
  }, []);

  const postJournal = async (e) => {
    e.preventDefault();
    const amt = Number(amount);
    try {
      const res = await callFunction('accountsPostJournal', {
        date, costCentre, narration,
        lines: [
          { accountCode: '1002', accountName: 'Bank - Operating Account', debit: amt, credit: 0 },
          { accountCode: '4002', accountName: 'IPD & OT Revenue', debit: 0, credit: amt }
        ]
      });
      showToast(`Posted balanced journal ${res.voucherNo}`, 'success');
      setModal(null);
    } catch (err) {
      showToast(err?.message || 'Journal post failed', 'error');
    }
  };

  const postPayout = async (e) => {
    e.preventDefault();
    try {
      const res = await callFunction('accountsDoctorPayout', {
        doctorName, department: dept, month: date.slice(0, 7), grossBilled: Number(grossBilled), sharePct: Number(sharePct), tdsPct: 10
      });
      showToast(`Doctor payout statement ready (Net ₹${res.netPayable})`, 'success');
      setModal(null);
    } catch (err) {
      showToast(err?.message || 'Payout failed', 'error');
    }
  };

  const exportTallyCsv = () => {
    const header = 'VoucherNo,Date,AccountCode,AccountName,Debit,Credit,CostCentre,Narration';
    const rows = journals.flatMap((j) =>
      (j.lines || []).map((l) => `${j.voucherNo},${j.date},${l.accountCode},"${l.accountName}",${l.debit},${l.credit},${j.costCentre},"${(j.narration || '').replace(/"/g, '""')}"`)
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `IndexHMS_Tally_${date}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Tally CSV exported', 'success');
  };

  const openReceivables = claims.filter((c) => c.status !== 'settled' && c.status !== 'rejected').reduce((s, c) => s + Number(c.claimedAmount || 0), 0);

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14 text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2"><Landmark className="w-6 h-6 text-blue-600" /> Accounts &amp; Finance</h1>
          <p className="text-slate-500">Chart of accounts, balanced journals, AR/AP, doctor payouts, cost-centre P&amp;L &amp; Tally CSV</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setModal('journal')} className="px-3 py-2.5 rounded-2xl bg-blue-600 text-white font-bold flex items-center gap-1 min-h-[44px]"><Plus className="w-4 h-4" /> Journal</button>
          <button onClick={() => setModal('payout')} className="px-3 py-2.5 rounded-2xl bg-slate-900 text-white font-bold flex items-center gap-1 min-h-[44px]"><Calculator className="w-4 h-4" /> Dr Payout</button>
          <button onClick={exportTallyCsv} className="px-3 py-2.5 rounded-2xl border border-slate-300 font-bold flex items-center gap-1 min-h-[44px]"><Download className="w-4 h-4" /> Tally CSV</button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-slate-500">Day Book Vouchers</p><p className="text-xl font-black">{journals.length}</p></div>
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-slate-500">TPA Receivables (AR)</p><p className="text-xl font-black text-blue-600">₹{openReceivables.toLocaleString('en-IN')}</p></div>
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-slate-500">Doctor Payouts</p><p className="text-xl font-black text-emerald-600">{payouts.length}</p></div>
      </div>

      <div className="flex gap-2">
        {[['journals', 'Day Book & Journals'], ['payouts', 'Doctor Fee Share']].map(([k, lbl]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 rounded-xl font-bold ${tab === k ? 'bg-blue-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'}`}>{lbl}</button>
        ))}
      </div>

      {tab === 'journals' && (
        <div className="space-y-2">
          {journals.map((j) => (
            <div key={j.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between">
              <div><p className="font-bold">{j.voucherNo} • {j.narration}</p><p className="text-slate-500 font-mono">{j.date} • {j.costCentre}</p></div>
              <span className="font-mono font-bold text-blue-600">₹{j.totalAmount}</span>
            </div>
          ))}
        </div>
      )}

      {tab === 'payouts' && (
        <div className="space-y-2">
          {payouts.map((p) => (
            <div key={p.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between">
              <div><p className="font-bold">{p.doctorName} ({p.department}) • {p.month}</p><p className="text-slate-500">Gross ₹{p.grossBilled} × {p.sharePct}% = ₹{p.grossShare} | TDS ₹{p.tds}</p></div>
              <span className="font-mono font-bold text-emerald-600">Net ₹{p.netPayable}</span>
            </div>
          ))}
        </div>
      )}

      <BottomSheet isOpen={modal === 'journal'} onClose={() => setModal(null)} title="Post Balanced Journal Entry">
        <form onSubmit={postJournal} className="space-y-2.5">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <input required placeholder="Cost Centre (e.g. CC-MED-01)" value={costCentre} onChange={(e) => setCostCentre(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <input required placeholder="Narration *" value={narration} onChange={(e) => setNarration(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <input required type="number" placeholder="Amount ₹" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <button type="submit" className="w-full py-3 rounded-2xl bg-blue-600 text-white font-bold min-h-[44px]">Post Dr Bank / Cr Revenue</button>
        </form>
      </BottomSheet>

      <BottomSheet isOpen={modal === 'payout'} onClose={() => setModal(null)} title="Calculate Doctor Fee-Share Payout">
        <form onSubmit={postPayout} className="space-y-2.5">
          <input required placeholder="Doctor Name *" value={doctorName} onChange={(e) => setDoctorName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <input required placeholder="Department *" value={dept} onChange={(e) => setDept(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <div className="grid grid-cols-2 gap-2">
            <input type="number" placeholder="Gross Billed ₹" value={grossBilled} onChange={(e) => setGrossBilled(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input type="number" placeholder="Share %" value={sharePct} onChange={(e) => setSharePct(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          </div>
          <button type="submit" className="w-full py-3 rounded-2xl bg-slate-900 text-white font-bold min-h-[44px]">Save Payout Statement</button>
        </form>
      </BottomSheet>
    </div>
  );
};
