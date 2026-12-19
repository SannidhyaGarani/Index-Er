import { ensureAdmin, FieldValue, getIstDateParts, toUtcRangeFromIstDates } from './firebaseAdmin';
import { requireActiveUser, type RpcContext } from './auth';
import { writeAuditLog } from './audit';
import { RpcError } from './errors';
import { enforceRateLimit } from './rateLimit';
import { generateNextUhid } from './uhid';
import {
  createEncounterSchema,
  detectDuplicatesSchema,
  exportAuditLogsSchema,
  getReportSchema,
  logPatientViewSchema,
  mergePatientsSchema,
  parseInput,
  registerPatientSchema,
  searchPatientsSchema,
  updateEncounterSchema,
  updateOrderStatusSchema,
  updatePatientMasterSchema
} from './schemas';

function buildSearchPrefixes(name: string, uhid: string, mobile: string): string[] {
  const tokens = new Set<string>();
  const normUhid = uhid.toLowerCase();
  if (normUhid) tokens.add(normUhid);
  const parts = name.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean);
  for (const part of parts) {
    for (let i = 2; i <= Math.min(part.length, 10); i++) tokens.add(part.slice(0, i));
  }
  const digits = mobile.replace(/\D/g, '');
  if (digits.length >= 6) {
    tokens.add(digits.slice(-10));
    tokens.add(digits.slice(-6));
  }
  return Array.from(tokens).slice(0, 40);
}

export async function handleRegisterPatient(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { requiredPermission: 'patient.register' });
  await enforceRateLimit(caller.uid, 'registerPatient', 60, 60);
  const data = parseInput(registerPatientSchema, raw);
  const { adminDb } = ensureAdmin();

  const { uhid } = await generateNextUhid(adminDb);
  const searchPrefixes = buildSearchPrefixes(data.name, uhid, data.mobile);
  const nameLower = data.name.toLowerCase().trim();
  const mobileDigits = data.mobile.replace(/\D/g, '').slice(-10);

  const docData = {
    uhid,
    departmentId: data.departmentId || caller.departmentId || 'dept-er',
    demographics: {
      name: data.name,
      nameLower,
      age: data.age ?? null,
      dob: data.dob || null,
      sex: data.gender,
      mobile: data.mobile,
      mobileNormalized: mobileDigits,
      photoUrl: data.photoUrl || null,
      abha: data.abhaId || null,
      aadhaarLast4: data.aadhaarLast4 || null,
      address: data.address,
      attendant: {
        name: data.guardian?.name || '',
        relation: data.guardian?.relation || 'Relative',
        mobile: data.guardian?.mobile || ''
      },
      guardian: {
        name: data.guardian?.name || '',
        relation: data.guardian?.relation || 'Relative',
        mobile: data.guardian?.mobile || ''
      }
    },
    payerType: data.payerType,
    bloodGroup: data.bloodGroup,
    preferredLanguage: data.preferredLanguage,
    allergies: data.allergies,
    searchPrefixes,
    mergedInto: null,
    isMerged: false,
    isDeleted: false,
    consentGiven: data.consentGiven,
    consentBy: data.consentBy || data.guardian?.name || data.name,
    consentAt: FieldValue.serverTimestamp(),
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  };

  // Document ID == UHID for O(1) lookups across the whole hospital
  await adminDb.collection('patients').doc(uhid).set(docData);

  await writeAuditLog(adminDb, {
    departmentId: docData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'PATIENT_UHID_REGISTERED',
    entity: 'patients',
    entityId: uhid,
    requestId: ctx.requestId,
    uhid,
    patientId: uhid,
    patientName: data.name,
    after: { uhid, name: data.name, gender: data.gender, payerType: data.payerType, aadhaarLast4: data.aadhaarLast4 },
    details: `Registered hospital patient master record ${uhid} (${data.name})`
  });

  return { uhid, name: data.name };
}

