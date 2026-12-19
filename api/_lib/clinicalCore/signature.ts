import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type AuthCaller, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { RpcError } from '../errors';
import { parseInput } from '../schemas';
import { checkOrderSafety } from './cds';

export interface AuthorSignature {
  uid: string;
  name: string;
  designation: string;
  nmcRegNo: string;
  role: string;
  signedAt: string;
}

export async function buildAuthorSignature(caller: AuthCaller): Promise<AuthorSignature> {
  const { adminDb } = ensureAdmin();
  const snap = await adminDb.collection('users').doc(caller.uid).get();
  const ud = snap.exists ? snap.data()! : {};
  return {
    uid: caller.uid,
    name: caller.name,
    designation: ud.designation || caller.designation || caller.role,
    nmcRegNo: ud.nmcRegNo || 'Pending',
    role: caller.role,
    signedAt: new Date().toISOString()
  };
}

const addAddendumSchema = z.object({
  collectionPath: z.string().trim().min(3).max(200),
  originalId: z.string().trim().min(1).max(120),
  text: z.string().trim().min(3).max(3000),
  reason: z.string().trim().min(3).max(400),
  departmentId: z.string().trim().optional(),
  uhid: z.string().trim().optional(),
  encounterId: z.string().trim().optional()
});

const ALLOWED_ADDENDUM_ROOTS = ['clinicalNotes', 'opdConsults', 'ipdRounds', 'operationNotes', 'dischargeSummaries', 'labResults', 'radiologyReports'];

/**
 * Append-only addendum handler: never modifies or deletes the original clinical record.
 */
export async function handleAddClinicalAddendum(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(addAddendumSchema, raw);
  const { adminDb } = ensureAdmin();

  const root = data.collectionPath.split('/')[0];
  if (!ALLOWED_ADDENDUM_ROOTS.includes(root)) {
    throw new RpcError('invalid-argument', `Addenda are not permitted on collection "${root}".`);
  }

  const origRef = adminDb.collection(data.collectionPath).doc(data.originalId);
  const origSnap = await origRef.get();
  if (!origSnap.exists) throw new RpcError('not-found', 'Original clinical record not found.');
  const orig = origSnap.data()!;

  if (caller.role !== 'superAdmin' && orig.departmentId && orig.departmentId !== caller.departmentId) {
    throw new RpcError('permission-denied', 'Cannot add addendum outside your department.');
  }

  const signature = await buildAuthorSignature(caller);
  const addendumRef = origRef.collection('addenda').doc();

  await addendumRef.set({
    id: addendumRef.id,
    originalId: data.originalId,
    text: data.text,
    reason: data.reason,
    signature,
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: orig.departmentId || data.departmentId || caller.departmentId || 'ALL',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'CLINICAL_ADDENDUM_ADDED',
    entity: `${data.collectionPath}/${data.originalId}/addenda`,
    entityId: addendumRef.id,
    requestId: ctx.requestId,
    uhid: orig.uhid || data.uhid || null,
    encounterId: orig.encounterId || data.encounterId || null,
    details: `Addendum appended (reason: ${data.reason})`
  });

  return { addendumId: addendumRef.id, originalId: data.originalId, signature };
}

const safetyCheckSchema = z.object({
  allergies: z.array(z.string()).default([]),
  activeDrugNames: z.array(z.string()).default([]),
  activeOrderNames: z.array(z.string()).default([]),
  newDrugs: z
    .array(
      z.object({
        name: z.string(),
        doseMg: z.number().optional(),
        frequencyPerDay: z.number().optional(),
        drugId: z.string().optional()
      })
    )
    .default([]),
  newOrders: z.array(z.string()).optional()
});

export async function handleCheckOrderSafety(raw: unknown, ctx: RpcContext) {
  await requireActiveUser(ctx);
  const data = parseInput(safetyCheckSchema, raw);
  return { alerts: checkOrderSafety(data) };
}
