import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { RpcError } from '../errors';
import { parseInput } from '../schemas';
import { buildAuthorSignature } from '../clinicalCore/signature';

export interface PartographEvaluation {
  alertLineCm: number;
  actionLineCm: number;
  zone: 'NORMAL' | 'ALERT' | 'ACTION';
  recommendation: string;
}

/**
 * Pure WHO-modified partograph helper (active phase starts at 4 cm, 1 cm/hour slope).
 * Action line sits 4 hours to the right of the alert line (equivalently -4 cm vertically at the same hour).
 */
export function evaluatePartographProgress(hoursInActiveLabor: number, dilationCm: number): PartographEvaluation {
  const h = Math.max(0, hoursInActiveLabor);
  const alertLineCm = Math.min(10, 4 + h);
  const actionLineCm = Math.max(0, Math.min(10, 4 + (h - 4)));

  if (dilationCm < actionLineCm) {
    return {
      alertLineCm,
      actionLineCm,
      zone: 'ACTION',
      recommendation: 'Crossed ACTION line — urgent obstetrician review for augmentation or operative delivery (LSCS).'
    };
  }
  if (dilationCm < alertLineCm) {
    return {
      alertLineCm,
      actionLineCm,
      zone: 'ALERT',
      recommendation: 'Crossed ALERT line — reassess contractions, hydration, membrane status, and repeat PV within 2h.'
    };
  }
  return {
    alertLineCm,
    actionLineCm,
    zone: 'NORMAL',
    recommendation: 'Active labour progressing on or left of alert line.'
  };
}

