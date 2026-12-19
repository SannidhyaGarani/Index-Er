import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useHospital } from '../context/HospitalContext';
import { useDepartments } from '../hooks/useDepartments';
import {
  registerHospitalPatient,
  detectDuplicatePatients,
  mergeDuplicatePatients,
  createHospitalEncounter,
  searchPatientsGlobal
} from '../services/encounterService';
import {
  Users,
  UserPlus,
  Search,
  AlertTriangle,
  GitMerge,
  Stethoscope,
  ShieldCheck
} from 'lucide-react';
import { BottomSheet } from '../components/common/BottomSheet';

export const PatientMasterPage = () => {
  const navigate = useNavigate();
  const { currentUser, can } = useAuth();
  const { showToast } = useHospital();
  const { departments } = useDepartments();

  const [tab, setTab] = useState('directory');
  const [searchQ, setSearchQ] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);

  // Registration form
  const [name, setName] = useState('');
  const [dob, setDob] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('Male');
  const [mobile, setMobile] = useState('');
  const [abhaId, setAbhaId] = useState('');
  const [aadhaarLast4, setAadhaarLast4] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [guardianRelation, setGuardianRelation] = useState('Relative');
  const [guardianMobile, setGuardianMobile] = useState('');
  const [address, setAddress] = useState('');
  const [payerType, setPayerType] = useState('Self');
  const [bloodGroup, setBloodGroup] = useState('Unknown');
  const [allergies, setAllergies] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('en');
  const [consentGiven, setConsentGiven] = useState(true);
  const [duplicates, setDuplicates] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  // Merge tool
  const [primaryUhid, setPrimaryUhid] = useState('');
  const [duplicateUhid, setDuplicateUhid] = useState('');
  const [mergeReason, setMergeReason] = useState('');

  // Encounter modal
  const [encPatient, setEncPatient] = useState(null);
  const [encType, setEncType] = useState('OPD');
  const [encDeptId, setEncDeptId] = useState('dept-med');
  const [encComplaint, setEncComplaint] = useState('');

  useEffect(() => {
    const q = searchQ.trim();
    if (q.length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        setSearching(true);
        const res = await searchPatientsGlobal(q, 20);
        setResults(res.results || []);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQ]);

  const runDupCheck = async () => {
    try {
      const res = await detectDuplicatePatients({ mobile, name, dob, gender, abhaId });
      setDuplicates(res.matches || []);
      if ((res.matches || []).length === 0) showToast('No duplicates detected', 'success');
    } catch (err) {
      showToast(err?.message || 'Duplicate check failed', 'error');
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (aadhaarLast4 && !/^\d{4}$/.test(aadhaarLast4.trim())) {
      showToast('Enter ONLY the last 4 digits of Aadhaar (never the full 12 digits).', 'error');
      return;
    }
    try {
      setSubmitting(true);
      const res = await registerHospitalPatient({
        name: name.trim(),
        dob: dob || null,
        age: age ? Number(age) : undefined,
        gender,
        mobile: mobile.trim(),
        abhaId: abhaId.trim() || null,
        aadhaarLast4: aadhaarLast4.trim() || null,
        guardian: { name: guardianName.trim(), relation: guardianRelation, mobile: guardianMobile.trim() },
        address: address.trim(),
        payerType,
        bloodGroup,
        preferredLanguage,
        allergies: allergies ? allergies.split(',').map((s) => s.trim()).filter(Boolean) : [],
        departmentId: currentUser?.departmentId === 'ALL' ? 'dept-front' : currentUser?.departmentId || 'dept-er',
        consentGiven,
        consentBy: guardianName.trim() || name.trim()
      });
      showToast(`Registered ${res.name} with UHID ${res.uhid}`, 'success');
      setSearchQ(res.uhid);
      setTab('directory');
      setName('');
      setMobile('');
      setAbhaId('');
      setAadhaarLast4('');
      setDuplicates([]);
    } catch (err) {
      showToast(err?.message || 'Registration failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMerge = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      const res = await mergeDuplicatePatients({
        primaryUhid: primaryUhid.trim().toUpperCase(),
        duplicateUhid: duplicateUhid.trim().toUpperCase(),
        reason: mergeReason.trim()
      });
      showToast(`Merged ${res.duplicateUhid} -> ${res.primaryUhid} (${res.movedEncountersCount} encounters moved)`, 'success');
      setPrimaryUhid('');
      setDuplicateUhid('');
      setMergeReason('');
    } catch (err) {
      showToast(err?.message || 'Merge failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartEncounter = async (e) => {
    e.preventDefault();
    if (!encPatient) return;
    try {
      setSubmitting(true);
      const res = await createHospitalEncounter({
        uhid: encPatient.uhid || encPatient.id,
        type: encType,
        departmentId: encDeptId,
        chiefComplaint: encComplaint.trim()
      });
      showToast(`Started ${res.type} encounter (${res.encounterId.slice(0, 8)})`, 'success');
      setEncPatient(null);
      setEncComplaint('');
    } catch (err) {
      showToast(err?.message || 'Could not start encounter', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-6 h-6 text-medical-600 dark:text-medical-400" />
            Hospital Patient Master (UHID)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Single UHID (<code className="font-mono">IDX-YYMM-NNNNNN</code>) across ER, OPD, IPD &amp; Daycare with sharded counters
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-200/70 dark:bg-slate-800 p-1 rounded-2xl text-xs font-bold">
          <button onClick={() => setTab('directory')} className={`px-3 py-1.5 rounded-xl min-h-[36px] ${tab === 'directory' ? 'bg-white dark:bg-slate-900 shadow-xs text-medical-600' : 'text-slate-600 dark:text-slate-400'}`}>
            Search
          </button>
          <button onClick={() => setTab('register')} className={`px-3 py-1.5 rounded-xl min-h-[36px] ${tab === 'register' ? 'bg-white dark:bg-slate-900 shadow-xs text-medical-600' : 'text-slate-600 dark:text-slate-400'}`}>
            + Register UHID
          </button>
          {can('MERGE_PATIENTS') && (
            <button onClick={() => setTab('merge')} className={`px-3 py-1.5 rounded-xl min-h-[36px] ${tab === 'merge' ? 'bg-white dark:bg-slate-900 shadow-xs text-amber-600' : 'text-slate-600 dark:text-slate-400'}`}>
              Merge Duplicates
            </button>
          )}
        </div>
      </div>

      {tab === 'directory' && (
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Search by UHID (IDX-2612-...), patient name, or mobile number..."
              className="w-full pl-11 pr-4 py-3 text-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-h-[48px]"
            />
          </div>

          {searching ? (
            <p className="text-xs text-slate-400 px-2">Searching hospital master index...</p>
          ) : results.length === 0 ? (
            <div className="p-8 text-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500">
              {searchQ.trim().length < 2 ? 'Type at least 2 characters to search across all hospital patients.' : 'No matching patients found.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {results.map((p) => (
                <div key={p.id} className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-medical-50 dark:bg-medical-950/60 text-medical-700 dark:text-medical-300 text-[10px] font-mono font-bold">
                        {p.uhid || p.erNumber || p.id}
                      </span>
                      {p.erNumber && (
                        <span className="px-2 py-0.5 rounded bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 text-[10px] font-mono font-bold">
                          {p.erNumber}
                        </span>
                      )}
                    </div>
                    <p className="font-bold text-sm text-slate-900 dark:text-white mt-1 truncate">{p.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {p.age ?? '—'}y / {p.gender} • {p.mobile || 'No mobile'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {p.uhid && (
                      <button
                        onClick={() => setEncPatient(p)}
                        className="px-3 py-2 rounded-xl bg-medical-600 text-white text-[11px] font-bold flex items-center gap-1 min-h-[38px]"
                      >
                        <Stethoscope className="w-3.5 h-3.5" /> Encounter
                      </button>
                    )}
                    {p.isLegacyEr && (
                      <button
                        onClick={() => navigate(`/patients/${p.id}`)}
                        className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-[11px] font-bold min-h-[38px]"
                      >
                        Open ER
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'register' && (
        <form onSubmit={handleRegister} className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 space-y-4 text-xs">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-medical-600" /> Unified Patient Registration
            </h2>
            <button type="button" onClick={runDupCheck} className="px-3 py-1.5 rounded-xl border border-amber-300 text-amber-700 dark:text-amber-300 font-bold">
              Check Duplicates
            </button>
          </div>

          {duplicates.length > 0 && (
            <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 space-y-1">
              <p className="font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1">
                <AlertTriangle className="w-4 h-4" /> Possible Duplicates Found ({duplicates.length})
              </p>
              {duplicates.map((d) => (
                <p key={d.id} className="text-[11px] text-amber-900 dark:text-amber-100">
                  {d.uhid} — {d.name} ({d.gender}, {d.mobile}) [matched on: <strong>{d.reason}</strong>]
                </p>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input required placeholder="Full Name *" value={name} onChange={(e) => setName(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            <input type="date" placeholder="DOB" value={dob} onChange={(e) => setDob(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            <input type="number" min={0} max={130} placeholder="Age (years)" value={age} onChange={(e) => setAge(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            <select value={gender} onChange={(e) => setGender(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[42px]">
              <option>Male</option>
              <option>Female</option>
              <option>Other</option>
            </select>
            <input placeholder="Mobile Number" value={mobile} onChange={(e) => setMobile(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            <input placeholder="ABHA ID (Optional)" value={abhaId} onChange={(e) => setAbhaId(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            <div>
              <input
                maxLength={4}
                pattern="\d{4}"
                placeholder="Aadhaar LAST 4 digits only"
                value={aadhaarLast4}
                onChange={(e) => setAadhaarLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]"
              />
              <span className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5"><ShieldCheck className="w-3 h-3" /> Full 12-digit Aadhaar is never stored</span>
            </div>
            <select value={payerType} onChange={(e) => setPayerType(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[42px]">
              <option>Self</option>
              <option>Ayushman/PMJAY</option>
              <option>CGHS/ECHS</option>
              <option>TPA/Insurance</option>
              <option>Corporate</option>
              <option>Scheme</option>
            </select>
            <select value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[42px]">
              <option>Unknown</option><option>A+</option><option>A-</option><option>B+</option><option>B-</option><option>AB+</option><option>AB-</option><option>O+</option><option>O-</option>
            </select>
            <input placeholder="Guardian Name" value={guardianName} onChange={(e) => setGuardianName(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            <input placeholder="Guardian Relation" value={guardianRelation} onChange={(e) => setGuardianRelation(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            <input placeholder="Guardian Mobile" value={guardianMobile} onChange={(e) => setGuardianMobile(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            <input placeholder="Address" value={address} onChange={(e) => setAddress(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px] sm:col-span-2" />
            <select value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[42px]">
              <option value="en">English</option>
              <option value="hi">Hindi</option>
            </select>
            <input placeholder="Known Allergies (comma separated)" value={allergies} onChange={(e) => setAllergies(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px] sm:col-span-3" />
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={consentGiven} onChange={(e) => setConsentGiven(e.target.checked)} />
            <span>DPDP Act clinical data storage &amp; treatment consent obtained</span>
          </label>

          <button type="submit" disabled={submitting} className="w-full py-3 rounded-2xl bg-medical-600 text-white font-bold min-h-[44px]">
            {submitting ? 'Generating UHID...' : 'Register Patient & Issue UHID'}
          </button>
        </form>
      )}

      {tab === 'merge' && can('MERGE_PATIENTS') && (
        <form onSubmit={handleMerge} className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-amber-300 dark:border-amber-800 space-y-3 text-xs">
          <h2 className="text-sm font-bold text-amber-700 dark:text-amber-300 flex items-center gap-2">
            <GitMerge className="w-4 h-4" /> Merge Duplicate UHID Records (HOD / MRD)
          </h2>
          <p className="text-slate-500">
            Repoints all encounters from the Duplicate UHID into the Primary UHID, merges allergies, archives the duplicate, and writes an immutable entry to <code>mergeLogs</code> and <code>auditLogs</code>.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input required placeholder="Primary UHID to KEEP (IDX-...)" value={primaryUhid} onChange={(e) => setPrimaryUhid(e.target.value)} className="px-3 py-2.5 font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
            <input required placeholder="Duplicate UHID to ARCHIVE (IDX-...)" value={duplicateUhid} onChange={(e) => setDuplicateUhid(e.target.value)} className="px-3 py-2.5 font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
          </div>
          <input required minLength={5} placeholder="Reason / Verification Reference (min 5 chars) *" value={mergeReason} onChange={(e) => setMergeReason(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
          <button type="submit" disabled={submitting} className="w-full py-3 rounded-2xl bg-amber-600 text-white font-bold min-h-[44px]">
            {submitting ? 'Merging...' : 'Confirm & Merge Duplicate UHIDs'}
          </button>
        </form>
      )}

      <BottomSheet isOpen={Boolean(encPatient)} onClose={() => setEncPatient(null)} title={encPatient ? `Start Encounter — ${encPatient.name}` : 'Start Encounter'}>
        <form onSubmit={handleStartEncounter} className="space-y-3 text-xs">
          <select value={encType} onChange={(e) => setEncType(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[42px]">
            <option value="OPD">OPD Consultation</option>
            <option value="ER">Emergency (ER)</option>
            <option value="IPD">IPD Admission</option>
            <option value="DAYCARE">Daycare</option>
          </select>
          <select value={encDeptId} onChange={(e) => setEncDeptId(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 min-h-[42px]">
            {departments.filter((d) => d.active).map((d) => (
              <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
            ))}
          </select>
          <input placeholder="Chief Complaint / Reason" value={encComplaint} onChange={(e) => setEncComplaint(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent min-h-[42px]" />
          <button type="submit" disabled={submitting} className="w-full py-3 rounded-2xl bg-medical-600 text-white font-bold min-h-[44px]">
            Create Encounter
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};
