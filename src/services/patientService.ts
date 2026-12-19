import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  runTransaction,
  serverTimestamp,
  updateDoc,
  setDoc,
  addDoc,
  DocumentSnapshot
} from '../firebase/firestore';
import { uploadAttachmentComplete } from './attachmentsService';
import { callFunction } from '../firebase/functions';
import { db } from '../firebase/config';
import { PatientRecord, PatientOutcome, TriageCategory, PatientStatus } from '../types/hms';

export interface DuplicateMatch {
  id: string;
  erNumber: string;
  name: string;
  age: number;
  mobile: string;
  isClosed: boolean;
}

export const checkDuplicatePatient = async (
  departmentId: string,
  mobile: string,
  name: string,
  age: number
): Promise<DuplicateMatch[]> => {
  const matches: Map<string, DuplicateMatch> = new Map();
  const snap = await getDocs(
    query(collection(db, 'patients'), where('departmentId', '==', departmentId), limit(200))
  );

  const targetMobile = mobile ? mobile.trim() : '';
  const targetName = name ? name.trim().toLowerCase() : '';

  snap.forEach((d) => {
    const data = d.data() as any;
    if (data.isDeleted) return;

    const mobileMatch = targetMobile.length >= 6 && (data.demographics?.mobile || '').trim() === targetMobile;
    const nameAgeMatch =
      !data.isClosed &&
      targetName.length >= 2 &&
      Number.isFinite(age) &&
      (data.demographics?.name || '').trim().toLowerCase() === targetName &&
      Number(data.demographics?.age) === Number(age);

    if (mobileMatch || nameAgeMatch) {
      matches.set(d.id, {
        id: d.id,
        erNumber: data.erNumber,
        name: data.demographics?.name || '',
        age: data.demographics?.age || 0,
        mobile: data.demographics?.mobile || '',
        isClosed: Boolean(data.isClosed)
      });
    }
  });

  return Array.from(matches.values());
};

export const subscribeActivePatients = (
  departmentId: string,
  callback: (patients: PatientRecord[]) => void,
  onError?: (err: Error) => void
) => {
  if (!departmentId) {
    callback([]);
    return () => {};
  }

  let fallbackUnsub: (() => void) | null = null;
  const q = query(
    collection(db, 'patients'),
    where('departmentId', '==', departmentId),
    where('isDeleted', '==', false),
    where('isClosed', '==', false),
    orderBy('arrival.dateTime', 'desc'),
    limit(150)
  );

  const primaryUnsub = onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => normalizePatientDoc(d.id, d.data())));
    },
    (err: any) => {
      if (err?.code === 'failed-precondition' || String(err?.message || '').includes('requires an index')) {
        console.warn('[IndexHMS] Composite index missing for subscribeActivePatients; falling back to single-field query.');
        const fq = query(collection(db, 'patients'), where('departmentId', '==', departmentId), limit(150));
        fallbackUnsub = onSnapshot(
          fq,
          (snap) => {
            const list = snap.docs
              .map((d) => normalizePatientDoc(d.id, d.data()))
              .filter((p) => !p.isDeleted && !p.isClosed)
              .sort((a, b) => String(b.arrival?.dateTime || '').localeCompare(String(a.arrival?.dateTime || '')));
            callback(list);
          },
          (fErr) => {
            if (onError) onError(fErr);
          }
        );
        return;
      }
      if (onError) onError(err);
    }
  );

  return () => {
    primaryUnsub();
    if (fallbackUnsub) fallbackUnsub();
  };
};

export const subscribePatientById = (
  patientId: string,
  callback: (patient: PatientRecord | null) => void,
  onError?: (err: Error) => void
) => {
  if (!patientId) {
    callback(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'patients', patientId),
    (snap) => {
      if (!snap.exists()) {
        callback(null);
        return;
      }
      callback(normalizePatientDoc(snap.id, snap.data()));
    },
    (err) => {
      if (onError) onError(err);
    }
  );
};

