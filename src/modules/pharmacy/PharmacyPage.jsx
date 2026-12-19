import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, limit } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useHospital } from '../../context/HospitalContext';
import { DRUG_MASTER } from '../shared/masters';
import { BottomSheet } from '../../components/common/BottomSheet';
import { generateHospitalPdf } from '../shared/pdfEngine';
import { Pill, Plus, FileDown, AlertTriangle, ShieldAlert, PackageCheck } from 'lucide-react';

export const PharmacyPage = () => {
  const { showToast } = useHospital();
  const [tab, setTab] = useState('stock');
  const [stock, setStock] = useState([]);
  const [dispenses, setDispenses] = useState([]);
  const [controlled, setControlled] = useState([]);
  const [isGrnOpen, setIsGrnOpen] = useState(false);
  const [isDispenseOpen, setIsDispenseOpen] = useState(false);

  const [supplierName, setSupplierName] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [drugId, setDrugId] = useState(DRUG_MASTER[0].id);
  const [batchNo, setBatchNo] = useState('');
  const [expiryDate, setExpiryDate] = useState('2028-06-30');
  const [qty, setQty] = useState(100);
  const [unitCost, setUnitCost] = useState(10);

  const [channel, setChannel] = useState('ip_indent');
  const [uhid, setUhid] = useState('');
  const [patientName, setPatientName] = useState('');
  const [orderId, setOrderId] = useState('');
  const [dispQty, setDispQty] = useState(10);
  const [substitutedFrom, setSubstitutedFrom] = useState('');

  useEffect(() => {
    const u1 = onSnapshot(query(collection(db, 'pharmacyStock'), limit(80)), (s) => setStock(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u2 = onSnapshot(query(collection(db, 'pharmacyDispenses'), limit(50)), (s) => setDispenses(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u3 = onSnapshot(query(collection(db, 'pharmacyControlledLog'), limit(40)), (s) => setControlled(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    return () => { u1(); u2(); u3(); };
  }, []);

  const today = new Date();
  const nearExpiry = stock.filter((s) => s.expiryDate && (new Date(s.expiryDate) - today) / 86400000 <= 60);
  const lowStock = stock.filter((s) => Number(s.qtyAvailable || 0) <= Number(s.reorderLevel || 20));

  const submitGrn = async (e) => {
    e.preventDefault();
    try {
      const res = await callFunction('pharmacyReceiveGrn', {
        supplierName, invoiceNo, drugId, batchNo, expiryDate, qty: Number(qty), unitCost: Number(unitCost)
      });
      showToast(`GRN saved (${res.grnNo}) & ledger appended`, 'success');
      setIsGrnOpen(false);
    } catch (err) {
      showToast(err?.message || 'GRN failed', 'error');
    }
  };

  const submitDispense = async (e) => {
    e.preventDefault();
    try {
      const res = await callFunction('pharmacyDispense', {
        channel, uhid: uhid.trim().toUpperCase(), patientName, orderId: orderId.trim(), drugId, qty: Number(dispQty), substitutedFrom
      });
      showToast(`Dispensed via FEFO • Invoice ${res.invoiceNo} (₹${res.totals.total})`, 'success');
      setIsDispenseOpen(false);
    } catch (err) {
      showToast(err?.message || 'Dispense failed', 'error');
    }
  };

  const downloadInvoice = async (d) => {
    const pdf = await generateHospitalPdf({
      title: `Pharmacy GST Tax Invoice — ${d.invoiceNo}`,
      docType: 'PHARMACY_GST_INVOICE',
      refId: d.invoiceNo,
      uhid: d.uhid,
      patientName: d.patientName,
      department: 'Index Hospital Pharmacy',
      sections: [
        {
          heading: 'Dispensed Medication (Order Linked)',
          lines: [
            `Order/Rx Ref: ${d.orderId} | Channel: ${d.channel}`,
            `Item: ${d.drugName} x ${d.qty}`,
            ...(d.substitutedFrom ? [`Generic Substitution For: ${d.substitutedFrom}`] : []),
            ...(d.allocations || []).map((a) => `Batch ${a.batchNo} (Exp ${a.expiryDate}) — Qty ${a.qty} @ ₹${a.unitPrice} (GST ${a.gstPct}%)`)
          ]
        },
        {
          heading: 'GST Summary',
          lines: [
            `Taxable Subtotal: ₹${d.totals?.subtotal}`,
            `GST (CGST + SGST): ₹${d.totals?.gstAmount}`,
            `Grand Total: ₹${d.totals?.total}`
          ]
        }
      ]
    });
    pdf.download();
    showToast('GST Invoice PDF downloaded', 'success');
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14 text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Pill className="w-6 h-6 text-emerald-600" /> Hospital Pharmacy
          </h1>
          <p className="text-slate-500">Batch/expiry FEFO stock, GRN, order-linked IP indent/OP sale, Schedule H1/narcotic log &amp; GST invoices</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setIsGrnOpen(true)} className="px-3 py-2.5 rounded-2xl bg-slate-900 dark:bg-slate-700 text-white font-bold flex items-center gap-1 min-h-[44px]">
            <PackageCheck className="w-4 h-4" /> Receive GRN
          </button>
          <button onClick={() => setIsDispenseOpen(true)} className="px-3 py-2.5 rounded-2xl bg-emerald-600 text-white font-bold flex items-center gap-1 min-h-[44px]">
            <Plus className="w-4 h-4" /> Issue / Sale
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-slate-500">Active Batches</p><p className="text-xl font-black">{stock.length}</p></div>
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200"><p className="text-amber-600 font-bold flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> Near Expiry (&le;60d)</p><p className="text-xl font-black text-amber-600">{nearExpiry.length}</p></div>
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-red-200"><p className="text-red-600 font-bold">Low Stock Alerts</p><p className="text-xl font-black text-red-600">{lowStock.length}</p></div>
      </div>

      <div className="flex gap-2">
        {[['stock', 'Stock & Expiry'], ['dispenses', 'GST Invoices'], ['controlled', 'Narcotic / Sch H1']].map(([k, lbl]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 rounded-xl font-bold ${tab === k ? 'bg-emerald-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'}`}>{lbl}</button>
        ))}
      </div>

      {tab === 'stock' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {stock.map((s) => (
            <div key={s.id} className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="flex justify-between font-bold">
                <span>{s.generic} {s.strength}</span>
                <span className={s.qtyAvailable <= s.reorderLevel ? 'text-red-600' : 'text-emerald-600'}>{s.qtyAvailable} left</span>
              </div>
              <p className="text-slate-500">{s.brand} • {s.form} • Batch <span className="font-mono">{s.batchNo}</span></p>
              <p className="text-[11px] font-mono text-slate-500">Exp: {s.expiryDate} • ₹{s.unitPrice} (+{s.gstPct}% GST)</p>
              {(s.narcotic || s.scheduleH1) && <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-red-100 text-red-700"><ShieldAlert className="w-3 h-3" /> {s.narcotic ? 'NARCOTIC' : 'SCHEDULE H1'}</span>}
            </div>
          ))}
          {stock.length === 0 && <div className="p-8 text-center text-slate-400 bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-300 md:col-span-3">No pharmacy stock batches yet. Receive a GRN to begin.</div>}
        </div>
      )}

      {tab === 'dispenses' && (
        <div className="space-y-2.5">
          {dispenses.map((d) => (
            <div key={d.id} className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-sm">{d.invoiceNo} • {d.drugName} x{d.qty}</p>
                <p className="text-slate-500 font-mono">{d.patientName} ({d.uhid}) • Order: {d.orderId} • ₹{d.totals?.total}</p>
              </div>
              <button onClick={() => downloadInvoice(d)} className="px-3 py-2 rounded-xl border border-emerald-400 text-emerald-700 font-bold flex items-center gap-1"><FileDown className="w-4 h-4" /> GST PDF</button>
            </div>
          ))}
        </div>
      )}

      {tab === 'controlled' && (
        <div className="space-y-2">
          {controlled.map((c) => (
            <div key={c.id} className="p-3 rounded-2xl bg-red-50/50 dark:bg-red-950/20 border border-red-200 flex justify-between items-center">
              <div>
                <p className="font-bold text-red-700">{c.category} — {c.drugName} x{c.qty}</p>
                <p className="text-slate-600 font-mono">UHID: {c.uhid} | Order: {c.orderId} | Rx: {c.prescribedByName} | By: {c.dispensedByName}</p>
              </div>
              <span className="font-mono text-[11px]">{c.invoiceNo}</span>
            </div>
          ))}
          {controlled.length === 0 && <p className="text-slate-400 text-center py-6">No narcotic / Schedule H1 dispenses recorded.</p>}
        </div>
      )}

      <BottomSheet isOpen={isGrnOpen} onClose={() => setIsGrnOpen(false)} title="Receive Supplier GRN">
        <form onSubmit={submitGrn} className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="Supplier Name *" value={supplierName} onChange={(e) => setSupplierName(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input required placeholder="Supplier Invoice *" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          </div>
          <select value={drugId} onChange={(e) => setDrugId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
            {DRUG_MASTER.map((d) => <option key={d.id} value={d.id}>{d.generic} {d.strength} ({d.brand})</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="Batch No *" value={batchNo} onChange={(e) => setBatchNo(e.target.value)} className="px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
            <input required type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input required type="number" min={1} placeholder="Qty" value={qty} onChange={(e) => setQty(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input required type="number" step="0.01" placeholder="Unit Cost ₹" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          </div>
          <button type="submit" className="w-full py-3 rounded-2xl bg-slate-900 text-white font-bold min-h-[44px]">Post GRN &amp; Ledger</button>
        </form>
      </BottomSheet>

      <BottomSheet isOpen={isDispenseOpen} onClose={() => setIsDispenseOpen(false)} title="Issue Medicine (Order-Linked FEFO)">
        <form onSubmit={submitDispense} className="space-y-2.5">
          <select value={channel} onChange={(e) => setChannel(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
            <option value="ip_indent">IP Indent (MAR linked)</option><option value="op_sale">OP Counter Sale</option>
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="UHID *" value={uhid} onChange={(e) => setUhid(e.target.value)} className="px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
            <input required placeholder="Patient Name *" value={patientName} onChange={(e) => setPatientName(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          </div>
          <input required placeholder="Doctor Order / Rx ID * (mandatory)" value={orderId} onChange={(e) => setOrderId(e.target.value)} className="w-full px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
          <select value={drugId} onChange={(e) => setDrugId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
            {DRUG_MASTER.map((d) => <option key={d.id} value={d.id}>{d.generic} {d.strength} • ₹{d.unitPrice}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input required type="number" min={1} placeholder="Qty" value={dispQty} onChange={(e) => setDispQty(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input placeholder="Generic sub. for (opt.)" value={substitutedFrom} onChange={(e) => setSubstitutedFrom(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          </div>
          <button type="submit" className="w-full py-3 rounded-2xl bg-emerald-600 text-white font-bold min-h-[44px]">Dispense &amp; Generate GST Bill</button>
        </form>
      </BottomSheet>
    </div>
  );
};
