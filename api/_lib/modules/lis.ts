import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { RpcError } from '../errors';
import { parseInput } from '../schemas';
import { evaluateLabValue } from '../clinicalCore/cds';
import { LAB_TEST_MASTER } from '../clinicalCore/masters';
import { buildAuthorSignature } from '../clinicalCore/signature';

export function generateSampleBarcode(orderId: string, testCode: string): string {
  const cleanCode = testCode.replace(/[^A-Z0-9]/gi, '').slice(-4).toUpperCase();
  const suffix = orderId.replace(/[^A-Z0-9]/gi, '').slice(0, 6).toUpperCase();
  return `LAB-${cleanCode}-${suffix}`;
}

export function canTransitionLabOrder(from: string, to: string): boolean {
  const allowed: Record<string, string[]> = {
    ordered: ['collected', 'rejected'],
    collected: ['received', 'rejected'],
    received: ['result_entered', 'rejected'],
    result_entered: ['verified', 'rejected'],
    rejected: ['collected'],
    verified: [] // Immutable after pathologist verification — use addenda!
  };
  return Boolean(allowed[from]?.includes(to));
}

export function computeTatSummary(orders: Array<{ orderedAtMs: number; verifiedAtMs?: number; targetTatMinutes: number }>) {
  const completed = orders.filter((o) => typeof o.verifiedAtMs === 'number' && o.verifiedAtMs >= o.orderedAtMs);
  if (completed.length === 0) return { count: 0, avgTatMinutes: 0, slaCompliancePct: 100 };
  const totalMins = completed.reduce((acc, o) => acc + (o.verifiedAtMs! - o.orderedAtMs) / 60000, 0);
  const withinSla = completed.filter((o) => (o.verifiedAtMs! - o.orderedAtMs) / 60000 <= o.targetTatMinutes).length;
  return {
    count: completed.length,
    avgTatMinutes: Math.round(totalMins / completed.length),
    slaCompliancePct: Math.round((withinSla / completed.length) * 100)
  };
}

const createOrderSchema = z.object({
  uhid: z.string().trim().min(1),
  patientName: z.string().trim().min(1),
  patientSex: z.enum(['Male', 'Female', 'Other']).default('Male'),
  patientAge: z.number().min(0).max(130).default(35),
  encounterId: z.string().trim().optional().default(''),
  sourceModule: z.enum(['OPD', 'IPD', 'ER']).default('OPD'),
  departmentId: z.string().trim().min(1),
  testCode: z.string().trim().min(2),
  priority: z.enum(['routine', 'urgent', 'stat']).default('routine')
});

const updateSampleSchema = z.object({
  orderId: z.string().trim().min(1),
  action: z.enum(['collected', 'received', 'rejected']),
  rejectionReason: z.string().trim().max(300).optional()
});

const enterResultSchema = z.object({
  orderId: z.string().trim().min(1),
  numericValue: z.number().optional(),
  textResult: z.string().trim().max(1500).optional(),
  source: z.enum(['manual', 'analyser_hl7']).default('manual'),
  analyserId: z.string().trim().max(80).optional(),
  microbiology: z
    .object({
      specimen: z.string(),
      organism: z.string(),
      colonyCount: z.string().optional(),
      sensitivity: z.array(
        z.object({
          antibiotic: z.string(),
          interpretation: z.enum(['S', 'I', 'R']),
          mic: z.string().optional()
        })
      )
    })
    .optional()
});

const verifyResultSchema = z.object({
  orderId: z.string().trim().min(1),
  resultId: z.string().trim().min(1),
  pathologistNote: z.string().trim().max(600).optional().default('')
});

export async function handleLisCreateOrder(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(createOrderSchema, raw);
  const { adminDb } = ensureAdmin();

  const meta = LAB_TEST_MASTER.find((t) => t.code === data.testCode);
  if (!meta) throw new RpcError('invalid-argument', `Unknown lab test code: ${data.testCode}`);

  const ref = adminDb.collection('labOrders').doc();
  const barcode = generateSampleBarcode(ref.id, meta.code);
  await ref.set({
    id: ref.id,
    ...data,
    testName: meta.name,
    labDepartment: meta.department,
    sampleType: meta.sampleType,
    container: meta.container,
    price: meta.price,
    targetTatMinutes: meta.tatMinutes,
    unit: meta.unit,
    barcode,
    status: 'ordered',
    orderedAtMs: Date.now(),
    orderedBy: caller.uid,
    orderedByName: caller.name,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });

  // Emit non-clinical billing charge event for running IPD/OPD bill
  await adminDb.collection('billingCharges').add({
    uhid: data.uhid,
    source: 'LIS',
    refId: ref.id,
    item: `Lab: ${meta.name}`,
    category: 'lab',
    qty: 1,
    unitPrice: meta.price,
    gstPct: 0,
    billed: false,
    departmentId: 'dept-bill',
    createdAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'LIS_ORDER_CREATED',
    entity: 'labOrders',
    entityId: ref.id,
    uhid: data.uhid,
    requestId: ctx.requestId,
    details: `Ordered ${meta.name} (${meta.code}) • ${data.priority}`
  });

  return { orderId: ref.id, barcode, status: 'ordered' };
}

