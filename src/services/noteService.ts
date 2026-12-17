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
import { PatientNote } from '../types/hms';

export const subscribePatientNotes = (
  patientId: string,
  callback: (notes: PatientNote[]) => void,
  onError?: (err: Error) => void
) => {
  if (!patientId) {
    callback([]);
    return () => {};
  }
  const q = query(collection(db, 'patients', patientId, 'notes'), orderBy('createdAt', 'desc'));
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
        } as PatientNote;
      });
      callback(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
};

export const addPatientNote = async (
  patientId: string,
  departmentId: string,
  patientName: string,
  erNumber: string,
  actor: { uid: string; name: string; roleTitle?: string },
  text: string
) => {
  await addDoc(collection(db, 'patients', patientId, 'notes'), {
    text: text.trim(),
    author: `${actor.name} (${actor.roleTitle || 'Clinical Note'})`,
    createdBy: actor.uid,
    createdAt: serverTimestamp()
  });

  await updateDoc(doc(db, 'patients', patientId), {
    updatedAt: serverTimestamp()
  });

  await addDoc(collection(db, 'activity'), {
    departmentId,
    text: `added progress note: "${text.trim().slice(0, 75)}"`,
    authorName: actor.name,
    patientId,
    patientName,
    patientER: erNumber,
    type: 'note',
    actorUid: actor.uid,
    createdAt: serverTimestamp()
  });
};
