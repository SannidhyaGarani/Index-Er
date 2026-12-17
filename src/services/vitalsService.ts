import {
  collection,
  addDoc,
  doc,
  updateDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp
} from '../firebase/firestore';
import { db } from '../firebase/config';
import { PatientVitals } from '../types/hms';

export const subscribePatientVitals = (
  patientId: string,
  callback: (vitals: PatientVitals[]) => void,
  onError?: (err: Error) => void
) => {
  if (!patientId) {
    callback([]);
    return () => {};
  }
  const q = query(collection(db, 'patients', patientId, 'vitals'), orderBy('createdAt', 'asc'));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data();
        const dt = data.createdAt?.toDate ? data.createdAt.toDate() : new Date();
        return {
          id: d.id,
          ...data,
          time: dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        } as PatientVitals;
      });
      callback(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
};

export const addPatientVitals = async (
  patientId: string,
  departmentId: string,
  patientName: string,
  erNumber: string,
  actor: { uid: string; name: string },
  newVitals: { bp: string; pulse: number; spo2: number; temp: number; rr: number; gcs?: string; rbs?: number }
) => {
  const parts = String(newVitals.bp || '120/80').split('/');
  const bpSys = parseInt(parts[0], 10) || 120;
  const bpDia = parseInt(parts[1], 10) || 80;

  const vitalPayload = {
    bp: newVitals.bp,
    bpSys,
    bpDia,
    pulse: Number(newVitals.pulse),
    spo2: Number(newVitals.spo2),
    temp: Number(newVitals.temp),
    rr: Number(newVitals.rr),
    gcs: newVitals.gcs || '15/15',
    rbs: newVitals.rbs ? Number(newVitals.rbs) : null,
    recordedBy: actor.uid,
    recordedByName: actor.name,
    createdAt: serverTimestamp()
  };

  await addDoc(collection(db, 'patients', patientId, 'vitals'), vitalPayload);

  await updateDoc(doc(db, 'patients', patientId), {
    initialVitals: {
      bp: vitalPayload.bp,
      bpSys: vitalPayload.bpSys,
      bpDia: vitalPayload.bpDia,
      pulse: vitalPayload.pulse,
      spo2: vitalPayload.spo2,
      temp: vitalPayload.temp,
      rr: vitalPayload.rr,
      gcs: vitalPayload.gcs,
      rbs: vitalPayload.rbs
    },
    lastStatusAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

  await addDoc(collection(db, 'activity'), {
    departmentId,
    text: `recorded new vitals: BP ${vitalPayload.bp}, HR ${vitalPayload.pulse}, SpO2 ${vitalPayload.spo2}%`,
    authorName: actor.name,
    patientId,
    patientName,
    patientER: erNumber,
    type: 'vitals',
    actorUid: actor.uid,
    createdAt: serverTimestamp()
  });
};