export const getPatientsPage = async ({
  departmentId,
  filter = 'All',
  pageSize = 20,
  cursor = null
}: {
  departmentId: string;
  filter?: string;
  pageSize?: number;
  cursor?: DocumentSnapshot | number | null;
}): Promise<{ patients: PatientRecord[]; lastDoc: DocumentSnapshot | null; hasMore: boolean }> => {
  const patientsRef = collection(db, 'patients');
  const constraints: any[] = [
    where('departmentId', '==', departmentId),
    where('isDeleted', '==', false)
  ];

  if (['Red', 'Orange', 'Yellow', 'Green', 'Black'].includes(filter)) {
    constraints.push(where('triage', '==', filter));
  } else if (filter === 'MLC') {
    constraints.push(where('mlc.isMlc', '==', true));
  } else if (filter === 'Observation') {
    constraints.push(where('status', '==', 'Under Observation'));
  } else if (filter === 'Outcomes') {
    constraints.push(where('isClosed', '==', true));
  }

  constraints.push(orderBy('arrival.dateTime', 'desc'));
  if (cursor && typeof cursor !== 'number') {
    constraints.push(startAfter(cursor));
  }
  constraints.push(limit(pageSize + 1));

  try {
    const snap = await getDocs(query(patientsRef, ...constraints));
    const hasMore = snap.docs.length > pageSize;
    const docs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;

    return {
      patients: docs.map((d) => normalizePatientDoc(d.id, d.data())),
      lastDoc: docs.length > 0 ? docs[docs.length - 1] : null,
      hasMore
    };
  } catch (err: any) {
    if (err?.code === 'failed-precondition' || String(err?.message || '').includes('requires an index')) {
      console.warn('[IndexHMS] Composite index missing for getPatientsPage; using single-field fallback.');
      const fallbackSnap = await getDocs(
        query(patientsRef, where('departmentId', '==', departmentId), limit(200))
      );
      let list = fallbackSnap.docs
        .map((d) => normalizePatientDoc(d.id, d.data()))
        .filter((p) => !p.isDeleted);

      if (['Red', 'Orange', 'Yellow', 'Green', 'Black'].includes(filter)) {
        list = list.filter((p) => p.triage === filter);
      } else if (filter === 'MLC') {
        list = list.filter((p) => Boolean(p.mlc?.isMlc));
      } else if (filter === 'Observation') {
        list = list.filter((p) => p.status === 'Under Observation');
      } else if (filter === 'Outcomes') {
        list = list.filter((p) => p.isClosed);
      }

      list.sort((a, b) => String(b.arrival?.dateTime || '').localeCompare(String(a.arrival?.dateTime || '')));
      return {
        patients: list.slice(0, pageSize),
        lastDoc: null,
        hasMore: false
      };
    }
    throw err;
  }
};