export function calculateEddFromLmp(lmpIso: string): string {
  // Naegele's rule: +280 days
  const d = new Date(`${lmpIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  d.setUTCDate(d.getUTCDate() + 280);
  return d.toISOString().slice(0, 10);
}

const ancSchema = z.object({
  motherUhid: z.string().trim().min(1),
  patientName: z.string().trim().min(1),
  gravida: z.number().int().min(1).max(20),
  para: z.number().int().min(0).max(20),
  living: z.number().int().min(0).max(20).default(0),
  abortions: z.number().int().min(0).max(20).default(0),
  lmpDate: z.string().trim().min(8),
  highRiskFactors: z.array(z.string()).default([]),
  bloodGroup: z.string().trim().max(10).default('Unknown'),
  notes: z.string().trim().max(1000).optional().default('')
});

const partographSchema = z.object({
  ancId: z.string().trim().min(1),
  motherUhid: z.string().trim().min(1),
  hoursInActiveLabor: z.number().min(0).max(24),
  dilationCm: z.number().min(0).max(10),
  fhrBpm: z.number().min(60).max(220),
  contractionsPer10m: z.number().int().min(0).max(10),
  descentFifths: z.number().int().min(0).max(5).default(3),
  liquor: z.enum(['I', 'C', 'M', 'B']).default('C'),
  bp: z.string().trim().default('120/80'),
  pulse: z.number().min(30).max(220).default(84),
  note: z.string().trim().max(400).optional().default('')
});

const deliverySchema = z.object({
  ancId: z.string().trim().optional().default(''),
  motherUhid: z.string().trim().min(1),
  motherName: z.string().trim().min(1),
  fatherName: z.string().trim().max(120).optional().default(''),
  mode: z.enum(['normal_vaginal', 'assisted_vacuum', 'assisted_forceps', 'lscs_emergency', 'lscs_elective']),
  deliveryDateTime: z.string().trim().min(8),
  gestationWeeks: z.number().min(20).max(45),
  estimatedBloodLossMl: z.number().min(0).max(5000).default(250),
  complications: z.string().trim().max(500).optional().default('None'),
  babyUhid: z.string().trim().min(1),
  babySex: z.enum(['Male', 'Female', 'Ambiguous']),
  birthWeightGrams: z.number().min(250).max(6500),
  apgar1Min: z.number().int().min(0).max(10),
  apgar5Min: z.number().int().min(0).max(10),
  resuscitationNeeded: z.boolean().default(false),
  birthPlace: z.string().trim().default('Index Superspeciality Hospital, Indore'),
  remarks: z.string().trim().max(600).optional().default('')
});

export async function handleObgRegisterAnc(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(ancSchema, raw);
  const { adminDb } = ensureAdmin();

  const eddDate = calculateEddFromLmp(data.lmpDate);
  if (!eddDate) throw new RpcError('invalid-argument', 'Invalid LMP date.');

  const ref = adminDb.collection('obgAntenatal').doc();
  const record = {
    id: ref.id,
    ...data,
    eddDate,
    departmentId: caller.departmentId || 'dept-obg',
    obstetricFormula: `G${data.gravida}P${data.para}L${data.living}A${data.abortions}`,
    status: 'active',
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  };
  await ref.set(record);

  await writeAuditLog(adminDb, {
    departmentId: record.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'OBG_ANC_REGISTERED',
    entity: 'obgAntenatal',
    entityId: ref.id,
    uhid: data.motherUhid,
    requestId: ctx.requestId,
    details: `ANC registered ${record.obstetricFormula} EDD ${eddDate}`
  });

  return { ancId: ref.id, eddDate, obstetricFormula: record.obstetricFormula };
}

export async function handleObgAddPartograph(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(partographSchema, raw);
  const { adminDb } = ensureAdmin();

  const evaluation = evaluatePartographProgress(data.hoursInActiveLabor, data.dilationCm);
  const ref = adminDb.collection('obgAntenatal').doc(data.ancId).collection('partograph').doc();
  const entry = {
    id: ref.id,
    ...data,
    evaluation,
    recordedBy: caller.uid,
    recordedByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  };
  await ref.set(entry);

  // Denormalize latest alert zone on parent ANC record for quick labour-room board view
  await adminDb.collection('obgAntenatal').doc(data.ancId).set(
    {
      latestPartograph: {
        hoursInActiveLabor: data.hoursInActiveLabor,
        dilationCm: data.dilationCm,
        fhrBpm: data.fhrBpm,
        zone: evaluation.zone,
        at: new Date().toISOString()
      },
      updatedAt: FieldValue.serverTimestamp()
    },
    { merge: true }
  );

  if (evaluation.zone !== 'NORMAL' || data.fhrBpm < 110 || data.fhrBpm > 160) {
    await adminDb.collection('notifications').add({
      departmentId: caller.departmentId || 'dept-obg',
      type: 'OBG_LABOUR_ALERT',
      severity: evaluation.zone === 'ACTION' || data.fhrBpm < 110 ? 'CRITICAL' : 'HIGH',
      uhid: data.motherUhid,
      message: `Partograph ${evaluation.zone} (Dilation ${data.dilationCm}cm @ ${data.hoursInActiveLabor}h, FHR ${data.fhrBpm})`,
      read: false,
      createdAt: FieldValue.serverTimestamp()
    });
  }

  return { entryId: ref.id, evaluation };
}

export async function handleObgRecordDelivery(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant', 'pg', 'staff'] });
  const data = parseInput(deliverySchema, raw);
  const { adminDb } = ensureAdmin();

  const signature = await buildAuthorSignature(caller);
  const deliveryRef = adminDb.collection('obgDeliveries').doc();
  const newbornRef = adminDb.collection('obgNewborns').doc(data.babyUhid);
  const birthRegNo = `BR-${new Date().getFullYear()}-${deliveryRef.id.slice(0, 6).toUpperCase()}`;
  const deptId = caller.departmentId || 'dept-obg';

  const batch = adminDb.batch();
  batch.set(deliveryRef, {
    id: deliveryRef.id,
    departmentId: deptId,
    ancId: data.ancId || null,
    motherUhid: data.motherUhid,
    motherName: data.motherName,
    fatherName: data.fatherName,
    mode: data.mode,
    deliveryDateTime: data.deliveryDateTime,
    gestationWeeks: data.gestationWeeks,
    estimatedBloodLossMl: data.estimatedBloodLossMl,
    complications: data.complications,
    babyUhid: data.babyUhid,
    birthRegNo,
    remarks: data.remarks,
    signature,
    createdAt: FieldValue.serverTimestamp()
  });

  // Newborn record linked bidirectionally with mother UHID + birth certificate fields
  batch.set(newbornRef, {
    babyUhid: data.babyUhid,
    motherUhid: data.motherUhid,
    motherName: data.motherName,
    fatherName: data.fatherName,
    deliveryId: deliveryRef.id,
    birthRegNo,
    sex: data.babySex,
    birthDateTime: data.deliveryDateTime,
    birthWeightGrams: data.birthWeightGrams,
    apgar1Min: data.apgar1Min,
    apgar5Min: data.apgar5Min,
    resuscitationNeeded: data.resuscitationNeeded,
    gestationWeeks: data.gestationWeeks,
    birthPlace: data.birthPlace,
    certificateStatus: 'ready_for_municipal_filing',
    departmentId: deptId,
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp()
  });

  // Cross-link UHID master records if they exist
  batch.set(adminDb.collection('patientsMaster').doc(data.motherUhid), { linkedChildUhids: FieldValue.arrayUnion(data.babyUhid) }, { merge: true });
  batch.set(adminDb.collection('patientsMaster').doc(data.babyUhid), { linkedMotherUhid: data.motherUhid }, { merge: true });

  if (data.ancId) {
    batch.set(adminDb.collection('obgAntenatal').doc(data.ancId), { status: 'delivered', deliveryId: deliveryRef.id, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  }

  await batch.commit();

  await writeAuditLog(adminDb, {
    departmentId: deptId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'OBG_DELIVERY_RECORDED',
    entity: 'obgDeliveries',
    entityId: deliveryRef.id,
    uhid: data.motherUhid,
    requestId: ctx.requestId,
    details: `Delivery (${data.mode}) linked mother ${data.motherUhid} <-> baby ${data.babyUhid} (${birthRegNo})`
  });

  return { deliveryId: deliveryRef.id, babyUhid: data.babyUhid, birthRegNo, signature };
}
