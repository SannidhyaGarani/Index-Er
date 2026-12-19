import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, limit } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useHospital } from '../../context/HospitalContext';
import { LAB_TEST_MASTER } from '../shared/masters';
import { BottomSheet } from '../../components/common/BottomSheet';
import { generateHospitalPdf } from '../shared/pdfEngine';
import { FlaskConical, Plus, CheckCircle2, AlertTriangle, FileDown, Barcode, Microscope } from 'lucide-react';

export const LisPage = () => {
  const { showToast } = useHospital();
  const [orders, setOrders] = useState([]);
  const [results, setResults] = useState([]);
  const [isOrderOpen, setIsOrderOpen] = useState(false);
  const [resultTarget, setResultTarget] = useState(null);

  const [uhid, setUhid] = useState('');
  const [patientName, setPatientName] = useState('');
  const [testCode, setTestCode] = useState(LAB_TEST_MASTER[0].code);
  const [priority, setPriority] = useState('routine');
  const [sourceModule, setSourceModule] = useState('OPD');

  const [numericValue, setNumericValue] = useState('');
  const [textResult, setTextResult] = useState('');
  const [organism, setOrganism] = useState('');
  const [antibiotics, setAntibiotics] = useState('Ceftriaxone:S, Meropenem:S, Ampicillin:R');

  useEffect(() => {
    const u1 = onSnapshot(query(collection(db, 'labOrders'), limit(60)), (s) => setOrders(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u2 = onSnapshot(query(collection(db, 'labResults'), limit(60)), (s) => setResults(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    return () => { u1(); u2(); };
  }, []);

  const verified = orders.filter((o) => o.status === 'verified' && o.tatMinutes);
  const avgTat = verified.length ? Math.round(verified.reduce((a, b) => a + b.tatMinutes, 0) / verified.length) : 0;
  const criticalCount = orders.filter((o) => o.isCritical).length;

  const submitOrder = async (e) => {
    e.preventDefault();
    try {
      const res = await callFunction('lisCreateOrder', {
        uhid: uhid.trim().toUpperCase(),
        patientName,
        testCode,
        priority,
        sourceModule,
        departmentId: 'dept-lab'
      });
      showToast(`Order placed • Barcode ${res.barcode}`, 'success');
      setIsOrderOpen(false);
    } catch (err) {
      showToast(err?.message || 'Order failed', 'error');
    }
  };

  const sampleAction = async (order, action) => {
    const rejectionReason = action === 'rejected' ? window.prompt('Enter rejection reason (e.g. haemolysed, clotted):') : undefined;
    if (action === 'rejected' && !rejectionReason) return;
    try {
      await callFunction('lisUpdateSample', { orderId: order.id, action, rejectionReason });
      showToast(`Sample ${action}`, 'success');
    } catch (err) {
      showToast(err?.message || 'Update failed', 'error');
    }
  };

  const submitResult = async (e) => {
    e.preventDefault();
    if (!resultTarget) return;
    try {
      const isMicro = resultTarget.labDepartment === 'Microbiology' || organism.trim();
      const sens = isMicro
        ? antibiotics.split(',').map((item) => {
            const [ab, interp] = item.split(':').map((s) => s.trim());
            return { antibiotic: ab, interpretation: ['S', 'I', 'R'].includes(interp) ? interp : 'S' };
          }).filter((s) => s.antibiotic)
        : undefined;

      const res = await callFunction('lisEnterResult', {
        orderId: resultTarget.id,
        numericValue: numericValue !== '' ? Number(numericValue) : undefined,
        textResult,
        source: 'manual',
        microbiology: isMicro ? { specimen: resultTarget.sampleType || 'Specimen', organism: organism || 'No growth', sensitivity: sens } : undefined
      });
      showToast(res.isCritical ? `CRITICAL VALUE ALERT SENT (${res.flag})!` : `Result entered (${res.flag})`, res.isCritical ? 'error' : 'success');
      setResultTarget(null);
      setNumericValue('');
      setTextResult('');
      setOrganism('');
    } catch (err) {
      showToast(err?.message || 'Result entry failed', 'error');
    }
  };

  const verifyOrder = async (order) => {
    try {
      await callFunction('lisVerifyResult', { orderId: order.id, resultId: order.resultId });
      showToast('Result verified & digitally signed by pathologist', 'success');
    } catch (err) {
      showToast(err?.message || 'Verification failed (Consultant/HOD required)', 'error');
    }
  };

  const downloadLabPdf = async (order) => {
    const resDoc = results.find((r) => r.id === order.resultId);
    const lines = [
      `Test: ${order.testName || order.name} (${order.testCode || order.code})`,
      `Barcode: ${order.barcode || '—'} | Sample: ${order.sampleType || '—'}`,
      resDoc?.numericValue !== null && resDoc?.numericValue !== undefined
        ? `Result: ${resDoc.numericValue} ${resDoc.unit || ''} (Ref: ${resDoc.refLow ?? '—'} - ${resDoc.refHigh ?? '—'}) • Flag: ${resDoc.flag}`
        : `Result: ${resDoc?.textResult || '—'}`
    ];
    if (resDoc?.microbiology) {
      lines.push(`Microbiology Organism: ${resDoc.microbiology.organism}`);
      resDoc.microbiology.sensitivity?.forEach((s) => lines.push(`  • ${s.antibiotic}: ${s.interpretation}`));
    }
    const pdf = await generateHospitalPdf({
      title: 'Laboratory Investigation Report',
      docType: 'LAB_REPORT',
      refId: order.barcode || order.id,
      uhid: order.uhid || '—',
      patientName: order.patientName || order.uhid || '—',
      department: `LIS • ${order.labDepartment || 'Laboratory'}`,
      sections: [{ heading: 'Verified Results', lines }],
      signature: resDoc?.signature
    });
    pdf.download();
    showToast('Lab Report PDF downloaded', 'success');
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14 text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <FlaskConical className="w-6 h-6 text-teal-600" /> Laboratory Information System (LIS)
          </h1>
          <p className="text-slate-500">LOINC test master, sample barcodes, analyser hook, pathologist sign-off, critical alerts &amp; microbiology</p>
        </div>
        <button onClick={() => setIsOrderOpen(true)} className="px-4 py-2.5 rounded-2xl bg-teal-600 text-white font-bold flex items-center gap-1 min-h-[44px]">
          <Plus className="w-4 h-4" /> New Lab Order
        </button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-slate-500">Orders Queue</p><p className="text-xl font-black">{orders.length}</p>
        </div>
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <p className="text-slate-500">Avg TAT (Verified)</p><p className="text-xl font-black text-teal-600">{avgTat}m</p>
        </div>
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/50">
          <p className="text-red-600 font-bold flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> Critical Values</p>
          <p className="text-xl font-black text-red-600">{criticalCount}</p>
        </div>
      </div>

      <div className="space-y-2.5">
        {orders.map((o) => (
          <div key={o.id} className={`p-4 rounded-3xl bg-white dark:bg-slate-900 border ${o.isCritical ? 'border-red-500' : 'border-slate-200 dark:border-slate-800'} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-sm">{o.testName || o.name}</span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 flex items-center gap-1"><Barcode className="w-3 h-3" /> {o.barcode || o.testCode || o.code}</span>
                <span className={`uppercase text-[10px] font-bold px-2 py-0.5 rounded ${o.status === 'verified' ? 'bg-emerald-100 text-emerald-700' : o.status === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'}`}>{o.status}</span>
                {o.isCritical && <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-600 text-white">CRITICAL {o.flag}</span>}
              </div>
              <p className="text-slate-500 font-mono">{o.uhid} • {o.patientName || 'Patient'} • {o.sourceModule || 'OPD'} • {o.sampleType || 'Sample'}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {o.status === 'ordered' && <button onClick={() => sampleAction(o, 'collected')} className="px-3 py-1.5 rounded-xl bg-blue-600 text-white font-bold">Collect</button>}
              {o.status === 'collected' && <button onClick={() => sampleAction(o, 'received')} className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white font-bold">Receive</button>}
              {['ordered', 'collected', 'received'].includes(o.status) && <button onClick={() => sampleAction(o, 'rejected')} className="px-3 py-1.5 rounded-xl border border-red-300 text-red-600 font-bold">Reject</button>}
              {o.status === 'received' && <button onClick={() => setResultTarget(o)} className="px-3 py-1.5 rounded-xl bg-amber-600 text-white font-bold flex items-center gap-1"><Microscope className="w-3.5 h-3.5" /> Enter Result</button>}
              {o.status === 'result_entered' && <button onClick={() => verifyOrder(o)} className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Verify</button>}
              {o.status === 'verified' && <button onClick={() => downloadLabPdf(o)} className="px-3 py-1.5 rounded-xl border border-teal-400 text-teal-700 font-bold flex items-center gap-1"><FileDown className="w-3.5 h-3.5" /> Report PDF</button>}
            </div>
          </div>
        ))}
        {orders.length === 0 && <div className="p-8 text-center text-slate-400 bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-300">No lab orders in queue.</div>}
      </div>

      <BottomSheet isOpen={isOrderOpen} onClose={() => setIsOrderOpen(false)} title="Create Lab Order (LOINC)">
        <form onSubmit={submitOrder} className="space-y-2.5">
          <input required placeholder="UHID *" value={uhid} onChange={(e) => setUhid(e.target.value)} className="w-full px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
          <input required placeholder="Patient Name *" value={patientName} onChange={(e) => setPatientName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <select value={testCode} onChange={(e) => setTestCode(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
            {LAB_TEST_MASTER.map((t) => <option key={t.code} value={t.code}>{t.name} ({t.code}) • ₹{t.price}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <select value={priority} onChange={(e) => setPriority(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
              <option value="routine">Routine</option><option value="urgent">Urgent</option><option value="stat">STAT</option>
            </select>
            <select value={sourceModule} onChange={(e) => setSourceModule(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
              <option value="OPD">OPD</option><option value="IPD">IPD</option><option value="ER">ER</option>
            </select>
          </div>
          <button type="submit" className="w-full py-3 rounded-2xl bg-teal-600 text-white font-bold min-h-[44px]">Place Lab Order</button>
        </form>
      </BottomSheet>

      <BottomSheet isOpen={Boolean(resultTarget)} onClose={() => setResultTarget(null)} title={`Enter Result — ${resultTarget?.testName || ''}`}>
        <form onSubmit={submitResult} className="space-y-2.5">
          <input type="number" step="0.01" placeholder={`Numeric Value (${resultTarget?.unit || ''})`} value={numericValue} onChange={(e) => setNumericValue(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <textarea rows={2} placeholder="Qualitative / Narrative result" value={textResult} onChange={(e) => setTextResult(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <input placeholder="Microbiology Organism (optional, e.g. E. coli)" value={organism} onChange={(e) => setOrganism(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <input placeholder="Sensitivity (e.g. Ceftriaxone:S, Ampicillin:R)" value={antibiotics} onChange={(e) => setAntibiotics(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <button type="submit" className="w-full py-3 rounded-2xl bg-amber-600 text-white font-bold min-h-[44px]">Save Result (Technician)</button>
        </form>
      </BottomSheet>
    </div>
  );
};
