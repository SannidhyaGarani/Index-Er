import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { RpcError } from '../errors';
import { parseInput } from '../schemas';
import { buildAuthorSignature } from '../clinicalCore/signature';
import { handleAssignBed, handleReleaseBed } from '../beds';

export function computeMarStatus(scheduledIso: string, givenAtIso?: string | null, nowMs = Date.now()): 'GIVEN' | 'OVERDUE' | 'DUE' | 'UPCOMING' {
  if (givenAtIso) return 'GIVEN';
  const diffMin = (new Date(scheduledIso).getTime() - nowMs) / 60000;
  if (diffMin < -30) return 'OVERDUE';
  if (diffMin <= 30) return 'DUE';
  return 'UPCOMING';
}

export function canCompleteDischarge(clearances: { nursing?: boolean; pharmacy?: boolean; billing?: boolean }): boolean {
  return Boolean(clearances.nursing && clearances.pharmacy && clearances.billing);
}

const admitSchema = z.object({
  uhid: z.string().trim().min(1),
  patientName: z.string().trim().min(1),
  source: z.enum(['OPD', 'ER', 'DIRECT']).default('OPD'),
  departmentId: z.string().trim().min(1),
  wardId: z.string().trim().optional(),
  bedId: z.string().trim().optional(),
  consultantUid: z.string().trim().optional(),
  pgUid: z.string().trim().optional(),
  payerType: z.string().default('Self'),
  estimateAmount: z.number().min(0).default(0),
  attendantName: z.string().default(''),
  attendantMobile: z.string().default(''),
  consentDataUrl: z.string().optional(),
  diagnosis: z.string().default('')
});

const soapRoundSchema = z.object({
  admissionId: z.string().trim().min(1),
  uhid: z.string().trim().min(1),
  departmentId: z.string().trim().min(1),
  subjective: z.string().min(1),
  objective: z.string().min(1),
  assessment: z.string().min(1),
  plan: z.string().min(1)
});

const nursingLogSchema = z.object({
  admissionId: z.string().trim().min(1),
  departmentId: z.string().trim().min(1),
  kind: z.enum(['vitals', 'io', 'mar', 'careplan', 'scores', 'sbar', 'wound_line']),
  payload: z.record(z.string(), z.any())
});

const consultRequestSchema = z.object({
  admissionId: z.string().trim().min(1),
  uhid: z.string().trim().min(1),
  fromDeptId: z.string().trim().min(1),
  toDeptId: z.string().trim().min(1),
  reason: z.string().min(3),
  priority: z.enum(['routine', 'urgent', 'stat']).default('routine')
});

const clearanceSchema = z.object({
  admissionId: z.string().trim().min(1),
  step: z.enum(['nursing', 'pharmacy', 'billing']),
  cleared: z.boolean().default(true),
  note: z.string().optional().default('')
});

const dischargeSchema = z.object({
  admissionId: z.string().trim().min(1),
  type: z.enum(['Discharge', 'LAMA', 'DAMA', 'Referral', 'Death']).default('Discharge'),
  diagnosis: z.string().min(2),
  hospitalCourse: z.string().min(2),
  procedures: z.string().optional().default(''),
  dischargeMeds: z.array(z.string()).default([]),
  followUp: z.string().optional().default('')
});

export async function handleIpdAdmit(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant', 'pg', 'staff'] });
  const data = parseInput(admitSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('ipdAdmissions').doc();
  const encRef = adminDb.collection('encounters').doc();
  const signature = await buildAuthorSignature(caller);

  await ref.set({
    id: ref.id,
    encounterId: encRef.id,
    uhid: data.uhid,
    patientName: data.patientName,
    source: data.source,
    departmentId: data.departmentId,
    wardId: data.wardId || null,
    bedId: data.bedId || null,
    bedLabel: null,
    consultantUid: data.consultantUid || caller.uid,
    pgUid: data.pgUid || null,
    payerType: data.payerType,
    estimateAmount: data.estimateAmount,
    attendantName: data.attendantName,
    attendantMobile: data.attendantMobile,
    consentSigned: Boolean(data.consentDataUrl),
    consentSignedAt: data.consentDataUrl ? new Date().toISOString() : null,
    diagnosis: data.diagnosis,
    status: 'admitted',
    clearances: { nursing: false, pharmacy: false, billing: false },
    grantedDepts: [data.departmentId],
    admittedBy: signature,
    admittedAt: new Date().toISOString(),
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });

  await encRef.set({
    id: encRef.id,
    uhid: data.uhid,
    type: 'IPD',
    departmentId: data.departmentId,
    wardId: data.wardId || null,
    bedId: data.bedId || null,
    doctorUid: data.consultantUid || caller.uid,
    patientName: data.patientName,
    status: 'Admitted',
    isClosed: false,
    startAt: new Date().toISOString(),
    endAt: null,
    admissionId: ref.id,
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });

  if (data.bedId) {
    try {
      const assigned = await handleAssignBed(
        {
          bedId: data.bedId,
          encounterId: encRef.id,
          uhid: data.uhid,
          patientName: data.patientName,
          departmentId: data.departmentId
        },
        ctx
      );
      await ref.update({ bedLabel: assigned.bedLabel, wardId: assigned.wardId });
    } catch {
      // Leave bed assignment pending if bed was unavailable
    }
  }

  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'IPD_ADMITTED',
    entity: 'ipdAdmissions',
    entityId: ref.id,
    requestId: ctx.requestId,
    uhid: data.uhid,
    encounterId: encRef.id,
    details: `Admitted ${data.patientName} from ${data.source}`
  });

  return { admissionId: ref.id, encounterId: encRef.id };
}