export async function handleUpdatePatientMaster(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { requiredPermission: 'patient.edit' });
  const data = parseInput(updatePatientMasterSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('patients').doc(data.uhid);
  const snap = await ref.get();
  if (!snap.exists) throw new RpcError('not-found', `Patient ${data.uhid} not found.`);
  const existing = snap.data()!;

  const demo = { ...(existing.demographics || {}) };
  if (data.name !== undefined) {
    demo.name = data.name;
    demo.nameLower = data.name.toLowerCase().trim();
  }
  if (data.dob !== undefined) demo.dob = data.dob;
  if (data.age !== undefined) demo.age = data.age;
  if (data.gender !== undefined) demo.sex = data.gender;
  if (data.mobile !== undefined) {
    demo.mobile = data.mobile;
    demo.mobileNormalized = data.mobile.replace(/\D/g, '').slice(-10);
  }
  if (data.photoUrl !== undefined) demo.photoUrl = data.photoUrl;
  if (data.abhaId !== undefined) demo.abha = data.abhaId;
  if (data.aadhaarLast4 !== undefined) demo.aadhaarLast4 = data.aadhaarLast4;
  if (data.address !== undefined) demo.address = data.address;
  if (data.guardian !== undefined) {
    demo.guardian = data.guardian;
    demo.attendant = data.guardian;
  }

  const updates: Record<string, any> = {
    demographics: demo,
    searchPrefixes: buildSearchPrefixes(demo.name || '', data.uhid, demo.mobile || ''),
    updatedAt: FieldValue.serverTimestamp()
  };
  if (data.payerType !== undefined) updates.payerType = data.payerType;
  if (data.bloodGroup !== undefined) updates.bloodGroup = data.bloodGroup;
  if (data.preferredLanguage !== undefined) updates.preferredLanguage = data.preferredLanguage;
  if (data.allergies !== undefined) updates.allergies = data.allergies;

  await ref.update(updates);
  await writeAuditLog(adminDb, {
    departmentId: existing.departmentId || caller.departmentId || 'ALL',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'PATIENT_MASTER_UPDATED',
    entity: 'patients',
    entityId: data.uhid,
    requestId: ctx.requestId,
    uhid: data.uhid,
    patientId: data.uhid,
    patientName: demo.name,
    details: `Updated demographics for ${data.uhid}`
  });

  return { uhid: data.uhid, updated: true };
}

export async function handleDetectDuplicates(raw: unknown, ctx: RpcContext) {
  await requireActiveUser(ctx, { requiredPermission: 'patient.chart.view' });
  const data = parseInput(detectDuplicatesSchema, raw);
  const { adminDb } = ensureAdmin();

  const matches = new Map<string, any>();
  const mobileDigits = data.mobile.replace(/\D/g, '').slice(-10);

  if (mobileDigits.length >= 6) {
    const snap = await adminDb
      .collection('patients')
      .where('demographics.mobileNormalized', '==', mobileDigits)
      .limit(10)
      .get();
    snap.forEach((d) => {
      const p = d.data();
      if (!p.isMerged && !p.isDeleted) {
        matches.set(d.id, { id: d.id, uhid: p.uhid || d.id, reason: 'mobile', name: p.demographics?.name, dob: p.demographics?.dob, age: p.demographics?.age, gender: p.demographics?.sex, mobile: p.demographics?.mobile, abha: p.demographics?.abha });
      }
    });
  }

  if (data.abhaId && data.abhaId.length >= 8) {
    const snap = await adminDb.collection('patients').where('demographics.abha', '==', data.abhaId).limit(5).get();
    snap.forEach((d) => {
      const p = d.data();
      if (!p.isMerged && !p.isDeleted) {
        matches.set(d.id, { id: d.id, uhid: p.uhid || d.id, reason: 'abha', name: p.demographics?.name, dob: p.demographics?.dob, age: p.demographics?.age, gender: p.demographics?.sex, mobile: p.demographics?.mobile, abha: p.demographics?.abha });
      }
    });
  }

  if (data.name && data.dob && data.gender) {
    const snap = await adminDb
      .collection('patients')
      .where('demographics.nameLower', '==', data.name.toLowerCase().trim())
      .limit(10)
      .get();
    snap.forEach((d) => {
      const p = d.data();
      if (
        !p.isMerged &&
        !p.isDeleted &&
        p.demographics?.dob === data.dob &&
        p.demographics?.sex === data.gender
      ) {
        matches.set(d.id, { id: d.id, uhid: p.uhid || d.id, reason: 'name+dob+gender', name: p.demographics?.name, dob: p.demographics?.dob, age: p.demographics?.age, gender: p.demographics?.sex, mobile: p.demographics?.mobile, abha: p.demographics?.abha });
      }
    });
  }

  return { matches: Array.from(matches.values()) };
}

