import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, limit } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useHospital } from '../../context/HospitalContext';
import { BottomSheet } from '../../components/common/BottomSheet';
import { Award, FileCheck2, ShieldAlert, BookOpen, Lock, Plus } from 'lucide-react';

const TABS = [
  { id: 'mrd_audit', col: 'mrdRecords', label: 'MRD & ICD Audit', icon: FileCheck2 },
  { id: 'nabh_indicator', col: 'nabhIndicators', label: 'NABH Indicators', icon: Award },
  { id: 'incident_capa', col: 'qualityIncidents', label: 'Incidents & CAPA', icon: ShieldAlert },
  { id: 'sop_doc', col: 'qualitySops', label: 'Policies & SOPs', icon: BookOpen },
  { id: 'compliance_dpdp', col: 'complianceRegister', label: 'Compliance & DPDP', icon: Lock }
];

export const QualityPage = () => {
  const { showToast } = useHospital();
  const [tab, setTab] = useState('mrd_audit');
  const [rows, setRows] = useState([]);
  const [isOpen, setIsOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [uhid, setUhid] = useState('');
  const [hasConsent, setHasConsent] = useState(true);
  const [hasSummary, setHasSummary] = useState(false);
  const [hasIcd, setHasIcd] = useState(true);
  const [hasSig, setHasSig] = useState(true);
  const [kpiValue, setKpiValue] = useState('0.8%');
  const [capaAction, setCapaAction] = useState('');
  const [version, setVersion] = useState('v1.0');

  const meta = TABS.find((t) => t.id === tab);

  useEffect(() => {
    return onSnapshot(query(collection(db, meta.col), limit(50)), (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => setRows([]));
  }, [meta.col]);

  const submit = async (e) => {
    e.preventDefault();
    let payload = {};
    if (tab === 'mrd_audit') payload = { hasConsent, hasDischargeSummary: hasSummary, hasIcd10Code: hasIcd, hasDoctorSignature: hasSig };
    if (tab === 'nabh_indicator') payload = { kpiValue };
    if (tab === 'incident_capa') payload = { capaAction };
    if (tab === 'sop_doc') payload = { version };
    if (tab === 'compliance_dpdp') payload = { type: 'dpdp_or_licence' };

    try {
      const res = await callFunction('qualitySaveEntry', { section: tab, title, uhid, payload });
      showToast(tab === 'mrd_audit' ? `MRD audit saved (${res.audit.scorePct}% complete)` : 'Record saved', 'success');
      setIsOpen(false);
      setTitle('');
    } catch (err) {
      showToast(err?.message || 'Save failed', 'error');
    }
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14 text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2"><Award className="w-6 h-6 text-purple-600" /> Quality, MRD &amp; Compliance</h1>
          <p className="text-slate-500">MRD completeness/ICD queue, NABH KPIs, incidents &amp; CAPA, SOP control, licences &amp; DPDP log</p>
        </div>
        <button onClick={() => setIsOpen(true)} className="px-4 py-2.5 rounded-2xl bg-purple-600 text-white font-bold flex items-center gap-1 min-h-[44px]"><Plus className="w-4 h-4" /> Add Entry</button>
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.id} onClick={() => setTab(t.id)} className={`px-3 py-2 rounded-xl font-bold whitespace-nowrap flex items-center gap-1.5 min-h-[40px] ${tab === t.id ? 'bg-purple-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'}`}>
              <Icon className="w-4 h-4" /> {t.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {rows.map((r) => (
          <div key={r.id} className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
            <p className="font-bold text-sm">{r.title}</p>
            {r.uhid && <p className="font-mono text-indigo-600">{r.uhid}</p>}
            {r.audit && <p className={`font-bold ${r.audit.complete ? 'text-emerald-600' : 'text-amber-600'}`}>Completeness: {r.audit.scorePct}% {r.audit.missing?.length ? `(Missing: ${r.audit.missing.join(', ')})` : ''}</p>}
            {r.kpiValue && <p className="text-lg font-black text-purple-600">{r.kpiValue}</p>}
            {r.capaAction && <p className="text-slate-500">CAPA: {r.capaAction}</p>}
            {r.version && <p className="font-mono text-slate-500">Version: {r.version}</p>}
          </div>
        ))}
        {rows.length === 0 && <div className="p-8 text-center text-slate-400 bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-300 md:col-span-3">No {meta.label} entries yet.</div>}
      </div>

      <BottomSheet isOpen={isOpen} onClose={() => setIsOpen(false)} title={`New ${meta.label} Entry`}>
        <form onSubmit={submit} className="space-y-2.5">
          <input required placeholder="Title / Indicator / Policy *" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          {tab === 'mrd_audit' && (
            <>
              <input placeholder="UHID" value={uhid} onChange={(e) => setUhid(e.target.value)} className="w-full px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
              <div className="grid grid-cols-2 gap-2">
                <label className="flex items-center gap-2"><input type="checkbox" checked={hasConsent} onChange={(e) => setHasConsent(e.target.checked)} /> Consent</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={hasSummary} onChange={(e) => setHasSummary(e.target.checked)} /> Discharge Sum.</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={hasIcd} onChange={(e) => setHasIcd(e.target.checked)} /> ICD-10 Code</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={hasSig} onChange={(e) => setHasSig(e.target.checked)} /> Signed</label>
              </div>
            </>
          )}
          {tab === 'nabh_indicator' && <input placeholder="KPI Value (e.g. 0.8%, 14 min)" value={kpiValue} onChange={(e) => setKpiValue(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />}
          {tab === 'incident_capa' && <textarea rows={2} placeholder="Corrective & Preventive Action (CAPA)" value={capaAction} onChange={(e) => setCapaAction(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />}
          {tab === 'sop_doc' && <input placeholder="Version (e.g. v2.1)" value={version} onChange={(e) => setVersion(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />}
          <button type="submit" className="w-full py-3 rounded-2xl bg-purple-600 text-white font-bold min-h-[44px]">Save Record</button>
        </form>
      </BottomSheet>
    </div>
  );
};
