import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, limit } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useHospital } from '../../context/HospitalContext';
import { BottomSheet } from '../../components/common/BottomSheet';
import { generateHospitalPdf } from '../shared/pdfEngine';
import { Receipt, Plus, RotateCcw, FileDown, Wallet } from 'lucide-react';

export const BillingPage = () => {
  const { showToast } = useHospital();
  const [tab, setTab] = useState('bills');
  const [bills, setBills] = useState([]);
  const [charges, setCharges] = useState([]);
  const [reversals, setReversals] = useState([]);
  const [modal, setModal] = useState(null);

  const [uhid, setUhid] = useState('');
  const [patientName, setPatientName] = useState('');
  const [encounterType, setEncounterType] = useState('IPD');
  const [priceList, setPriceList] = useState('Cash');
  const [itemLabel, setItemLabel] = useState('General Ward Bed (2 days)');
  const [unitPrice, setUnitPrice] = useState(3600);
  const [gstPct, setGstPct] = useState(0);
  const [discountPct, setDiscountPct] = useState(0);
  const [paymentMode, setPaymentMode] = useState('UPI');
  const [selectedChargeIds, setSelectedChargeIds] = useState([]);

  const [revTarget, setRevTarget] = useState(null);
  const [revReason, setRevReason] = useState('');
  const [counterId, setCounterId] = useState('COUNTER-1');
  const [expectedCash, setExpectedCash] = useState(12500);
  const [countedCash, setCountedCash] = useState(12500);

  useEffect(() => {
    const u1 = onSnapshot(query(collection(db, 'bills'), limit(50)), (s) => setBills(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u2 = onSnapshot(query(collection(db, 'billingCharges'), limit(60)), (s) => setCharges(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u3 = onSnapshot(query(collection(db, 'billReversals'), limit(40)), (s) => setReversals(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    return () => { u1(); u2(); u3(); };
  }, []);

  const unbilledCharges = charges.filter((c) => !c.billed && (!uhid || c.uhid === uhid.trim().toUpperCase()));

  const submitBill = async (e) => {
    e.preventDefault();
    const accrued = unbilledCharges.filter((c) => selectedChargeIds.includes(c.id));
    const lines = [
      { item: itemLabel, qty: 1, unitPrice: Number(unitPrice), gstPct: Number(gstPct), category: 'service' },
      ...accrued.map((c) => ({ item: c.item || c.description || 'Clinical Charge', qty: Number(c.qty || 1), unitPrice: Number(c.unitPrice || c.amount || 0), gstPct: Number(c.gstPct || 0), category: c.category || 'accrued' }))
    ];
    try {
      const res = await callFunction('billingCreateBill', {
        uhid: uhid.trim().toUpperCase(), patientName, encounterType, priceList, lines,
        discountPct: Number(discountPct), paymentMode, pullAccruedChargeIds: selectedChargeIds
      });
      showToast(`Created ${res.billNo} • Net ₹${res.totals.netTotal}`, 'success');
      setModal(null);
      setSelectedChargeIds([]);
    } catch (err) {
      showToast(err?.message || 'Bill creation failed', 'error');
    }
  };

  const submitReversal = async (e) => {
    e.preventDefault();
    if (!revTarget) return;
    try {
      await callFunction('billingCreateReversal', {
        billId: revTarget.id, kind: 'cancellation_reversal', amount: Number(revTarget.totals?.netTotal || 0), reason: revReason
      });
      showToast(`Reversal entry appended for ${revTarget.billNo}`, 'success');
      setRevTarget(null);
      setRevReason('');
    } catch (err) {
      showToast(err?.message || 'Reversal failed', 'error');
    }
  };

  const submitClose = async (e) => {
    e.preventDefault();
    try {
      const res = await callFunction('billingCloseCounter', {
        counterId, date: new Date().toISOString().slice(0, 10), expectedCash: Number(expectedCash), countedCash: Number(countedCash)
      });
      showToast(`Counter closed (Variance: ₹${res.variance})`, 'success');
      setModal(null);
    } catch (err) {
      showToast(err?.message || 'Counter closing failed', 'error');
    }
  };

  const downloadPdf = async (b) => {
    const pdf = await generateHospitalPdf({
      title: `Tax Invoice / Receipt — ${b.billNo}`,
      docType: 'HOSPITAL_BILL',
      refId: b.billNo,
      uhid: b.uhid,
      patientName: b.patientName,
      department: `Billing (${b.encounterType} • ${b.priceList})`,
      sections: [
        { heading: 'Line Items', lines: (b.lines || []).map((l) => `${l.item} — ${l.qty} x ₹${l.unitPrice} (GST ${l.gstPct}%)`) },
        { heading: 'Summary', lines: [`Gross: ₹${b.totals?.grossSubtotal}`, `Discount: ₹${b.totals?.discountAmount}`, `GST: ₹${b.totals?.gstAmount}`, `Net Payable: ₹${b.totals?.netTotal}`, `Mode: ${b.paymentMode} | Balance: ₹${b.totals?.balanceDue}`] }
      ]
    });
    pdf.download();
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14 text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2"><Receipt className="w-6 h-6 text-emerald-600" /> Billing (OPD, IPD, ER)</h1>
          <p className="text-slate-500">Multi-payer charge master, running bills, GST invoices, append-only reversals &amp; day-end cash closing</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setModal('bill')} className="px-3 py-2.5 rounded-2xl bg-emerald-600 text-white font-bold flex items-center gap-1 min-h-[44px]"><Plus className="w-4 h-4" /> New Bill</button>
          <button onClick={() => setModal('close')} className="px-3 py-2.5 rounded-2xl bg-slate-900 text-white font-bold flex items-center gap-1 min-h-[44px]"><Wallet className="w-4 h-4" /> Close Counter</button>
        </div>
      </div>

      <div className="flex gap-2">
        {[['bills', 'Bills & Receipts'], ['charges', `Accrued Charges (${charges.filter((c) => !c.billed).length})`], ['reversals', 'Append-Only Reversals']].map(([k, lbl]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 rounded-xl font-bold ${tab === k ? 'bg-emerald-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'}`}>{lbl}</button>
        ))}
      </div>

      {tab === 'bills' && (
        <div className="space-y-2.5">
          {bills.map((b) => (
            <div key={b.id} className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="font-bold text-sm">{b.billNo} • {b.patientName} ({b.uhid})</p>
                <p className="text-slate-500">{b.encounterType} • {b.priceList} • Net ₹{b.totals?.netTotal} (GST ₹{b.totals?.gstAmount}) • {b.paymentMode}</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => downloadPdf(b)} className="px-3 py-1.5 rounded-xl border border-emerald-400 text-emerald-700 font-bold flex items-center gap-1"><FileDown className="w-3.5 h-3.5" /> PDF</button>
                <button onClick={() => setRevTarget(b)} className="px-3 py-1.5 rounded-xl border border-red-300 text-red-600 font-bold flex items-center gap-1"><RotateCcw className="w-3.5 h-3.5" /> Reverse</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'charges' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {charges.map((c) => (
            <div key={c.id} className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between">
              <div><p className="font-bold">{c.item || c.description}</p><p className="font-mono text-slate-500">{c.uhid || '—'} • {c.source || c.category}</p></div>
              <span className={`font-bold ${c.billed ? 'text-slate-400' : 'text-emerald-600'}`}>₹{Number(c.unitPrice || c.amount || 0) * Number(c.qty || 1)} {c.billed ? '(Billed)' : ''}</span>
            </div>
          ))}
        </div>
      )}

      {tab === 'reversals' && (
        <div className="space-y-2">
          {reversals.map((r) => (
            <div key={r.id} className="p-3 rounded-2xl bg-red-50/50 dark:bg-red-950/20 border border-red-200 flex justify-between">
              <div><p className="font-bold text-red-700">{r.billNo} — {r.kind}</p><p className="text-slate-600">Reason: {r.reason} • Approver: {r.approverName}</p></div>
              <span className="font-mono font-bold text-red-600">₹{r.amount}</span>
            </div>
          ))}
        </div>
      )}

      <BottomSheet isOpen={modal === 'bill'} onClose={() => setModal(null)} title="Create Bill / GST Invoice">
        <form onSubmit={submitBill} className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="UHID *" value={uhid} onChange={(e) => setUhid(e.target.value)} className="px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
            <input required placeholder="Patient Name *" value={patientName} onChange={(e) => setPatientName(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <select value={encounterType} onChange={(e) => setEncounterType(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900"><option>OPD</option><option>IPD</option><option>ER</option></select>
            <select value={priceList} onChange={(e) => setPriceList(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900"><option>Cash</option><option>Corporate</option><option>TPA</option><option>PM-JAY</option><option>CGHS/ECHS</option></select>
          </div>
          <input required placeholder="Service / Package Item" value={itemLabel} onChange={(e) => setItemLabel(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <div className="grid grid-cols-3 gap-2">
            <input type="number" placeholder="Price ₹" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} className="px-2 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input type="number" placeholder="GST %" value={gstPct} onChange={(e) => setGstPct(e.target.value)} className="px-2 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input type="number" placeholder="Disc %" value={discountPct} onChange={(e) => setDiscountPct(e.target.value)} className="px-2 py-2 rounded-xl border border-slate-300 bg-transparent" />
          </div>
          <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900"><option>Cash</option><option>Card</option><option>UPI</option><option>Cheque</option><option>Credit_TPA</option></select>
          <button type="submit" className="w-full py-3 rounded-2xl bg-emerald-600 text-white font-bold min-h-[44px]">Generate Invoice</button>
        </form>
      </BottomSheet>

      <BottomSheet isOpen={Boolean(revTarget)} onClose={() => setRevTarget(null)} title={`Append Reversal — ${revTarget?.billNo || ''}`}>
        <form onSubmit={submitReversal} className="space-y-2.5">
          <textarea required rows={3} placeholder="Mandatory reason for cancellation / credit note *" value={revReason} onChange={(e) => setRevReason(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <button type="submit" className="w-full py-3 rounded-2xl bg-red-600 text-white font-bold min-h-[44px]">Post Append-Only Reversal</button>
        </form>
      </BottomSheet>

      <BottomSheet isOpen={modal === 'close'} onClose={() => setModal(null)} title="Day-End Counter Cash Closing">
        <form onSubmit={submitClose} className="space-y-2.5">
          <input required value={counterId} onChange={(e) => setCounterId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1"><span>Expected Cash ₹</span><input type="number" value={expectedCash} onChange={(e) => setExpectedCash(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" /></label>
            <label className="space-y-1"><span>Counted Cash ₹</span><input type="number" value={countedCash} onChange={(e) => setCountedCash(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" /></label>
          </div>
          <button type="submit" className="w-full py-3 rounded-2xl bg-slate-900 text-white font-bold min-h-[44px]">Close Counter</button>
        </form>
      </BottomSheet>
    </div>
  );
};