export async function handleMergePatients(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { requiredPermission: 'patient.merge' });
  await enforceRateLimit(caller.uid, 'mergePatients', 15, 60);
  const data = parseInput(mergePatientsSchema, raw);
  const { adminDb } = ensureAdmin();

  if (data.primaryUhid === data.duplicateUhid) {
    throw new RpcError('invalid-argument', 'Primary UHID and duplicate UHID cannot be the same.');
  }

  const primaryRef = adminDb.collection('patients').doc(data.primaryUhid);
  const dupRef = adminDb.collection('patients').doc(data.duplicateUhid);

  const [pSnap, dSnap] = await Promise.all([primaryRef.get(), dupRef.get()]);
  if (!pSnap.exists || !dSnap.exists) throw new RpcError('not-found', 'One or both patient records do not exist.');
  const primary = pSnap.data()!;
  const dup = dSnap.data()!;

  if (dup.isMerged) throw new RpcError('failed-precondition', `${data.duplicateUhid} was already merged into ${dup.mergedInto}.`);

  // Repoint all encounters from duplicateUhid -> primaryUhid
  const encSnap = await adminDb.collection('encounters').where('uhid', '==', data.duplicateUhid).limit(200).get();
  const batch = adminDb.batch();
  encSnap.forEach((docSnap) => {
    batch.update(docSnap.ref, {
      uhid: data.primaryUhid,
      mergedFromUhid: data.duplicateUhid,
      updatedAt: FieldValue.serverTimestamp()
    });
  });

  const mergedAllergies = Array.from(new Set([...(primary.allergies || []), ...(dup.allergies || [])]));
  batch.update(primaryRef, {
    allergies: mergedAllergies,
    mergedFromUhids: FieldValue.arrayUnion(data.duplicateUhid),
    updatedAt: FieldValue.serverTimestamp()
  });

  batch.update(dupRef, {
    isMerged: true,
    mergedInto: data.primaryUhid,
    mergedAt: FieldValue.serverTimestamp(),
    mergedBy: caller.uid,
    mergeReason: data.reason,
    updatedAt: FieldValue.serverTimestamp()
  });

  const mergeLogRef = adminDb.collection('mergeLogs').doc();
  batch.set(mergeLogRef, {
    primaryUhid: data.primaryUhid,
    duplicateUhid: data.duplicateUhid,
    movedEncountersCount: encSnap.size,
    reason: data.reason,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    primarySnapshot: { name: primary.demographics?.name, mobile: primary.demographics?.mobile },
    duplicateSnapshot: { name: dup.demographics?.name, mobile: dup.demographics?.mobile },
    createdAt: FieldValue.serverTimestamp()
  });

  await batch.commit();

  await writeAuditLog(adminDb, {
    departmentId: primary.departmentId || caller.departmentId || 'ALL',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'PATIENTS_MERGED',
    entity: 'mergeLogs',
    entityId: mergeLogRef.id,
    requestId: ctx.requestId,
    uhid: data.primaryUhid,
    before: { duplicateUhid: data.duplicateUhid },
    after: { primaryUhid: data.primaryUhid, movedEncountersCount: encSnap.size },
    details: `Merged ${data.duplicateUhid} -> ${data.primaryUhid} (${encSnap.size} encounters repointed). Reason: ${data.reason}`
  });

  return {
    mergeId: mergeLogRef.id,
    primaryUhid: data.primaryUhid,
    duplicateUhid: data.duplicateUhid,
    movedEncountersCount: encSnap.size
  };
}

