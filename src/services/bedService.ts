import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  where,
  limit,
  runTransaction,
  serverTimestamp,
  updateDoc
} from '../firebase/firestore';
import { db } from '../firebase/config';
import { BedDoc, TriageCategory } from '../types/hms';

export const subscribeDepartmentBeds = (
  departmentId: string,
  callback: (beds: BedDoc[]) => void,
  onError?: (err: Error) => void
) => {
  if (!departmentId) {
    callback([]);
    return () => {};
  }
  const q = query(
    collection(db, 'beds'),
    where('departmentId', '==', departmentId),
    orderBy('area', 'asc'),
    orderBy('label', 'asc'),
    limit(120)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ...data,
            code: data.code || data.label,
            name: data.name || data.label,
            category: data.area,
            status: data.patientId ? 'Occupied' : data.status || 'Available'
          } as BedDoc & { category: string };
        })
        .sort((a, b) => {
          const areaCmp = String(a.area || '').localeCompare(String(b.area || ''));
          if (areaCmp !== 0) return areaCmp;
          return String(a.label || '').localeCompare(String(b.label || ''), undefined, { numeric: true });
        });
      callback(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
};

export const assignBedTransaction = async (
  bedId: string,
  patientId: string,
  patientName: string,
  triage: TriageCategory
) => {
  const bedRef = doc(db, 'beds', bedId);
  const patientRef = doc(db, 'patients', patientId);

  await runTransaction(db, async (tx) => {
    const bedSnap = await tx.get(bedRef);
    const pSnap = await tx.get(patientRef);

    if (!bedSnap.exists()) throw new Error('Bed not found.');
    if (!pSnap.exists()) throw new Error('Patient not found.');

    const bedData = bedSnap.data();
    const pData = pSnap.data();

    if (bedData.patientId && bedData.patientId !== patientId) {
      throw new Error(`Bed ${bedData.label || bedData.code} is already occupied.`);
    }

    if (pData.bedId && pData.bedId !== bedId) {
      tx.update(doc(db, 'beds', pData.bedId), {
        patientId: null,
        patientName: null,
        triage: null,
        status: 'Available',
        updatedAt: serverTimestamp()
      });
    }

    tx.update(bedRef, {
      patientId,
      patientName,
      triage,
      status: 'Occupied',
      updatedAt: serverTimestamp()
    });

    tx.update(patientRef, {
      bed: bedData.label || bedData.code,
      bedId,
      updatedAt: serverTimestamp()
    });
  });
};

export const releaseBedTransaction = async (bedId: string) => {
  const bedRef = doc(db, 'beds', bedId);
  await runTransaction(db, async (tx) => {
    const bedSnap = await tx.get(bedRef);
    if (!bedSnap.exists()) return;
    const bedData = bedSnap.data();

    if (bedData.patientId) {
      const pRef = doc(db, 'patients', bedData.patientId);
      const pSnap = await tx.get(pRef);
      if (pSnap.exists()) {
        tx.update(pRef, { bed: null, bedId: null, updatedAt: serverTimestamp() });
      }
    }

    tx.update(bedRef, {
      patientId: null,
      patientName: null,
      triage: null,
      status: 'Available',
      updatedAt: serverTimestamp()
    });
  });
};

export const setBedStatus = async (bedId: string, status: 'Available' | 'Cleaning') => {
  await updateDoc(doc(db, 'beds', bedId), {
    status,
    updatedAt: serverTimestamp()
  });
};
