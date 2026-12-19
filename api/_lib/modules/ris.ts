import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { RpcError } from '../errors';
import { parseInput } from '../schemas';
import { buildAuthorSignature } from '../clinicalCore/signature';

export type DiagnosticModality = 'X-Ray' | 'CT' | 'MRI' | 'USG' | 'ECG' | 'Echo' | 'TMT';

export const MODALITY_PREP_INSTRUCTIONS: Record<DiagnosticModality, string> = {
  'X-Ray': 'Remove metallic jewellery/buttons from scan region. Confirm pregnancy status for females.',
  CT: '4-hour fasting if contrast-enhanced; verify latest Serum Creatinine & eGFR; check contrast allergy.',
  MRI: 'Complete MRI metal safety checklist (pacemaker, aneurysm clips, cochlear implants). Remove all metal.',
  USG: 'Abdomen: 6h fasting. Pelvis/KUB: full urinary bladder (drink 500-750 mL water 1h prior).',
  ECG: 'Supine rest for 5 min; clean electrode sites; remove watches/metallic bracelets.',
  Echo: 'No fasting required; wear loose front-open clothing.',
  TMT: 'Light meal 2h prior; comfortable walking shoes; withhold beta-blockers only if instructed by physician.'
};

export const RIS_REPORT_TEMPLATES: Record<DiagnosticModality, string> = {
  'X-Ray': 'TECHNIQUE: Standard projection.\nFINDINGS: Cardiac silhouette normal. Lung fields clear bilaterally. No pneumothorax or pleural effusion.\nIMPRESSION: ',
  CT: 'TECHNIQUE: Helical CT acquisition.\nFINDINGS: Brain parenchyma / organ architecture normal. No acute haemorrhage or mass effect.\nIMPRESSION: ',
  MRI: 'TECHNIQUE: Multi-planar T1/T2/FLAIR/DWI sequences.\nFINDINGS: No acute restricted diffusion. Normal signal intensity.\nIMPRESSION: ',
  USG: 'TECHNIQUE: Real-time greyscale & Doppler.\nFINDINGS: Liver, gallbladder, kidneys, spleen normal in size and echotexture. No free fluid.\nIMPRESSION: ',
  ECG: 'RATE: ___ bpm | RHYTHM: Sinus\nAXIS: Normal | PR/QRS/QTc: ___\nST-T CHANGES: None.\nIMPRESSION: ',
  Echo: 'LVEF: ___ % | RWMA: None.\nCHAMBERS: Normal size. VALVES: Structurally normal.\nPERICARDIUM: No effusion.\nIMPRESSION: ',
  TMT: 'PROTOCOL: Bruce | Peak HR: ___ bpm (___% MPHR) | METs: ___\nSYMPTOMS: None | ECG CHANGES: No significant ST depression.\nIMPRESSION: '
};

export function hasRisSlotConflict(
  existing: Array<{ modality: string; date: string; slotTime: string; status: string }>,
  candidate: { modality: string; date: string; slotTime: string }
): boolean {
  return existing.some(
    (s) =>
      s.status !== 'cancelled' &&
      s.modality === candidate.modality &&
      s.date === candidate.date &&
      s.slotTime === candidate.slotTime
  );
}

const createRisOrderSchema = z.object({
  uhid: z.string().trim().min(1),
  patientName: z.string().trim().min(1),
  encounterId: z.string().trim().optional().default(''),
  modality: z.enum(['X-Ray', 'CT', 'MRI', 'USG', 'ECG', 'Echo', 'TMT']),
  studyName: z.string().trim().min(2).max(160),
  clinicalIndication: z.string().trim().max(400).optional().default(''),
  priority: z.enum(['routine', 'urgent', 'stat']).default('routine'),
  departmentId: z.string().trim().default('dept-radio')
});

const scheduleRisSchema = z.object({
  orderId: z.string().trim().min(1),
  date: z.string().trim().min(8),
  slotTime: z.string().trim().min(3),
  machineRoom: z.string().trim().max(40).default('Room-1')
});

const reportRisSchema = z.object({
  orderId: z.string().trim().min(1),
  findings: z.string().trim().min(5).max(5000),
  impression: z.string().trim().min(2).max(1000),
  pacsUrl: z.string().trim().max(500).optional().default(''),
  s3AttachmentId: z.string().trim().max(120).optional().default(''),
  criticalFinding: z.boolean().default(false)
});

