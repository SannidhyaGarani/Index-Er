import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  where,
  type DocumentSnapshot
} from '../firebase/firestore';
import { callFunction } from '../firebase/functions';
import { db } from '../firebase/config';

export const subscribeHospitalCensus = (callback: (census: any) => void, onError?: (err: Error) => void) => {
  return onSnapshot(
    doc(db, 'hospitalStats', 'census'),
    (snap) => {
      callback(snap.exists() ? snap.data() : { total: 0, available: 0, occupied: 0, cleaning: 0, maintenance: 0, reserved: 0, blocked: 0 });
    },
    (err) => onError?.(err)
  );
};

export const subscribeWardStats = (
  departmentId: string | null,
  isSuperAdmin: boolean,
  callback: (wards: any[]) => void,
  onError?: (err: Error) => void
) => {
  const ref = collection(db, 'wardStats');
  const q = isSuperAdmin || !departmentId || departmentId === 'ALL'
    ? query(ref, orderBy('wardName', 'asc'), limit(60))
    : query(ref, where('departmentId', '==', departmentId), limit(40));

  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    (err) => onError?.(err)
  );
};

export const getWardBedsPage = async (params: {
  wardId: string;
  pageSize?: number;
  cursor?: DocumentSnapshot | null;
}) => {
  const pageSize = params.pageSize || 40;
  const constraints: any[] = [where('wardId', '==', params.wardId), orderBy('label', 'asc')];
  if (params.cursor) constraints.push(startAfter(params.cursor));
  constraints.push(limit(pageSize + 1));

  const snap = await getDocs(query(collection(db, 'beds'), ...constraints));
  const hasMore = snap.docs.length > pageSize;
  const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
  return {
    beds: docs.map((d) => ({ id: d.id, ...d.data() })),
    lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
    hasMore
  };
};

export const getBedHistory = async (wardId: string, max = 30) => {
  const snap = await getDocs(
    query(collection(db, 'bedHistory'), where('wardId', '==', wardId), orderBy('createdAt', 'desc'), limit(max))
  );
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

export const adtAssignBed = (payload: {
  bedId: string;
  encounterId?: string;
  patientId?: string;
  uhid?: string;
  patientName: string;
  triage?: 'Red' | 'Orange' | 'Yellow' | 'Green' | 'Black' | null;
  departmentId?: string;
}) => callFunction('assignBed', payload);

export const adtTransferBed = (payload: {
  fromBedId: string;
  toBedId: string;
  encounterId?: string;
  patientId?: string;
  uhid?: string;
  patientName: string;
  triage?: 'Red' | 'Orange' | 'Yellow' | 'Green' | 'Black' | null;
  reason?: string;
}) => callFunction('transferBed', payload);

export const adtReleaseBed = (payload: {
  bedId: string;
  nextStatus?: 'available' | 'cleaning' | 'maintenance';
  reason?: string;
}) => callFunction('releaseBed', payload);

export const adtSetBedStatus = (payload: {
  bedId: string;
  status: 'available' | 'occupied' | 'cleaning' | 'maintenance' | 'reserved' | 'blocked';
  isolationFlag?: boolean;
  reason?: string;
}) => callFunction('setBedStatus', payload);
