import { collection, getDocs, limit, orderBy, query, startAfter, where, type DocumentSnapshot } from '../firebase/firestore';
import { callFunction } from '../firebase/functions';
import { db } from '../firebase/config';

export const registerHospitalPatient = (payload: {
  name: string;
  age?: number;
  dob?: string | null;
  gender: 'Male' | 'Female' | 'Other';
  mobile?: string;
  photoUrl?: string | null;
  abhaId?: string | null;
  aadhaarLast4?: string | null;
  guardian?: { name?: string; relation?: string; mobile?: string };
  address?: string;
  payerType: 'Self' | 'Ayushman/PMJAY' | 'CGHS/ECHS' | 'TPA/Insurance' | 'Corporate' | 'Scheme';
  allergies?: string[];
  bloodGroup?: string;
  preferredLanguage?: 'en' | 'hi';
  departmentId?: string;
  consentGiven: boolean;
  consentBy?: string;
}) => callFunction<typeof payload, { uhid: string; name: string }>('registerPatient', payload);

export const updateHospitalPatient = (payload: Record<string, any>) =>
  callFunction('updatePatientMaster', payload);

export const detectDuplicatePatients = (payload: {
  mobile?: string;
  name?: string;
  dob?: string;
  gender?: string;
  abhaId?: string;
}) => callFunction<typeof payload, { matches: any[] }>('detectDuplicates', payload);

export const mergeDuplicatePatients = (payload: {
  primaryUhid: string;
  duplicateUhid: string;
  reason: string;
}) =>
  callFunction<typeof payload, { mergeId: string; primaryUhid: string; duplicateUhid: string; movedEncountersCount: number }>(
    'mergePatients',
    payload
  );

export const createHospitalEncounter = (payload: {
  uhid: string;
  type: 'ER' | 'OPD' | 'IPD' | 'DAYCARE';
  departmentId: string;
  doctorUid?: string;
  doctorName?: string;
  chiefComplaint?: string;
  triage?: 'Red' | 'Orange' | 'Yellow' | 'Green' | 'Black';
  status?: string;
  legacyPatientId?: string;
  erNumber?: string;
}) => callFunction<typeof payload, { encounterId: string; uhid: string; type: string }>('createEncounter', payload);

export const updateHospitalEncounter = (payload: {
  encounterId: string;
  status?: string;
  doctorUid?: string;
  departmentId?: string;
  endAt?: string | null;
  reason?: string;
}) => callFunction('updateEncounter', payload);

export const searchPatientsGlobal = (q: string, max = 12) =>
  callFunction<{ query: string; limit: number }, { results: any[] }>('searchPatients', { query: q, limit: max });

export const getEncountersPage = async (params: {
  departmentId?: string;
  type?: 'ER' | 'OPD' | 'IPD' | 'DAYCARE';
  isClosed?: boolean;
  pageSize?: number;
  cursor?: DocumentSnapshot | null;
}) => {
  const pageSize = params.pageSize || 25;
  const constraints: any[] = [];
  if (params.departmentId && params.departmentId !== 'ALL') {
    constraints.push(where('departmentId', '==', params.departmentId));
  }
  if (params.type) constraints.push(where('type', '==', params.type));
  if (typeof params.isClosed === 'boolean') constraints.push(where('isClosed', '==', params.isClosed));
  constraints.push(orderBy('startAt', 'desc'));
  if (params.cursor) constraints.push(startAfter(params.cursor));
  constraints.push(limit(pageSize + 1));

  const snap = await getDocs(query(collection(db, 'encounters'), ...constraints));
  const hasMore = snap.docs.length > pageSize;
  const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
  return {
    encounters: docs.map((d) => ({ id: d.id, ...d.data() })),
    lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
    hasMore
  };
};

export const getUnifiedPatientsPage = async (params: { pageSize?: number; cursor?: DocumentSnapshot | null }) => {
  const pageSize = params.pageSize || 25;
  const constraints: any[] = [orderBy('createdAt', 'desc')];
  if (params.cursor) constraints.push(startAfter(params.cursor));
  constraints.push(limit(pageSize + 1));

  const snap = await getDocs(query(collection(db, 'patients'), ...constraints));
  const hasMore = snap.docs.length > pageSize;
  const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
  return {
    patients: docs.map((d) => ({ id: d.id, ...d.data() })).filter((p: any) => !p.isDeleted && !p.isMerged),
    lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
    hasMore
  };
};