export const addPatientTransaction = async (
  departmentId: string,
  deptCode: string,
  actor: { uid: string; name: string; roleTitle?: string },
  input: any,
  files: File[] = [],
  onUploadProgress?: (pct: number) => void
): Promise<{ id: string; erNumber: string }> => {
  const year = new Date().getFullYear();
  const counterId = `${departmentId}_${year}`;
  const patientRef = doc(collection(db, 'patients'));
  const counterRef = doc(db, 'counters', counterId);
  const bedRef = input.bedId ? doc(db, 'beds', input.bedId) : null;
  const vitalRef = doc(collection(db, 'patients', patientRef.id, 'vitals'));
  const noteRef = doc(collection(db, 'patients', patientRef.id, 'notes'));
  const activityRef = doc(collection(db, 'activity'));

  const bpParts = String(input.vitals?.bp || '120/80').split('/');
  const bpSys = parseInt(bpParts[0], 10) || 120;
  const bpDia = parseInt(bpParts[1], 10) || 80;

  const { erNumber, patientPayload, assignedBedLabel } = await runTransaction(db, async (tx) => {
    const counterSnap = await tx.get(counterRef);
    const nextSeq = counterSnap.exists() ? Number(counterSnap.data().seq || 0) + 1 : 1;
    const generatedErNumber = `${deptCode || 'ER'}-${year}-${String(nextSeq).padStart(6, '0')}`;

    let resolvedBedLabel: string | null = input.bed || null;
    let assignedBedId: string | null = input.bedId || null;

    if (bedRef) {
      const bedSnap = await tx.get(bedRef);
      if (bedSnap.exists()) {
        const bedData = bedSnap.data();
        if (bedData.patientId && bedData.patientId !== patientRef.id) {
          throw new Error(`Bed ${bedData.label || bedData.code} was just occupied by another patient.`);
        }
        resolvedBedLabel = bedData.label || bedData.code || resolvedBedLabel;
        tx.update(bedRef, {
          patientId: patientRef.id,
          patientName: input.name,
          triage: input.triageCategory,
          status: 'Occupied',
          updatedAt: serverTimestamp()
        });
      } else {
        assignedBedId = null;
      }
    }

    tx.set(counterRef, { seq: nextSeq, departmentId, year, updatedAt: serverTimestamp() }, { merge: true });

    const arrivalDate = input.arrivalDateTime ? new Date(input.arrivalDateTime) : new Date();

    const payload = {
      departmentId,
      erNumber: generatedErNumber,
      demographics: {
        name: input.name.trim(),
        age: Number(input.age),
        sex: input.gender || 'Male',
        mobile: input.mobile || '',
        address: input.address || '',
        attendant: {
          name: input.attendant?.name || '',
          relation: input.attendant?.relation || 'Relative',
          mobile: input.attendant?.mobile || ''
        },
        abha: input.abhaId || null
      },
      arrival: {
        dateTime: arrivalDate.toISOString(),
        mode: input.arrivalMode || 'Walk-in',
        referredFrom: input.referredFrom || 'Direct ER Arrival'
      },
      clinical: {
        chiefComplaint: input.chiefComplaint,
        hpi: input.hpi || '',
        allergies: input.allergies || [],
        comorbidities: input.comorbidities || []
      },
      mlc: input.isMLC
        ? {
            isMlc: true,
            mlcNumber: input.mlcDetails?.mlcNumber || `MLC-${year}-${String(nextSeq).padStart(4, '0')}`,
            policeStation: input.mlcDetails?.policeStation || '',
            firNo: input.mlcDetails?.firNumber || 'GD Pending',
            broughtBy: input.mlcDetails?.broughtBy || ''
          }
        : { isMlc: false },
      triage: input.triageCategory,
      triageReason: input.triageReason || input.chiefComplaint,
      status: input.triageCategory === 'Red' ? 'Critical' : input.status || 'Under Observation',
      bed: resolvedBedLabel,
      bedId: assignedBedId,
      assignedPgUid: input.assignedPgId || actor.uid,
      assignedPgName: input.assignedPg || actor.name,
      consultant: input.consultant || 'Dr. Deepak Sharma',
      initialVitals: {
        bp: input.vitals?.bp || '120/80',
        bpSys,
        bpDia,
        pulse: Number(input.vitals?.pulse || 80),
        spo2: Number(input.vitals?.spo2 || 98),
        temp: Number(input.vitals?.temp || 98.4),
        rr: Number(input.vitals?.rr || 18),
        gcs: input.vitals?.gcs || '15/15',
        rbs: Number(input.vitals?.rbs || 110)
      },
      provisionalDiagnosis: input.provisionalDiagnosis || input.chiefComplaint,
      attachments: [],
      outcome: null,
      isClosed: false,
      isDeleted: false,
      consentGiven: Boolean(input.consentGiven),
      consentBy: input.consentBy || input.attendant?.name || input.name,
      consentAt: new Date().toISOString(),
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastStatusAt: serverTimestamp()
    };

    tx.set(patientRef, payload);

    return {
      erNumber: generatedErNumber,
      patientPayload: payload,
      assignedBedLabel: resolvedBedLabel
    };
  });

  // Write initial vitals, registration note, and activity AFTER patient doc is committed
  await Promise.all([
    setDoc(vitalRef, {
      ...patientPayload.initialVitals,
      recordedBy: actor.uid,
      recordedByName: actor.name,
      createdAt: serverTimestamp()
    }),
    setDoc(noteRef, {
      text: `Patient registered and triaged as ${input.triageCategory}. Bed assigned: ${assignedBedLabel || 'Triage Area'}.`,
      author: `${actor.name} (${actor.roleTitle || 'Clinical'})`,
      createdBy: actor.uid,
      createdAt: serverTimestamp()
    }),
    setDoc(activityRef, {
      departmentId,
      text: `registered new arrival (Triage: ${input.triageCategory}, Bed: ${assignedBedLabel || 'Unassigned'})`,
      authorName: actor.name,
      patientId: patientRef.id,
      patientName: input.name.trim(),
      patientER: erNumber,
      type: input.triageCategory === 'Red' ? 'critical' : 'arrival',
      actorUid: actor.uid,
      createdAt: serverTimestamp()
    }),
    setDoc(doc(db, 'encounters', `enc-er-${patientRef.id}`), {
      id: `enc-er-${patientRef.id}`,
      uhid: input.uhid || patientRef.id,
      type: 'ER',
      departmentId,
      doctorUid: patientPayload.assignedPgUid,
      doctorName: patientPayload.assignedPgName,
      patientName: patientPayload.demographics.name,
      patientAge: patientPayload.demographics.age,
      patientGender: patientPayload.demographics.sex,
      chiefComplaint: patientPayload.clinical.chiefComplaint,
      triage: patientPayload.triage,
      status: patientPayload.status,
      bedId: patientPayload.bedId,
      bedLabel: patientPayload.bed,
      legacyPatientId: patientRef.id,
      erNumber,
      isClosed: false,
      startAt: patientPayload.arrival.dateTime,
      endAt: null,
      createdBy: actor.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    }).catch((err) => console.warn('Encounter mirror write deferred:', err))
  ]);

  // Upload attachments via private S3 /api/rpc after patient doc exists (non-fatal if S3 not ready)
  if (files && files.length > 0) {
    const todayIso = new Date().toISOString().slice(0, 10);
    for (let i = 0; i < files.length; i++) {
      try {
        await uploadAttachmentComplete({
          patientId: patientRef.id,
          file: files[i],
          category: 'Other',
          title: files[i].name.replace(/\.[^.]+$/, ''),
          note: 'Uploaded during ER registration',
          reportDate: todayIso,
          tags: ['Intake'],
          onProgress: onUploadProgress
        });
      } catch (err) {
        console.warn('Initial S3 attachment upload skipped:', err);
      }
    }
  }

  return { id: patientRef.id, erNumber };
};

