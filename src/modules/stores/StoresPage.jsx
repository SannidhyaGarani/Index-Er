import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, limit } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useHospital } from '../../context/HospitalContext';
import { BottomSheet } from '../../components/common/BottomSheet';
import { Package, Plus, ArrowRight } from 'lucide-react';

const NEXT_STAGE = { indent: 'rfq', rfq: 'po', po: 'grn', grn: 'invoice_matched', invoice_matched: 'paid' };

export const StoresPage = () => {
  const { showToast } = useHospital();
  const [tab, setTab] = useState('p2p');
  const [p2p, setP2p] = useState([]);
  const [stock, setStock] = useState([]);
  const [assets, setAssets] = useState([]);
  const [modal, setModal] = useState(null);

  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState('implant');
  const [storeLocation, setStoreLocation] = useState('OT Store');
  const [qty, setQty] = useState(20);
  const [unitCost, setUnitCost] = useState(1200);
  const [vendorName, setVendorName] = useState('MedSupply Indore');

  useEffect(() => {
    const u1 = onSnapshot(query(collection(db, 'storesProcurement'), limit(50)), (s) => setP2p(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u2 = onSnapshot(query(collection(db, 'storesInventory'), limit(60)), (s) => setStock(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u3 = onSnapshot(query(collection(db, 'hospitalAssets'), limit(40)), (s) => setAssets(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    return () => { u1(); u2(); u3(); };
  }, []);

  const submitIndent = async (e) => {
    e.preventDefault();
    try {
      await callFunction('storesUpsertP2P', { itemName, category, storeLocation, qty: Number(qty), unitCost: Number(unitCost), vendorName, stage: 'indent' });
      showToast('Purchase indent raised', 'success');
      setModal(null);
    } catch (err) {
      showToast(err?.message || 'Indent failed', 'error');
    }
  };

  const advance = async (row) => {
    const next = NEXT_STAGE[row.stage];
    if (!next) return;
    try {
      await callFunction('storesUpsertP2P', { docId: row.id, itemName: row.itemName, qty: row.qty, stage: next, vendorName: row.vendorName });
      showToast(`Moved to ${next.toUpperCase()}${next === 'grn' ? ' (stock added)' : ''}`, 'success');
    } catch (err) {
      showToast(err?.message || 'Transition failed', 'error');
    }
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14 text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2"><Package className="w-6 h-6 text-teal-600" /> Purchase, Stores &amp; Inventory</h1>
          <p className="text-slate-500">Indent &rarr; RFQ &rarr; PO &rarr; GRN &rarr; Match &rarr; Paid, multi-store stock, implant UHID traceability &amp; assets</p>
        </div>
        <button onClick={() => setModal('indent')} className="px-4 py-2.5 rounded-2xl bg-teal-600 text-white font-bold flex items-center gap-1 min-h-[44px]"><Plus className="w-4 h-4" /> Raise Indent</button>
      </div>

      <div className="flex gap-2">
        {[['p2p', 'P2P Procurement'], ['stock', `Multi-Store (${stock.length})`], ['assets', `Assets (${assets.length})`]].map(([k, lbl]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 rounded-xl font-bold ${tab === k ? 'bg-teal-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'}`}>{lbl}</button>
        ))}
      </div>

      {tab === 'p2p' && (
        <div className="space-y-2.5">
          {p2p.map((r) => (
            <div key={r.id} className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between items-center gap-2">
              <div><p className="font-bold text-sm">{r.itemName} (x{r.qty})</p><p className="text-slate-500">{r.category} • {r.storeLocation} • Vendor: {r.vendorName || 'TBD'}</p></div>
              <div className="flex items-center gap-2">
                <span className="uppercase text-[10px] font-bold px-2 py-1 rounded bg-teal-50 text-teal-700">{r.stage}</span>
                {NEXT_STAGE[r.stage] && <button onClick={() => advance(r)} className="px-3 py-1.5 rounded-xl bg-teal-600 text-white font-bold flex items-center gap-1">Next <ArrowRight className="w-3.5 h-3.5" /></button>}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'stock' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {stock.map((s) => (
            <div key={s.id} className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="flex justify-between font-bold"><span>{s.itemName}</span><span className={s.qtyAvailable <= (s.minLevel || 10) ? 'text-red-600' : 'text-emerald-600'}>{s.qtyAvailable}</span></div>
              <p className="text-slate-500">{s.storeLocation} • Batch {s.batchNo} • Exp {s.expiryDate}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'assets' && (
        <div className="space-y-2">{assets.map((a) => (<div key={a.assetCode} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between"><div><p className="font-bold">{a.name} ({a.assetCode})</p><p className="text-slate-500">Cost ₹{a.purchaseCost} • Annual Dep ₹{a.annualDepreciation}</p></div><span className="font-bold text-indigo-600">Book ₹{a.bookValue}</span></div>))}</div>
      )}

      <BottomSheet isOpen={modal === 'indent'} onClose={() => setModal(null)} title="Raise Purchase Indent">
        <form onSubmit={submitIndent} className="space-y-2.5">
          <input required placeholder="Item Name *" value={itemName} onChange={(e) => setItemName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <div className="grid grid-cols-2 gap-2">
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900"><option value="medical_consumable">Medical Consumable</option><option value="surgical">Surgical</option><option value="implant">Implant</option><option value="general">General</option><option value="housekeeping">Housekeeping</option></select>
            <select value={storeLocation} onChange={(e) => setStoreLocation(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900"><option>Main Store</option><option>OT Store</option><option>Ward Sub-Store</option></select>
            <input type="number" placeholder="Qty" value={qty} onChange={(e) => setQty(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input type="number" placeholder="Unit Cost ₹" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          </div>
          <input placeholder="Vendor Name" value={vendorName} onChange={(e) => setVendorName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <button type="submit" className="w-full py-3 rounded-2xl bg-teal-600 text-white font-bold min-h-[44px]">Create Indent</button>
        </form>
      </BottomSheet>
    </div>
  );
};
