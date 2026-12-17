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
import { PatientMedication } from '../types/hms';

export const subscribePatientMedications = (
  patientId: string,
  callback: (meds: PatientMedication[]) => void,
  onError?: (err: Error) => void
) => {
  if (!patientId) {
    callback([]);
    return () => {};
  }
  const q = query(collection(db, 'patients', patientId, 'medications'), orderBy('createdAt', 'desc'));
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
        } as PatientMedication;
      });
      callback(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
};

export const addPatientMedication = async (
  patientId: string,
  departmentId: string,
  patientName: string,
  erNumber: string,
  actor: { uid: string; name: string },
  medication: { name: string; dose: string; route: string; status: 'Given' | 'Ongoing' | 'Due' }
) => {
  await addDoc(collection(db, 'patients', patientId, 'medications'), {
    name: medication.name.trim(),
    dose: medication.dose.trim(),
    route: medication.route,
    status: medication.status,
    givenBy: medication.status === 'Given' ? actor.name : '-',
    createdBy: actor.uid,
    createdAt: serverTimestamp()
  });

  await updateDoc(doc(db, 'patients', patientId), {
    updatedAt: serverTimestamp()
  });

  await addDoc(collection(db, 'activity'), {
    departmentId,
    text: `charted medication: ${medication.name} (${medication.dose}, ${medication.route}) [${medication.status}]`,
    authorName: actor.name,
    patientId,
    patientName,
    patientER: erNumber,
    type: 'medication',
    actorUid: actor.uid,
    createdAt: serverTimestamp()
  });
};
