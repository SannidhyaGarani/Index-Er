import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, limit } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useHospital } from '../../context/HospitalContext';
import { BottomSheet } from '../../components/common/BottomSheet';
import { HeartHandshake, Plus, Star, AlertCircle } from 'lucide-react';

export const CrmPage = () => {
  const { showToast } = useHospital();
  const [tab, setTab] = useState('leads');
  const [leads, setLeads] = useState([]);
  const [feedback, setFeedback] = useState([]);
  const [grievances, setGrievances] = useState([]);
  const [modal, setModal] = useState(null);

  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [source, setSource] = useState('Google Ads');
  const [isVip, setIsVip] = useState(false);
  const [consentGiven, setConsentGiven] = useState(true);
  const [uhid, setUhid] = useState('');
  const [rating, setRating] = useState(9);
  const [comment, setComment] = useState('');
  const [category, setCategory] = useState('Waiting Time');
  const [description, setDescription] = useState('');

  useEffect(() => {
    const u1 = onSnapshot(query(collection(db, 'crmLeads'), limit(50)), (s) => setLeads(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u2 = onSnapshot(query(collection(db, 'crmFeedback'), limit(50)), (s) => setFeedback(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u3 = onSnapshot(query(collection(db, 'crmGrievances'), limit(50)), (s) => setGrievances(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    return () => { u1(); u2(); u3(); };
  }, []);

  const promoters = feedback.filter((f) => f.rating >= 9).length;
  const detractors = feedback.filter((f) => f.rating <= 6).length;
  const nps = feedback.length ? Math.round(((promoters - detractors) / feedback.length) * 100) : 0;

  const submitLead = async (e) => {
    e.preventDefault();
    try {
      await callFunction('crmSaveLead', { name, mobile, source, isVip, consentGiven, stage: 'new' });
      showToast('Lead added to pipeline', 'success');
      setModal(null);
    } catch (err) {
      showToast(err?.message || 'Lead save failed', 'error');
    }
  };

  const submitFeedback = async (e) => {
    e.preventDefault();
    try {
      await callFunction('crmLogFeedback', { uhid: uhid.trim().toUpperCase(), touchpoint: 'OPD', rating: Number(rating), comment });
      showToast('NPS feedback recorded', 'success');
      setModal(null);
    } catch (err) {
      showToast(err?.message || 'Feedback failed', 'error');
    }
  };

  const submitGrievance = async (e) => {
    e.preventDefault();
    try {
      await callFunction('crmLogGrievance', { complainantName: name, category, description, slaHours: 24 });
      showToast('Grievance logged with 24h SLA', 'success');
      setModal(null);
    } catch (err) {
      showToast(err?.message || 'Grievance failed', 'error');
    }
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14 text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2"><HeartHandshake className="w-6 h-6 text-pink-600" /> CRM &amp; Patient Relations</h1>
          <p className="text-slate-500">Leads pipeline, Patient 360 (non-clinical), recalls, consent/opt-out templates, NPS &amp; grievances</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setModal('lead')} className="px-3 py-2.5 rounded-2xl bg-pink-600 text-white font-bold flex items-center gap-1 min-h-[44px]"><Plus className="w-4 h-4" /> Lead</button>
          <button onClick={() => setModal('feedback')} className="px-3 py-2.5 rounded-2xl bg-slate-900 text-white font-bold flex items-center gap-1 min-h-[44px]"><Star className="w-4 h-4" /> NPS</button>
          <button onClick={() => setModal('grievance')} className="px-3 py-2.5 rounded-2xl border border-red-300 text-red-600 font-bold flex items-center gap-1 min-h-[44px]"><AlertCircle className="w-4 h-4" /> Grievance</button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-slate-500">Pipeline Leads</p><p className="text-xl font-black">{leads.length}</p></div>
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200"><p className="text-emerald-600 font-bold">Hospital NPS</p><p className="text-xl font-black text-emerald-600">{nps}</p></div>
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200"><p className="text-amber-600 font-bold">Open Grievances</p><p className="text-xl font-black text-amber-600">{grievances.filter((g) => g.status === 'open').length}</p></div>
      </div>

      <div className="flex gap-2">
        {[['leads', 'Leads & VIP Desk'], ['feedback', 'NPS Surveys'], ['grievances', 'Grievances']].map(([k, lbl]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 rounded-xl font-bold ${tab === k ? 'bg-pink-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'}`}>{lbl}</button>
        ))}
      </div>

      {tab === 'leads' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {leads.map((l) => (
            <div key={l.id} className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="flex justify-between font-bold"><span>{l.name} {l.isVip ? '⭐ VIP' : ''}</span><span className="uppercase text-[10px] px-2 py-0.5 rounded bg-pink-50 text-pink-700">{l.stage}</span></div>
              <p className="text-slate-500">{l.mobile} • {l.source}</p>
              <p className="text-[11px]">{l.consentGiven && !l.optedOut ? '✓ WhatsApp/SMS Consent' : '⊘ Opted Out / No Consent'}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'feedback' && (
        <div className="space-y-2">{feedback.map((f) => (<div key={f.id} className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between"><div><p className="font-bold">{f.uhid} • {f.touchpoint}</p><p className="text-slate-500">{f.comment || '—'}</p></div><span className="font-black text-base text-emerald-600">{f.rating}/10</span></div>))}</div>
      )}

      {tab === 'grievances' && (
        <div className="space-y-2">{grievances.map((g) => (<div key={g.id} className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-red-200 flex justify-between"><div><p className="font-bold text-red-700">{g.category} — {g.complainantName}</p><p className="text-slate-600">{g.description}</p></div><span className="text-[10px] font-bold">SLA {g.slaHours}h</span></div>))}</div>
      )}

      <BottomSheet isOpen={modal === 'lead'} onClose={() => setModal(null)} title="Add CRM Lead">
        <form onSubmit={submitLead} className="space-y-2.5">
          <input required placeholder="Full Name *" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <input required placeholder="Mobile *" value={mobile} onChange={(e) => setMobile(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <input placeholder="Source (Google Ads / Camp / Walk-in)" value={source} onChange={(e) => setSource(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <label className="flex items-center gap-2"><input type="checkbox" checked={isVip} onChange={(e) => setIsVip(e.target.checked)} /> VIP / International Patient</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={consentGiven} onChange={(e) => setConsentGiven(e.target.checked)} /> Communication Consent Given</label>
          <button type="submit" className="w-full py-3 rounded-2xl bg-pink-600 text-white font-bold min-h-[44px]">Save Lead</button>
        </form>
      </BottomSheet>

      <BottomSheet isOpen={modal === 'feedback'} onClose={() => setModal(null)} title="Record NPS Feedback (0–10)">
        <form onSubmit={submitFeedback} className="space-y-2.5">
          <input required placeholder="UHID *" value={uhid} onChange={(e) => setUhid(e.target.value)} className="w-full px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
          <input type="number" min={0} max={10} value={rating} onChange={(e) => setRating(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <textarea rows={2} placeholder="Comment" value={comment} onChange={(e) => setComment(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <button type="submit" className="w-full py-3 rounded-2xl bg-slate-900 text-white font-bold min-h-[44px]">Submit NPS</button>
        </form>
      </BottomSheet>

      <BottomSheet isOpen={modal === 'grievance'} onClose={() => setModal(null)} title="Log Patient Grievance">
        <form onSubmit={submitGrievance} className="space-y-2.5">
          <input required placeholder="Complainant Name *" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900"><option>Waiting Time</option><option>Billing</option><option>Staff Behaviour</option><option>Facility</option><option>Other</option></select>
          <textarea required rows={3} placeholder="Description *" value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <button type="submit" className="w-full py-3 rounded-2xl bg-red-600 text-white font-bold min-h-[44px]">Open Grievance Ticket</button>
        </form>
      </BottomSheet>
    </div>
  );
};
