import React, { useState, useEffect, useRef } from 'react';
import { collection, onSnapshot, query, where, limit } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useAuth } from '../../hooks/useAuth';
import { useHospital } from '../../context/HospitalContext';
import { generateHospitalPdf } from '../shared/pdfEngine';
import { SignatureStamp, AddendumSheet } from '../shared/ClinicalUI';
import { BedDouble, Plus, ClipboardList, FileDown, CheckCircle2 } from 'lucide-react';
import { BottomSheet } from '../../components/common/BottomSheet';

export const IpdPage = () => {
  const { currentUser } = useAuth();
  const { showToast } = useHospital();
  const canvasRef = useRef(null);
  const deptId = currentUser?.departmentId === 'ALL' ? null : currentUser?.departmentId;

  const [admissions, setAdmissions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [rounds, setRounds] = useState([]);
  const [isAdmitOpen, setIsAdmitOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [addendumTarget, setAddendumTarget] = useState(null);

  // Admit fields
  const [uhid, setUhid] = useState('');
  const [patientName, setPatientName] = useState('');
  const [source, setSource] = useState('OPD');
  const [bedId, setBedId] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [signedConsent, setSignedConsent] = useState(false);

  // SOAP round
  const [subj, setSubj] = useState('');
  const [obj, setObj] = useState('');
  const [asmt, setAsmt] = useState('');
  const [plan, setPlan] = useState('');

  // MAR & nursing log
  const [marDrug, setMarDrug] = useState('');
  const [ioIntake, setIoIntake] = useState('500');
  const [ioOutput, setIoOutput] = useState('350');
  const [painScore, setPainScore] = useState('2');
  const [sbarNote, setSbarNote] = useState('');

  // Discharge
  const [disType, setDisType] = useState('Discharge');
  const [disCourse, setDisCourse] = useState('');
  const [disMeds, setDisMeds] = useState('');

  useEffect(() => {
    const q = deptId
      ? query(collection(db, 'ipdAdmissions'), where('departmentId', '==', deptId), limit(50))
      : query(collection(db, 'ipdAdmissions'), limit(50));
    return onSnapshot(q, (snap) => setAdmissions(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
  }, [deptId]);

  useEffect(() => {
    if (!selected?.id) {
      setRounds([]);
      return;
    }
    const q = query(collection(db, 'ipdRounds'), where('admissionId', '==', selected.id), limit(30));
    return onSnapshot(q, (snap) => setRounds(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
  }, [selected?.id]);

  const startDraw = (e) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const rect = canvasRef.current.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    setSignedConsent(true);
  };
  const moveDraw = (e) => {
    if (e.buttons !== 1) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const rect = canvasRef.current.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const handleAdmit = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await callFunction('ipdAdmit', {
        uhid: uhid.trim().toUpperCase(),
        patientName: patientName.trim(),
        source,
        departmentId: deptId || 'dept-med',
        bedId: bedId.trim() || undefined,
        diagnosis,
        consentDataUrl: signedConsent ? canvasRef.current?.toDataURL() : undefined
      });
      showToast(`Admitted ${patientName} to IPD`, 'success');
      setIsAdmitOpen(false);
      setUhid('');
      setPatientName('');
      setBedId('');
    } catch (err) {
      showToast(err?.message || 'Admission failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSoap = async (e) => {
    e.preventDefault();
    if (!selected) return;
    try {
      await callFunction('ipdAddSoapRound', {
        admissionId: selected.id,
        uhid: selected.uhid,
        departmentId: selected.departmentId,
        subjective: subj,
        objective: obj,
        assessment: asmt,
        plan
      });
      showToast('SOAP round signed', 'success');
      setSubj('');
      setObj('');
      setAsmt('');
      setPlan('');
    } catch (err) {
      showToast(err?.message || 'SOAP save failed', 'error');
    }
  };

  const addNursing = async (kind, payload) => {
    if (!selected) return;
    try {
      await callFunction('ipdAddNursingLog', { admissionId: selected.id, departmentId: selected.departmentId, kind, payload });
      showToast(`Saved nursing ${kind} entry`, 'success');
    } catch (err) {
      showToast(err?.message || 'Nursing save failed', 'error');
    }
  };

  const toggleClearance = async (step) => {
    if (!selected) return;
    const next = !(selected.clearances?.[step]);
    await callFunction('ipdUpdateClearance', { admissionId: selected.id, step, cleared: next });
    setSelected((prev) => ({ ...prev, clearances: { ...(prev?.clearances || {}), [step]: next } }));
  };

  const handleDischarge = async () => {
    if (!selected) return;
    try {
      const res = await callFunction('ipdFinalizeDischarge', {
        admissionId: selected.id,
        type: disType,
        diagnosis: selected.diagnosis || 'Clinical Diagnosis',
        hospitalCourse: disCourse || 'Managed conservatively.',
        dischargeMeds: disMeds ? disMeds.split(',').map((s) => s.trim()).filter(Boolean) : []
      });
      const pdf = await generateHospitalPdf({
        title: `${disType} Summary`,
        docType: 'DISCHARGE_SUMMARY',
        refId: res.summaryId.slice(0, 8),
        uhid: selected.uhid,
        patientName: selected.patientName,
        department: selected.departmentId,
        sections: [
          { heading: 'Diagnosis', lines: [selected.diagnosis || '—'] },
          { heading: 'Hospital Course', lines: [disCourse || 'Managed as per ward protocol.'] },
          { heading: 'Discharge Medications', lines: disMeds ? disMeds.split(',').map((s) => s.trim()) : ['—'] }
        ],
        signature: res.signature
      });
      pdf.download();
      showToast(`${disType} finalized & PDF generated`, 'success');
      setSelected(null);
    } catch (err) {
      showToast(err?.message || 'Discharge blocked — verify clearances', 'error');
    }
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <BedDouble className="w-6 h-6 text-medical-600" /> IPD Inpatient Care
          </h1>
          <p className="text-xs text-slate-500">Admissions, tablet e-sign consent, SOAP rounds, nursing MAR/I&amp;O/SBAR &amp; clearance-gated discharge</p>
        </div>
        <button onClick={() => setIsAdmitOpen(true)} className="px-4 py-2.5 rounded-2xl bg-medical-600 text-white font-bold text-xs flex items-center gap-1.5 min-h-[44px]">
          <Plus className="w-4 h-4" /> New Admission
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="space-y-2">
          {admissions.map((a) => (
            <button
              key={a.id}
              onClick={() => setSelected(a)}
              className={`w-full text-left p-4 rounded-2xl border text-xs bg-white dark:bg-slate-900 ${selected?.id === a.id ? 'border-medical-600 ring-2 ring-medical-500/20' : 'border-slate-200 dark:border-slate-800'}`}
            >
              <div className="flex justify-between font-bold">
                <span>{a.patientName}</span>
                <span className="uppercase text-[10px] text-medical-600">{a.status}</span>
              </div>
              <p className="font-mono text-slate-400 mt-0.5">{a.uhid} • {a.bedLabel || a.bedId || 'No Bed'}</p>
              <p className="text-slate-500 truncate mt-1">{a.diagnosis || 'No diagnosis'}</p>
            </button>
          ))}
        </div>

        <div className="lg:col-span-2 space-y-4">
          {!selected ? (
            <div className="p-8 rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-500">
              Select an admitted patient to open SOAP rounds, nursing MAR/I&amp;O/SBAR charts, and discharge workflow.
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 space-y-5 text-xs">
              <div className="flex justify-between flex-wrap gap-2">
                <div>
                  <h2 className="text-base font-black">{selected.patientName}</h2>
                  <p className="font-mono text-slate-400">{selected.uhid} • Source: {selected.source} • Bed: {selected.bedLabel || 'Pending'}</p>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-medical-50 text-medical-700 font-bold h-fit uppercase">{selected.status}</span>
              </div>

              <form onSubmit={handleSoap} className="space-y-2 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/40">
                <p className="font-bold flex items-center gap-1"><ClipboardList className="w-4 h-4 text-medical-600" /> Doctor SOAP Round Note</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input required placeholder="S: Subjective *" value={subj} onChange={(e) => setSubj(e.target.value)} className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
                  <input required placeholder="O: Objective *" value={obj} onChange={(e) => setObj(e.target.value)} className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
                  <input required placeholder="A: Assessment *" value={asmt} onChange={(e) => setAsmt(e.target.value)} className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
                  <input required placeholder="P: Plan *" value={plan} onChange={(e) => setPlan(e.target.value)} className="px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
                </div>
                <button type="submit" className="px-4 py-2 rounded-xl bg-medical-600 text-white font-bold">Sign SOAP Note</button>
              </form>

              {rounds.map((r) => (
                <div key={r.id} className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1">
                  <p><strong>S:</strong> {r.subjective} | <strong>O:</strong> {r.objective} | <strong>A:</strong> {r.assessment} | <strong>P:</strong> {r.plan}</p>
                  <div className="flex justify-between items-center">
                    <SignatureStamp signature={r.signature} />
                    <button onClick={() => setAddendumTarget(r)} className="text-amber-600 font-bold">+ Addendum</button>
                  </div>
                </div>
              ))}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <p className="font-bold">MAR Drug Given</p>
                  <input value={marDrug} onChange={(e) => setMarDrug(e.target.value)} placeholder="Drug + Dose" className="w-full px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
                  <button type="button" onClick={() => { if (marDrug) { addNursing('mar', { drug: marDrug, givenAt: new Date().toISOString() }); setMarDrug(''); } }} className="w-full py-1.5 rounded-lg bg-emerald-600 text-white font-bold">Log Given</button>
                </div>
                <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <p className="font-bold">I/O &amp; Pain ({painScore}/10)</p>
                  <div className="flex gap-1">
                    <input value={ioIntake} onChange={(e) => setIoIntake(e.target.value)} placeholder="In mL" className="w-1/2 px-2 py-1.5 rounded-lg border border-slate-300 bg-transparent" />
                    <input value={ioOutput} onChange={(e) => setIoOutput(e.target.value)} placeholder="Out mL" className="w-1/2 px-2 py-1.5 rounded-lg border border-slate-300 bg-transparent" />
                  </div>
                  <button type="button" onClick={() => addNursing('io', { intakeMl: Number(ioIntake), outputMl: Number(ioOutput), painScore: Number(painScore) })} className="w-full py-1.5 rounded-lg bg-blue-600 text-white font-bold">Save I/O</button>
                </div>
                <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                  <p className="font-bold">SBAR Handover</p>
                  <input value={sbarNote} onChange={(e) => setSbarNote(e.target.value)} placeholder="Situation / Rec..." className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-transparent" />
                  <button type="button" onClick={() => { if (sbarNote) { addNursing('sbar', { note: sbarNote }); setSbarNote(''); } }} className="w-full py-1.5 rounded-lg bg-purple-600 text-white font-bold">Save SBAR</button>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-2.5">
                <p className="font-bold">Discharge Clearances &amp; Summary PDF</p>
                <div className="flex gap-2 flex-wrap">
                  {['nursing', 'pharmacy', 'billing'].map((step) => (
                    <button key={step} type="button" onClick={() => toggleClearance(step)} className={`px-3 py-1.5 rounded-xl font-bold capitalize flex items-center gap-1 ${selected.clearances?.[step] ? 'bg-emerald-600 text-white' : 'border border-slate-400'}`}>
                      <CheckCircle2 className="w-3.5 h-3.5" /> {step}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select value={disType} onChange={(e) => setDisType(e.target.value)} className="px-2.5 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
                    <option>Discharge</option><option>LAMA</option><option>DAMA</option><option>Referral</option><option>Death</option>
                  </select>
                  <input placeholder="Discharge Meds (comma separated)" value={disMeds} onChange={(e) => setDisMeds(e.target.value)} className="px-2.5 py-2 rounded-xl border border-slate-300 bg-transparent" />
                </div>
                <textarea rows={2} placeholder="Hospital course summary..." value={disCourse} onChange={(e) => setDisCourse(e.target.value)} className="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-transparent" />
                <button type="button" onClick={handleDischarge} className="w-full py-2.5 rounded-xl bg-slate-900 text-white font-bold flex items-center justify-center gap-1.5">
                  <FileDown className="w-4 h-4" /> Finalize {disType}, Release Bed &amp; Download PDF
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <BottomSheet isOpen={isAdmitOpen} onClose={() => setIsAdmitOpen(false)} title="Admit Patient to IPD (with E-Sign Consent)">
        <form onSubmit={handleAdmit} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input required placeholder="UHID *" value={uhid} onChange={(e) => setUhid(e.target.value)} className="px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
            <input required placeholder="Patient Name *" value={patientName} onChange={(e) => setPatientName(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <select value={source} onChange={(e) => setSource(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
              <option value="OPD">From OPD</option><option value="ER">From ER</option><option value="DIRECT">Direct</option>
            </select>
            <input placeholder="Bed ID (optional)" value={bedId} onChange={(e) => setBedId(e.target.value)} className="px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
          </div>
          <input placeholder="Admission Diagnosis" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <div>
            <p className="font-bold mb-1">Admission Consent E-Signature (Sign below)</p>
            <canvas ref={canvasRef} width={360} height={100} onPointerDown={startDraw} onPointerMove={moveDraw} className="w-full h-24 rounded-xl bg-white border border-slate-300 touch-none" />
          </div>
          <button type="submit" disabled={saving} className="w-full py-3 rounded-2xl bg-medical-600 text-white font-bold min-h-[44px]">Admit Patient</button>
        </form>
      </BottomSheet>

      <AddendumSheet isOpen={Boolean(addendumTarget)} onClose={() => setAddendumTarget(null)} collectionPath="ipdRounds" originalId={addendumTarget?.id || ''} uhid={addendumTarget?.uhid} />
    </div>
  );
};