export async function handleCreateEncounter(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { requiredPermission: 'encounter.create' });
  const data = parseInput(createEncounterSchema, raw);
  const { adminDb } = ensureAdmin();

  const patientSnap = await adminDb.collection('patients').doc(data.uhid).get();
  if (!patientSnap.exists) throw new RpcError('not-found', `Patient UHID ${data.uhid} not found.`);
  const patient = patientSnap.data()!;
  const effectiveUhid = patient.mergedInto || data.uhid;

  const encRef = adminDb.collection('encounters').doc();
  const payload = {
    id: encRef.id,
    uhid: effectiveUhid,
    type: data.type,
    departmentId: data.departmentId,
    doctorUid: data.doctorUid || caller.uid,
    doctorName: data.doctorName || caller.name,
    patientName: patient.demographics?.name || 'Patient',
    patientAge: patient.demographics?.age ?? null,
    patientGender: patient.demographics?.sex || 'Male',
    chiefComplaint: data.chiefComplaint,
    triage: data.triage || null,
    status: data.status,
    bedId: null,
    bedLabel: null,
    wardId: null,
    legacyPatientId: data.legacyPatientId || null,
    erNumber: data.erNumber || null,
    isClosed: false,
    startAt: new Date().toISOString(),
    endAt: null,
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  };

  await encRef.set(payload);

  // Maintain daily department footfall counter (IST)
  const { dateKey } = getIstDateParts();
  await adminDb
    .collection('dailyStats')
    .doc(`${data.departmentId}_${dateKey}`)
    .set(
      {
        departmentId: data.departmentId,
        dateKey,
        [`${data.type.toLowerCase()}Count`]: FieldValue.increment(1),
        arrivalsCount: FieldValue.increment(1),
        updatedAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    );

  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'ENCOUNTER_CREATED',
    entity: 'encounters',
    entityId: encRef.id,
    requestId: ctx.requestId,
    uhid: effectiveUhid,
    encounterId: encRef.id,
    patientName: payload.patientName,
    details: `Started ${data.type} encounter in ${data.departmentId} for ${effectiveUhid}`
  });

  return { encounterId: encRef.id, uhid: effectiveUhid, type: data.type };
}

