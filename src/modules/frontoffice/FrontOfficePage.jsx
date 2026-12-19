import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, limit } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useHospital } from '../../context/HospitalContext';
import { BottomSheet } from '../../components/common/BottomSheet';
import { generateHospitalPdf } from '../shared/pdfEngine';
import { UserPlus, BadgeCheck, PhoneCall, IndianRupee, Plus, FileDown } from 'lucide-react';

const TARIFFS = [
  { code: 'OPD-GEN', label: 'General OPD Consultation', cash: 400, tpa: 600, pmjay: 300, cghs: 350 },
  { code: 'OPD-SUP', label: 'Super-Speciality Consultation', cash: 900, tpa: 1200, pmjay: 500, cghs: 600 },
  { code: 'BED-GEN', label: 'General Ward Bed / Day', cash: 1800, tpa: 2500, pmjay: 1500, cghs: 1600 },
  { code: 'BED-PVT', label: 'Private Deluxe Room / Day', cash: 6500, tpa: 7500, pmjay: 3500, cghs: 4000 },
  { code: 'BED-ICU', label: 'ICU Bed / Day (excl. vent)', cash: 9500, tpa: 12000, pmjay: 5400, cghs: 6500 },
  { code: 'ER-REG', label: 'Emergency Triage & Reg.', cash: 750, tpa: 1000, pmjay: 500, cghs: 550 }
];

