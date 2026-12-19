import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { RpcError } from '../errors';
import { parseInput } from '../schemas';
import { buildAuthorSignature } from '../clinicalCore/signature';

export function hasOtConflict(
  existing: Array<{ theatre: string; date: string; startTime: string; endTime: string; status?: string }>,
  candidate: { theatre: string; date: string; startTime: string; endTime: string }
): boolean {
  return existing.some(
    (e) =>
      e.status !== 'cancelled' &&
      e.theatre === candidate.theatre &&
      e.date === candidate.date &&
      candidate.startTime < e.endTime &&
      candidate.endTime > e.startTime
  );
}

export function isWhoChecklistComplete(who: { signIn?: boolean; timeOut?: boolean; signOut?: boolean }): boolean {
  return Boolean(who.signIn && who.timeOut && who.signOut);
}

const scheduleOtSchema = z.object({
  uhid: z.string().trim().min(1),
  patientName: z.string().trim().min(1),
  departmentId: z.string().trim().default('dept-surg'),
  theatre: z.string().trim().min(1),
  date: z.string().trim().min(8),
  startTime: z.string().trim().min(4),
  endTime: z.string().trim().min(4),
  procedure: z.string().trim().min(2),
  priority: z.enum(['elective', 'urgent', 'emergency']).default('elective'),
  surgeonName: z.string().min(2),
  anaesthetistName: z.string().min(2),
  scrubNurse: z.string().default(''),
  circulatingNurse: z.string().default('')
});

const updateOtSchema = z.object({
  otCaseId: z.string().trim().min(1),
  status: z.enum(['scheduled', 'in_ot', 'recovery', 'completed', 'cancelled']).optional(),
  preOpChecklist: z.boolean().optional(),
  who: z.object({ signIn: z.boolean(), timeOut: z.boolean(), signOut: z.boolean() }).optional(),
  anaesthesiaRecord: z.string().optional(),
  operationNote: z.string().optional(),
  postOpOrders: z.string().optional(),
  pacuNote: z.string().optional(),
  implants: z.array(z.object({ item: z.string(), batchNo: z.string(), qty: z.number().positive(), unitPrice: z.number().min(0).default(0) })).optional()
});

export async function handleOtSchedule(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(scheduleOtSchema, raw);
  const { adminDb } = ensureAdmin();

  if (data.endTime <= data.startTime) {
    throw new RpcError('invalid-argument', 'OT endTime must be after startTime.');
  }

  const snap = await adminDb
    .collection('otCases')
    .where('theatre', '==', data.theatre)
    .where('date', '==', data.date)
    .limit(30)
    .get();

  const existing = snap.docs.map((d) => d.data() as any);
  if (hasOtConflict(existing, data)) {
    throw new RpcError('already-exists', `Booking conflict in ${data.theatre} on ${data.date} (${data.startTime}-${data.endTime}).`);
  }

  const ref = adminDb.collection('otCases').doc();
  await ref.set({
    id: ref.id,
    ...data,
    status: 'scheduled',
    preOpChecklist: false,
    who: { signIn: false, timeOut: false, signOut: false },
    implants: [],
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'OT_SCHEDULED',
    entity: 'otCases',
    entityId: ref.id,
    requestId: ctx.requestId,
    uhid: data.uhid,
    details: `Booked ${data.theatre} ${data.date} ${data.startTime}-${data.endTime}: ${data.procedure}`
  });

  return { otCaseId: ref.id };
}

export async function handleOtUpdateCase(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(updateOtSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('otCases').doc(data.otCaseId);
  const snap = await ref.get();
  if (!snap.exists) throw new RpcError('not-found', 'OT case not found.');
  const current = snap.data()!;

  const nextWho = data.who || current.who || {};
  if (data.status === 'completed' && !isWhoChecklistComplete(nextWho)) {
    throw new RpcError('failed-precondition', 'Complete WHO Surgical Safety Checklist (Sign In, Time Out, Sign Out) before marking completed.');
  }

  const updates: Record<string, any> = { updatedAt: FieldValue.serverTimestamp() };
  if (data.status) updates.status = data.status;
  if (data.preOpChecklist !== undefined) updates.preOpChecklist = data.preOpChecklist;
  if (data.who) updates.who = data.who;
  if (data.anaesthesiaRecord !== undefined) updates.anaesthesiaRecord = data.anaesthesiaRecord;
  if (data.postOpOrders !== undefined) updates.postOpOrders = data.postOpOrders;
  if (data.pacuNote !== undefined) updates.pacuNote = data.pacuNote;
  if (data.implants) {
    updates.implants = data.implants;
    // Mirror implants to billing queue
    for (const imp of data.implants) {
      await adminDb.collection('billingCharges').add({
        uhid: current.uhid,
        source: 'OT_IMPLANT',
        sourceId: data.otCaseId,
        item: imp.item,
        batchNo: imp.batchNo,
        qty: imp.qty,
        amount: imp.qty * imp.unitPrice,
        createdBy: caller.uid,
        createdAt: FieldValue.serverTimestamp()
      });
    }
  }
  if (data.operationNote) {
    const signature = await buildAuthorSignature(caller);
    const noteRef = adminDb.collection('operationNotes').doc();
    await noteRef.set({
      id: noteRef.id,
      otCaseId: data.otCaseId,
      uhid: current.uhid,
      departmentId: current.departmentId,
      note: data.operationNote,
      signature,
      createdBy: caller.uid,
      createdAt: FieldValue.serverTimestamp()
    });
    updates.operationNoteId = noteRef.id;
  }

  await ref.update(updates);
  return { otCaseId: data.otCaseId, updated: true };
}
