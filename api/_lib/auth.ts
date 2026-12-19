import { ensureAdmin } from './firebaseAdmin';
import { RpcError } from './errors';
import {
  callerHasPermission,
  defaultPermissionsForRole,
  VALID_ROLES,
  type PermissionKey,
  type UserRole
} from './permissions';

export interface AuthCaller {
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  departmentId: string;
  permissions: string[];
  designation?: string;
  employeeId?: string;
}

export interface RpcContext {
  requestId: string;
  authHeader?: string;
  clientIp?: string;
  userAgent?: string;
}

export async function requireActiveUser(
  ctx: RpcContext,
  opts?: {
    allowedRoles?: UserRole[];
    requiredPermission?: PermissionKey;
  }
): Promise<AuthCaller> {
  const { adminAuth, adminDb } = ensureAdmin();
  const match = String(ctx.authHeader || '').match(/^Bearer\s+(.+)$/i);
  if (!match) {
    throw new RpcError('unauthenticated', 'Authentication token required.', 401);
  }

  let decoded: Awaited<ReturnType<typeof adminAuth.verifyIdToken>>;
  try {
    decoded = await adminAuth.verifyIdToken(match[1], true);
  } catch {
    throw new RpcError('unauthenticated', 'Invalid, expired, or revoked session. Please sign in again.', 401);
  }

  const uid = decoded.uid;
  const userSnap = await adminDb.collection('users').doc(uid).get();
  if (!userSnap.exists) {
    throw new RpcError('permission-denied', 'User profile not found in system.', 403);
  }

  const userData = userSnap.data()!;
  if (userData.active !== true) {
    throw new RpcError('permission-denied', 'User account is disabled. Contact your HOD or Super Admin.', 403);
  }

  const claimRole = ((decoded as any).role || userData.role) as UserRole;
  if (!VALID_ROLES.includes(claimRole)) {
    throw new RpcError('permission-denied', 'Invalid or missing role claim.', 403);
  }

  const claimDeptId = String((decoded as any).departmentId || userData.departmentId || '');
  const claimPerms: string[] = Array.isArray((decoded as any).permissions)
    ? (decoded as any).permissions
    : Array.isArray(userData.permissions)
    ? userData.permissions
    : defaultPermissionsForRole(claimRole, userData.designation);

  const caller: AuthCaller = {
    uid,
    email: userData.email || decoded.email || '',
    name: userData.name || 'Hospital Staff',
    role: claimRole,
    departmentId: claimDeptId,
    permissions: claimPerms,
    designation: userData.designation,
    employeeId: userData.employeeId
  };

  if (opts?.allowedRoles && !opts.allowedRoles.includes(caller.role)) {
    throw new RpcError(
      'permission-denied',
      `Role "${caller.role}" is not authorized for this action.`,
      403
    );
  }

  if (opts?.requiredPermission && !callerHasPermission(caller, opts.requiredPermission)) {
    throw new RpcError(
      'permission-denied',
      `Missing permission "${opts.requiredPermission}".`,
      403
    );
  }

  return caller;
}