export const FrontOfficePage = () => {
  const { showToast } = useHospital();
  const [tab, setTab] = useState('visits');
  const [visits, setVisits] = useState([]);
  const [passes, setPasses] = useState([]);
  const [enquiries, setEnquiries] = useState([]);
  const [modal, setModal] = useState(null);

  const [uhid, setUhid] = useState('');
  const [patientName, setPatientName] = useState('');
  const [visitType, setVisitType] = useState('OPD');
  const [payerType, setPayerType] = useState('Cash');
  const [aadhaarLast4, setAadhaarLast4] = useState('');
  const [holderName, setHolderName] = useState('');
  const [mobile, setMobile] = useState('');
  const [wardOrRoom, setWardOrRoom] = useState('Ward A - 201');
  const [passType, setPassType] = useState('ATTENDANT');
  const [callerName, setCallerName] = useState('');
  const [topic, setTopic] = useState('');
  const [callbackDueAt, setCallbackDueAt] = useState('');

  useEffect(() => {
    const u1 = onSnapshot(query(collection(db, 'frontOfficeVisits'), limit(40)), (s) => setVisits(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u2 = onSnapshot(query(collection(db, 'visitorPasses'), limit(40)), (s) => setPasses(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u3 = onSnapshot(query(collection(db, 'frontOfficeEnquiries'), limit(40)), (s) => setEnquiries(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    return () => { u1(); u2(); u3(); };
  }, []);

  const submitVisit = async (e) => {
    e.preventDefault();
    try {
      await callFunction('foCreateVisit', {
        uhid: uhid.trim().toUpperCase(), patientName, visitType, departmentId: 'dept-med', payerType, aadhaarLast4
      });
      showToast(`${visitType} visit created`, 'success');
      setModal(null);
    } catch (err) {
      showToast(err?.message || 'Visit creation failed', 'error');
    }
  };

  const submitPass = async (e) => {
    e.preventDefault();
    try {
      const res = await callFunction('foIssuePass', {
        passType, holderName, mobile, patientUhid: uhid.trim().toUpperCase(), wardOrRoom, validHours: 24
      });
      showToast(`Pass ${res.passCode} issued`, 'success');
      setModal(null);
    } catch (err) {
      showToast(err?.message || 'Pass failed', 'error');
    }
  };

  const submitCall = async (e) => {
    e.preventDefault();
    try {
      await callFunction('foLogEnquiryOrCall', {
        kind: 'call_log', callerName, mobile, topic, callbackDueAt, status: callbackDueAt ? 'callback_scheduled' : 'open'
      });
      showToast('Call/enquiry logged', 'success');
      setModal(null);
    } catch (err) {
      showToast(err?.message || 'Failed to log call', 'error');
    }
  };

  const downloadPassPdf = async (p) => {
    const pdf = await generateHospitalPdf({
      title: `${p.passType} Gate Pass`,
      docType: 'VISITOR_PASS',
      refId: p.passCode,
      uhid: p.patientUhid,
      patientName: p.holderName,
      department: 'Front Office & Security',
      sections: [{ heading: 'Pass Details', lines: [`Pass No: ${p.passCode}`, `Holder: ${p.holderName} (${p.mobile})`, `Ward/Room: ${p.wardOrRoom}`, `Valid Until: ${p.validUntil}`] }]
    });
    pdf.download();
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14 text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2"><UserPlus className="w-6 h-6 text-sky-600" /> Front Office &amp; Registration</h1>
          <p className="text-slate-500">UHID visits, attendant/visitor QR passes, call-centre callbacks, enquiries &amp; tariff lookup (zero clinical notes)</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setModal('visit')} className="px-3 py-2.5 rounded-2xl bg-sky-600 text-white font-bold flex items-center gap-1 min-h-[44px]"><Plus className="w-4 h-4" /> Visit</button>
          <button onClick={() => setModal('pass')} className="px-3 py-2.5 rounded-2xl bg-slate-900 text-white font-bold flex items-center gap-1 min-h-[44px]"><BadgeCheck className="w-4 h-4" /> Pass</button>
          <button onClick={() => setModal('call')} className="px-3 py-2.5 rounded-2xl border border-slate-300 font-bold flex items-center gap-1 min-h-[44px]"><PhoneCall className="w-4 h-4" /> Call Log</button>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto">
        {[['visits', 'Reception Visits'], ['passes', 'Visitor Passes'], ['calls', 'Calls & Enquiries'], ['tariffs', 'Tariff Lookup']].map(([k, lbl]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 rounded-xl font-bold whitespace-nowrap ${tab === k ? 'bg-sky-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'}`}>{lbl}</button>
        ))}
      </div>

      {tab === 'visits' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {visits.map((v) => (
            <div key={v.id} className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="flex justify-between font-bold"><span>{v.patientName}</span><span className="px-2 py-0.5 rounded bg-sky-100 text-sky-700">{v.visitType}</span></div>
              <p className="font-mono text-slate-500">{v.uhid} • Payer: {v.payerType}</p>
              {v.aadhaarLast4 && <p className="text-[11px] text-slate-400">Aadhaar: XXXX-XXXX-{v.aadhaarLast4}</p>}
            </div>
          ))}
        </div>
      )}

      {tab === 'passes' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {passes.map((p) => (
            <div key={p.id} className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div>
                <p className="font-bold">{p.passCode} • {p.holderName} ({p.passType})</p>
                <p className="text-slate-500 font-mono">UHID: {p.patientUhid} • {p.wardOrRoom}</p>
              </div>
              <button onClick={() => downloadPassPdf(p)} className="px-3 py-1.5 rounded-xl border border-sky-400 text-sky-700 font-bold flex items-center gap-1"><FileDown className="w-3.5 h-3.5" /> PDF</button>
            </div>
          ))}
        </div>
      )}

      {tab === 'calls' && (
        <div className="space-y-2">
          {enquiries.map((q) => (
            <div key={q.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between">
              <div><p className="font-bold">{q.callerName} ({q.mobile})</p><p className="text-slate-500">{q.topic} {q.callbackDueAt ? `• Callback: ${q.callbackDueAt}` : ''}</p></div>
              <span className="uppercase text-[10px] font-bold px-2 py-1 rounded bg-amber-100 text-amber-800 h-fit">{q.status}</span>
            </div>
          ))}
        </div>
      )}

      {tab === 'tariffs' && (
        <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4">
          <p className="font-bold text-sm mb-2 flex items-center gap-1"><IndianRupee className="w-4 h-4 text-emerald-600" /> Standard Tariff &amp; Doctor Fee Lookup</p>
          <table className="w-full text-left">
            <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-500"><tr><th className="py-2">Service</th><th>Cash</th><th>TPA</th><th>PM-JAY</th><th>CGHS/ECHS</th></tr></thead>
            <tbody>{TARIFFS.map((t) => (<tr key={t.code} className="border-b border-slate-100 dark:border-slate-800"><td className="py-2 font-bold">{t.label}</td><td>₹{t.cash}</td><td>₹{t.tpa}</td><td>₹{t.pmjay}</td><td>₹{t.cghs}</td></tr>))}</tbody>
          </table>
        </div>
      )}

      <BottomSheet isOpen={modal === 'visit'} onClose={() => setModal(null)} title="Create Front-Office Visit">
        <form onSubmit={submitVisit} className="space-y-2.5">
          <input required placeholder="UHID *" value={uhid} onChange={(e) => setUhid(e.target.value)} className="w-full px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
          <input required placeholder="Patient Name *" value={patientName} onChange={(e) => setPatientName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <div className="grid grid-cols-2 gap-2">
            <select value={visitType} onChange={(e) => setVisitType(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900"><option>OPD</option><option>IPD</option><option>DAYCARE</option></select>
            <select value={payerType} onChange={(e) => setPayerType(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900"><option>Cash</option><option>Corporate</option><option>TPA</option><option>PM-JAY</option><option>CGHS/ECHS</option></select>
          </div>
          <input maxLength={4} placeholder="Aadhaar last 4 digits only (opt.)" value={aadhaarLast4} onChange={(e) => setAadhaarLast4(e.target.value.replace(/\D/g, '').slice(0, 4))} className="w-full px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
          <button type="submit" className="w-full py-3 rounded-2xl bg-sky-600 text-white font-bold min-h-[44px]">Register Visit</button>
        </form>
      </BottomSheet>

      <BottomSheet isOpen={modal === 'pass'} onClose={() => setModal(null)} title="Issue Visitor / Attendant Pass">
        <form onSubmit={submitPass} className="space-y-2.5">
          <select value={passType} onChange={(e) => setPassType(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900"><option value="ATTENDANT">Attendant Pass</option><option value="VISITOR">Visitor Pass</option></select>
          <input required placeholder="Patient UHID *" value={uhid} onChange={(e) => setUhid(e.target.value)} className="w-full px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
          <input required placeholder="Holder Name *" value={holderName} onChange={(e) => setHolderName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <input required placeholder="Mobile *" value={mobile} onChange={(e) => setMobile(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <input required placeholder="Ward / Room *" value={wardOrRoom} onChange={(e) => setWardOrRoom(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <button type="submit" className="w-full py-3 rounded-2xl bg-slate-900 text-white font-bold min-h-[44px]">Issue QR Pass</button>
        </form>
      </BottomSheet>

      <BottomSheet isOpen={modal === 'call'} onClose={() => setModal(null)} title="Log Call / Enquiry">
        <form onSubmit={submitCall} className="space-y-2.5">
          <input required placeholder="Caller Name *" value={callerName} onChange={(e) => setCallerName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <input required placeholder="Mobile *" value={mobile} onChange={(e) => setMobile(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <input required placeholder="Enquiry / Topic *" value={topic} onChange={(e) => setTopic(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <input type="datetime-local" value={callbackDueAt} onChange={(e) => setCallbackDueAt(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <button type="submit" className="w-full py-3 rounded-2xl bg-sky-600 text-white font-bold min-h-[44px]">Save Call Log</button>
        </form>
      </BottomSheet>
    </div>
  );
};
