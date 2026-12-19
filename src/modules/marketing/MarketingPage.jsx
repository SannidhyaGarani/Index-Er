import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, limit } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useHospital } from '../../context/HospitalContext';
import { BottomSheet } from '../../components/common/BottomSheet';
import { Megaphone, Plus, Tent, Share2 } from 'lucide-react';

export const MarketingPage = () => {
  const { showToast } = useHospital();
  const [tab, setTab] = useState('campaigns');
  const [campaigns, setCampaigns] = useState([]);
  const [camps, setCamps] = useState([]);
  const [referrals, setReferrals] = useState([]);
  const [packages, setPackages] = useState([]);
  const [modal, setModal] = useState(null);

  const [name, setName] = useState('');
  const [channel, setChannel] = useState('Google Ads');
  const [budget, setBudget] = useState(50000);
  const [leadsCount, setLeadsCount] = useState(100);
  const [convertedCount, setConvertedCount] = useState(20);
  const [revenueGenerated, setRevenueGenerated] = useState(240000);
  const [location, setLocation] = useState('Indore — Vijay Nagar');

  useEffect(() => {
    const u1 = onSnapshot(query(collection(db, 'marketingCampaigns'), limit(40)), (s) => setCampaigns(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u2 = onSnapshot(query(collection(db, 'healthCamps'), limit(30)), (s) => setCamps(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u3 = onSnapshot(query(collection(db, 'referralPartners'), limit(40)), (s) => setReferrals(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u4 = onSnapshot(query(collection(db, 'marketingPackages'), limit(40)), (s) => setPackages(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    return () => { u1(); u2(); u3(); u4(); };
  }, []);

  const totalBudget = campaigns.reduce((s, c) => s + Number(c.budget || 0), 0);
  const totalLeads = campaigns.reduce((s, c) => s + Number(c.leadsCount || 0), 0);
  const totalRev = campaigns.reduce((s, c) => s + Number(c.revenueGenerated || 0), 0);
  const avgCpl = totalLeads > 0 ? (totalBudget / totalLeads).toFixed(0) : 0;

  const submitCampaign = async (e) => {
    e.preventDefault();
    try {
      const today = new Date().toISOString().slice(0, 10);
      const res = await callFunction('mktCreateCampaign', {
        name, channel, budget: Number(budget), leadsCount: Number(leadsCount),
        convertedCount: Number(convertedCount), revenueGenerated: Number(revenueGenerated),
        startDate: today, endDate: today
      });
      showToast(`Campaign created (CPL ₹${res.metrics.costPerLead}, ROI ${res.metrics.roiPct}%)`, 'success');
      setModal(null);
    } catch (err) {
      showToast(err?.message || 'Campaign failed', 'error');
    }
  };

  const submitCamp = async (e) => {
    e.preventDefault();
    try {
      await callFunction('mktSaveCamp', { title: name, location, date: new Date().toISOString().slice(0, 10), attendees: Number(leadsCount), convertedToOpd: Number(convertedCount) });
      showToast('Health camp saved', 'success');
      setModal(null);
    } catch (err) {
      showToast(err?.message || 'Camp save failed', 'error');
    }
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14 text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2"><Megaphone className="w-6 h-6 text-amber-600" /> Marketing &amp; Business Development</h1>
          <p className="text-slate-500">Campaign CPL/ROI, health camps, referral doctors, packages &amp; aggregate metrics (zero clinical data)</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setModal('campaign')} className="px-3 py-2.5 rounded-2xl bg-amber-600 text-white font-bold flex items-center gap-1 min-h-[44px]"><Plus className="w-4 h-4" /> Campaign</button>
          <button onClick={() => setModal('camp')} className="px-3 py-2.5 rounded-2xl bg-slate-900 text-white font-bold flex items-center gap-1 min-h-[44px]"><Tent className="w-4 h-4" /> Camp</button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-slate-500">Avg Cost / Lead</p><p className="text-xl font-black text-amber-600">₹{avgCpl}</p></div>
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"><p className="text-slate-500">Total Leads</p><p className="text-xl font-black">{totalLeads}</p></div>
        <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200"><p className="text-emerald-600 font-bold">Revenue by Campaigns</p><p className="text-xl font-black text-emerald-600">₹{totalRev.toLocaleString('en-IN')}</p></div>
      </div>

      <div className="flex gap-2 overflow-x-auto">
        {[['campaigns', 'Campaigns'], ['camps', 'Health Camps'], ['referrals', `Referrals (${referrals.length})`], ['packages', `Packages (${packages.length})`]].map(([k, lbl]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 rounded-xl font-bold whitespace-nowrap ${tab === k ? 'bg-amber-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'}`}>{lbl}</button>
        ))}
      </div>

      {tab === 'campaigns' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {campaigns.map((c) => (
            <div key={c.id} className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="flex justify-between font-bold"><span>{c.name}</span><span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700">{c.channel}</span></div>
              <p className="text-slate-500">Budget ₹{c.budget} • Leads {c.leadsCount} • Converted {c.convertedCount}</p>
              <p className="font-bold text-emerald-600">CPL ₹{c.metrics?.costPerLead ?? 0} • Conv {c.metrics?.conversionRatePct ?? 0}% • Rev ₹{c.revenueGenerated}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'camps' && (
        <div className="space-y-2">{camps.map((c) => (<div key={c.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between"><div><p className="font-bold">{c.title}</p><p className="text-slate-500">{c.location} • {c.date}</p></div><span className="font-bold text-emerald-600">{c.convertedToOpd}/{c.attendees} OPD</span></div>))}</div>
      )}

      {tab === 'referrals' && (
        <div className="space-y-2">{referrals.map((r) => (<div key={r.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between"><div><p className="font-bold flex items-center gap-1"><Share2 className="w-3.5 h-3.5" /> {r.name} ({r.type})</p><p className="text-slate-500">{r.referralCount} referrals</p></div><span className="font-bold text-indigo-600">₹{r.revenueAttributed}</span></div>))}</div>
      )}

      {tab === 'packages' && (
        <div className="space-y-2">{packages.map((p) => (<div key={p.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex justify-between"><div><p className="font-bold">{p.name}</p><p className="text-slate-500">{p.inclusions}</p></div><span className="font-bold">₹{p.price} {p.approved ? '✓' : '(Draft)'}</span></div>))}</div>
      )}

      <BottomSheet isOpen={modal === 'campaign'} onClose={() => setModal(null)} title="Launch Marketing Campaign">
        <form onSubmit={submitCampaign} className="space-y-2.5">
          <input required placeholder="Campaign Name *" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <select value={channel} onChange={(e) => setChannel(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900"><option>Google Ads</option><option>Meta / Instagram</option><option>Health Camp</option><option>Referral</option><option>Outdoor / Print</option><option>WhatsApp</option></select>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1"><span>Budget ₹</span><input type="number" value={budget} onChange={(e) => setBudget(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" /></label>
            <label className="space-y-1"><span>Leads</span><input type="number" value={leadsCount} onChange={(e) => setLeadsCount(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" /></label>
            <label className="space-y-1"><span>Converted</span><input type="number" value={convertedCount} onChange={(e) => setConvertedCount(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" /></label>
            <label className="space-y-1"><span>Revenue ₹</span><input type="number" value={revenueGenerated} onChange={(e) => setRevenueGenerated(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" /></label>
          </div>
          <button type="submit" className="w-full py-3 rounded-2xl bg-amber-600 text-white font-bold min-h-[44px]">Save Campaign</button>
        </form>
      </BottomSheet>

      <BottomSheet isOpen={modal === 'camp'} onClose={() => setModal(null)} title="Plan Health Camp">
        <form onSubmit={submitCamp} className="space-y-2.5">
          <input required placeholder="Camp Title *" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <input required placeholder="Location *" value={location} onChange={(e) => setLocation(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <div className="grid grid-cols-2 gap-2">
            <input type="number" placeholder="Attendees" value={leadsCount} onChange={(e) => setLeadsCount(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input type="number" placeholder="OPD Converted" value={convertedCount} onChange={(e) => setConvertedCount(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          </div>
          <button type="submit" className="w-full py-3 rounded-2xl bg-slate-900 text-white font-bold min-h-[44px]">Save Health Camp</button>
        </form>
      </BottomSheet>
    </div>
  );
};
