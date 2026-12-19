import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { RpcError } from '../errors';
import { parseInput } from '../schemas';
import { handleSetBedStatus } from '../beds';

export function computeDowntimeMinutes(reportedAtIso: string, resolvedAtIso: string): number {
  const diff = new Date(resolvedAtIso).getTime() - new Date(reportedAtIso).getTime();
  return Math.max(0, Math.round(diff / 60000));
}

/**
 * Pure bed transition guard for housekeeping closure.
 * Bed may move from `cleaning` -> `available` ONLY when the housekeeping task is closed with checklist complete.
 */
export function canFreeBedAfterCleaning(currentBedStatus: string, checklistCompleted: boolean): boolean {
  return currentBedStatus === 'cleaning' && checklistCompleted;
}

const facilityEntrySchema = z.object({
  department: z.enum(['biomed', 'maint', 'housekeeping', 'security', 'laundry', 'transport']),
  title: z.string().trim().min(2).max(160),
  payload: z.record(z.string(), z.any()).default({})
});

const closeHkTaskSchema = z.object({
  taskId: z.string().trim().min(1),
  checklistCompleted: z.boolean().default(true),
  verifiedNote: z.string().trim().max(300).optional().default('Deep cleaned & disinfected')
});

const DEPT_COLLECTION: Record<string, string> = {
  biomed: 'biomedRecords',
  maint: 'maintWorkOrders',
  housekeeping: 'housekeepingTasks',
  security: 'securityLogs',
  laundry: 'laundryLinenLogs',
  transport: 'transportFuelLogs'
};

export async function handleFacilityLogEntry(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(facilityEntrySchema, raw);
  const { adminDb } = ensureAdmin();

  if (data.department === 'biomed' && data.payload.reportedAtIso && data.payload.resolvedAtIso) {
    data.payload.downtimeMinutes = computeDowntimeMinutes(data.payload.reportedAtIso, data.payload.resolvedAtIso);
  }
  if (data.department === 'laundry') {
    const issued = Number(data.payload.issuedCount || 0);
    const returned = Number(data.payload.returnedCount || 0);
    data.payload.pendingCount = Math.max(0, issued - returned);
  }

  const col = DEPT_COLLECTION[data.department];
  const ref = adminDb.collection(col).doc();
  await ref.set({
    id: ref.id,
    department: data.department,
    departmentId: data.department === 'housekeeping' ? 'dept-hk' : `dept-${data.department}`,
    title: data.title,
    ...data.payload,
    status: data.payload.status || 'open',
    createdBy: caller.uid,
    createdByName: caller.name,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });

  return { entryId: ref.id, collection: col };
}

/**
 * Closes a discharge-triggered housekeeping cleaning task and transitions the bed from `cleaning` -> `available`.
 */
export async function handleHkCloseTask(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(closeHkTaskSchema, raw);
  const { adminDb } = ensureAdmin();

  if (!data.checklistCompleted) {
    throw new RpcError('failed-precondition', 'Complete the disinfection checklist before freeing the bed.');
  }

  const taskRef = adminDb.collection('housekeepingTasks').doc(data.taskId);
  const snap = await taskRef.get();
  if (!snap.exists) throw new RpcError('not-found', 'Housekeeping task not found.');
  const task = snap.data()!;

  let bedFreed = false;
  if (task.bedId) {
    const bedSnap = await adminDb.collection('beds').doc(task.bedId).get();
    const curStatus = bedSnap.exists ? String(bedSnap.data()?.status || '') : 'cleaning';
    if (canFreeBedAfterCleaning(curStatus, data.checklistCompleted)) {
      await handleSetBedStatus(
        { bedId: task.bedId, status: 'available', reason: `Housekeeping task ${data.taskId} completed` },
        ctx
      );
      bedFreed = true;
    }
  }

  await taskRef.update({
    status: 'completed',
    checklistCompleted: true,
    verifiedNote: data.verifiedNote,
    closedBy: caller.uid,
    closedByName: caller.name,
    closedAt: new Date().toISOString(),
    bedFreed,
    updatedAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: 'dept-hk',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'HK_TASK_CLOSED_BED_FREED',
    entity: 'housekeepingTasks',
    entityId: data.taskId,
    requestId: ctx.requestId,
    details: `Closed cleaning task${task.bedId ? ` for bed ${task.bedId} (freed=${bedFreed})` : ''}`
  });

  return { taskId: data.taskId, status: 'completed', bedFreed, nextBedStatus: bedFreed ? 'available' : null };
}
