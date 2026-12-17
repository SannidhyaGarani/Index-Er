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
import { callFunction } from '../firebase/functions';
import { db } from '../firebase/config';
import { PatientOrder } from '../types/hms';

export const subscribePatientOrders = (
  patientId: string,
  callback: (orders: PatientOrder[]) => void,
  onError?: (err: Error) => void
) => {
  if (!patientId) {
    callback([]);
    return () => {};
  }
  const q = query(collection(db, 'patients', patientId, 'orders'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...d.data()
      })) as PatientOrder[];
      callback(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
};

export const addPatientOrder = async (
  patientId: string,
  departmentId: string,
  patientName: string,
  erNumber: string,
  actor: { uid: string; name: string },
  order: { name: string; type: PatientOrder['type'] }
) => {
  await addDoc(collection(db, 'patients', patientId, 'orders'), {
    name: order.name.trim(),
    type: order.type,
    status: 'Ordered',
    result: 'Pending sample processing',
    createdBy: actor.uid,
    createdByName: actor.name,
    createdAt: serverTimestamp()
  });

  await updateDoc(doc(db, 'patients', patientId), {
    updatedAt: serverTimestamp()
  });

  await addDoc(collection(db, 'activity'), {
    departmentId,
    text: `ordered ${order.type}: ${order.name}`,
    authorName: actor.name,
    patientId,
    patientName,
    patientER: erNumber,
    type: 'order',
    actorUid: actor.uid,
    createdAt: serverTimestamp()
  });
};

export const updateOrderStatusCallable = async (
  patientId: string,
  orderId: string,
  status: 'Ordered' | 'Sample sent' | 'Reported',
  result?: string
) => {
  return callFunction('updateOrderStatus', { patientId, orderId, status, result });
};
