import React, { useEffect, useState } from 'react';
import { collection, onSnapshot, query, limit, orderBy } from '../../firebase/firestore';
import { db } from '../../firebase/config';
import { callFunction } from '../../firebase/functions';
import { useHospital } from '../../context/HospitalContext';
import { BottomSheet } from '../../components/common/BottomSheet';
import { generateHospitalPdf } from '../shared/pdfEngine';
import { Baby, Plus, FileDown, Activity, Link2 } from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';

export const ObgPage = () => {
  const { showToast } = useHospital();
  const [tab, setTab] = useState('anc');
  const [ancList, setAncList] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [newborns, setNewborns] = useState([]);
  const [selectedAnc, setSelectedAnc] = useState(null);
  const [partograph, setPartograph] = useState([]);

  const [isAncOpen, setIsAncOpen] = useState(false);
  const [isDelivOpen, setIsDelivOpen] = useState(false);
  const [isPartoOpen, setIsPartoOpen] = useState(false);

  // ANC form
  const [motherUhid, setMotherUhid] = useState('');
  const [patientName, setPatientName] = useState('');
  const [gravida, setGravida] = useState(1);
  const [para, setPara] = useState(0);
  const [lmpDate, setLmpDate] = useState('');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [riskStr, setRiskStr] = useState('');

  // Partograph form
  const [hoursActive, setHoursActive] = useState(0);
  const [dilationCm, setDilationCm] = useState(4);
  const [fhrBpm, setFhrBpm] = useState(140);
  const [contractions, setContractions] = useState(3);
  const [liquor, setLiquor] = useState('C');

  // Delivery form
  const [fatherName, setFatherName] = useState('');
  const [mode, setMode] = useState('normal_vaginal');
  const [deliveryDateTime, setDeliveryDateTime] = useState(new Date().toISOString().slice(0, 16));
  const [gestationWeeks, setGestationWeeks] = useState(38);
  const [babyUhid, setBabyUhid] = useState('');
  const [babySex, setBabySex] = useState('Female');
  const [birthWeightGrams, setBirthWeightGrams] = useState(2950);
  const [apgar1Min, setApgar1Min] = useState(8);
  const [apgar5Min, setApgar5Min] = useState(9);

  useEffect(() => {
    const u1 = onSnapshot(query(collection(db, 'obgAntenatal'), limit(40)), (s) => setAncList(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u2 = onSnapshot(query(collection(db, 'obgDeliveries'), limit(40)), (s) => setDeliveries(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    const u3 = onSnapshot(query(collection(db, 'obgNewborns'), limit(40)), (s) => setNewborns(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
    return () => { u1(); u2(); u3(); };
  }, []);

  useEffect(() => {
    if (!selectedAnc) { setPartograph([]); return; }
    const q = query(collection(db, 'obgAntenatal', selectedAnc.id, 'partograph'), orderBy('hoursInActiveLabor', 'asc'), limit(30));
    return onSnapshot(q, (s) => setPartograph(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
  }, [selectedAnc]);

  const submitAnc = async (e) => {
    e.preventDefault();
    try {
      const res = await callFunction('obgRegisterAnc', {
        motherUhid: motherUhid.trim().toUpperCase(),
        patientName,
        gravida: Number(gravida),
        para: Number(para),
        lmpDate,
        bloodGroup,
        highRiskFactors: riskStr.split(',').map((s) => s.trim()).filter(Boolean)
      });
      showToast(`ANC registered (${res.obstetricFormula}, EDD ${res.eddDate})`, 'success');
      setIsAncOpen(false);
    } catch (err) {
      showToast(err?.message || 'Failed to register ANC', 'error');
    }
  };

  const submitPartograph = async (e) => {
    e.preventDefault();
    if (!selectedAnc) return;
    try {
      const res = await callFunction('obgAddPartograph', {
        ancId: selectedAnc.id,
        motherUhid: selectedAnc.motherUhid,
        hoursInActiveLabor: Number(hoursActive),
        dilationCm: Number(dilationCm),
        fhrBpm: Number(fhrBpm),
        contractionsPer10m: Number(contractions),
        liquor
      });
      showToast(`Partograph logged — Zone: ${res.evaluation.zone}`, res.evaluation.zone === 'NORMAL' ? 'success' : 'error');
      setIsPartoOpen(false);
    } catch (err) {
      showToast(err?.message || 'Failed to save partograph entry', 'error');
    }
  };

  const submitDelivery = async (e) => {
    e.preventDefault();
    try {
      const res = await callFunction('obgRecordDelivery', {
        ancId: selectedAnc?.id || '',
        motherUhid: (selectedAnc?.motherUhid || motherUhid).trim().toUpperCase(),
        motherName: selectedAnc?.patientName || patientName,
        fatherName,
        mode,
        deliveryDateTime,
        gestationWeeks: Number(gestationWeeks),
        babyUhid: babyUhid.trim().toUpperCase(),
        babySex,
        birthWeightGrams: Number(birthWeightGrams),
        apgar1Min: Number(apgar1Min),
        apgar5Min: Number(apgar5Min)
      });
      showToast(`Delivery recorded • Birth Reg: ${res.birthRegNo}`, 'success');
      setIsDelivOpen(false);
    } catch (err) {
      showToast(err?.message || 'Delivery record failed', 'error');
    }
  };

  const downloadBirthDataPdf = async (nb) => {
    const pdf = await generateHospitalPdf({
      title: 'Hospital Birth Registration Data Sheet',
      docType: 'BIRTH_RECORD',
      refId: nb.birthRegNo || nb.babyUhid,
      uhid: nb.babyUhid,
      patientName: `B/O ${nb.motherName}`,
      ageSex: `Newborn / ${nb.sex}`,
      department: 'Obstetrics & Labour Room',
      sections: [
        {
          heading: 'Mother & Baby UHID Linkage',
          lines: [
            `Baby UHID: ${nb.babyUhid}`,
            `Mother UHID: ${nb.motherUhid} (${nb.motherName})`,
            `Father Name: ${nb.fatherName || '—'}`,
            `Birth Reg No: ${nb.birthRegNo}`
          ]
        },
        {
          heading: 'Birth Parameters (For Civil Certificate)',
          lines: [
            `Date & Time of Birth: ${nb.birthDateTime}`,
            `Sex: ${nb.sex} | Gestation: ${nb.gestationWeeks} weeks`,
            `Birth Weight: ${nb.birthWeightGrams} g`,
            `APGAR Score: 1 min = ${nb.apgar1Min}/10 | 5 min = ${nb.apgar5Min}/10`,
            `Place of Birth: ${nb.birthPlace}`
          ]
        }
      ]
    });
    pdf.download();
    showToast('Birth certificate data PDF downloaded', 'success');
  };

  const chartData = partograph.map((p) => ({
    hr: `${p.hoursInActiveLabor}h`,
    dilation: p.dilationCm,
    alert: p.evaluation?.alertLineCm ?? Math.min(10, 4 + p.hoursInActiveLabor),
    action: p.evaluation?.actionLineCm ?? Math.max(0, 4 + (p.hoursInActiveLabor - 4))
  }));

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14 text-xs">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Baby className="w-6 h-6 text-pink-600" /> Labour Room &amp; Obstetrics
          </h1>
          <p className="text-slate-500">Antenatal register, WHO partograph, delivery records, mother–baby UHID link &amp; birth data</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setIsAncOpen(true)} className="px-3 py-2.5 rounded-2xl bg-pink-600 text-white font-bold flex items-center gap-1 min-h-[44px]">
            <Plus className="w-4 h-4" /> Register ANC
          </button>
          <button onClick={() => setIsDelivOpen(true)} className="px-3 py-2.5 rounded-2xl bg-slate-900 dark:bg-slate-700 text-white font-bold flex items-center gap-1 min-h-[44px]">
            <Plus className="w-4 h-4" /> Record Delivery
          </button>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto">
        {[['anc', 'Antenatal & Partograph'], ['deliveries', 'Deliveries & Birth Data']].map(([k, lbl]) => (
          <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 rounded-xl font-bold whitespace-nowrap min-h-[40px] ${tab === k ? 'bg-pink-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'}`}>
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'anc' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2.5">
            {ancList.map((a) => (
              <button key={a.id} onClick={() => setSelectedAnc(a)} className={`w-full text-left p-4 rounded-3xl bg-white dark:bg-slate-900 border ${selectedAnc?.id === a.id ? 'border-pink-500 ring-2 ring-pink-200' : 'border-slate-200 dark:border-slate-800'} space-y-1`}>
                <div className="flex justify-between font-bold">
                  <span className="text-sm">{a.patientName} ({a.obstetricFormula})</span>
                  <span className="px-2 py-0.5 rounded bg-pink-50 text-pink-700 uppercase text-[10px]">{a.status}</span>
                </div>
                <p className="font-mono text-slate-500">{a.motherUhid} • BG: {a.bloodGroup} • EDD: {a.eddDate}</p>
                {a.latestPartograph && (
                  <p className={`text-[11px] font-bold ${a.latestPartograph.zone === 'ACTION' ? 'text-red-600' : a.latestPartograph.zone === 'ALERT' ? 'text-amber-600' : 'text-emerald-600'}`}>
                    Partograph: {a.latestPartograph.dilationCm}cm @ {a.latestPartograph.hoursInActiveLabor}h • FHR {a.latestPartograph.fhrBpm} • {a.latestPartograph.zone}
                  </p>
                )}
              </button>
            ))}
            {ancList.length === 0 && <div className="p-6 text-center text-slate-400 bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-300">No ANC patients registered yet.</div>}
          </div>

          <div className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm flex items-center gap-1.5"><Activity className="w-4 h-4 text-pink-600" /> WHO Partograph {selectedAnc ? `— ${selectedAnc.patientName}` : ''}</h2>
              {selectedAnc && (
                <button onClick={() => setIsPartoOpen(true)} className="px-3 py-1.5 rounded-xl bg-pink-600 text-white font-bold">+ Plot Point</button>
              )}
            </div>
            {chartData.length > 0 ? (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="hr" />
                    <YAxis domain={[0, 10]} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="dilation" stroke="#db2777" strokeWidth={2.5} name="Cervical Dilation (cm)" />
                    <Line type="monotone" dataKey="alert" stroke="#d97706" strokeDasharray="4 4" name="Alert Line" />
                    <Line type="monotone" dataKey="action" stroke="#dc2626" strokeDasharray="4 4" name="Action Line" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-slate-400 text-center py-10">{selectedAnc ? 'No partograph points logged yet.' : 'Select an ANC patient to view or plot partograph.'}</p>
            )}
          </div>
        </div>
      )}

      {tab === 'deliveries' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {newborns.map((nb) => (
            <div key={nb.babyUhid} className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm">B/O {nb.motherName} ({nb.sex})</span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-700">{nb.birthRegNo}</span>
              </div>
              <p className="flex items-center gap-1 font-mono text-[11px] text-indigo-600"><Link2 className="w-3.5 h-3.5" /> Mother {nb.motherUhid} ↔ Baby {nb.babyUhid}</p>
              <p className="text-slate-500">Weight: {nb.birthWeightGrams} g • APGAR: {nb.apgar1Min}/{nb.apgar5Min} • {nb.gestationWeeks}w • {nb.birthDateTime}</p>
              <button onClick={() => downloadBirthDataPdf(nb)} className="w-full py-2 rounded-xl border border-pink-300 text-pink-700 font-bold flex items-center justify-center gap-1">
                <FileDown className="w-4 h-4" /> Birth Certificate Data PDF
              </button>
            </div>
          ))}
          {newborns.length === 0 && deliveries.length === 0 && (
            <div className="p-6 text-center text-slate-400 bg-white dark:bg-slate-900 rounded-3xl border border-dashed border-slate-300 md:col-span-2">No deliveries recorded yet.</div>
          )}
        </div>
      )}

      <BottomSheet isOpen={isAncOpen} onClose={() => setIsAncOpen(false)} title="Register Antenatal Case">
        <form onSubmit={submitAnc} className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="Mother UHID *" value={motherUhid} onChange={(e) => setMotherUhid(e.target.value)} className="px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
            <input required placeholder="Patient Name *" value={patientName} onChange={(e) => setPatientName(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input type="number" min={1} placeholder="Gravida" value={gravida} onChange={(e) => setGravida(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input type="number" min={0} placeholder="Para" value={para} onChange={(e) => setPara(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input required type="date" value={lmpDate} onChange={(e) => setLmpDate(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input placeholder="Blood Group" value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          </div>
          <input placeholder="High-risk factors (comma-separated, e.g. GDM, PIH)" value={riskStr} onChange={(e) => setRiskStr(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
          <button type="submit" className="w-full py-3 rounded-2xl bg-pink-600 text-white font-bold min-h-[44px]">Save ANC &amp; Calculate EDD</button>
        </form>
      </BottomSheet>

      <BottomSheet isOpen={isPartoOpen} onClose={() => setIsPartoOpen(false)} title="Plot Partograph Point">
        <form onSubmit={submitPartograph} className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1"><span>Hours Active</span><input type="number" step="0.5" value={hoursActive} onChange={(e) => setHoursActive(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" /></label>
            <label className="space-y-1"><span>Dilation (cm)</span><input type="number" step="0.5" min={0} max={10} value={dilationCm} onChange={(e) => setDilationCm(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" /></label>
            <label className="space-y-1"><span>FHR (bpm)</span><input type="number" value={fhrBpm} onChange={(e) => setFhrBpm(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" /></label>
            <label className="space-y-1"><span>Contractions /10m</span><input type="number" value={contractions} onChange={(e) => setContractions(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-transparent" /></label>
          </div>
          <select value={liquor} onChange={(e) => setLiquor(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
            <option value="I">I — Intact membranes</option><option value="C">C — Clear liquor</option><option value="M">M — Meconium stained</option><option value="B">B — Blood stained</option>
          </select>
          <button type="submit" className="w-full py-3 rounded-2xl bg-pink-600 text-white font-bold min-h-[44px]">Save Partograph Reading</button>
        </form>
      </BottomSheet>

      <BottomSheet isOpen={isDelivOpen} onClose={() => setIsDelivOpen(false)} title="Record Delivery & Link Newborn">
        <form onSubmit={submitDelivery} className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="Mother UHID *" value={selectedAnc?.motherUhid || motherUhid} onChange={(e) => setMotherUhid(e.target.value)} className="px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
            <input required placeholder="Mother Name *" value={selectedAnc?.patientName || patientName} onChange={(e) => setPatientName(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input required placeholder="Baby UHID *" value={babyUhid} onChange={(e) => setBabyUhid(e.target.value)} className="px-3 py-2 font-mono rounded-xl border border-slate-300 bg-transparent" />
            <input placeholder="Father Name" value={fatherName} onChange={(e) => setFatherName(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <select value={mode} onChange={(e) => setMode(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
              <option value="normal_vaginal">Normal Vaginal</option><option value="assisted_vacuum">Assisted Vacuum</option><option value="assisted_forceps">Assisted Forceps</option><option value="lscs_elective">LSCS Elective</option><option value="lscs_emergency">LSCS Emergency</option>
            </select>
            <select value={babySex} onChange={(e) => setBabySex(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-white dark:bg-slate-900">
              <option>Female</option><option>Male</option><option>Ambiguous</option>
            </select>
            <input type="datetime-local" value={deliveryDateTime} onChange={(e) => setDeliveryDateTime(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input type="number" placeholder="Birth Weight (g)" value={birthWeightGrams} onChange={(e) => setBirthWeightGrams(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <input type="number" placeholder="Gestation (wks)" value={gestationWeeks} onChange={(e) => setGestationWeeks(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 bg-transparent" />
            <div className="flex gap-1">
              <input type="number" min={0} max={10} placeholder="APG1" value={apgar1Min} onChange={(e) => setApgar1Min(e.target.value)} className="w-1/2 px-2 py-2 rounded-xl border border-slate-300 bg-transparent" />
              <input type="number" min={0} max={10} placeholder="APG5" value={apgar5Min} onChange={(e) => setApgar5Min(e.target.value)} className="w-1/2 px-2 py-2 rounded-xl border border-slate-300 bg-transparent" />
            </div>
          </div>
          <button type="submit" className="w-full py-3 rounded-2xl bg-slate-900 text-white font-bold min-h-[44px]">Save Delivery &amp; Link UHIDs</button>
        </form>
      </BottomSheet>
    </div>
  );
};