export async function handleLisUpdateSample(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(updateSampleSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('labOrders').doc(data.orderId);
  const snap = await ref.get();
  if (!snap.exists) throw new RpcError('not-found', 'Lab order not found.');
  const order = snap.data()!;

  if (!canTransitionLabOrder(order.status, data.action)) {
    throw new RpcError('failed-precondition', `Invalid sample transition: ${order.status} -> ${data.action}`);
  }
  if (data.action === 'rejected' && !data.rejectionReason) {
    throw new RpcError('invalid-argument', 'Rejection reason is required.');
  }

  const updates: Record<string, any> = {
    status: data.action,
    updatedAt: FieldValue.serverTimestamp()
  };
  if (data.action === 'collected') {
    updates.collectedAt = new Date().toISOString();
    updates.collectedBy = caller.uid;
    updates.barcode = order.barcode || generateSampleBarcode(order.id || ref.id, order.testCode || order.code || 'LAB');
  } else if (data.action === 'received') {
    updates.receivedAt = new Date().toISOString();
    updates.receivedBy = caller.uid;
  } else {
    updates.rejectedAt = new Date().toISOString();
    updates.rejectedBy = caller.uid;
    updates.rejectionReason = data.rejectionReason;
  }

  await ref.update(updates);
  return { orderId: data.orderId, status: data.action, barcode: updates.barcode || order.barcode };
}

export async function handleLisEnterResult(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(enterResultSchema, raw);
  const { adminDb } = ensureAdmin();

  const orderRef = adminDb.collection('labOrders').doc(data.orderId);
  const snap = await orderRef.get();
  if (!snap.exists) throw new RpcError('not-found', 'Lab order not found.');
  const order = snap.data()!;

  if (!canTransitionLabOrder(order.status, 'result_entered')) {
    throw new RpcError('failed-precondition', `Sample must be received before entering results (current: ${order.status}).`);
  }

  const testCode = order.testCode || order.code;
  const evalRes =
    typeof data.numericValue === 'number'
      ? evaluateLabValue({
          testCode,
          numericValue: data.numericValue,
          sex: order.patientSex || 'Male',
          age: order.patientAge ?? 35
        })
      : { flag: 'NORMAL' as const };

  const resultRef = adminDb.collection('labResults').doc();
  const isCritical = evalRes.flag === 'CRITICAL_LOW' || evalRes.flag === 'CRITICAL_HIGH';

  await resultRef.set({
    id: resultRef.id,
    orderId: data.orderId,
    uhid: order.uhid,
    patientName: order.patientName || '',
    departmentId: order.departmentId || 'dept-lab',
    encounterId: order.encounterId || null,
    testCode,
    testName: order.testName || order.name,
    numericValue: data.numericValue ?? null,
    textResult: data.textResult || '',
    unit: evalRes.unit || order.unit || '',
    refLow: evalRes.refLow ?? null,
    refHigh: evalRes.refHigh ?? null,
    flag: evalRes.flag,
    isCritical,
    source: data.source,
    analyserId: data.analyserId || null,
    microbiology: data.microbiology || null,
    status: 'result_entered',
    enteredBy: caller.uid,
    enteredByName: caller.name,
    enteredAt: new Date().toISOString(),
    createdAt: FieldValue.serverTimestamp()
  });

  await orderRef.update({
    status: 'result_entered',
    resultId: resultRef.id,
    flag: evalRes.flag,
    isCritical,
    updatedAt: FieldValue.serverTimestamp()
  });

  if (isCritical) {
    await adminDb.collection('notifications').add({
      departmentId: order.departmentId || 'dept-lab',
      type: 'CRITICAL_LAB_VALUE',
      severity: 'CRITICAL',
      uhid: order.uhid,
      toUid: order.orderedBy || null,
      message: `CRITICAL ${order.testName || testCode}: ${data.numericValue} ${evalRes.unit || ''} (${evalRes.flag}) for ${order.uhid}`,
      read: false,
      createdAt: FieldValue.serverTimestamp()
    });
  }

  return { resultId: resultRef.id, flag: evalRes.flag, isCritical };
}

export async function handleLisVerifyResult(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant'] });
  const data = parseInput(verifyResultSchema, raw);
  const { adminDb } = ensureAdmin();

  const orderRef = adminDb.collection('labOrders').doc(data.orderId);
  const resultRef = adminDb.collection('labResults').doc(data.resultId);
  const [oSnap, rSnap] = await Promise.all([orderRef.get(), resultRef.get()]);
  if (!oSnap.exists || !rSnap.exists) throw new RpcError('not-found', 'Lab order or result not found.');
  const order = oSnap.data()!;

  if (order.status === 'verified') {
    throw new RpcError('failed-precondition', 'Result is already verified & locked. Use addClinicalAddendum.');
  }

  const signature = await buildAuthorSignature(caller);
  const verifiedAtMs = Date.now();
  const tatMinutes = Math.max(1, Math.round((verifiedAtMs - (order.orderedAtMs || verifiedAtMs)) / 60000));

  await resultRef.update({
    status: 'verified',
    pathologistNote: data.pathologistNote,
    signature,
    verifiedAtMs,
    tatMinutes
  });
  await orderRef.update({
    status: 'verified',
    verifiedAtMs,
    tatMinutes,
    updatedAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: order.departmentId || 'dept-lab',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'LIS_RESULT_VERIFIED',
    entity: 'labResults',
    entityId: data.resultId,
    uhid: order.uhid,
    requestId: ctx.requestId,
    details: `Verified ${order.testName || order.testCode} (TAT ${tatMinutes}m)`
  });

  return { resultId: data.resultId, status: 'verified', tatMinutes, signature };
}