export async function handleUpdateEncounter(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant', 'pg', 'staff'] });
  const data = parseInput(updateEncounterSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('encounters').doc(data.encounterId);
  const snap = await ref.get();
  if (!snap.exists) throw new RpcError('not-found', 'Encounter not found.');
  const enc = snap.data()!;

  if (caller.role !== 'superAdmin' && caller.departmentId !== enc.departmentId) {
    throw new RpcError('permission-denied', 'Cannot modify encounter in another department.');
  }

  const updates: Record<string, any> = { updatedAt: FieldValue.serverTimestamp() };
  if (data.status) updates.status = data.status;
  if (data.doctorUid) updates.doctorUid = data.doctorUid;
  if (data.departmentId && caller.role === 'superAdmin') updates.departmentId = data.departmentId;
  if (data.endAt !== undefined) {
    updates.endAt = data.endAt;
    updates.isClosed = Boolean(data.endAt);
  }
  if (data.status && ['Discharged', 'Completed', 'Deceased', 'LAMA / DAMA', 'Absconded', 'Cancelled'].includes(data.status)) {
    updates.isClosed = true;
    updates.endAt = updates.endAt || new Date().toISOString();
  }

  await ref.update(updates);
  await writeAuditLog(adminDb, {
    departmentId: enc.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'ENCOUNTER_UPDATED',
    entity: 'encounters',
    entityId: data.encounterId,
    requestId: ctx.requestId,
    uhid: enc.uhid,
    encounterId: data.encounterId,
    before: { status: enc.status, isClosed: enc.isClosed },
    after: updates,
    details: data.reason || `Updated encounter ${data.encounterId} status`
  });

  return { encounterId: data.encounterId, updated: true };
}

export async function handleSearchPatients(raw: unknown, ctx: RpcContext) {
  await requireActiveUser(ctx, { requiredPermission: 'patient.chart.view' });
  const data = parseInput(searchPatientsSchema, raw);
  const { adminDb } = ensureAdmin();

  const qRaw = data.query.trim();
  const qLower = qRaw.toLowerCase();
  const digits = qRaw.replace(/\D/g, '');
  const results = new Map<string, any>();

  // 1. Exact UHID lookup
  if (/^idx-/i.test(qRaw)) {
    const snap = await adminDb.collection('patients').doc(qRaw.toUpperCase()).get();
    if (snap.exists) {
      const p = snap.data()!;
      results.set(snap.id, {
        id: snap.id,
        uhid: p.uhid || snap.id,
        erNumber: p.erNumber || null,
        name: p.demographics?.name || '',
        age: p.demographics?.age ?? null,
        gender: p.demographics?.sex || '',
        mobile: p.demographics?.mobile || '',
        departmentId: p.departmentId || '',
        status: p.status || '',
        triage: p.triage || null,
        isLegacyEr: Boolean(p.erNumber && !p.uhid)
      });
    }
  }

  // 2. Prefix token search on unified patient master
  const prefixSnap = await adminDb
    .collection('patients')
    .where('searchPrefixes', 'array-contains', qLower.slice(0, 10))
    .limit(data.limit)
    .get();
  prefixSnap.forEach((docSnap) => {
    const p = docSnap.data();
    if (p.isMerged || p.isDeleted) return;
    results.set(docSnap.id, {
      id: docSnap.id,
      uhid: p.uhid || null,
      erNumber: p.erNumber || null,
      name: p.demographics?.name || '',
      age: p.demographics?.age ?? null,
      gender: p.demographics?.sex || '',
      mobile: p.demographics?.mobile || '',
      departmentId: p.departmentId || '',
      status: p.status || '',
      triage: p.triage || null,
      isLegacyEr: Boolean(p.erNumber && !p.uhid)
    });
  });

  // 3. Mobile exact lookup
  if (digits.length >= 6 && results.size < data.limit) {
    const mSnap = await adminDb
      .collection('patients')
      .where('demographics.mobile', '==', qRaw)
      .limit(data.limit)
      .get();
    mSnap.forEach((docSnap) => {
      const p = docSnap.data();
      if (p.isDeleted || p.isMerged) return;
      results.set(docSnap.id, {
        id: docSnap.id,
        uhid: p.uhid || null,
        erNumber: p.erNumber || null,
        name: p.demographics?.name || '',
        age: p.demographics?.age ?? null,
        gender: p.demographics?.sex || '',
        mobile: p.demographics?.mobile || '',
        departmentId: p.departmentId || '',
        status: p.status || '',
        triage: p.triage || null,
        isLegacyEr: Boolean(p.erNumber && !p.uhid)
      });
    });
  }

  return { results: Array.from(results.values()).slice(0, data.limit) };
}

export async function handleUpdateOrderStatus(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant', 'pg', 'staff'] });
  const data = parseInput(updateOrderStatusSchema, raw);
  const { adminDb } = ensureAdmin();

  const patientSnap = await adminDb.collection('patients').doc(data.patientId).get();
  if (!patientSnap.exists) throw new RpcError('not-found', 'Patient not found.');
  const patientData = patientSnap.data()!;

  if (caller.role !== 'superAdmin' && caller.departmentId !== patientData.departmentId) {
    throw new RpcError('permission-denied', 'Cannot modify orders for another department.');
  }
  if (patientData.isClosed && (caller.role === 'staff' || caller.role === 'pg')) {
    throw new RpcError('failed-precondition', 'Cannot update orders on a closed case.');
  }

  const orderRef = adminDb.collection('patients').doc(data.patientId).collection('orders').doc(data.orderId);
  if (!(await orderRef.get()).exists) throw new RpcError('not-found', 'Order not found.');

  const updates: Record<string, any> = {
    status: data.status,
    updatedBy: caller.uid,
    updatedAt: FieldValue.serverTimestamp()
  };
  if (data.result !== undefined) updates.result = data.result;

  await orderRef.update(updates);
  await adminDb.collection('patients').doc(data.patientId).update({ updatedAt: FieldValue.serverTimestamp() });
  return { patientId: data.patientId, orderId: data.orderId, status: data.status };
}

export async function handleLogPatientView(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(logPatientViewSchema, raw);
  const { adminDb } = ensureAdmin();

  const patientSnap = await adminDb.collection('patients').doc(data.patientId).get();
  if (!patientSnap.exists) return { logged: false };
  const p = patientSnap.data()!;

  if (caller.role !== 'superAdmin' && caller.departmentId !== p.departmentId) {
    throw new RpcError('permission-denied', 'Cannot access patient from another department.');
  }

  await writeAuditLog(adminDb, {
    departmentId: p.departmentId || 'ALL',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'PATIENT_RECORD_VIEWED',
    entity: 'patients',
    entityId: data.patientId,
    requestId: ctx.requestId,
    uhid: data.uhid || p.uhid || null,
    encounterId: data.encounterId || p.encounterId || null,
    patientId: data.patientId,
    patientName: p.demographics?.name,
    patientER: p.erNumber,
    details: `${caller.name} opened patient record`
  });
  return { logged: true };
}

function isMissingIndexError(err: any): boolean {
  return err?.code === 9 || err?.code === 'failed-precondition' || String(err?.message || '').includes('requires an index');
}

export async function handleGetReport(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant'] });
  const data = parseInput(getReportSchema, raw);
  const { adminDb } = ensureAdmin();

  const { isoDate } = getIstDateParts();
  const from = data.from || isoDate;
  const to = data.to || isoDate;
  const departmentId =
    caller.role === 'superAdmin' ? data.departmentId || 'dept-er' : caller.departmentId;

  const { fromIso, toIso } = toUtcRangeFromIstDates(from, to);

  // Load matching patients (uses indexed query first; falls back to single-field scan if composite index not yet deployed)
  let docs: FirebaseFirestore.QueryDocumentSnapshot[];
  try {
    const snap = await adminDb
      .collection('patients')
      .where('departmentId', '==', departmentId)
      .where('isDeleted', '==', false)
      .where('arrival.dateTime', '>=', fromIso)
      .where('arrival.dateTime', '<=', toIso)
      .limit(1000)
      .get();
    docs = snap.docs;
  } catch (err) {
    if (!isMissingIndexError(err)) throw err;
    const snap = await adminDb
      .collection('patients')
      .where('departmentId', '==', departmentId)
      .limit(1000)
      .get();
    docs = snap.docs.filter((d) => {
      const p = d.data();
      if (p.isDeleted === true) return false;
      const arr = String(p.arrival?.dateTime || '');
      return arr >= fromIso && arr <= toIso;
    });
  }

  if (data.type === 'census') {
    let totalArrivals = 0, currentlyActive = 0, criticalRed = 0;
    let discharged = 0, admitted = 0, referred = 0, lama = 0, absconded = 0, deaths = 0, staySum = 0, closedCount = 0;
    for (const docSnap of docs) {
      const p = docSnap.data();
      totalArrivals++;
      if (!p.isClosed) currentlyActive++;
      if (p.triage === 'Red') criticalRed++;
      if (p.isClosed) {
        closedCount++;
        const oType = p.outcome?.type;
        if (oType === 'Discharge') discharged++;
        else if (oType === 'Admit') admitted++;
        else if (oType === 'Refer') referred++;
        else if (oType === 'LAMA') lama++;
        else if (oType === 'Absconded') absconded++;
        else if (oType === 'Death') deaths++;
        if (p.arrival?.dateTime && p.outcome?.at?.toDate) {
          staySum += Math.max(1, Math.round((p.outcome.at.toDate().getTime() - new Date(p.arrival.dateTime).getTime()) / 60000));
        }
      }
    }
    return {
      type: data.type,
      departmentId,
      from,
      to,
      summary: {
        totalArrivals,
        currentlyActive,
        criticalRed,
        discharged,
        admitted,
        referred,
        lama,
        absconded,
        deaths,
        avgStayMinutes: closedCount > 0 ? Math.round(staySum / closedCount) : 0
      }
    };
  }

  if (data.type === 'mortality') {
    const filtered = docs.filter((d) => d.data().status === 'Deceased');
    return {
      type: data.type,
      departmentId,
      from,
      to,
      rows: filtered.map((d) => {
        const p = d.data();
        return {
          id: d.id,
          erNumber: p.erNumber,
          uhid: p.uhid || null,
          name: p.demographics?.name,
          age: p.demographics?.age,
          gender: p.demographics?.sex,
          deathTime: p.outcome?.date || p.arrival?.dateTime,
          cause: p.outcome?.cause || p.provisionalDiagnosis,
          declaredBy: p.outcome?.declaredBy || p.consultant || 'Dr. Deepak Sharma (HOD)',
          postmortem: Boolean(p.outcome?.postmortem || p.mlc?.isMlc),
          isBid: Boolean(p.outcome?.isBid)
        };
      })
    };
  }

  if (data.type === 'mlc') {
    const filtered = docs.filter((d) => Boolean(d.data().mlc?.isMlc));
    return {
      type: data.type,
      departmentId,
      from,
      to,
      rows: filtered.map((d) => {
        const p = d.data();
        return {
          id: d.id,
          erNumber: p.erNumber,
          uhid: p.uhid || null,
          mlcNumber: p.mlc?.mlcNumber || 'Pending',
          arrivalDate: p.arrival?.dateTime,
          name: p.demographics?.name,
          age: p.demographics?.age,
          gender: p.demographics?.sex,
          chiefComplaint: p.clinical?.chiefComplaint,
          policeStation: p.mlc?.policeStation || '',
          firNo: p.mlc?.firNo || '',
          broughtBy: p.mlc?.broughtBy || '',
          attendingDoctor: p.assignedPgName || ''
        };
      })
    };
  }

  const buckets: Record<string, number> = {};
  for (let h = 0; h < 24; h++) buckets[`${String(h).padStart(2, '0')}:00`] = 0;
  docs.forEach((d) => {
    const arr = d.data().arrival?.dateTime;
    if (arr) {
      const { hourStr } = getIstDateParts(new Date(arr));
      buckets[hourStr] = (buckets[hourStr] || 0) + 1;
    }
  });
  return {
    type: data.type,
    departmentId,
    from,
    to,
    rows: Object.entries(buckets).map(([hour, count]) => ({ hour, count }))
  };
}

export async function handleExportAuditLogs(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod'] });
  const data = parseInput(exportAuditLogsSchema, raw);
  const { adminDb } = ensureAdmin();

  let snap: FirebaseFirestore.QuerySnapshot;
  const deptFilter = caller.role === 'superAdmin' ? data.departmentId : caller.departmentId;
  try {
    let q: FirebaseFirestore.Query = adminDb.collection('auditLogs');
    if (deptFilter && deptFilter !== 'ALL') {
      q = q.where('departmentId', '==', deptFilter);
    }
    q = q.orderBy('createdAt', 'desc').limit(data.limit);
    snap = await q.get();
  } catch (err) {
    if (!isMissingIndexError(err)) throw err;
    const fq =
      deptFilter && deptFilter !== 'ALL'
        ? adminDb.collection('auditLogs').where('departmentId', '==', deptFilter).limit(data.limit)
        : adminDb.collection('auditLogs').limit(data.limit);
    snap = await fq.get();
  }
  const rows = snap.docs
    .map((d) => {
      const x = d.data();
      const ts = x.createdAt?.toDate ? x.createdAt.toDate().toISOString() : '';
      return {
        id: d.id,
        timestamp: ts,
        departmentId: x.departmentId || '',
        actorName: x.actorName || '',
        actorRole: x.actorRole || '',
        action: x.action || '',
        entity: x.entity || '',
        entityId: x.entityId || '',
        uhid: x.uhid || '',
        encounterId: x.encounterId || '',
        patientER: x.patientER || '',
        requestId: x.requestId || '',
        details: x.details || ''
      };
    })
    .filter((r) => {
      if (data.actionPrefix && !r.action.startsWith(data.actionPrefix)) return false;
      if (data.fromDate && r.timestamp && r.timestamp.slice(0, 10) < data.fromDate) return false;
      if (data.toDate && r.timestamp && r.timestamp.slice(0, 10) > data.toDate) return false;
      return true;
    });

  return { rows, count: rows.length };
}