export async function handleRisCreateOrder(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(createRisOrderSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('risOrders').doc();
  const prepInstructions = MODALITY_PREP_INSTRUCTIONS[data.modality];
  await ref.set({
    id: ref.id,
    ...data,
    name: data.studyName,
    prepInstructions,
    status: 'ordered',
    orderedBy: caller.uid,
    orderedByName: caller.name,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'RIS_ORDER_CREATED',
    entity: 'risOrders',
    entityId: ref.id,
    uhid: data.uhid,
    requestId: ctx.requestId,
    details: `${data.modality}: ${data.studyName} (${data.priority})`
  });

  return { orderId: ref.id, prepInstructions, status: 'ordered' };
}

export async function handleRisScheduleOrder(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(scheduleRisSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('risOrders').doc(data.orderId);
  const snap = await ref.get();
  if (!snap.exists) throw new RpcError('not-found', 'Diagnostic order not found.');
  const order = snap.data()!;

  const existingSnap = await adminDb
    .collection('risOrders')
    .where('modality', '==', order.modality)
    .where('date', '==', data.date)
    .limit(60)
    .get();
  const existing = existingSnap.docs
    .filter((d) => d.id !== data.orderId)
    .map((d) => d.data() as { modality: string; date: string; slotTime: string; status: string });

  if (hasRisSlotConflict(existing, { modality: order.modality, date: data.date, slotTime: data.slotTime })) {
    throw new RpcError('already-exists', `${order.modality} slot ${data.date} ${data.slotTime} is already booked.`);
  }

  await ref.update({
    date: data.date,
    slotTime: data.slotTime,
    machineRoom: data.machineRoom,
    status: 'scheduled',
    scheduledBy: caller.uid,
    updatedAt: FieldValue.serverTimestamp()
  });

  return { orderId: data.orderId, status: 'scheduled', date: data.date, slotTime: data.slotTime };
}

export async function handleRisSignReport(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant'] });
  const data = parseInput(reportRisSchema, raw);
  const { adminDb } = ensureAdmin();

  const orderRef = adminDb.collection('risOrders').doc(data.orderId);
  const snap = await orderRef.get();
  if (!snap.exists) throw new RpcError('not-found', 'Diagnostic order not found.');
  const order = snap.data()!;

  if (order.status === 'reported') {
    throw new RpcError('failed-precondition', 'Report already signed & immutable. Use addClinicalAddendum.');
  }

  const signature = await buildAuthorSignature(caller);
  const reportRef = adminDb.collection('radiologyReports').doc();

  await reportRef.set({
    id: reportRef.id,
    orderId: data.orderId,
    uhid: order.uhid,
    patientName: order.patientName || '',
    departmentId: order.departmentId || 'dept-radio',
    encounterId: order.encounterId || null,
    modality: order.modality,
    studyName: order.studyName || order.name,
    findings: data.findings,
    impression: data.impression,
    pacsUrl: data.pacsUrl,
    s3AttachmentId: data.s3AttachmentId,
    criticalFinding: data.criticalFinding,
    signature,
    createdAt: FieldValue.serverTimestamp()
  });

  await orderRef.update({
    status: 'reported',
    reportId: reportRef.id,
    pacsUrl: data.pacsUrl,
    criticalFinding: data.criticalFinding,
    updatedAt: FieldValue.serverTimestamp()
  });

  if (data.criticalFinding) {
    await adminDb.collection('notifications').add({
      departmentId: order.departmentId || 'dept-radio',
      type: 'CRITICAL_RADIOLOGY_FINDING',
      severity: 'CRITICAL',
      uhid: order.uhid,
      toUid: order.orderedBy || null,
      message: `CRITICAL ${order.modality} (${order.studyName}): ${data.impression}`,
      read: false,
      createdAt: FieldValue.serverTimestamp()
    });
  }

  await writeAuditLog(adminDb, {
    departmentId: order.departmentId || 'dept-radio',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'RIS_REPORT_SIGNED',
    entity: 'radiologyReports',
    entityId: reportRef.id,
    uhid: order.uhid,
    requestId: ctx.requestId,
    details: `Signed ${order.modality} report (${order.studyName})`
  });

  return { reportId: reportRef.id, status: 'reported', signature };
}
