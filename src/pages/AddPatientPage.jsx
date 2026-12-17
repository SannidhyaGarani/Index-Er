import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useHospital } from '../context/HospitalContext';
import { useAuth } from '../hooks/useAuth';
import { useBeds } from '../hooks/useBeds';
import { useStaff } from '../hooks/useStaff';
import { addPatientTransaction, checkDuplicatePatient } from '../services/patientService';
import {
  UserPlus,
  ShieldAlert,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Upload,
  FileText,
  X
} from 'lucide-react';

export const AddPatientPage = () => {
  const { showToast } = useHospital();
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const departmentId = currentUser?.departmentId === 'ALL' ? 'dept-er' : currentUser?.departmentId || 'dept-er';
  const { beds } = useBeds(departmentId);
  const { staff } = useStaff(departmentId, false);

  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [duplicateMatches, setDuplicateMatches] = useState([]);
  const [formError, setFormError] = useState('');

  // Step 1: Registration
  const defaultLocalDateTime = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
  const [arrivalDateTime, setArrivalDateTime] = useState(defaultLocalDateTime);
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('Male');
  const [mobile, setMobile] = useState('');
  const [attendantName, setAttendantName] = useState('');
  const [attendantRelation, setAttendantRelation] = useState('Relative');
  const [attendantMobile, setAttendantMobile] = useState('');
  const [address, setAddress] = useState('');
  const [abhaId, setAbhaId] = useState('');
  const [arrivalMode, setArrivalMode] = useState('108 Ambulance');
  const [referredFrom, setReferredFrom] = useState('');

  // Step 2: Clinical
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [hpi, setHpi] = useState('');
  const [allergies, setAllergies] = useState('');
  const [comorbidities, setComorbidities] = useState('');
  const [isMLC, setIsMLC] = useState(false);
  const [policeStation, setPoliceStation] = useState('');
  const [firNumber, setFirNumber] = useState('');
  const [broughtBy, setBroughtBy] = useState('');

  // Step 3: Triage & Vitals
  const [triageCategory, setTriageCategory] = useState('Orange');
  const [triageReason, setTriageReason] = useState('');
  const [bp, setBp] = useState('120/80');
  const [pulse, setPulse] = useState('88');
  const [spo2, setSpo2] = useState('98');
  const [temp, setTemp] = useState('98.4');
  const [rr, setRr] = useState('18');
  const [gcs, setGcs] = useState('15/15');
  const [rbs, setRbs] = useState('110');
  const [provisionalDiagnosis, setProvisionalDiagnosis] = useState('');
  const [bedId, setBedId] = useState(() => searchParams.get('bedId') || '');
  const [assignedPgId, setAssignedPgId] = useState(currentUser?.uid || '');
  const [consultant, setConsultant] = useState('Dr. Deepak Sharma');

  // Step 4: Attachments & DPDP Consent
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [consentGiven, setConsentGiven] = useState(true);
  const [consentBy, setConsentBy] = useState('');

  const availableBeds = beds.filter((b) => !b.patientId && b.status !== 'Cleaning');
  const clinicalAssignees = staff.filter((s) => s.active && (s.designation === 'PG' || s.role === 'staff' || s.role === 'hod'));

  const runDuplicateCheck = async () => {
    try {
      const matches = await checkDuplicatePatient(departmentId, mobile, name, Number(age));
      setDuplicateMatches(matches);
    } catch {
      // non-blocking warning check
    }
  };

  const handleNext = async () => {
    setFormError('');
    if (step === 1) {
      if (!name.trim() || age === '' || Number(age) < 0 || Number(age) > 130) {
        setFormError('Please enter valid Patient Name and Age (0-130).');
        return;
      }
      await runDuplicateCheck();
    } else if (step === 2) {
      if (!chiefComplaint.trim()) {
        setFormError('Please enter Chief Complaint.');
        return;
      }
    }
    setStep((prev) => Math.min(prev + 1, 4));
  };

  const handlePrev = () => {
    setFormError('');
    setStep((prev) => Math.max(prev - 1, 1));
  };

  const handleFilesSelected = (e) => {
    const files = Array.from(e.target.files || []);
    const valid = files.filter((f) => {
      if (f.size > 10 * 1024 * 1024) {
        showToast(`${f.name} exceeds 10 MB limit`, 'error');
        return false;
      }
      return true;
    });
    setSelectedFiles((prev) => [...prev, ...valid]);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!consentGiven) {
      setFormError('DPDP Act clinical data consent acknowledgment is required.');
      return;
    }

    try {
      setSubmitting(true);
      const chosenBed = beds.find((b) => b.id === bedId);
      const chosenPg = clinicalAssignees.find((s) => s.uid === assignedPgId);

      const created = await addPatientTransaction(
        departmentId,
        'ER',
        currentUser,
        {
          arrivalDateTime,
          name,
          age: Number(age),
          gender,
          mobile: mobile.trim(),
          address: address.trim() || 'Indore, MP',
          attendant: {
            name: attendantName.trim() || 'Relative',
            relation: attendantRelation.trim() || 'Relative',
            mobile: attendantMobile.trim()
          },
          abhaId: abhaId.trim() || null,
          arrivalMode,
          referredFrom: referredFrom.trim() || 'Direct ER Arrival',
          chiefComplaint: chiefComplaint.trim(),
          hpi: hpi.trim(),
          allergies: allergies ? allergies.split(',').map((s) => s.trim()).filter(Boolean) : ['No known drug allergies'],
          comorbidities: comorbidities ? comorbidities.split(',').map((s) => s.trim()).filter(Boolean) : ['None'],
          isMLC,
          mlcDetails: isMLC
            ? {
                policeStation: policeStation.trim(),
                firNumber: firNumber.trim() || 'GD Pending',
                broughtBy: broughtBy.trim() || attendantName.trim() || 'Police'
              }
            : null,
          triageCategory,
          triageReason: triageReason.trim() || chiefComplaint.trim(),
          bedId: bedId || null,
          bed: chosenBed ? chosenBed.label || chosenBed.code : null,
          assignedPgId: chosenPg?.uid || currentUser.uid,
          assignedPg: chosenPg?.name || currentUser.name,
          consultant: consultant.trim() || 'Dr. Deepak Sharma',
          provisionalDiagnosis: provisionalDiagnosis.trim() || chiefComplaint.trim(),
          vitals: {
            bp,
            pulse: Number(pulse),
            spo2: Number(spo2),
            temp: Number(temp),
            rr: Number(rr),
            gcs,
            rbs: Number(rbs)
          },
          consentGiven,
          consentBy: consentBy.trim() || attendantName.trim() || name.trim()
        },
        selectedFiles,
        setUploadProgress
      );

      showToast(`Patient ${name} admitted (${created.erNumber})`, 'success');
      navigate(`/patients/${created.id}`);
    } catch (err) {
      setFormError(err?.message || 'Failed to register patient.');
      showToast(err?.message || 'Registration failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto pb-12 space-y-4">
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-medical-500/10 text-medical-600 dark:text-medical-400">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Emergency Intake &amp; Triage</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Step {step} of 4:{' '}
                {step === 1
                  ? 'Registration'
                  : step === 2
                  ? 'Clinical & MLC'
                  : step === 3
                  ? 'Triage & Vitals'
                  : 'Attachments, Consent & Submit'}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
            ER No: Auto-Gen
          </span>
        </div>

        <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-3">
          <div
            className="h-full bg-medical-600 transition-all duration-300 rounded-full"
            style={{ width: `${(step / 4) * 100}%` }}
          />
        </div>
      </div>

      {formError && (
        <div className="p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs font-semibold text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      {/* Duplicate Warning Banner (Non-blocking) */}
      {duplicateMatches.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Possible Duplicate Patient Record Detected
            </span>
            <button
              type="button"
              onClick={() => setDuplicateMatches([])}
              className="text-amber-700 dark:text-amber-300 font-bold"
            >
              Dismiss
            </button>
          </div>
          {duplicateMatches.map((m) => (
            <p key={m.id} className="text-amber-800 dark:text-amber-300">
              • {m.name} ({m.age}y) — <span className="font-mono font-bold">{m.erNumber}</span> ({m.mobile || 'No phone'}) •{' '}
              {m.isClosed ? 'Closed' : 'Currently in ER'}
            </p>
          ))}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-sm">
        {step === 1 && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 pb-2 border-b border-slate-100 dark:border-slate-800">
              1. Patient Demographics &amp; Arrival
            </h3>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Arrival Date &amp; Time (Editable)
              </label>
              <input
                type="datetime-local"
                value={arrivalDateTime}
                onChange={(e) => setArrivalDateTime(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ramesh Kumar"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Age (Years) *</label>
                <input
                  type="number"
                  required
                  min="0"
                  max="130"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  onBlur={runDuplicateCheck}
                  placeholder="e.g. 45"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Gender *</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Mobile Number</label>
                <input
                  type="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  onBlur={runDuplicateCheck}
                  placeholder="+91 98123 45678"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  ABHA / Aadhaar (Optional)
                </label>
                <input
                  type="text"
                  value={abhaId}
                  onChange={(e) => setAbhaId(e.target.value)}
                  placeholder="14-digit ABHA number"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Locality, City"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Mode of Arrival</label>
                <select
                  value={arrivalMode}
                  onChange={(e) => setArrivalMode(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                >
                  <option value="108 Ambulance">108 Government Ambulance</option>
                  <option value="Walk-in">Walk-in / Private Vehicle</option>
                  <option value="Police PCR Van">Police PCR Van</option>
                  <option value="Private Ambulance">Private Ambulance</option>
                  <option value="Referred">Referred</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Referred From</label>
                <input
                  type="text"
                  value={referredFrom}
                  onChange={(e) => setReferredFrom(e.target.value)}
                  placeholder="Hospital / Direct"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Attendant Details (Name, Relation &amp; Mobile)
              </label>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  value={attendantName}
                  onChange={(e) => setAttendantName(e.target.value)}
                  placeholder="Attendant Name"
                  className="px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                />
                <input
                  type="text"
                  value={attendantRelation}
                  onChange={(e) => setAttendantRelation(e.target.value)}
                  placeholder="Relation"
                  className="px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                />
                <input
                  type="tel"
                  value={attendantMobile}
                  onChange={(e) => setAttendantMobile(e.target.value)}
                  placeholder="Mobile"
                  className="px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                />
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 pb-2 border-b border-slate-100 dark:border-slate-800">
              2. Clinical Complaint &amp; Medico-Legal Check
            </h3>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Chief Complaint *
              </label>
              <textarea
                rows={2}
                required
                value={chiefComplaint}
                onChange={(e) => setChiefComplaint(e.target.value)}
                placeholder="e.g. Crushing retrosternal chest pain radiating to left shoulder"
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                History of Present Illness (HPI)
              </label>
              <textarea
                rows={2}
                value={hpi}
                onChange={(e) => setHpi(e.target.value)}
                placeholder="Onset, duration, progression..."
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Known Drug Allergies
                </label>
                <input
                  type="text"
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                  placeholder="e.g. Penicillin, Sulfa"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Comorbidities</label>
                <input
                  type="text"
                  value={comorbidities}
                  onChange={(e) => setComorbidities(e.target.value)}
                  placeholder="e.g. T2DM, Hypertension"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-red-600" />
                  <div>
                    <span className="text-sm font-bold text-red-900 dark:text-red-200 block">
                      Medico-Legal Case (MLC)?
                    </span>
                    <span className="text-xs text-red-700 dark:text-red-300">
                      RTA, Assault, Poisoning, Burns, Hanging, Animal Bite
                    </span>
                  </div>
                </div>

                <input
                  type="checkbox"
                  checked={isMLC}
                  onChange={(e) => setIsMLC(e.target.checked)}
                  className="w-5 h-5 text-red-600 rounded focus:ring-red-500 cursor-pointer"
                />
              </div>

              {isMLC && (
                <div className="pt-3 border-t border-red-200 dark:border-red-900/50 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-red-900 dark:text-red-200 mb-1">Police Station</label>
                    <input
                      type="text"
                      value={policeStation}
                      onChange={(e) => setPoliceStation(e.target.value)}
                      placeholder="Station Name"
                      className="w-full px-3 py-2 rounded-xl border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900 min-h-[40px]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-red-900 dark:text-red-200 mb-1">FIR / DD No.</label>
                    <input
                      type="text"
                      value={firNumber}
                      onChange={(e) => setFirNumber(e.target.value)}
                      placeholder="GD / FIR No"
                      className="w-full px-3 py-2 rounded-xl border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900 min-h-[40px]"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-red-900 dark:text-red-200 mb-1">Brought By</label>
                    <input
                      type="text"
                      value={broughtBy}
                      onChange={(e) => setBroughtBy(e.target.value)}
                      placeholder="Constable / Relative"
                      className="w-full px-3 py-2 rounded-xl border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900 min-h-[40px]"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 pb-2 border-b border-slate-100 dark:border-slate-800">
              3. Triage Category &amp; Emergency Vitals
            </h3>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                Assign Triage Priority Category *
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { cat: 'Red', label: 'Red (P1 Critical)', color: 'bg-red-600' },
                  { cat: 'Orange', label: 'Orange (P2 Very Urgent)', color: 'bg-orange-500' },
                  { cat: 'Yellow', label: 'Yellow (P3 Urgent)', color: 'bg-amber-500' },
                  { cat: 'Green', label: 'Green (P4 Non-Urgent)', color: 'bg-emerald-600' }
                ].map((item) => (
                  <button
                    key={item.cat}
                    type="button"
                    onClick={() => setTriageCategory(item.cat)}
                    className={`p-3 rounded-2xl border-2 text-xs font-bold flex flex-col items-center justify-center gap-1 transition-all min-h-[64px] ${
                      triageCategory === item.cat
                        ? `${item.color} text-white border-transparent shadow-md scale-[1.02]`
                        : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">BP (mmHg)</label>
                <input
                  type="text"
                  value={bp}
                  onChange={(e) => setBp(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">Pulse (bpm)</label>
                <input
                  type="number"
                  value={pulse}
                  onChange={(e) => setPulse(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">SpO2 (%)</label>
                <input
                  type="number"
                  value={spo2}
                  onChange={(e) => setSpo2(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">Temp (°F)</label>
                <input
                  type="number"
                  step="0.1"
                  value={temp}
                  onChange={(e) => setTemp(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">Resp Rate</label>
                <input
                  type="number"
                  value={rr}
                  onChange={(e) => setRr(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">RBS (mg/dL)</label>
                <input
                  type="number"
                  value={rbs}
                  onChange={(e) => setRbs(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">GCS</label>
                <input
                  type="text"
                  value={gcs}
                  onChange={(e) => setGcs(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                  Provisional Diagnosis
                </label>
                <input
                  type="text"
                  value={provisionalDiagnosis}
                  onChange={(e) => setProvisionalDiagnosis(e.target.value)}
                  placeholder="Initial clinical impression"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Bed / Bay Allocation
                </label>
                <select
                  value={bedId}
                  onChange={(e) => setBedId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                >
                  <option value="">Triage Waiting Area (No Bed)</option>
                  {availableBeds.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label || b.code} ({b.area})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Assigned PG Resident
                </label>
                <select
                  value={assignedPgId}
                  onChange={(e) => setAssignedPgId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                >
                  {clinicalAssignees.map((pg) => (
                    <option key={pg.uid} value={pg.uid}>
                      {pg.name} ({pg.shift || 'Duty'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Consultant</label>
                <input
                  type="text"
                  value={consultant}
                  onChange={(e) => setConsultant(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 min-h-[44px]"
                />
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 pb-2 border-b border-slate-100 dark:border-slate-800">
              4. Review Summary, Attachments &amp; DPDP Consent
            </h3>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Patient:</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {name} ({age}y / {gender})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Triage:</span>
                <span className="font-bold text-medical-600 dark:text-medical-400">
                  {triageCategory} Category
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">MLC:</span>
                <span className="font-bold">{isMLC ? `Yes (${policeStation || 'Police'})` : 'No'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Chief Complaint:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200 text-right max-w-[240px] truncate">
                  {chiefComplaint}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Vitals:</span>
                <span className="font-mono font-bold">
                  BP {bp} • HR {pulse} • SpO2 {spo2}%
                </span>
              </div>
            </div>

            {/* Real Firebase Storage File Picker */}
            <label className="block p-4 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl text-center space-y-2 cursor-pointer hover:border-medical-500 transition-colors">
              <input
                type="file"
                multiple
                accept="image/*,application/pdf"
                onChange={handleFilesSelected}
                className="hidden"
              />
              <Upload className="w-6 h-6 text-slate-400 mx-auto" />
              <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Upload Bedside ECG, Referral Slip, or Documents (Max 10 MB, Image/PDF)
              </p>
              <p className="text-[11px] text-slate-400">Tap to browse files or capture photo</p>
            </label>

            {selectedFiles.length > 0 && (
              <div className="space-y-1.5">
                {selectedFiles.map((file, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs"
                  >
                    <span className="flex items-center gap-2 font-medium truncate">
                      <FileText className="w-4 h-4 text-medical-600 shrink-0" />
                      {file.name} ({Math.round(file.size / 1024)} KB)
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-red-500 p-1"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* DPDP Act 2023 Consent */}
            <div className="p-4 rounded-2xl bg-medical-50/70 dark:bg-medical-950/30 border border-medical-200 dark:border-medical-800 space-y-2 text-xs">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentGiven}
                  onChange={(e) => setConsentGiven(e.target.checked)}
                  className="mt-0.5 w-4 h-4 text-medical-600 rounded"
                />
                <span className="text-slate-800 dark:text-slate-200 font-medium leading-relaxed">
                  <strong>DPDP Act Consent:</strong> Informed consent obtained from patient/attendant for emergency
                  treatment, digital clinical record processing, and medico-legal reporting (where applicable).
                </span>
              </label>
              <input
                type="text"
                value={consentBy}
                onChange={(e) => setConsentBy(e.target.value)}
                placeholder={`Consent given by (default: ${attendantName || name || 'Patient/Attendant'})`}
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[38px]"
              />
            </div>

            {submitting && uploadProgress > 0 && uploadProgress < 100 && (
              <div className="text-xs text-medical-600 font-bold">
                Uploading clinical attachments: {uploadProgress}%
              </div>
            )}
          </div>
        )}
      </div>

      <div className="sticky bottom-16 lg:bottom-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-3 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shadow-lg">
        {step > 1 ? (
          <button
            type="button"
            onClick={handlePrev}
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => navigate('/patients')}
            className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-500 min-h-[44px]"
          >
            Cancel
          </button>
        )}

        {step < 4 ? (
          <button
            type="button"
            onClick={handleNext}
            className="flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-medical-600 hover:bg-medical-700 text-white text-xs font-bold shadow min-h-[44px]"
          >
            <span>Next Step</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={submitting}
            onClick={handleSubmit}
            className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-lg shadow-emerald-600/30 min-h-[44px] disabled:opacity-60"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{submitting ? 'Admitting to ER...' : 'Register & Admit to ER'}</span>
          </button>
        )}
      </div>
    </div>
  );
};
