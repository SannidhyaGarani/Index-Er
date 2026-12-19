import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, limit } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useHospital } from '../../context/HospitalContext';
import { BottomSheet } from '../../components/common/BottomSheet';
import { generateHospitalPdf } from '../shared/pdfEngine';
import { ScanLine, Plus, Calendar, FileDown, ExternalLink, HeartPulse } from 'lucide-react';

const MODALITIES = ['X-Ray', 'CT', 'MRI', 'USG', 'ECG', 'Echo', 'TMT'];
const TEMPLATES = {
  'X-Ray': 'TECHNIQUE: Standard projection.\nFINDINGS: Heart size normal, lung fields clear.\n',
  CT: 'TECHNIQUE: Helical CT.\nFINDINGS: No acute bleed or focal lesion.\n',
  MRI: 'TECHNIQUE: Multi-planar sequences.\nFINDINGS: Normal parenchyma & signal intensity.\n',
  USG: 'TECHNIQUE: Greyscale + Doppler.\nFINDINGS: Solid organs normal, no free fluid.\n',
  ECG: 'RATE: 78 bpm | RHYTHM: Sinus | ST-T: Normal.\n',
  Echo: 'LVEF: 60% | RWMA: None | Valves: Normal.\n',
  TMT: 'PROTOCOL: Bruce | Peak HR: 162 bpm | ST changes: Negative.\n'
};