export async function handleIpdAddSoapRound(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant', 'pg'] });
  const data = parseInput(soapRoundSchema, raw);
  const { adminDb } = ensureAdmin();

  const signature = await buildAuthorSignature(caller);
  const ref = adminDb.collection('ipdRounds').doc();
  await ref.set({
    id: ref.id,
    ...data,
    signature,
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'IPD_SOAP_ROUND_SIGNED',
    entity: 'ipdRounds',
    entityId: ref.id,
    requestId: ctx.requestId,
    uhid: data.uhid,
    details: `Signed SOAP round note for admission ${data.admissionId}`
  });

  return { roundId: ref.id, signature };
}

export async function handleIpdAddNursingLog(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(nursingLogSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('ipdAdmissions').doc(data.admissionId).collection('nursingLogs').doc();
  await ref.set({
    id: ref.id,
    kind: data.kind,
    payload: data.payload,
    recordedBy: caller.uid,
    recordedByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });

  return { logId: ref.id, kind: data.kind };
}

export async function handleIpdRequestConsult(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(consultRequestSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('ipdConsults').doc();
  await ref.set({
    id: ref.id,
    ...data,
    status: 'pending',
    response: null,
    requestedBy: caller.uid,
    requestedByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });

  // Grant consulted department read access to the admission chart
  await adminDb.collection('ipdAdmissions').doc(data.admissionId).update({
    grantedDepts: FieldValue.arrayUnion(data.toDeptId),
    updatedAt: FieldValue.serverTimestamp()
  });

  return { consultRequestId: ref.id };
}

export async function handleIpdUpdateClearance(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(clearanceSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('ipdAdmissions').doc(data.admissionId);
  const snap = await ref.get();
  if (!snap.exists) throw new RpcError('not-found', 'Admission not found.');

  await ref.update({
    [`clearances.${data.step}`]: data.cleared,
    [`clearanceNotes.${data.step}`]: data.note,
    updatedAt: FieldValue.serverTimestamp()
  });

  return { admissionId: data.admissionId, step: data.step, cleared: data.cleared };
}

export async function handleIpdFinalizeDischarge(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant', 'pg'] });
  const data = parseInput(dischargeSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('ipdAdmissions').doc(data.admissionId);
  const snap = await ref.get();
  if (!snap.exists) throw new RpcError('not-found', 'Admission not found.');
  const adm = snap.data()!;

  if (data.type === 'Discharge' && !canCompleteDischarge(adm.clearances || {})) {
    throw new RpcError('failed-precondition', 'Nursing, Pharmacy, and Billing clearances are all required before discharge.');
  }

  const signature = await buildAuthorSignature(caller);
  const summaryRef = adminDb.collection('dischargeSummaries').doc();

  await summaryRef.set({
    id: summaryRef.id,
    admissionId: data.admissionId,
    uhid: adm.uhid,
    encounterId: adm.encounterId || null,
    departmentId: adm.departmentId,
    type: data.type,
    diagnosis: data.diagnosis,
    hospitalCourse: data.hospitalCourse,
    procedures: data.procedures,
    dischargeMeds: data.dischargeMeds,
    followUp: data.followUp,
    signature,
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp()
  });

  await ref.update({
    status: data.type === 'Death' ? 'deceased' : 'discharged',
    dischargeSummaryId: summaryRef.id,
    dischargedAt: new Date().toISOString(),
    updatedAt: FieldValue.serverTimestamp()
  });

  if (adm.encounterId) {
    await adminDb.collection('encounters').doc(adm.encounterId).set(
      { status: data.type === 'Death' ? 'Deceased' : 'Discharged', isClosed: true, endAt: new Date().toISOString() },
      { merge: true }
    );
  }

  if (adm.bedId) {
    try {
      await handleReleaseBed({ bedId: adm.bedId, nextStatus: 'cleaning', reason: `IPD ${data.type}` }, ctx);
    } catch {
      // Non-fatal if bed already released
    }
    // Auto-trigger housekeeping deep-clean task (bed stays `cleaning` until HK closes this task)
    const hkRef = adminDb.collection('housekeepingTasks').doc();
    await hkRef.set({
      id: hkRef.id,
      department: 'housekeeping',
      departmentId: 'dept-hk',
      title: `Discharge clean — Bed ${adm.bedId}`,
      bedId: adm.bedId,
      wardId: adm.wardId || null,
      triggerEvent: `IPD_${data.type.toUpperCase()}`,
      status: 'pending',
      checklistCompleted: false,
      bedFreed: false,
      createdBy: caller.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
  }

  await writeAuditLog(adminDb, {
    departmentId: adm.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'IPD_DISCHARGE_FINALIZED',
    entity: 'dischargeSummaries',
    entityId: summaryRef.id,
    requestId: ctx.requestId,
    uhid: adm.uhid,
    encounterId: adm.encounterId || null,
    details: `Finalized ${data.type} for ${adm.patientName}`
  });

  return { summaryId: summaryRef.id, signature };
}
