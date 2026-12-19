import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { parseInput } from '../schemas';

const flagsSchema = z.object({
  maintenanceBanner: z.string().trim().max(300).default(''),
  readOnlyHospitalMode: z.boolean().default(false),
  trainingModeEnabled: z.boolean().default(true),
  featureFlags: z.record(z.string(), z.boolean()).default({})
});

export async function handleUpdateSystemFlags(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin'] });
  const data = parseInput(flagsSchema, raw);
  const { adminDb } = ensureAdmin();

  await adminDb.collection('systemConfig').doc('flags').set(
    {
      ...data,
      trainingDepartmentId: 'dept-training',
      updatedBy: caller.uid,
      updatedAt: FieldValue.serverTimestamp()
    },
    { merge: true }
  );

  await writeAuditLog(adminDb, {
    departmentId: 'ALL',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'SYSTEM_FLAGS_UPDATED',
    entity: 'systemConfig',
    entityId: 'flags',
    requestId: ctx.requestId,
    details: `readOnly=${data.readOnlyHospitalMode}, training=${data.trainingModeEnabled}`
  });

  return { saved: true, ...data };
}
