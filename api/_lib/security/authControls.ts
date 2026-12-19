import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { RpcError } from '../errors';
import { parseInput } from '../schemas';

/**
 * MFA enforcement matrix: required for superAdmin, hod and consultant; optional for pg/staff.
 */
export function isMfaRequiredForRole(role: string): boolean {
  return role === 'superAdmin' || role === 'hod' || role === 'consultant';
}

export function validatePasswordPolicy(password: string): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (password.length < 12) errors.push('Minimum 12 characters required.');
  if (!/[A-Z]/.test(password)) errors.push('Must contain an uppercase letter.');
  if (!/[a-z]/.test(password)) errors.push('Must contain a lowercase letter.');
  if (!/[0-9]/.test(password)) errors.push('Must contain a digit.');
  if (!/[^A-Za-z0-9]/.test(password)) errors.push('Must contain a special character.');
  return { valid: errors.length === 0, errors };
}

export function evaluateLoginLockout(failedAttempts: number, lastFailedAtMs: number, nowMs = Date.now()): { locked: boolean; retryAfterSec: number } {
  const MAX_ATTEMPTS = 5;
  const LOCK_WINDOW_MS = 15 * 60 * 1000;
  if (failedAttempts < MAX_ATTEMPTS) return { locked: false, retryAfterSec: 0 };
  const elapsed = nowMs - lastFailedAtMs;
  if (elapsed >= LOCK_WINDOW_MS) return { locked: false, retryAfterSec: 0 };
  return { locked: true, retryAfterSec: Math.ceil((LOCK_WINDOW_MS - elapsed) / 1000) };
}

/**
 * Verifies Firebase App Check token when ENFORCE_APP_CHECK=true (staging/prod).
 */
export async function verifyAppCheckIfEnforced(appCheckHeader?: string): Promise<void> {
  if (process.env.ENFORCE_APP_CHECK !== 'true') return;
  if (!appCheckHeader) {
    throw new RpcError('unauthenticated', 'Missing X-Firebase-AppCheck token.', 401);
  }
  ensureAdmin();
  const { getApps } = await import('firebase-admin/app');
  const { getAppCheck } = await import('firebase-admin/app-check');
  try {
    await getAppCheck(getApps()[0]).verifyToken(appCheckHeader);
  } catch {
    throw new RpcError('unauthenticated', 'Invalid or expired App Check token.', 401);
  }
}

const breakGlassSchema = z.object({
  patientUhid: z.string().trim().min(1),
  targetDepartmentId: z.string().trim().min(1),
  reason: z.string().trim().min(10, 'Provide a clear clinical reason (min 10 characters).').max(400)
});

export async function handleBreakGlassAccess(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin', 'hod', 'consultant', 'pg'] });
  const data = parseInput(breakGlassSchema, raw);
  const { adminDb } = ensureAdmin();

  const expiresAt = new Date(Date.now() + 2 * 3600 * 1000).toISOString();
  const ref = adminDb.collection('breakGlassReviews').doc();
  await ref.set({
    id: ref.id,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    actorDepartmentId: caller.departmentId,
    targetDepartmentId: data.targetDepartmentId,
    patientUhid: data.patientUhid,
    reason: data.reason,
    reviewStatus: 'pending_review',
    expiresAt,
    createdAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: data.targetDepartmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'BREAK_GLASS_ACCESS_GRANTED',
    entity: 'breakGlassReviews',
    entityId: ref.id,
    uhid: data.patientUhid,
    requestId: ctx.requestId,
    details: `Break-glass override (${caller.departmentId} -> ${data.targetDepartmentId}): ${data.reason}`
  });

  await adminDb.collection('notifications').add({
    departmentId: data.targetDepartmentId,
    type: 'BREAK_GLASS_ALERT',
    severity: 'CRITICAL',
    message: `Break-glass access by ${caller.name} (${caller.role}) on ${data.patientUhid}`,
    read: false,
    createdAt: FieldValue.serverTimestamp()
  });

  return { reviewId: ref.id, expiresAt, reviewStatus: 'pending_review' };
}

const forceLogoutSchema = z.object({
  uid: z.string().trim().min(1)
});

export async function handleForceLogoutUser(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin'] });
  const data = parseInput(forceLogoutSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();

  await adminAuth.revokeRefreshTokens(data.uid);
  await writeAuditLog(adminDb, {
    departmentId: 'ALL',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'FORCE_LOGOUT_USER',
    entity: 'users',
    entityId: data.uid,
    requestId: ctx.requestId,
    details: `Revoked refresh tokens for ${data.uid}`
  });

  return { uid: data.uid, revoked: true };
}

export async function handleForceLogoutAllUsers(_raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ['superAdmin'] });
  const { adminDb } = ensureAdmin();
  const minTokenValidAfter = new Date().toISOString();

  await adminDb.collection('systemConfig').doc('security').set(
    {
      minTokenValidAfter,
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
    action: 'FORCE_LOGOUT_ALL_USERS',
    entity: 'systemConfig',
    entityId: 'security',
    requestId: ctx.requestId,
    details: `Global session invalidation set at ${minTokenValidAfter}`
  });

  return { minTokenValidAfter };
}