export const updatePatientStatus = async (
  patient: PatientRecord,
  actor: { uid: string; name: string; roleTitle?: string },
  newStatus: PatientStatus,
  noteText = ''
) => {
  const patientRef = doc(db, 'patients', patient.id);
  await updateDoc(patientRef, {
    status: newStatus,
    lastStatusAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

  if (noteText.trim()) {
    await addDoc(collection(db, 'patients', patient.id, 'notes'), {
      text: `Status updated to ${newStatus}: ${noteText.trim()}`,
      author: `${actor.name} (${actor.roleTitle || 'Clinical'})`,
      createdBy: actor.uid,
      createdAt: serverTimestamp()
    });
  }

  await addDoc(collection(db, 'activity'), {
    departmentId: patient.departmentId,
    text: `updated status to ${newStatus.toUpperCase()}${noteText ? ` ("${noteText}")` : ''}`,
    authorName: actor.name,
    patientId: patient.id,
    patientName: patient.demographics.name,
    patientER: patient.erNumber,
    type: newStatus === 'Critical' || newStatus === 'Deteriorating' ? 'critical' : 'update',
    actorUid: actor.uid,
    createdAt: serverTimestamp()
  });
};

export const updatePatientTriage = async (
  patient: PatientRecord,
  actor: { uid: string; name: string; roleTitle?: string },
  newTriage: TriageCategory,
  reason = '',
  newBedId: string | null = null,
  newBedLabel: string | null = null
) => {
  const patientRef = doc(db, 'patients', patient.id);
  const oldTriage = patient.triage;

  await runTransaction(db, async (tx) => {
    const pSnap = await tx.get(patientRef);
    if (!pSnap.exists()) throw new Error('Patient not found');
    const pData = pSnap.data();

    let nextBedId = pData.bedId || null;
    let nextBedLabel = pData.bed || null;

    if (newBedId && newBedId !== pData.bedId) {
      const targetBedRef = doc(db, 'beds', newBedId);
      const targetBedSnap = await tx.get(targetBedRef);
      if (!targetBedSnap.exists()) throw new Error('Selected bed does not exist.');
      const targetBedData = targetBedSnap.data();
      if (targetBedData.patientId && targetBedData.patientId !== patient.id) {
        throw new Error(`Bed ${targetBedData.label || targetBedData.code} is already occupied.`);
      }

      if (pData.bedId) {
        tx.update(doc(db, 'beds', pData.bedId), {
          patientId: null,
          patientName: null,
          triage: null,
          status: 'Available',
          updatedAt: serverTimestamp()
        });
      }

      nextBedId = newBedId;
      nextBedLabel = newBedLabel || targetBedData.label || targetBedData.code;

      tx.update(targetBedRef, {
        patientId: patient.id,
        patientName: pData.demographics?.name,
        triage: newTriage,
        status: 'Occupied',
        updatedAt: serverTimestamp()
      });
    } else if (pData.bedId) {
      tx.update(doc(db, 'beds', pData.bedId), {
        triage: newTriage,
        updatedAt: serverTimestamp()
      });
    }

    const nextStatus = newTriage === 'Red' && pData.status !== 'Deceased' ? 'Critical' : pData.status;

    tx.update(patientRef, {
      triage: newTriage,
      triageReason: reason || pData.triageReason || '',
      status: nextStatus,
      bed: nextBedLabel,
      bedId: nextBedId,
      lastStatusAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  });

  await addDoc(collection(db, 'patients', patient.id, 'notes'), {
    text: `Triage priority updated from ${oldTriage} to ${newTriage}.${reason ? ` Reason: ${reason}` : ''}${
      newBedLabel ? `. Bed: ${newBedLabel}` : ''
    }`,
    author: `${actor.name} (${actor.roleTitle || 'Clinical'})`,
    createdBy: actor.uid,
    createdAt: serverTimestamp()
  });

  await addDoc(collection(db, 'activity'), {
    departmentId: patient.departmentId,
    text: `re-triaged priority from ${oldTriage} to ${newTriage.toUpperCase()}${reason ? ` ("${reason}")` : ''}`,
    authorName: actor.name,
    patientId: patient.id,
    patientName: patient.demographics.name,
    patientER: patient.erNumber,
    type: newTriage === 'Red' ? 'critical' : 'update',
    actorUid: actor.uid,
    createdAt: serverTimestamp()
  });
};

export const recordOutcomeTransaction = async (
  patient: PatientRecord,
  actor: { uid: string; name: string },
  outcomeData: Omit<PatientOutcome, 'at' | 'by' | 'byName'>
) => {
  const patientRef = doc(db, 'patients', patient.id);

  const mappedStatus: PatientStatus =
    outcomeData.type === 'Discharge'
      ? 'Discharged'
      : outcomeData.type === 'Admit'
      ? 'Admitted'
      : outcomeData.type === 'Refer'
      ? 'Referred'
      : outcomeData.type === 'LAMA'
      ? 'LAMA / DAMA'
      : outcomeData.type === 'Absconded'
      ? 'Absconded'
      : 'Deceased';

  await runTransaction(db, async (tx) => {
    const pSnap = await tx.get(patientRef);
    if (!pSnap.exists()) throw new Error('Patient not found');
    const pData = pSnap.data();

    if (pData.bedId) {
      const bedRef = doc(db, 'beds', pData.bedId);
      const bedSnap = await tx.get(bedRef);
      if (bedSnap.exists()) {
        tx.update(bedRef, {
          patientId: null,
          patientName: null,
          triage: null,
          status: 'Available',
          updatedAt: serverTimestamp()
        });
      }
    }

    tx.update(patientRef, {
      status: mappedStatus,
      isClosed: true,
      bed: null,
      bedId: null,
      outcome: {
        ...outcomeData,
        date: new Date().toISOString().replace('T', ' ').substring(0, 16),
        at: serverTimestamp(),
        by: actor.uid,
        byName: actor.name
      },
      lastStatusAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  });

  await addDoc(collection(db, 'activity'), {
    departmentId: patient.departmentId,
    text: `recorded final outcome: ${mappedStatus}`,
    authorName: actor.name,
    patientId: patient.id,
    patientName: patient.demographics.name,
    patientER: patient.erNumber,
    type: outcomeData.type === 'Death' ? 'critical' : 'discharge',
    actorUid: actor.uid,
    createdAt: serverTimestamp()
  });
};

export const reopenClosedCase = async (
  patient: PatientRecord,
  actor: { uid: string; name: string; roleTitle?: string },
  reason: string
) => {
  if (!reason || reason.trim().length < 3) {
    throw new Error('A clinical or administrative reason is required to reopen a closed case.');
  }

  await updateDoc(doc(db, 'patients', patient.id), {
    isClosed: false,
    status: 'Under Observation',
    reopenedReason: reason.trim(),
    lastStatusAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

  await addDoc(collection(db, 'patients', patient.id, 'notes'), {
    text: `Case reopened by ${actor.name}. Reason: ${reason.trim()}`,
    author: `${actor.name} (${actor.roleTitle || 'HOD'})`,
    createdBy: actor.uid,
    createdAt: serverTimestamp()
  });
};

export const softDeletePatient = async (patient: PatientRecord) => {
  await runTransaction(db, async (tx) => {
    const pRef = doc(db, 'patients', patient.id);
    const pSnap = await tx.get(pRef);
    if (!pSnap.exists()) return;
    const pData = pSnap.data();

    if (pData.bedId) {
      tx.update(doc(db, 'beds', pData.bedId), {
        patientId: null,
        patientName: null,
        triage: null,
        status: 'Available',
        updatedAt: serverTimestamp()
      });
    }

    tx.update(pRef, {
      isDeleted: true,
      bed: null,
      bedId: null,
      updatedAt: serverTimestamp()
    });
  });
};

export const addAttachmentsToPatient = async (
  patientId: string,
  currentAttachments: any[],
  files: File[],
  _uploadedBy: string
) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const uploaded = [];
  for (const file of files) {
    const res = await uploadAttachmentComplete({
      patientId,
      file,
      category: 'Other',
      title: file.name.replace(/\.[^.]+$/, ''),
      note: 'Uploaded to patient record',
      reportDate: todayIso,
      tags: []
    });
    uploaded.push({
      attachmentId: res.attachmentId,
      name: file.name,
      contentType: file.type,
      size: file.size,
      uploadedAt: new Date().toISOString()
    });
  }
  return [...(currentAttachments || []), ...uploaded];
};

export const logPatientView = async (patientId: string) => {
  try {
    await callFunction('logPatientView', { patientId });
  } catch (err) {
    console.warn('logPatientView warning:', err);
  }
};

// Normalize Firestore schema into convenient UI properties while preserving structured model
export function normalizePatientDoc(id: string, data: any): PatientRecord & Record<string, any> {
  const arrivalIso =
    typeof data.arrival?.dateTime === 'string'
      ? data.arrival.dateTime
      : data.arrival?.dateTime?.toDate
      ? data.arrival.dateTime.toDate().toISOString()
      : new Date().toISOString();

  const minutesInER = Math.max(0, Math.round((Date.now() - new Date(arrivalIso).getTime()) / 60000));

  return {
    id,
    ...data,
    uhid: data.uhid || null,
    encounterId: data.encounterId || null,
    // Convenient flattened aliases for existing Tailwind components
    erNo: data.erNumber,
    name: data.demographics?.name || '',
    age: data.demographics?.age ?? 0,
    gender: data.demographics?.sex || 'Male',
    mobile: data.demographics?.mobile || '',
    address: data.demographics?.address || '',
    attendant: data.demographics?.attendant || { name: '', relation: '', mobile: '' },
    abhaId: data.demographics?.abha || null,
    arrivalTime: arrivalIso,
    arrivalMode: data.arrival?.mode || 'Walk-in',
    referredFrom: data.arrival?.referredFrom || '',
    minutesInER,
    chiefComplaint: data.clinical?.chiefComplaint || '',
    hpi: data.clinical?.hpi || '',
    allergies: data.clinical?.allergies || [],
    comorbidities: data.clinical?.comorbidities || [],
    isMLC: Boolean(data.mlc?.isMlc),
    mlcDetails: data.mlc?.isMlc ? data.mlc : null,
    triageCategory: data.triage,
    assignedPg: data.assignedPgName || '',
    assignedPgId: data.assignedPgUid || '',
    vitals: data.initialVitals || {}
  };
}
