import { ensureAdmin, FieldValue } from './firebaseAdmin';
import { requireActiveUser, type RpcContext } from './auth';
import { writeAuditLog } from './audit';
import { RpcError } from './errors';
import { defaultPermissionsForRole } from './permissions';
import { assignHodSchema, createDepartmentSchema, parseInput, updateDepartmentSchema } from './schemas';

export async function handleCreateDepartment(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin'] });
  const data = parseInput(createDepartmentSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();

  const code = data.code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const deptId = `dept-${code.toLowerCase()}`;
  const deptRef = adminDb.collection('departments').doc(deptId);

  if ((await deptRef.get()).exists) {
    throw new RpcError('already-exists', `Department with code "${code}" already exists.`);
  }

  const bedCount = data.bedCount ?? data.totalBeds ?? 0;
  const defaultModules =
    data.enabledModules && data.enabledModules.length > 0
      ? data.enabledModules
      : data.type === 'clinical'
      ? ['opd', 'ipd', 'adt', 'lab', 'radiology', 'pharmacy', 'reports']
      : data.type === 'diagnostic'
      ? ['lab', 'radiology', 'reports']
      : data.type === 'business'
      ? ['billing', 'reports', 'marketing']
      : data.type === 'support'
      ? ['inventory', 'pharmacy', 'mrd', 'reports']
      : ['hr', 'it', 'audit', 'reports'];

  await deptRef.set({
    id: deptId,
    name: data.name,
    code,
    type: data.type,
    building: data.building,
    floor: data.floor,
    hodUid: data.hodUid || null,
    hodName: data.hodName,
    hodEmail: data.hodEmail,
    hodMobile: data.hodMobile,
    enabledModules: defaultModules,
    costCentre: data.costCentre || `CC-${code}-001`,
    bedCount,
    totalBeds: bedCount,
    active: true,
    settings: { longStayThresholdHours: 6, erPrefix: code },
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });

  if (data.hodUid) {
    const userRef = adminDb.collection('users').doc(data.hodUid);
    const userSnap = await userRef.get();
    if (userSnap.exists) {
      const ud = userSnap.data()!;
      const perms = defaultPermissionsForRole('hod', 'HOD');
      await adminAuth.setCustomUserClaims(data.hodUid, { role: 'hod', departmentId: deptId, permissions: perms });
      await userRef.update({
        role: 'hod',
        departmentId: deptId,
        designation: 'HOD',
        roleTitle: 'HOD',
        permissions: perms,
        updatedAt: FieldValue.serverTimestamp()
      });
      await deptRef.update({
        hodUid: data.hodUid,
        hodName: ud.name,
        hodEmail: ud.email,
        hodMobile: ud.mobile || '',
        updatedAt: FieldValue.serverTimestamp()
      });
    }
  }

  await writeAuditLog(adminDb, {
    departmentId: deptId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'DEPARTMENT_CREATED',
    entity: 'departments',
    entityId: deptId,
    requestId: ctx.requestId,
    after: { name: data.name, code, type: data.type, building: data.building, floor: data.floor, bedCount, enabledModules: defaultModules },
    details: `Created department ${data.name} (${code})`
  });

  return { departmentId: deptId, code, name: data.name, enabledModules: defaultModules };
}

export async function handleUpdateDepartment(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin'] });
  const data = parseInput(updateDepartmentSchema, raw);
  const { adminDb } = ensureAdmin();

  const deptRef = adminDb.collection('departments').doc(data.departmentId);
  const snap = await deptRef.get();
  if (!snap.exists) throw new RpcError('not-found', 'Department not found.');
  const before = snap.data()!;

  const updates: Record<string, any> = { updatedAt: FieldValue.serverTimestamp() };
  if (data.name !== undefined) updates.name = data.name;
  if (data.type !== undefined) updates.type = data.type;
  if (data.building !== undefined) updates.building = data.building;
  if (data.floor !== undefined) updates.floor = data.floor;
  if (data.costCentre !== undefined) updates.costCentre = data.costCentre;
  if (data.bedCount !== undefined) {
    updates.bedCount = data.bedCount;
    updates.totalBeds = data.bedCount;
  }
  if (data.enabledModules !== undefined) updates.enabledModules = data.enabledModules;
  if (data.active !== undefined) updates.active = data.active;

  await deptRef.update(updates);

  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: data.active === false ? 'DEPARTMENT_DISABLED' : 'DEPARTMENT_UPDATED',
    entity: 'departments',
    entityId: data.departmentId,
    requestId: ctx.requestId,
    before: { name: before.name, active: before.active, enabledModules: before.enabledModules },
    after: updates,
    details: `Updated department ${before.name} (${data.departmentId})`
  });

  return { departmentId: data.departmentId, updated: true };
}

export async function handleAssignHod(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin'] });
  const data = parseInput(assignHodSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();

  const deptRef = adminDb.collection('departments').doc(data.departmentId);
  const deptSnap = await deptRef.get();
  if (!deptSnap.exists) throw new RpcError('not-found', 'Department not found.');

  const userRef = adminDb.collection('users').doc(data.hodUid);
  const userSnap = await userRef.get();
  if (!userSnap.exists) throw new RpcError('not-found', 'Selected HOD user account does not exist.');
  const userData = userSnap.data()!;

  const perms = defaultPermissionsForRole('hod', 'HOD');
  await adminAuth.setCustomUserClaims(data.hodUid, {
    role: 'hod',
    departmentId: data.departmentId,
    permissions: perms
  });
  await userRef.update({
    role: 'hod',
    departmentId: data.departmentId,
    designation: 'HOD',
    roleTitle: 'HOD',
    permissions: perms,
    updatedAt: FieldValue.serverTimestamp()
  });
  await deptRef.update({
    hodUid: data.hodUid,
    hodName: userData.name,
    hodEmail: userData.email,
    hodMobile: userData.mobile || '',
    updatedAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'HOD_ASSIGNED',
    entity: 'departments',
    entityId: data.departmentId,
    requestId: ctx.requestId,
    after: { hodUid: data.hodUid, hodName: userData.name },
    details: `Assigned ${userData.name} as HOD of ${deptSnap.data()!.name}`
  });

  return { departmentId: data.departmentId, hodUid: data.hodUid };
}