export const RisPage = () => {
  const { showToast } = useHospital();
  const [orders, setOrders] = useState([]);
  const [reports, setReports] = useState([]);
  const [modalityFilter, setModalityFilter] = useState('ALL');

  const [isOrderOpen, setIsOrderOpen] = useState(false);
  const [schedTarget, setSchedTarget] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);

  const [uhid, setUhid] = useState('');
  const [patientName, setPatientName] = useState('');
  const [modality, setModality] = useState('CT');
  const [studyName, setStudyName] = useState('CT Brain Plain');
  const [priority, setPriority] = useState('routine');

  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [slotTime, setSlotTime] = useState('10:00');
  const [findings, setFindings] = useState('');
  const [impression, setImpression] = useState('');
  const [pacsUrl, setPacsUrl] = useState('');
  const [s3AttachmentId, setS3AttachmentId] = useState('');
  const [criticalFinding, setCriticalFinding] = useState(false);

  useEffect(() => {
    const u1 = onSnapshot(query(collection(db, 'risOrders'), limit(60)), (s) => setOrders(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u2 = onSnapshot(query(collection(db, 'radiologyReports'), limit(60)), (s) => setReports(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    return () => { u1(); u2(); };
  }, []);

  const filtered = modalityFilter === 'ALL' ? orders : orders.filter((o) => o.modality === modalityFilter);

  const submitOrder = async (e) => {
    e.preventDefault();
    try {
      await callFunction('risCreateOrder', { uhid: uhid.trim().toUpperCase(), patientName, modality, studyName, priority });
      showToast(`${modality} order created with prep instructions`, 'success');
      setIsOrderOpen(false);
    } catch (err) {
      showToast(err?.message || 'Order failed', 'error');
    }
  };

  const submitSchedule = async (e) => {
    e.preventDefault();
    if (!schedTarget) return;
    try {
      await callFunction('risScheduleOrder', { orderId: schedTarget.id, date, slotTime });
      showToast(`Scheduled ${schedTarget.modality} for ${date} ${slotTime}`, 'success');
      setSchedTarget(null);
    } catch (err) {
      showToast(err?.message || 'Slot conflict or scheduling failed', 'error');
    }
  };

  const submitReport = async (e) => {
    e.preventDefault();
    if (!reportTarget) return;
    try {
      await callFunction('risSignReport', { orderId: reportTarget.id, findings, impression, pacsUrl, s3AttachmentId, criticalFinding });
      showToast('Diagnostic report digitally signed', 'success');
      setReportTarget(null);
    } catch (err) {
      showToast(err?.message || 'Signing requires Consultant/HOD', 'error');
    }
  };

  const downloadPdf = async (order) => {
    const rep = reports.find((r) => r.id === order.reportId);
    const pdf = await generateHospitalPdf({
      title: `${order.modality} Diagnostic Report`,
      docType: 'RIS_CARDIAC_REPORT',
      refId: order.id.slice(0, 8),
      uhid: order.uhid || '—',
      patientName: order.patientName || order.uhid || '—',
      department: ['ECG', 'Echo', 'TMT'].includes(order.modality) ? 'Cardiac Diagnostics' : 'Radiology (RIS)',
      sections: [
        { heading: 'Study & Prep', lines: [`Study: ${order.studyName || order.name}`, `Modality: ${order.modality}`, `PACS Link: ${rep?.pacsUrl || order.pacsUrl || '—'}`, `S3 DICOM/PDF Ref: ${rep?.s3AttachmentId || '—'}`] },
        { heading: 'Findings', lines: (rep?.findings || '').split('\n') },
        { heading: 'Impression', lines: [rep?.impression || '—'] }
      ],
      signature: rep?.signature
    });
    pdf.download();
    showToast('Diagnostic Report PDF downloaded', 'success');
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14 text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <ScanLine className="w-6 h-6 text-cyan-600" /> Radiology (RIS) &amp; Cardiac Diagnostics
          </h1>
          <p className="text-slate-500">X-Ray, CT, MRI, USG + ECG, Echo, TMT scheduling, prep guides, PACS/S3 links &amp; signed reports</p>
        </div>
        <button onClick={() => setIsOrderOpen(true)} className="px-4 py-2.5 rounded-2xl bg-cyan-600 text-white font-bold flex items-center gap-1 min-h-[44px]">
          <Plus className="w-4 h-4" /> New Scan / Echo
        </button>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {['ALL', ...MODALITIES].map((m) => (
          <button key={m} onClick={() => setModalityFilter(m)} className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap ${modalityFilter === m ? 'bg-cyan-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'}`}>
            {m}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.map((o) => (
          <div key={o.id} className={`p-4 rounded-3xl bg-white dark:bg-slate-900 border ${o.criticalFinding ? 'border-red-500' : 'border-slate-200 dark:border-slate-800'} space-y-2`}>
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm flex items-center gap-1.5">
                {['ECG', 'Echo', 'TMT'].includes(o.modality) ? <HeartPulse className="w-4 h-4 text-rose-500" /> : <ScanLine className="w-4 h-4 text-cyan-600" />}
                {o.modality} — {o.studyName || o.name}
              </span>
              <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{o.status}</span>
            </div>
            <p className="font-mono text-slate-500">{o.uhid} • {o.patientName || 'Patient'} {o.date ? `• ${o.date} ${o.slotTime}` : ''}</p>
            {o.prepInstructions && <p className="text-[11px] bg-cyan-50 dark:bg-cyan-950/30 text-cyan-800 dark:text-cyan-200 p-2 rounded-xl">Prep: {o.prepInstructions}</p>}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {o.status === 'ordered' && <button onClick={() => setSchedTarget(o)} className="px-3 py-1.5 rounded-xl bg-blue-600 text-white font-bold flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> Schedule</button>}
              {['ordered', 'scheduled'].includes(o.status) && <button onClick={() => { setReportTarget(o); setFindings(TEMPLATES[o.modality] || ''); }} className="px-3 py-1.5 rounded-xl bg-cyan-600 text-white font-bold">Write &amp; Sign Report</button>}
              {o.status === 'reported' && <button onClick={() => downloadPdf(o)} className="px-3 py-1.5 rounded-xl border border-cyan-400 text-cyan-700 font-bold flex items-center gap-1"><FileDown className="w-3.5 h-3.5" /> Report PDF</button>}
              {o.pacsUrl && <a href={o.pacsUrl} target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded-xl border border-slate-300 font-bold flex items-center gap-1"><ExternalLink className="w-3.5 h-3.5" /> PACS</a>}
            </div>
          </div>
        ))}
        {filtered.length === 0 && <div className="p-8 text-center text-slate-400 bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-300 md:col-span-2">No orders for this modality.</div>}
      </div>

      <BottomSheet isOpen={isOrderOpen} onClose={() => setIsOrderOpen(false)} title="Create Radiology / Cardiac Order">
        <form onSubmit={submitOrder} className="space-y-2.5">
          <input required placeholder="UHID *" value={uhid} onChange={(e) => setUhid(e.target.value)} className="w-full px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
          <input required placeholder="Patient Name *" value={patientName} onChange={(e) => setPatientName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <div className="grid grid-cols-2 gap-2">
            <select value={modality} onChange={(e) => setModality(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
              {MODALITIES.map((m) => <option key={m}>{m}</option>)}
            </select>
            <select value={priority} onChange={(e) => setPriority(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
              <option value="routine">Routine</option><option value="urgent">Urgent</option><option value="stat">STAT</option>
            </select>
          </div>
          <input required placeholder="Study Name *" value={studyName} onChange={(e) => setStudyName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <button type="submit" className="w-full py-3 rounded-2xl bg-cyan-600 text-white font-bold min-h-[44px]">Place Diagnostic Order</button>
        </form>
      </BottomSheet>

      <BottomSheet isOpen={Boolean(schedTarget)} onClose={() => setSchedTarget(null)} title={`Schedule ${schedTarget?.modality || ''}`}>
        <form onSubmit={submitSchedule} className="space-y-2.5">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <input type="time" value={slotTime} onChange={(e) => setSlotTime(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <button type="submit" className="w-full py-3 rounded-2xl bg-blue-600 text-white font-bold min-h-[44px]">Confirm Slot</button>
        </form>
      </BottomSheet>

      <BottomSheet isOpen={Boolean(reportTarget)} onClose={() => setReportTarget(null)} title={`Sign Report — ${reportTarget?.studyName || ''}`}>
        <form onSubmit={submitReport} className="space-y-2.5">
          <textarea required rows={5} placeholder="Findings *" value={findings} onChange={(e) => setFindings(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent font-mono" />
          <input required placeholder="Impression *" value={impression} onChange={(e) => setImpression(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <input placeholder="PACS Viewer URL (optional)" value={pacsUrl} onChange={(e) => setPacsUrl(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <input placeholder="S3 DICOM/PDF Attachment ID (existing upload flow)" value={s3AttachmentId} onChange={(e) => setS3AttachmentId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <label className="flex items-center gap-2 font-bold text-red-600"><input type="checkbox" checked={criticalFinding} onChange={(e) => setCriticalFinding(e.target.checked)} /> Flag Critical Finding (alert ordering doctor)</label>
          <button type="submit" className="w-full py-3 rounded-2xl bg-cyan-600 text-white font-bold min-h-[44px]">Digitally Sign Report</button>
        </form>
      </BottomSheet>
    </div>
  );
};
