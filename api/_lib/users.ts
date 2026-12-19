import { ensureAdmin, FieldValue } from './firebaseAdmin';
import { requireActiveUser, type RpcContext } from './auth';
import { writeAuditLog } from './audit';
import { RpcError } from './errors';
import { enforceRateLimit } from './rateLimit';
import {
  ALL_PERMISSIONS,
  canCreateInChain,
  defaultPermissionsForRole,
  sanitizePermissions,
  type UserRole
} from './permissions';
import {
  bootstrapFirstAdminSchema,
  bulkImportUsersSchema,
  changeDepartmentSchema,
  createUserSchema,
  parseInput,
  recordSessionSchema,
  resetUserPasswordSchema,
  revokeSessionSchema,
  setUserActiveSchema,
  updateUserPermissionsSchema,
  updateUserProfileSchema,
  updateUserRoleSchema
} from './schemas';

export async function handleBootstrapFirstAdmin(raw: unknown, ctx: RpcContext) {
  await enforceRateLimit(ctx.clientIp || 'anon', 'bootstrapFirstAdmin', 10, 60);
  const data = parseInput(bootstrapFirstAdminSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();

  const existingAdmin = await adminDb.collection('users').where('role', '==', 'superAdmin').limit(1).get();
  if (!existingAdmin.empty) {
    throw new RpcError(
      'already-exists',
      'A Super Admin account already exists. Please use /admin/login and remove the temporary signup page.'
    );
  }

  let userRecord;
  try {
    userRecord = await adminAuth.createUser({
      email: data.email,
      password: data.password,
      displayName: data.name,
      emailVerified: true,
      disabled: false
    });
  } catch (err: any) {
    if (err?.code === 'auth/email-already-exists') {
      throw new RpcError('already-exists', 'An account with this email already exists in Firebase Auth.');
    }
    throw new RpcError('internal', err?.message || 'Failed to create Super Admin account.');
  }

  await adminAuth.setCustomUserClaims(userRecord.uid, {
    role: 'superAdmin',
    departmentId: 'ALL',
    permissions: ALL_PERMISSIONS
  });

  await adminDb.collection('users').doc(userRecord.uid).set({
    uid: userRecord.uid,
    name: data.name,
    email: data.email,
    mobile: data.mobile,
    role: 'superAdmin',
    designation: 'Super Admin',
    roleTitle: 'Super Administrator',
    qualification: '',
    nmcRegNo: '',
    employeeId: 'IDX-ADMIN-001',
    reportingTo: null,
    departmentId: 'ALL',
    shift: 'Admin',
    permissions: ALL_PERMISSIONS,
    active: true,
    mustChangePassword: false,
    fcmTokens: [],
    language: 'en',
    theme: 'dark',
    createdBy: userRecord.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });

  // Ensure default Emergency Department (dept-er) & 28 ER beds exist if database is fresh
  const erRef = adminDb.collection('departments').doc('dept-er');
  const erSnap = await erRef.get();
  if (!erSnap.exists) {
    await erRef.set({
      id: 'dept-er',
      name: 'Emergency & Trauma Medicine',
      code: 'ER',
      type: 'clinical',
      building: 'Emergency & Trauma Block',
      floor: 'Ground Floor',
      hodUid: null,
      hodName: 'Dr. Deepak Sharma',
      enabledModules: ['er', 'adt', 'lab', 'radiology', 'pharmacy', 'bloodbank', 'reports', 'alerts', 'audit'],
      costCentre: 'CC-ER-001',
      bedCount: 28,
      totalBeds: 28,
      active: true,
      settings: { longStayThresholdHours: 6, erPrefix: 'ER' },
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
  }

  const existingBeds = await adminDb.collection('beds').where('departmentId', '==', 'dept-er').limit(1).get();
  if (existingBeds.empty) {
    const batch = adminDb.batch();
    const areas = [
      { area: 'Resus', bedClass: 'ICU', count: 4 },
      { area: 'Red Zone', bedClass: 'HDU', count: 6 },
      { area: 'Yellow Zone', bedClass: 'semi-private', count: 10 },
      { area: 'Observation', bedClass: 'general', count: 8 }
    ];
    for (const group of areas) {
      for (let i = 1; i <= group.count; i++) {
        const bedId = `bed-er-${group.area.toLowerCase().replace(/\s+/g, '-')}-${i}`;
        batch.set(adminDb.collection('beds').doc(bedId), {
          id: bedId,
          departmentId: 'dept-er',
          buildingId: 'bldg-trauma',
          floorId: 'flr-trauma-g',
          wardId: 'ward-er-main',
          roomId: `room-er-${group.area.toLowerCase().replace(/\s+/g, '-')}`,
          area: group.area,
          label: `${group.area} ${i}`,
          bedClass: group.bedClass,
          tariffClass: group.bedClass === 'ICU' ? 'T-ICU' : group.bedClass === 'HDU' ? 'T-HDU' : 'T-GEN',
          isolationFlag: false,
          status: 'available',
          patientId: null,
          encounterId: null,
          uhid: null,
          patientName: null,
          triage: null,
          updatedAt: FieldValue.serverTimestamp()
        });
      }
    }
    await batch.commit();
  }

  await writeAuditLog(adminDb, {
    departmentId: 'ALL',
    actorUid: userRecord.uid,
    actorName: data.name,
    actorRole: 'superAdmin',
    action: 'BOOTSTRAP_FIRST_ADMIN',
    entity: 'users',
    entityId: userRecord.uid,
    requestId: ctx.requestId,
    details: `Created first Super Admin (${data.email}).`
  });

  return { uid: userRecord.uid, email: data.email, role: 'superAdmin' };
}

export async function handleCreateUser(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant'] });
  await enforceRateLimit(caller.uid, 'createUser', 40, 60);
  const data = parseInput(createUserSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();

  const targetRole = data.role as UserRole;
  const targetDeptId =
    targetRole === 'superAdmin'
      ? 'ALL'
      : caller.role === 'superAdmin'
      ? data.departmentId
      : caller.departmentId;

  if (targetRole !== 'superAdmin' && !targetDeptId) {
    throw new RpcError('invalid-argument', 'departmentId is required for non-SuperAdmin accounts.');
  }

  if (!canCreateInChain(caller.role, caller.departmentId, targetRole, targetDeptId)) {
    throw new RpcError(
      'permission-denied',
      `Chain of control violation: "${caller.role}" (${caller.departmentId}) cannot create "${targetRole}" in "${targetDeptId}".`
    );
  }

  if (targetRole !== 'superAdmin') {
    const deptSnap = await adminDb.collection('departments').doc(targetDeptId).get();
    if (!deptSnap.exists) {
      throw new RpcError('not-found', `Department "${targetDeptId}" does not exist.`);
    }
  }

  const designation =
    data.designation ||
    (targetRole === 'superAdmin'
      ? 'Super Admin'
      : targetRole === 'hod'
      ? 'HOD'
      : targetRole === 'consultant'
      ? 'Consultant'
      : targetRole === 'pg'
      ? 'PG'
      : 'Nurse');

  const permissions =
    data.permissions && data.permissions.length > 0
      ? sanitizePermissions(data.permissions)
      : defaultPermissionsForRole(targetRole, designation);

  const userRecord = await adminAuth.createUser({
    email: data.email,
    password: data.password,
    displayName: data.name,
    disabled: false
  });

  await adminAuth.setCustomUserClaims(userRecord.uid, {
    role: targetRole,
    departmentId: targetDeptId,
    permissions
  });

  const userDoc = {
    uid: userRecord.uid,
    name: data.name,
    email: data.email,
    mobile: data.mobile,
    role: targetRole,
    designation,
    roleTitle: designation,
    qualification: data.qualification,
    nmcRegNo: data.nmcRegNo,
    employeeId: data.employeeId || `IDX-${targetDeptId.replace(/^dept-/, '').toUpperCase().slice(0, 4)}-${String(Date.now()).slice(-4)}`,
    reportingTo: data.reportingTo ?? caller.uid,
    departmentId: targetDeptId,
    shift: data.shift,
    permissions,
    active: true,
    mustChangePassword: data.mustChangePassword,
    fcmTokens: [],
    language: 'en',
    theme: 'dark',
    lastLoginAt: null,
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  };

  await adminDb.collection('users').doc(userRecord.uid).set(userDoc);

  if (targetRole === 'hod' && targetDeptId !== 'ALL') {
    await adminDb.collection('departments').doc(targetDeptId).set(
      {
        hodUid: userRecord.uid,
        hodName: data.name,
        hodEmail: data.email,
        hodMobile: data.mobile,
        updatedAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    );
  }

  await writeAuditLog(adminDb, {
    departmentId: targetDeptId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'USER_CREATED',
    entity: 'users',
    entityId: userRecord.uid,
    requestId: ctx.requestId,
    after: {
      name: data.name,
      email: data.email,
      role: targetRole,
      departmentId: targetDeptId,
      designation,
      employeeId: userDoc.employeeId,
      shift: data.shift
    },
    details: `${caller.name} (${caller.role}) created ${targetRole} login for ${data.name} (${data.email})`
  });

  return {
    uid: userRecord.uid,
    email: data.email,
    role: targetRole,
    departmentId: targetDeptId,
    permissions,
    message: `User ${data.name} (${designation}) created successfully.`
  };
}

export async function handleBulkImportUsers(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod'] });
  await enforceRateLimit(caller.uid, 'bulkImportUsers', 10, 60);
  const data = parseInput(bulkImportUsersSchema, raw);

  const results: Array<{ email: string; ok: boolean; uid?: string; error?: string }> = [];
  for (const row of data.rows) {
    try {
      const created = await handleCreateUser({ ...row, mustChangePassword: true }, ctx);
      results.push({ email: row.email, ok: true, uid: created.uid });
    } catch (err: any) {
      results.push({ email: row.email, ok: false, error: err?.message || 'Failed' });
    }
  }

  const succeeded = results.filter((r) => r.ok).length;
  return { total: data.rows.length, succeeded, failed: data.rows.length - succeeded, results };
}

export async function handleSetUserActive(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant'] });
  await enforceRateLimit(caller.uid, 'setUserActive', 30, 60);
  const data = parseInput(setUserActiveSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();

  if (data.uid === caller.uid && !data.active) {
    throw new RpcError('failed-precondition', 'You cannot deactivate your own account.');
  }

  const targetRef = adminDb.collection('users').doc(data.uid);
  const targetSnap = await targetRef.get();
  if (!targetSnap.exists) throw new RpcError('not-found', 'Target user not found.');
  const target = targetSnap.data()!;

  if (!canCreateInChain(caller.role, caller.departmentId, target.role as UserRole, target.departmentId)) {
    throw new RpcError('permission-denied', 'You cannot modify this user under the hospital chain of control.');
  }

  await adminAuth.updateUser(data.uid, { disabled: !data.active });
  if (!data.active) {
    // Immediate revocation forces logout across all devices on next token check
    await adminAuth.revokeRefreshTokens(data.uid);
    const activeSessions = await targetRef.collection('sessions').where('active', '==', true).limit(20).get();
    if (!activeSessions.empty) {
      const batch = adminDb.batch();
      activeSessions.forEach((docSnap) => {
        batch.update(docSnap.ref, { active: false, revokedAt: FieldValue.serverTimestamp(), revokedBy: caller.uid });
      });
      await batch.commit();
    }
  }

  await targetRef.update({
    active: data.active,
    ...(data.active ? {} : { disabledAt: FieldValue.serverTimestamp() }),
    updatedAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: target.departmentId || caller.departmentId || 'ALL',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: data.active ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
    entity: 'users',
    entityId: data.uid,
    requestId: ctx.requestId,
    before: { active: target.active },
    after: { active: data.active },
    details: `${data.active ? 'Activated' : 'Deactivated & revoked tokens for'} ${target.name} (${target.email})`
  });

  return { uid: data.uid, active: data.active };
}

export async function handleResetUserPassword(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant'] });
  await enforceRateLimit(caller.uid, 'resetUserPassword', 20, 60);
  const data = parseInput(resetUserPasswordSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();

  const targetRef = adminDb.collection('users').doc(data.uid);
  const targetSnap = await targetRef.get();
  if (!targetSnap.exists) throw new RpcError('not-found', 'Target user not found.');
  const target = targetSnap.data()!;

  if (caller.role !== 'superAdmin') {
    if (!canCreateInChain(caller.role, caller.departmentId, target.role as UserRole, target.departmentId)) {
      throw new RpcError('permission-denied', 'Cannot reset password for users outside your chain of control.');
    }
  }

  let resetLink: string | undefined;
  let tempPasswordSet = false;

  if (data.temporaryPassword) {
    await adminAuth.updateUser(data.uid, { password: data.temporaryPassword });
    await adminAuth.revokeRefreshTokens(data.uid);
    tempPasswordSet = true;
  } else {
    resetLink = await adminAuth.generatePasswordResetLink(target.email);
  }

  await targetRef.update({
    mustChangePassword: data.forceChangeOnLogin,
    updatedAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: target.departmentId || 'ALL',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'USER_PASSWORD_RESET',
    entity: 'users',
    entityId: data.uid,
    requestId: ctx.requestId,
    details: tempPasswordSet
      ? `Set temporary password (mustChangePassword=${data.forceChangeOnLogin}) for ${target.name}.`
      : `Generated password reset link for ${target.email}.`
  });

  return {
    uid: data.uid,
    resetLink,
    tempPasswordSet,
    message: tempPasswordSet
      ? `Temporary password saved for ${target.name}.`
      : `Password reset link generated for ${target.email}.`
  };
}

export async function handleUpdateUserRole(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin'] });
  const data = parseInput(updateUserRoleSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();

  const targetRef = adminDb.collection('users').doc(data.uid);
  const targetSnap = await targetRef.get();
  if (!targetSnap.exists) throw new RpcError('not-found', 'User not found.');
  const before = targetSnap.data()!;

  const targetRole = data.role as UserRole;
  const finalDept = targetRole === 'superAdmin' ? 'ALL' : data.departmentId;
  const designation = data.designation || before.designation || targetRole;
  const permissions =
    data.permissions && data.permissions.length > 0
      ? sanitizePermissions(data.permissions)
      : defaultPermissionsForRole(targetRole, designation);

  await adminAuth.setCustomUserClaims(data.uid, { role: targetRole, departmentId: finalDept, permissions });
  await targetRef.update({
    role: targetRole,
    departmentId: finalDept,
    designation,
    roleTitle: designation,
    permissions,
    updatedAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: finalDept,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'USER_ROLE_UPDATED',
    entity: 'users',
    entityId: data.uid,
    requestId: ctx.requestId,
    before: { role: before.role, departmentId: before.departmentId },
    after: { role: targetRole, departmentId: finalDept, designation },
    details: `Updated ${before.name} role to ${targetRole} (${finalDept}).`
  });

  return { uid: data.uid, role: targetRole, departmentId: finalDept, permissions };
}

export async function handleUpdateUserPermissions(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod'] });
  const data = parseInput(updateUserPermissionsSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();

  const targetRef = adminDb.collection('users').doc(data.uid);
  const targetSnap = await targetRef.get();
  if (!targetSnap.exists) throw new RpcError('not-found', 'User not found.');
  const target = targetSnap.data()!;

  if (caller.role !== 'superAdmin') {
    if (!canCreateInChain(caller.role, caller.departmentId, target.role as UserRole, target.departmentId)) {
      throw new RpcError('permission-denied', 'Cannot edit permissions outside your department/chain.');
    }
  }

  const nextPerms = sanitizePermissions(data.permissions);
  const updates: Record<string, any> = {
    permissions: nextPerms,
    updatedAt: FieldValue.serverTimestamp()
  };
  if (data.designation) {
    updates.designation = data.designation;
    updates.roleTitle = data.designation;
  }

  await adminAuth.setCustomUserClaims(data.uid, {
    role: target.role,
    departmentId: target.departmentId,
    permissions: nextPerms
  });
  await targetRef.update(updates);

  await writeAuditLog(adminDb, {
    departmentId: target.departmentId || 'ALL',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'USER_PERMISSIONS_UPDATED',
    entity: 'users',
    entityId: data.uid,
    requestId: ctx.requestId,
    before: { permissionsCount: (target.permissions || []).length },
    after: { permissionsCount: nextPerms.length, designation: data.designation || target.designation },
    details: `Updated permissions (${nextPerms.length}) for ${target.name}.`
  });

  return { uid: data.uid, permissions: nextPerms };
}

export async function handleChangeDepartment(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin'] });
  const data = parseInput(changeDepartmentSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();

  const deptSnap = await adminDb.collection('departments').doc(data.departmentId).get();
  if (!deptSnap.exists) throw new RpcError('not-found', `Department ${data.departmentId} does not exist.`);

  const targetRef = adminDb.collection('users').doc(data.uid);
  const targetSnap = await targetRef.get();
  if (!targetSnap.exists) throw new RpcError('not-found', 'User not found.');
  const before = targetSnap.data()!;

  await adminAuth.setCustomUserClaims(data.uid, {
    role: before.role,
    departmentId: data.departmentId,
    permissions: before.permissions || defaultPermissionsForRole(before.role, before.designation)
  });
  await targetRef.update({ departmentId: data.departmentId, updatedAt: FieldValue.serverTimestamp() });

  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'USER_DEPARTMENT_CHANGED',
    entity: 'users',
    entityId: data.uid,
    requestId: ctx.requestId,
    before: { departmentId: before.departmentId },
    after: { departmentId: data.departmentId },
    details: `Transferred ${before.name} to ${data.departmentId}.`
  });

  return { uid: data.uid, departmentId: data.departmentId };
}

export async function handleUpdateUserProfile(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant'] });
  const data = parseInput(updateUserProfileSchema, raw);
  const { adminDb } = ensureAdmin();

  const targetRef = adminDb.collection('users').doc(data.uid);
  const targetSnap = await targetRef.get();
  if (!targetSnap.exists) throw new RpcError('not-found', 'User not found.');
  const target = targetSnap.data()!;

  if (caller.role !== 'superAdmin' && caller.departmentId !== target.departmentId) {
    throw new RpcError('permission-denied', 'Cannot update users from another department.');
  }

  const updates: Record<string, any> = { updatedAt: FieldValue.serverTimestamp() };
  for (const k of ['designation', 'qualification', 'nmcRegNo', 'employeeId', 'reportingTo', 'mobile', 'shift'] as const) {
    if (data[k] !== undefined) updates[k] = data[k];
  }
  if (data.designation) updates.roleTitle = data.designation;

  await targetRef.update(updates);
  await writeAuditLog(adminDb, {
    departmentId: target.departmentId || 'ALL',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'USER_PROFILE_UPDATED',
    entity: 'users',
    entityId: data.uid,
    requestId: ctx.requestId,
    after: updates,
    details: `Updated HR/clinical profile for ${target.name}.`
  });

  return { uid: data.uid, updated: true };
}

export async function handleClearMustChangePassword(_raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const { adminDb } = ensureAdmin();

  await adminDb.collection('users').doc(caller.uid).update({
    mustChangePassword: false,
    updatedAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: caller.departmentId || 'ALL',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'FIRST_LOGIN_PASSWORD_CHANGED',
    entity: 'users',
    entityId: caller.uid,
    requestId: ctx.requestId,
    details: `${caller.name} completed first-login password update.`
  });
  return { cleared: true };
}

export async function handleRecordSession(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(recordSessionSchema, raw);
  const { adminDb } = ensureAdmin();

  const userRef = adminDb.collection('users').doc(caller.uid);
  const sessionRef = userRef.collection('sessions').doc(data.sessionId);

  await Promise.all([
    userRef.update({ lastLoginAt: FieldValue.serverTimestamp() }),
    sessionRef.set(
      {
        sessionId: data.sessionId,
        deviceLabel: data.deviceLabel,
        ip: ctx.clientIp || 'unknown',
        userAgent: (ctx.userAgent || '').slice(0, 180),
        active: true,
        lastSeenAt: FieldValue.serverTimestamp(),
        startedAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    )
  ]);

  return { recorded: true, sessionId: data.sessionId };
}

export async function handleRevokeSession(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(revokeSessionSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();

  const isSelf = caller.uid === data.uid;
  if (!isSelf && caller.role !== 'superAdmin' && caller.role !== 'hod') {
    throw new RpcError('permission-denied', 'Cannot revoke another user session.');
  }

  const userRef = adminDb.collection('users').doc(data.uid);
  const targetSnap = await userRef.get();
  if (!targetSnap.exists) throw new RpcError('not-found', 'User not found.');
  const target = targetSnap.data()!;

  if (caller.role === 'hod' && !isSelf && target.departmentId !== caller.departmentId) {
    throw new RpcError('permission-denied', 'Cannot revoke sessions outside your department.');
  }

  if (data.revokeAll) {
    await adminAuth.revokeRefreshTokens(data.uid);
    const snap = await userRef.collection('sessions').where('active', '==', true).limit(30).get();
    const batch = adminDb.batch();
    snap.forEach((s) => batch.update(s.ref, { active: false, revokedAt: FieldValue.serverTimestamp() }));
    await batch.commit();
  } else if (data.sessionId) {
    await userRef.collection('sessions').doc(data.sessionId).set(
      { active: false, revokedAt: FieldValue.serverTimestamp() },
      { merge: true }
    );
  }

  await writeAuditLog(adminDb, {
    departmentId: target.departmentId || 'ALL',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: data.revokeAll ? 'USER_ALL_SESSIONS_REVOKED' : 'USER_SESSION_REVOKED',
    entity: 'users',
    entityId: data.uid,
    requestId: ctx.requestId,
    details: `Revoked ${data.revokeAll ? 'all sessions' : `session ${data.sessionId}`} for ${target.name}.`
  });

  return { revoked: true };
}
