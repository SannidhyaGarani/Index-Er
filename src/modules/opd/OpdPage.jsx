import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { collection, onSnapshot, query, where, orderBy, limit, getDocs } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useAuth } from '../../hooks/useAuth';
import { useHospital } from '../../context/HospitalContext';
import { useDepartments } from '../../hooks/useDepartments';
import { useStaff } from '../../hooks/useStaff';
import { ICD10_MASTER, DRUG_MASTER, LAB_TEST_MASTER } from '../shared/masters';
import { generateHospitalPdf } from '../shared/pdfEngine';
import { SafetyAlertsBanner, SignatureStamp, AddendumSheet } from '../shared/ClinicalUI';
import { Calendar, Tv, FileDown, Stethoscope, Plus, Repeat } from 'lucide-react';
import { BottomSheet } from '../../components/common/BottomSheet';

export const OpdPage = () => {
  const { currentUser } = useAuth();
  const { showToast } = useHospital();
  const { departments } = useDepartments();
  const { staff } = useStaff(currentUser?.departmentId === 'ALL' ? null : currentUser?.departmentId, currentUser?.departmentId === 'ALL');

  const today = new Date().toISOString().slice(0, 10);
  const deptId = currentUser?.departmentId === 'ALL' ? 'dept-med' : currentUser?.departmentId || 'dept-med';

  const [tab, setTab] = useState('queue');
  const [appointments, setAppointments] = useState([]);
  const [consults, setConsults] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [saving, setSaving] = useState(false);

  // Booking state
  const [uhid, setUhid] = useState('');
  const [patientName, setPatientName] = useState('');
  const [doctorUid, setDoctorUid] = useState('');
  const [slotTime, setSlotTime] = useState('10:00');
  const [source, setSource] = useState('reception');
  const [chiefComplaint, setChiefComplaint] = useState('');

  // Pre-vitals & Consult state
  const [activeAppt, setActiveAppt] = useState(null);
  const [preBp, setPreBp] = useState('120/80');
  const [prePulse, setPrePulse] = useState('82');
  const [preSpo2, setPreSpo2] = useState('98');
  const [preTemp, setPreTemp] = useState('98.4');

  const [complaints, setComplaints] = useState('');
  const [history, setHistory] = useState('');
  const [examination, setExamination] = useState('');
  const [icdCode, setIcdCode] = useState('I10');
  const [selectedLab, setSelectedLab] = useState('LOINC-718-7');
  const [labOrders, setLabOrders] = useState([]);
  const [drugPick, setDrugPick] = useState(DRUG_MASTER[0].id);
  const [dose, setDose] = useState('500 mg');
  const [frequency, setFrequency] = useState('TDS');
  const [duration, setDuration] = useState('5 days');
  const [rxItems, setRxItems] = useState([]);
  const [advice, setAdvice] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [safetyAlerts, setSafetyAlerts] = useState([]);
  const [overrideReason, setOverrideReason] = useState('');
  const [addendumTarget, setAddendumTarget] = useState(null);

  useEffect(() => {
    const q = query(
      collection(db, 'opdAppointments'),
      where('departmentId', '==', deptId),
      orderBy('date', 'desc'),
      limit(60)
    );
    return onSnapshot(q, (snap) => setAppointments(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
  }, [deptId]);

  useEffect(() => {
    const q = query(collection(db, 'opdConsults'), where('departmentId', '==', deptId), limit(30));
    return onSnapshot(q, (snap) => setConsults(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
  }, [deptId]);

  useEffect(() => {
    if (!currentUser?.uid) return;
    getDocs(collection(db, 'users', currentUser.uid, 'rxTemplates'))
      .then((snap) => setTemplates(snap.docs.map((d) => ({ id: d.id, ...d.data() }))))
      .catch(() => {});
  }, [currentUser?.uid]);

  const handleBook = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const docObj = staff.find((s) => s.uid === doctorUid) || currentUser;
      await callFunction('opdBookAppointment', {
        uhid: uhid.trim().toUpperCase(),
        patientName: patientName.trim(),
        doctorUid: docObj.uid,
        doctorName: docObj.name,
        departmentId: deptId,
        date: today,
        slotTime,
        source,
        chiefComplaint
      });
      showToast('OPD appointment booked', 'success');
      setUhid('');
      setPatientName('');
      setChiefComplaint('');
      setTab('queue');
    } catch (err) {
      showToast(err?.message || 'Booking failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (appt, status) => {
    try {
      const res = await callFunction('opdUpdateAppointmentStatus', { appointmentId: appt.id, status });
      showToast(res.token ? `Checked in — Token ${res.token}` : `Marked ${status}`, 'success');
    } catch (err) {
      showToast(err?.message || 'Update failed', 'error');
    }
  };

  const savePreVitals = async () => {
    if (!activeAppt) return;
    try {
      await callFunction('opdRecordPreVitals', {
        appointmentId: activeAppt.id,
        bp: preBp,
        pulse: Number(prePulse),
        spo2: Number(preSpo2),
        temp: Number(preTemp)
      });
      showToast('Pre-consult vitals recorded', 'success');
    } catch (err) {
      showToast(err?.message || 'Failed to save vitals', 'error');
    }
  };

  const addDrugToRx = () => {
    const meta = DRUG_MASTER.find((d) => d.id === drugPick);
    if (!meta) return;
    const freqMap = { OD: 1, BD: 2, TDS: 3, QID: 4 };
    const doseNum = parseFloat(dose) || 0;
    setRxItems((prev) => [
      ...prev,
      {
        drugId: meta.id,
        name: `${meta.generic} (${meta.brand}) ${meta.strength}`,
        dose,
        doseMg: doseNum,
        route: meta.route,
        frequency,
        frequencyPerDay: freqMap[frequency] || 1,
        duration
      }
    ]);
  };

  const handleSignConsult = async (e) => {
    e.preventDefault();
    if (!activeAppt) return;
    try {
      setSaving(true);
      const icd = ICD10_MASTER.find((x) => x.code === icdCode) || ICD10_MASTER[0];
      const res = await callFunction('opdSaveConsult', {
        appointmentId: activeAppt.id,
        uhid: activeAppt.uhid,
        departmentId: activeAppt.departmentId,
        allergies: [],
        complaints,
        history,
        examination,
        diagnoses: [{ code: icd.code, title: icd.title }],
        labOrders,
        radiologyOrders: [],
        rxItems,
        advice,
        followUpDate,
        overrideSafetyReason: overrideReason.trim() || undefined
      });
      if (res.blockedBySafety) {
        setSafetyAlerts(res.alerts || []);
        showToast('Safety alerts triggered — review or enter override reason', 'error');
        return;
      }
      showToast('OPD Consultation signed & orders dispatched', 'success');
      setActiveAppt(null);
      setRxItems([]);
      setLabOrders([]);
      setSafetyAlerts([]);
      setOverrideReason('');
    } catch (err) {
      showToast(err?.message || 'Consult save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const printRxPdf = async (c) => {
    const pdf = await generateHospitalPdf({
      title: 'OPD Prescription & Consultation Summary',
      docType: 'OPD_RX',
      refId: c.id.slice(0, 8),
      uhid: c.uhid,
      patientName: appointments.find((a) => a.id === c.appointmentId)?.patientName || c.uhid,
      department: departments.find((d) => d.id === c.departmentId)?.name || c.departmentId,
      sections: [
        { heading: 'Complaints & Examination', lines: [c.complaints, c.history, c.examination].filter(Boolean) },
        { heading: 'Diagnoses (ICD-10)', lines: (c.diagnoses || []).map((d) => `${d.code} — ${d.title}`) },
        { heading: 'Rx / Medications', lines: (c.rxItems || []).map((r, i) => `${i + 1}. ${r.name} | ${r.dose} | ${r.route} | ${r.frequency} × ${r.duration}`) },
        { heading: 'Advice & Follow-Up', lines: [c.advice || '—', c.followUpDate ? `Follow-up: ${c.followUpDate}` : ''] }
      ],
      signature: c.signature
    });
    pdf.download();
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Stethoscope className="w-6 h-6 text-medical-600" /> OPD Clinic &amp; E-Prescription
          </h1>
          <p className="text-xs text-slate-500">Booking, token queue, pre-vitals, ICD-10 consult, CDS checks &amp; WhatsApp-ready PDF</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Link to={`/tv/opd/${deptId}`} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold flex items-center gap-1.5 min-h-[40px]">
            <Tv className="w-4 h-4 text-emerald-600" /> Waiting Room TV
          </Link>
          <button onClick={() => setTab('queue')} className={`px-3 py-2 rounded-xl text-xs font-bold min-h-[40px] ${tab === 'queue' ? 'bg-medical-600 text-white' : 'bg-slate-200 dark:bg-slate-800'}`}>Queue ({appointments.length})</button>
          <button onClick={() => setTab('book')} className={`px-3 py-2 rounded-xl text-xs font-bold min-h-[40px] ${tab === 'book' ? 'bg-medical-600 text-white' : 'bg-slate-200 dark:bg-slate-800'}`}>+ Book</button>
          <button onClick={() => setTab('history')} className={`px-3 py-2 rounded-xl text-xs font-bold min-h-[40px] ${tab === 'history' ? 'bg-medical-600 text-white' : 'bg-slate-200 dark:bg-slate-800'}`}>Signed ({consults.length})</button>
        </div>
      </div>

      {tab === 'queue' && (
        <div className="space-y-2.5">
          {appointments.length === 0 ? (
            <div className="p-8 text-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500">
              No OPD appointments yet. Click <strong>+ Book</strong> to add one.
            </div>
          ) : (
            appointments.map((a) => (
              <div key={a.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {a.token && <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono font-black">{a.token}</span>}
                    <span className="font-bold text-sm text-slate-900 dark:text-white">{a.patientName}</span>
                    <span className="font-mono text-slate-400">{a.uhid}</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 uppercase text-[10px] font-bold">{a.status}</span>
                  </div>
                  <p className="text-slate-500 mt-1">{a.date} {a.slotTime} • Dr. {a.doctorName} • Source: {a.source}</p>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {a.status === 'booked' && (
                    <>
                      <button onClick={() => updateStatus(a, 'checked_in')} className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold">Check-In</button>
                      <button onClick={() => updateStatus(a, 'no_show')} className="px-3 py-1.5 rounded-xl border border-slate-300 font-bold">No-Show</button>
                      <button onClick={() => updateStatus(a, 'cancelled')} className="px-3 py-1.5 rounded-xl text-red-600 font-bold">Cancel</button>
                    </>
                  )}
                  {(a.status === 'checked_in' || a.status === 'in_consult') && (
                    <button onClick={() => { setActiveAppt(a); setComplaints(a.chiefComplaint || ''); updateStatus(a, 'in_consult'); }} className="px-3 py-1.5 rounded-xl bg-medical-600 text-white font-bold">
                      Consult / Vitals
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'book' && (
        <form onSubmit={handleBook} className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
          <h2 className="font-bold text-sm flex items-center gap-2"><Calendar className="w-4 h-4 text-medical-600" /> Book OPD Appointment</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input required placeholder="UHID (IDX-...) *" value={uhid} onChange={(e) => setUhid(e.target.value)} className="px-3 py-2.5 font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            <input required placeholder="Patient Name *" value={patientName} onChange={(e) => setPatientName(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            <select value={doctorUid} onChange={(e) => setDoctorUid(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[42px]">
              <option value="">{currentUser?.name} (Self)</option>
              {staff.filter((s) => ['hod', 'consultant', 'pg'].includes(s.role)).map((s) => (
                <option key={s.uid} value={s.uid}>{s.name} ({s.role})</option>
              ))}
            </select>
            <input type="time" value={slotTime} onChange={(e) => setSlotTime(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            <select value={source} onChange={(e) => setSource(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[42px]">
              <option value="reception">Reception</option>
              <option value="phone">Phone Desk</option>
              <option value="patient_link">Patient Self-Link</option>
            </select>
            <input placeholder="Chief Complaint" value={chiefComplaint} onChange={(e) => setChiefComplaint(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
          </div>
          <button type="submit" disabled={saving} className="w-full py-3 rounded-2xl bg-medical-600 text-white font-bold min-h-[44px]">Book Appointment</button>
        </form>
      )}

      {tab === 'history' && (
        <div className="space-y-3">
          {consults.map((c) => (
            <div key={c.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs space-y-2">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <span className="font-mono font-bold text-medical-600">{c.uhid}</span>
                  <span className="ml-2 font-bold">{(c.diagnoses || []).map((d) => `${d.code} ${d.title}`).join(', ')}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => setAddendumTarget(c)} className="px-3 py-1 rounded-xl border border-amber-300 text-amber-700 font-bold">+ Addendum</button>
                  <button onClick={() => printRxPdf(c)} className="px-3 py-1 rounded-xl bg-slate-900 text-white font-bold flex items-center gap-1"><FileDown className="w-3.5 h-3.5" /> PDF</button>
                </div>
              </div>
              <p className="text-slate-600 dark:text-slate-300">{c.complaints}</p>
              <SignatureStamp signature={c.signature} />
            </div>
          ))}
        </div>
      )}

      <BottomSheet isOpen={Boolean(activeAppt)} onClose={() => setActiveAppt(null)} title={activeAppt ? `Consult — ${activeAppt.patientName} (${activeAppt.token || activeAppt.uhid})` : 'Consult'}>
        {activeAppt && (
          <form onSubmit={handleSignConsult} className="space-y-3 text-xs">
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/50 space-y-2">
              <p className="font-bold">Nurse Pre-Consult Vitals</p>
              <div className="grid grid-cols-4 gap-2">
                <input value={preBp} onChange={(e) => setPreBp(e.target.value)} placeholder="BP" className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
                <input value={prePulse} onChange={(e) => setPrePulse(e.target.value)} placeholder="HR" className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
                <input value={preSpo2} onChange={(e) => setPreSpo2(e.target.value)} placeholder="SpO2" className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
                <input value={preTemp} onChange={(e) => setPreTemp(e.target.value)} placeholder="Temp" className="px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
              </div>
              <button type="button" onClick={savePreVitals} className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold">Save Vitals</button>
            </div>

            <SafetyAlertsBanner alerts={safetyAlerts} />
            {safetyAlerts.length > 0 && (
              <input placeholder="Safety override reason (required for HIGH alert)" value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-red-300 bg-transparent" />
            )}

            <textarea required rows={2} placeholder="Presenting Complaints *" value={complaints} onChange={(e) => setComplaints(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input placeholder="History" value={history} onChange={(e) => setHistory(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
              <input placeholder="Examination" value={examination} onChange={(e) => setExamination(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            </div>

            <select value={icdCode} onChange={(e) => setIcdCode(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
              {ICD10_MASTER.map((d) => <option key={d.code} value={d.code}>{d.code} — {d.title}</option>)}
            </select>

            <div className="flex gap-2">
              <select value={selectedLab} onChange={(e) => setSelectedLab(e.target.value)} className="flex-1 px-2 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                {LAB_TEST_MASTER.map((t) => <option key={t.code} value={t.code}>{t.code} — {t.name}</option>)}
              </select>
              <button type="button" onClick={() => { const t = LAB_TEST_MASTER.find((x) => x.code === selectedLab); if (t) setLabOrders((p) => [...p, { code: t.code, name: t.name }]); }} className="px-3 py-2 rounded-xl bg-indigo-600 text-white font-bold">+ Lab</button>
            </div>
            {labOrders.length > 0 && <p className="text-[11px] text-indigo-600">Lab Orders: {labOrders.map((l) => l.name).join(', ')}</p>}

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
              <select value={drugPick} onChange={(e) => setDrugPick(e.target.value)} className="sm:col-span-2 px-2 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                {DRUG_MASTER.map((d) => <option key={d.id} value={d.id}>{d.generic} {d.strength}</option>)}
              </select>
              <input value={dose} onChange={(e) => setDose(e.target.value)} placeholder="Dose" className="px-2 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
              <select value={frequency} onChange={(e) => setFrequency(e.target.value)} className="px-2 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                <option>OD</option><option>BD</option><option>TDS</option><option>QID</option>
              </select>
              <button type="button" onClick={addDrugToRx} className="px-2 py-2 rounded-xl bg-medical-600 text-white font-bold flex items-center justify-center gap-1"><Plus className="w-3 h-3" /> Rx</button>
            </div>
            {templates.length > 0 && (
              <button type="button" onClick={() => setRxItems(templates[0].rxItems || [])} className="text-[11px] text-medical-600 font-bold flex items-center gap-1"><Repeat className="w-3 h-3" /> Load template: {templates[0].name}</button>
            )}
            {rxItems.map((r, i) => (
              <p key={i} className="text-[11px] font-mono bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg">{r.name} • {r.dose} • {r.frequency} × {r.duration}</p>
            ))}

            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Advice" value={advice} onChange={(e) => setAdvice(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
              <input type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent" />
            </div>

            <button type="submit" disabled={saving} className="w-full py-3 rounded-2xl bg-medical-600 text-white font-bold min-h-[44px]">
              {saving ? 'Signing...' : 'Sign Consultation & Send Orders'}
            </button>
          </form>
        )}
      </BottomSheet>

      <AddendumSheet
        isOpen={Boolean(addendumTarget)}
        onClose={() => setAddendumTarget(null)}
        collectionPath="opdConsults"
        originalId={addendumTarget?.id || ''}
        uhid={addendumTarget?.uhid}
      />
    </div>
  );
};
