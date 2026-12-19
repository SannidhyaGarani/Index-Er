import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { RpcError } from '../errors';
import { parseInput } from '../schemas';

export function summarizeKitchenMeals(orders: Array<{ dietType: string; active: boolean }>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const o of orders) {
    if (!o.active || o.dietType === 'NPO') continue;
    counts[o.dietType] = (counts[o.dietType] || 0) + 1;
  }
  return counts;
}

export function canReleaseCssdCycle(chemicalIndicator: 'pass' | 'fail', biologicalIndicator: 'pass' | 'fail' | 'pending'): boolean {
  return chemicalIndicator === 'pass' && biologicalIndicator === 'pass';
}

export function canReleaseMortuaryBody(isMlc: boolean, policeNocReceived: boolean): boolean {
  if (isMlc && !policeNocReceived) return false;
  return true;
}

const supportEntrySchema = z.object({
  category: z.enum(['dietary', 'cssd', 'mortuary', 'ambulance', 'physio_dialysis', 'infection_control']),
  uhid: z.string().trim().optional().default(''),
  title: z.string().trim().min(2).max(160),
  payload: z.record(z.string(), z.any()).default({})
});

const SUPPORT_COLLECTION: Record<string, string> = {
  dietary: 'dietOrders',
  cssd: 'cssdCycles',
  mortuary: 'mortuaryRegister',
  ambulance: 'ambulanceTrips',
  physio_dialysis: 'therapySessions',
  infection_control: 'haiSurveillance'
};

export async function handleSupportCreateEntry(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(supportEntrySchema, raw);
  const { adminDb } = ensureAdmin();

  // Safety validations per support service
  if (data.category === 'cssd') {
    const chem = data.payload.chemicalIndicator || 'pass';
    const bio = data.payload.biologicalIndicator || 'pending';
    data.payload.released = canReleaseCssdCycle(chem, bio);
  }
  if (data.category === 'mortuary' && data.payload.handoverRequested) {
    if (!canReleaseMortuaryBody(Boolean(data.payload.isMlc), Boolean(data.payload.policeNocReceived))) {
      throw new RpcError('failed-precondition', 'MLC mortuary handover blocked until Police NOC / Postmortem clearance is recorded.');
    }
  }
  if (data.category === 'ambulance' && data.payload.odometerStart !== undefined && data.payload.odometerEnd !== undefined) {
    data.payload.distanceKm = Math.max(0, Number(data.payload.odometerEnd) - Number(data.payload.odometerStart));
  }

  const col = SUPPORT_COLLECTION[data.category];
  const ref = adminDb.collection(col).doc();
  await ref.set({
    id: ref.id,
    category: data.category,
    uhid: data.uhid || null,
    title: data.title,
    ...data.payload,
    active: data.payload.active ?? true,
    departmentId: caller.departmentId || `dept-${data.category}`,
    createdBy: caller.uid,
    createdByName: caller.name,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });

  if (data.category === 'infection_control' && data.payload.isolationType) {
    await adminDb.collection('notifications').add({
      departmentId: caller.departmentId || 'dept-infection',
      type: 'ISOLATION_FLAG',
      severity: data.payload.isolationType === 'Airborne' ? 'CRITICAL' : 'HIGH',
      uhid: data.uhid || null,
      message: `${data.payload.isolationType} isolation flagged: ${data.title}`,
      read: false,
      createdAt: FieldValue.serverTimestamp()
    });
  }

  await writeAuditLog(adminDb, {
    departmentId: caller.departmentId || `dept-${data.category}`,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: `SUPPORT_${data.category.toUpperCase()}_CREATED`,
    entity: col,
    entityId: ref.id,
    uhid: data.uhid || null,
    requestId: ctx.requestId,
    details: `${data.category}: ${data.title}`
  });

  return { entryId: ref.id, collection: col, released: data.payload.released };
}
