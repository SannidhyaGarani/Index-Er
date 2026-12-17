import type { IncomingMessage, ServerResponse } from 'node:http';
import { initializeApp, getApps, cert, type ServiceAccount } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectsCommand,
  ListObjectVersionsCommand
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

class RpcError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function getServiceAccountFromEnv(): ServiceAccount {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (typeof parsed.private_key === 'string') {
        parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
      }
      return parsed;
    } catch {
      throw new RpcError(
        'failed-precondition',
        'FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON in Vercel Environment Variables.',
        500
      );
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n').trim();

  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey };
  }

  throw new RpcError(
    'failed-precondition',
    'Server is missing FIREBASE_SERVICE_ACCOUNT_JSON in Vercel Environment Variables. Add your Firebase Admin Service Account JSON in Vercel Project Settings -> Environment Variables and redeploy.',
    500
  );
}

function ensureAdmin() {
  if (getApps().length === 0) {
    const serviceAccount = getServiceAccountFromEnv();
    initializeApp({ credential: cert(serviceAccount) });
  }
  return {
    adminAuth: getAuth(),
    adminDb: getFirestore()
  };
}

function getIstDateParts(date: Date = new Date()) {
  const istOffsetMs = 330 * 60 * 1000;
  const ist = new Date(date.getTime() + istOffsetMs);
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const day = String(ist.getUTCDate()).padStart(2, '0');
  const hourNum = ist.getUTCHours();
  const minsNum = ist.getUTCMinutes();
  const hourStr = String(hourNum).padStart(2, '0') + ':00';
  const hhmm = `${String(hourNum).padStart(2, '0')}:${String(minsNum).padStart(2, '0')}`;
  return {
    dateKey: `${year}${month}${day}`,
    isoDate: `${year}-${month}-${day}`,
    hourStr,
    hourNum,
    hhmm
  };
}

function toUtcRangeFromIstDates(fromDateStr: string, toDateStr: string) {
  const istOffsetMs = 330 * 60 * 1000;
  const fromUtc = new Date(`${fromDateStr}T00:00:00.000Z`).getTime() - istOffsetMs;
  const toUtc = new Date(`${toDateStr}T23:59:59.999Z`).getTime() - istOffsetMs;
  return {
    fromIso: new Date(fromUtc).toISOString(),
    toIso: new Date(toUtc).toISOString()
  };
}

async function writeAuditLog(
  adminDb: FirebaseFirestore.Firestore,
  entry: {
    departmentId: string;
    actorUid: string;
    actorName: string;
    actorRole: string;
    action: string;
    entity: string;
    entityId: string;
    patientId?: string | null;
    patientName?: string | null;
    patientER?: string | null;
    before?: unknown;
    after?: unknown;
    details?: string;
  }
) {
  await adminDb.collection('auditLogs').add({
    ...entry,
    patientId: entry.patientId || null,
    patientName: entry.patientName || null,
    patientER: entry.patientER || null,
    before: entry.before ?? null,
    after: entry.after ?? null,
    createdAt: FieldValue.serverTimestamp()
  });
}

type UserRole = 'superAdmin' | 'hod' | 'staff';

interface AuthCaller {
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  departmentId: string;
  designation?: string;
}

async function requireActiveUser(
  req: IncomingMessage,
  allowedRoles?: UserRole[]
): Promise<AuthCaller> {
  const { adminAuth, adminDb } = ensureAdmin();
  const authHeader = String(req.headers.authorization || '');
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    throw new RpcError('unauthenticated', 'Authentication token required.', 401);
  }

  let decoded: Awaited<ReturnType<typeof adminAuth.verifyIdToken>>;
  try {
    decoded = await adminAuth.verifyIdToken(match[1], true);
  } catch {
    throw new RpcError('unauthenticated', 'Invalid or expired session token. Please sign in again.', 401);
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
  const claimDeptId = String((decoded as any).departmentId || userData.departmentId || '');

  if (!['superAdmin', 'hod', 'staff'].includes(claimRole)) {
    throw new RpcError('permission-denied', 'Invalid or missing role claim.', 403);
  }

  if (allowedRoles && !allowedRoles.includes(claimRole)) {
    throw new RpcError('permission-denied', `Role "${claimRole}" is not authorized for this action.`, 403);
  }

  return {
    uid,
    email: userData.email || decoded.email || '',
    name: userData.name || 'Hospital Staff',
    role: claimRole,
    departmentId: claimDeptId,
    designation: userData.designation
  };
}

function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validatePasswordStrength(password: string): string | null {
  if (typeof password !== 'string' || password.length < 6) {
    return 'Password must be at least 6 characters long.';
  }
  return null;
}

const VALID_ROLES: UserRole[] = ['superAdmin', 'hod', 'staff'];
const VALID_SHIFTS = ['Morning', 'Evening', 'Night', 'All'];

// ----- AWS S3 helpers -----
const ALLOWED_CATEGORIES = [
  'Lab Report',
  'X-Ray',
  'CT/MRI',
  'USG',
  'ECG',
  'Prescription',
  'Medication Chart',
  'Diagnosis/Clinical Photo',
  'Referral Letter',
  'Consent Form',
  'MLC/Police Document',
  'Discharge Summary',
  'ID/Insurance',
  'Other'
];

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heic',
  pdf: 'application/pdf'
};

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_ACTIVE_ATTACHMENTS = 30;
const EDIT_REPLACE_WINDOW_MS = 60 * 60 * 1000;
const DELETE_WINDOW_MS = 30 * 60 * 1000;

function createS3Client() {
  const bucket = String(process.env.S3_BUCKET || '').trim();
  const region = String(process.env.S3_REGION || 'ap-south-1').trim();
  const accessKeyId = String(process.env.AWS_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = String(process.env.AWS_SECRET_ACCESS_KEY || '').trim();

  if (!bucket || !accessKeyId || !secretAccessKey) {
    throw new RpcError(
      'failed-precondition',
      'AWS S3 environment variables (S3_BUCKET, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY) are not configured in Vercel.',
      412
    );
  }

  return {
    bucket,
    region,
    client: new S3Client({
      region,
      followRegionRedirects: true,
      credentials: { accessKeyId, secretAccessKey }
    })
  };
}

async function createPresignedUploadUrl(params: {
  key: string;
  contentType: string;
  contentLength: number;
  expiresInSeconds?: number;
}) {
  const { client, bucket } = createS3Client();
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: params.key,
    ContentType: params.contentType
  });
  return getSignedUrl(client, command, { expiresIn: params.expiresInSeconds ?? 300 });
}

async function createPresignedViewUrl(params: {
  key: string;
  expiresInSeconds?: number;
  downloadFileName?: string;
}) {
  const { client, bucket } = createS3Client();
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: params.key,
    ResponseContentDisposition: params.downloadFileName
      ? `attachment; filename="${params.downloadFileName.replace(/"/g, '')}"`
      : undefined
  });
  return getSignedUrl(client, command, { expiresIn: params.expiresInSeconds ?? 600 });
}

async function verifyS3ObjectExists(key: string) {
  const { client, bucket } = createS3Client();
  try {
    const res = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return { exists: true, contentLength: Number(res.ContentLength || 0) };
  } catch {
    return { exists: false, contentLength: 0 };
  }
}

async function deleteAllVersionsForKeys(keys: string[]) {
  const validKeys = Array.from(new Set(keys.filter(Boolean)));
  if (validKeys.length === 0) return 0;

  const { client, bucket } = createS3Client();
  const toDelete: Array<{ Key: string; VersionId?: string }> = [];

  for (const key of validKeys) {
    try {
      const listed = await client.send(new ListObjectVersionsCommand({ Bucket: bucket, Prefix: key }));
      for (const ver of listed.Versions || []) {
        if (ver.Key === key) toDelete.push({ Key: key, VersionId: ver.VersionId });
      }
      for (const dm of listed.DeleteMarkers || []) {
        if (dm.Key === key) toDelete.push({ Key: key, VersionId: dm.VersionId });
      }
    } catch {
      toDelete.push({ Key: key });
    }
  }

  if (toDelete.length === 0) {
    for (const key of validKeys) toDelete.push({ Key: key });
  }

  let deletedCount = 0;
  for (let i = 0; i < toDelete.length; i += 1000) {
    const chunk = toDelete.slice(i, i + 1000);
    await client.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: chunk, Quiet: true } }));
    deletedCount += chunk.length;
  }
  return deletedCount;
}

function sanitizeFileName(rawName: string): string {
  const base = String(rawName || 'file')
    .trim()
    .replace(/[/\\?%*:|"<>]/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 120) || 'report';
}

function resolveCanonicalMime(fileName: string, claimedMime: string): string {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  const canonical = EXT_TO_MIME[ext];
  if (!canonical) {
    throw new RpcError('invalid-argument', 'Unsupported file extension. Allowed: jpg, jpeg, png, webp, heic, pdf.', 400);
  }
  const normalizedClaim = String(claimedMime || '').toLowerCase().trim();
  if (normalizedClaim) {
    const isCompatible =
      normalizedClaim === canonical ||
      (canonical === 'image/jpeg' && normalizedClaim === 'image/jpg') ||
      (canonical === 'image/heic' && normalizedClaim === 'image/heif') ||
      (canonical !== 'application/pdf' && normalizedClaim.startsWith('image/'));
    if (!isCompatible) {
      throw new RpcError('invalid-argument', 'File extension does not match its content type.', 400);
    }
  }
  return canonical;
}

async function loadAndAuthorizePatient(
  adminDb: FirebaseFirestore.Firestore,
  patientId: string,
  caller: AuthCaller
) {
  if (!patientId) throw new RpcError('invalid-argument', 'patientId is required.', 400);
  const patientRef = adminDb.collection('patients').doc(patientId);
  const snap = await patientRef.get();
  if (!snap.exists) throw new RpcError('not-found', 'Patient record not found.', 404);
  const p = snap.data()!;
  if (p.isDeleted) throw new RpcError('not-found', 'Patient record has been deleted.', 404);
  if (caller.role !== 'superAdmin' && caller.departmentId !== p.departmentId) {
    throw new RpcError('permission-denied', 'Cross-department patient access denied.', 403);
  }
  return { patientRef, patientData: p };
}

function assertCanModifyAttachment(caller: AuthCaller, patientData: any, attData: any, mode: 'edit' | 'replace' | 'delete') {
  if (caller.role === 'superAdmin') return;
  if (caller.role === 'hod') {
    if (caller.departmentId !== patientData.departmentId) {
      throw new RpcError('permission-denied', 'HOD cannot modify another department attachment.', 403);
    }
    return;
  }
  if (patientData.isClosed) {
    throw new RpcError('failed-precondition', 'Case is closed. Staff cannot modify attachments.', 412);
  }
  if (attData.uploadedBy?.uid !== caller.uid) {
    throw new RpcError('permission-denied', 'Staff can only modify their own uploads.', 403);
  }
  const uploadedMs = attData.uploadedAt?.toDate ? attData.uploadedAt.toDate().getTime() : 0;
  const elapsed = Date.now() - uploadedMs;
  const limitMs = mode === 'delete' ? DELETE_WINDOW_MS : EDIT_REPLACE_WINDOW_MS;
  const mins = mode === 'delete' ? 30 : 60;
  if (uploadedMs === 0 || elapsed > limitMs) {
    throw new RpcError(
      'permission-denied',
      `Staff time window expired (${mins} minutes after upload). Ask HOD to perform this change.`,
      403
    );
  }
}

async function appendPatientTimelineAndActivity(
  adminDb: FirebaseFirestore.Firestore,
  params: {
    patientId: string;
    departmentId: string;
    patientName: string;
    erNumber: string;
    caller: AuthCaller;
    noteText: string;
    activityText: string;
  }
) {
  await adminDb.collection('patients').doc(params.patientId).collection('notes').add({
    text: params.noteText,
    author: `${params.caller.name} (${params.caller.designation || params.caller.role})`,
    createdBy: params.caller.uid,
    createdAt: FieldValue.serverTimestamp()
  });
  await adminDb.collection('activity').add({
    departmentId: params.departmentId,
    text: params.activityText,
    authorName: params.caller.name,
    patientId: params.patientId,
    patientName: params.patientName,
    patientER: params.erNumber,
    type: 'attachment',
    actorUid: params.caller.uid,
    createdAt: FieldValue.serverTimestamp()
  });
  await adminDb.collection('patients').doc(params.patientId).update({
    updatedAt: FieldValue.serverTimestamp()
  });
}

// ----- RPC dispatcher -----
async function handleRpc(fn: string, data: any, req: IncomingMessage) {
  const { adminAuth, adminDb } = ensureAdmin();

  switch (fn) {
    case 'bootstrapFirstAdmin': {
      const name = String(data?.name || '').trim();
      const email = String(data?.email || '').trim().toLowerCase();
      const password = String(data?.password || '');
      const mobile = String(data?.mobile || '').trim();

      if (name.length < 2) throw new RpcError('invalid-argument', 'Full name must be at least 2 characters.');
      if (!validateEmail(email)) throw new RpcError('invalid-argument', 'Please enter a valid email address.');
      const pwdErr = validatePasswordStrength(password);
      if (pwdErr) throw new RpcError('invalid-argument', pwdErr);

      const existingAdmin = await adminDb.collection('users').where('role', '==', 'superAdmin').limit(1).get();
      if (!existingAdmin.empty) {
        throw new RpcError(
          'already-exists',
          'A Super Admin account already exists. Please use /admin/login and delete the temporary signup page.',
          409
        );
      }

      let userRecord;
      try {
        userRecord = await adminAuth.createUser({
          email,
          password,
          displayName: name,
          emailVerified: true,
          disabled: false
        });
      } catch (err: any) {
        if (err?.code === 'auth/email-already-exists') {
          throw new RpcError('already-exists', 'An account with this email already exists in Firebase Auth.', 409);
        }
        throw new RpcError('internal', err?.message || 'Failed to create Super Admin account.', 500);
      }

      await adminAuth.setCustomUserClaims(userRecord.uid, { role: 'superAdmin', departmentId: 'ALL' });

      await adminDb.collection('users').doc(userRecord.uid).set({
        uid: userRecord.uid,
        name,
        email,
        mobile,
        role: 'superAdmin',
        departmentId: 'ALL',
        shift: 'Admin',
        active: true,
        mustChangePassword: false,
        fcmTokens: [],
        createdBy: userRecord.uid,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      });

      const erRef = adminDb.collection('departments').doc('dept-er');
      const erSnap = await erRef.get();
      if (!erSnap.exists) {
        await erRef.set({
          id: 'dept-er',
          name: 'Emergency Department (ER)',
          code: 'ER',
          hodUid: '',
          hodName: 'Dr. Deepak Sharma',
          active: true,
          totalBeds: 28,
          settings: { autoFlagHours: 6 },
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp()
        });
      }

      const existingBeds = await adminDb.collection('beds').where('departmentId', '==', 'dept-er').limit(1).get();
      if (existingBeds.empty) {
        const batch = adminDb.batch();
        const areas = [
          { area: 'Resus', count: 4 },
          { area: 'Red', count: 6 },
          { area: 'Yellow', count: 10 },
          { area: 'Observation', count: 8 }
        ];
        for (const group of areas) {
          for (let i = 1; i <= group.count; i++) {
            const bedId = `bed-er-${group.area.toLowerCase()}-${i}`;
            batch.set(adminDb.collection('beds').doc(bedId), {
              id: bedId,
              departmentId: 'dept-er',
              area: group.area,
              label: `${group.area} ${i}`,
              patientId: null,
              updatedAt: FieldValue.serverTimestamp()
            });
          }
        }
        await batch.commit();
      }

      await writeAuditLog(adminDb, {
        departmentId: 'ALL',
        actorUid: userRecord.uid,
        actorName: name,
        actorRole: 'superAdmin',
        action: 'BOOTSTRAP_FIRST_ADMIN',
        entity: 'users',
        entityId: userRecord.uid,
        details: `Created first Super Admin (${email}).`
      });

      return { uid: userRecord.uid, email, role: 'superAdmin' };
    }

    case 'createUser': {
      const caller = await requireActiveUser(req, ['superAdmin', 'hod']);
      const name = String(data?.name || '').trim();
      const email = String(data?.email || '').trim().toLowerCase();
      const password = String(data?.password || '');
      const mobile = String(data?.mobile || '').trim();
      const role = String(data?.role || 'staff') as UserRole;
      const designation = String(
        data?.designation || (role === 'hod' ? 'HOD' : role === 'superAdmin' ? 'Super Admin' : 'PG')
      ).trim();
      const qualification = String(data?.qualification || '').trim();
      const shift = String(data?.shift || 'Morning').trim();
      const mustChangePassword = Boolean(data?.mustChangePassword);
      let departmentId = String(data?.departmentId || '').trim();

      if (!name || name.length < 2) throw new RpcError('invalid-argument', 'Valid full name is required.');
      if (!validateEmail(email)) throw new RpcError('invalid-argument', 'Valid hospital email address is required.');
      const pwdErr = validatePasswordStrength(password);
      if (pwdErr) throw new RpcError('invalid-argument', pwdErr);
      if (!VALID_ROLES.includes(role)) throw new RpcError('invalid-argument', 'Invalid role specified.');
      if (!VALID_SHIFTS.includes(shift)) throw new RpcError('invalid-argument', 'Invalid shift specified.');

      if (caller.role === 'hod') {
        if (role !== 'staff') throw new RpcError('permission-denied', 'HOD can only create staff accounts.', 403);
        if (!caller.departmentId) throw new RpcError('failed-precondition', 'HOD has no assigned department.', 412);
        departmentId = caller.departmentId;
      } else if (role !== 'superAdmin' && !departmentId) {
        throw new RpcError('invalid-argument', 'Department ID is required for HOD and Staff accounts.');
      }

      if (departmentId && role !== 'superAdmin') {
        const deptSnap = await adminDb.collection('departments').doc(departmentId).get();
        if (!deptSnap.exists) throw new RpcError('not-found', `Department "${departmentId}" does not exist.`, 404);
      }

      const userRecord = await adminAuth.createUser({
        email,
        password,
        displayName: name,
        disabled: false
      });

      const finalDept = role === 'superAdmin' ? 'ALL' : departmentId;
      await adminAuth.setCustomUserClaims(userRecord.uid, { role, departmentId: finalDept });

      const userDoc = {
        uid: userRecord.uid,
        name,
        email,
        mobile,
        role,
        designation,
        roleTitle: designation,
        qualification,
        departmentId: finalDept,
        shift,
        active: true,
        mustChangePassword,
        fcmTokens: [],
        language: 'en',
        theme: 'dark',
        createdBy: caller.uid,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      };

      await adminDb.collection('users').doc(userRecord.uid).set(userDoc);

      if (role === 'hod' && finalDept !== 'ALL') {
        await adminDb.collection('departments').doc(finalDept).set(
          { hodUid: userRecord.uid, hodName: name, hodEmail: email, hodMobile: mobile, updatedAt: FieldValue.serverTimestamp() },
          { merge: true }
        );
      }

      await writeAuditLog(adminDb, {
        departmentId: finalDept,
        actorUid: caller.uid,
        actorName: caller.name,
        actorRole: caller.role,
        action: 'USER_CREATED',
        entity: 'users',
        entityId: userRecord.uid,
        after: { name, email, role, departmentId: finalDept, shift, designation },
        details: `Created ${role} login for ${name} (${email})`
      });

      return { uid: userRecord.uid, email, role, departmentId: finalDept, message: `User ${name} created successfully.` };
    }

    case 'setUserActive': {
      const caller = await requireActiveUser(req, ['superAdmin', 'hod']);
      const uid = String(data?.uid || '').trim();
      const active = Boolean(data?.active);
      if (!uid) throw new RpcError('invalid-argument', 'Target user uid is required.');
      if (uid === caller.uid && !active) throw new RpcError('failed-precondition', 'You cannot deactivate your own account.', 412);

      const targetRef = adminDb.collection('users').doc(uid);
      const targetSnap = await targetRef.get();
      if (!targetSnap.exists) throw new RpcError('not-found', 'Target user not found.', 404);
      const target = targetSnap.data()!;

      if (caller.role === 'hod' && (target.departmentId !== caller.departmentId || target.role !== 'staff')) {
        throw new RpcError('permission-denied', 'HOD may only activate or deactivate staff within their own department.', 403);
      }

      await adminAuth.updateUser(uid, { disabled: !active });
      if (!active) await adminAuth.revokeRefreshTokens(uid);

      await targetRef.update({ active, updatedAt: FieldValue.serverTimestamp() });
      await writeAuditLog(adminDb, {
        departmentId: target.departmentId || caller.departmentId || 'ALL',
        actorUid: caller.uid,
        actorName: caller.name,
        actorRole: caller.role,
        action: 'USER_STATUS_TOGGLE',
        entity: 'users',
        entityId: uid,
        before: { active: target.active },
        after: { active },
        details: `${active ? 'Activated' : 'Deactivated'} user account for ${target.name} (${target.email})`
      });
      return { uid, active };
    }

    case 'resetUserPassword': {
      const caller = await requireActiveUser(req, ['superAdmin', 'hod']);
      const uid = String(data?.uid || '').trim();
      const temporaryPassword = data?.temporaryPassword ? String(data.temporaryPassword) : undefined;
      if (!uid) throw new RpcError('invalid-argument', 'Target user uid is required.');

      const targetRef = adminDb.collection('users').doc(uid);
      const targetSnap = await targetRef.get();
      if (!targetSnap.exists) throw new RpcError('not-found', 'Target user not found.', 404);
      const target = targetSnap.data()!;

      if (caller.role === 'hod' && (target.departmentId !== caller.departmentId || target.role === 'superAdmin')) {
        throw new RpcError('permission-denied', 'HOD cannot reset password for users outside their department.', 403);
      }

      let resetLink: string | undefined;
      let tempPasswordSet = false;
      if (temporaryPassword) {
        const pwdErr = validatePasswordStrength(temporaryPassword);
        if (pwdErr) throw new RpcError('invalid-argument', pwdErr);
        await adminAuth.updateUser(uid, { password: temporaryPassword });
        await adminAuth.revokeRefreshTokens(uid);
        tempPasswordSet = true;
      } else {
        resetLink = await adminAuth.generatePasswordResetLink(target.email);
      }

      await targetRef.update({
        mustChangePassword: Boolean(data?.forceChangeOnLogin),
        updatedAt: FieldValue.serverTimestamp()
      });

      await writeAuditLog(adminDb, {
        departmentId: target.departmentId || 'ALL',
        actorUid: caller.uid,
        actorName: caller.name,
        actorRole: caller.role,
        action: 'PASSWORD_RESET',
        entity: 'users',
        entityId: uid,
        details: tempPasswordSet ? `Updated password for ${target.name}.` : `Password reset link generated for ${target.email}.`
      });

      return {
        uid,
        resetLink,
        tempPasswordSet,
        message: tempPasswordSet ? `New password saved for ${target.name}.` : `Password reset link generated for ${target.email}.`
      };
    }

    case 'updateUserRole': {
      const caller = await requireActiveUser(req, ['superAdmin']);
      const uid = String(data?.uid || '').trim();
      const role = String(data?.role || '') as UserRole;
      const departmentId = String(data?.departmentId || '').trim();
      const designation = data?.designation ? String(data.designation).trim() : undefined;

      if (!uid || !VALID_ROLES.includes(role)) throw new RpcError('invalid-argument', 'Valid uid and role are required.');
      if (role !== 'superAdmin' && !departmentId) throw new RpcError('invalid-argument', 'departmentId is required.');

      const targetRef = adminDb.collection('users').doc(uid);
      const targetSnap = await targetRef.get();
      if (!targetSnap.exists) throw new RpcError('not-found', 'User not found.', 404);
      const before = targetSnap.data()!;

      const finalDept = role === 'superAdmin' ? 'ALL' : departmentId;
      await adminAuth.setCustomUserClaims(uid, { role, departmentId: finalDept });

      const updates: Record<string, any> = { role, departmentId: finalDept, updatedAt: FieldValue.serverTimestamp() };
      if (designation) {
        updates.designation = designation;
        updates.roleTitle = designation;
      }
      await targetRef.update(updates);

      await writeAuditLog(adminDb, {
        departmentId: finalDept,
        actorUid: caller.uid,
        actorName: caller.name,
        actorRole: caller.role,
        action: 'USER_ROLE_UPDATED',
        entity: 'users',
        entityId: uid,
        before: { role: before.role, departmentId: before.departmentId },
        after: { role, departmentId: finalDept },
        details: `Updated ${before.name} role to ${role} (${finalDept})`
      });
      return { uid, role, departmentId: finalDept };
    }

    case 'changeDepartment': {
      const caller = await requireActiveUser(req, ['superAdmin']);
      const uid = String(data?.uid || '').trim();
      const departmentId = String(data?.departmentId || '').trim();
      if (!uid || !departmentId) throw new RpcError('invalid-argument', 'uid and departmentId are required.');

      const deptSnap = await adminDb.collection('departments').doc(departmentId).get();
      if (!deptSnap.exists) throw new RpcError('not-found', `Department ${departmentId} does not exist.`, 404);

      const targetRef = adminDb.collection('users').doc(uid);
      const targetSnap = await targetRef.get();
      if (!targetSnap.exists) throw new RpcError('not-found', 'User not found.', 404);
      const before = targetSnap.data()!;

      await adminAuth.setCustomUserClaims(uid, { role: before.role, departmentId });
      await targetRef.update({ departmentId, updatedAt: FieldValue.serverTimestamp() });

      await writeAuditLog(adminDb, {
        departmentId,
        actorUid: caller.uid,
        actorName: caller.name,
        actorRole: caller.role,
        action: 'USER_DEPARTMENT_CHANGED',
        entity: 'users',
        entityId: uid,
        before: { departmentId: before.departmentId },
        after: { departmentId },
        details: `Transferred ${before.name} to ${departmentId}`
      });
      return { uid, departmentId };
    }

    case 'clearMustChangePassword': {
      const caller = await requireActiveUser(req);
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
        details: `${caller.name} completed password update.`
      });
      return { cleared: true };
    }

    case 'createDepartment': {
      const caller = await requireActiveUser(req, ['superAdmin']);
      const name = String(data?.name || '').trim();
      const code = String(data?.code || '').trim().toUpperCase();
      const hodUid = data?.hodUid ? String(data.hodUid).trim() : null;
      const hodName = String(data?.hodName || '').trim();
      const hodEmail = String(data?.hodEmail || '').trim();
      const hodMobile = String(data?.hodMobile || '').trim();
      const totalBeds = Number(data?.totalBeds || 30);
      const floor = String(data?.floor || 'Main Hospital Block').trim();

      if (!name || !code) throw new RpcError('invalid-argument', 'Department name and code are required.');
      const deptId = `dept-${code.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
      const deptRef = adminDb.collection('departments').doc(deptId);
      if ((await deptRef.get()).exists) {
        throw new RpcError('already-exists', `Department with code ${code} already exists.`, 409);
      }

      await deptRef.set({
        id: deptId,
        name,
        code,
        hodUid: hodUid || null,
        hodName,
        hodEmail,
        hodMobile,
        active: true,
        totalBeds,
        floor,
        settings: { longStayThresholdHours: 6, erPrefix: code },
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      });

      if (hodUid) {
        const userRef = adminDb.collection('users').doc(hodUid);
        const userSnap = await userRef.get();
        if (userSnap.exists) {
          const ud = userSnap.data()!;
          await adminAuth.setCustomUserClaims(hodUid, { role: 'hod', departmentId: deptId });
          await userRef.update({ role: 'hod', departmentId: deptId, designation: 'HOD', roleTitle: 'HOD & Chief Consultant', updatedAt: FieldValue.serverTimestamp() });
          await deptRef.update({ hodUid, hodName: ud.name, hodEmail: ud.email, hodMobile: ud.mobile || '', updatedAt: FieldValue.serverTimestamp() });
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
        after: { name, code, hodUid, hodName, totalBeds, floor },
        details: `Created department ${name} (${code})`
      });
      return { departmentId: deptId, code, name };
    }

    case 'assignHod': {
      const caller = await requireActiveUser(req, ['superAdmin']);
      const departmentId = String(data?.departmentId || '').trim();
      const hodUid = String(data?.hodUid || '').trim();
      if (!departmentId || !hodUid) throw new RpcError('invalid-argument', 'departmentId and hodUid are required.');

      const deptRef = adminDb.collection('departments').doc(departmentId);
      const deptSnap = await deptRef.get();
      if (!deptSnap.exists) throw new RpcError('not-found', 'Department not found.', 404);

      const userRef = adminDb.collection('users').doc(hodUid);
      const userSnap = await userRef.get();
      if (!userSnap.exists) throw new RpcError('not-found', 'Selected HOD user account does not exist.', 404);
      const userData = userSnap.data()!;

      await adminAuth.setCustomUserClaims(hodUid, { role: 'hod', departmentId });
      await userRef.update({
        role: 'hod',
        departmentId,
        designation: 'HOD',
        roleTitle: 'HOD & Chief Consultant',
        updatedAt: FieldValue.serverTimestamp()
      });
      await deptRef.update({
        hodUid,
        hodName: userData.name,
        hodEmail: userData.email,
        hodMobile: userData.mobile || '',
        updatedAt: FieldValue.serverTimestamp()
      });
      await writeAuditLog(adminDb, {
        departmentId,
        actorUid: caller.uid,
        actorName: caller.name,
        actorRole: caller.role,
        action: 'HOD_ASSIGNED',
        entity: 'departments',
        entityId: departmentId,
        after: { hodUid, hodName: userData.name },
        details: `Assigned ${userData.name} as HOD of ${deptSnap.data()!.name}`
      });
      return { departmentId, hodUid };
    }

    case 'updateOrderStatus': {
      const caller = await requireActiveUser(req, ['superAdmin', 'hod', 'staff']);
      const patientId = String(data?.patientId || '').trim();
      const orderId = String(data?.orderId || '').trim();
      const status = String(data?.status || '').trim();
      const result = data?.result !== undefined ? String(data.result) : undefined;

      if (!patientId || !orderId || !['Ordered', 'Sample sent', 'Reported'].includes(status)) {
        throw new RpcError('invalid-argument', 'Valid patientId, orderId, and status are required.');
      }

      const { patientData } = await loadAndAuthorizePatient(adminDb, patientId, caller);
      if (patientData.isClosed && caller.role === 'staff') {
        throw new RpcError('failed-precondition', 'Cannot update orders on a closed case.', 412);
      }

      const orderRef = adminDb.collection('patients').doc(patientId).collection('orders').doc(orderId);
      if (!(await orderRef.get()).exists) throw new RpcError('not-found', 'Order not found.', 404);

      const updates: Record<string, any> = { status, updatedBy: caller.uid, updatedAt: FieldValue.serverTimestamp() };
      if (result !== undefined) updates.result = result;
      await orderRef.update(updates);
      await adminDb.collection('patients').doc(patientId).update({ updatedAt: FieldValue.serverTimestamp() });
      return { patientId, orderId, status };
    }

    case 'logPatientView': {
      const caller = await requireActiveUser(req, ['superAdmin', 'hod', 'staff']);
      const patientId = String(data?.patientId || '').trim();
      if (!patientId) throw new RpcError('invalid-argument', 'patientId is required.');
      const patientSnap = await adminDb.collection('patients').doc(patientId).get();
      if (!patientSnap.exists) return { logged: false };
      const p = patientSnap.data()!;
      if (caller.role !== 'superAdmin' && caller.departmentId !== p.departmentId) {
        throw new RpcError('permission-denied', 'Cannot access patient from another department.', 403);
      }
      await writeAuditLog(adminDb, {
        departmentId: p.departmentId,
        actorUid: caller.uid,
        actorName: caller.name,
        actorRole: caller.role,
        action: 'PATIENT_RECORD_VIEWED',
        entity: 'patients',
        entityId: patientId,
        patientId,
        patientName: p.demographics?.name,
        patientER: p.erNumber,
        details: `${caller.name} opened patient record`
      });
      return { logged: true };
    }

    case 'getReport': {
      const caller = await requireActiveUser(req, ['superAdmin', 'hod']);
      const type = String(data?.type || 'census');
      const { isoDate } = getIstDateParts();
      const from = String(data?.from || isoDate);
      const to = String(data?.to || isoDate);
      const departmentId = caller.role === 'hod' ? caller.departmentId : String(data?.departmentId || caller.departmentId || 'dept-er');

      if (!['census', 'mortality', 'mlc', 'hourly'].includes(type)) {
        throw new RpcError('invalid-argument', 'Report type must be census, mortality, mlc, or hourly.');
      }

      const { fromIso, toIso } = toUtcRangeFromIstDates(from, to);
      const baseQuery = adminDb
        .collection('patients')
        .where('departmentId', '==', departmentId)
        .where('isDeleted', '==', false)
        .where('arrival.dateTime', '>=', fromIso)
        .where('arrival.dateTime', '<=', toIso);

      if (type === 'census') {
        const [totalAgg, activeAgg, redAgg, closedSnap] = await Promise.all([
          baseQuery.count().get(),
          baseQuery.where('isClosed', '==', false).count().get(),
          baseQuery.where('triage', '==', 'Red').count().get(),
          baseQuery.where('isClosed', '==', true).get()
        ]);
        let discharged = 0, admitted = 0, referred = 0, lama = 0, absconded = 0, deaths = 0, staySum = 0;
        closedSnap.forEach((docSnap) => {
          const p = docSnap.data();
          const oType = p.outcome?.type;
          if (oType === 'Discharge') discharged++;
          else if (oType === 'Admit') admitted++;
          else if (oType === 'Refer') referred++;
          else if (oType === 'LAMA') lama++;
          else if (oType === 'Absconded') absconded++;
          else if (oType === 'Death') deaths++;
          if (p.arrival?.dateTime && p.outcome?.at?.toDate) {
            staySum += Math.max(1, Math.round((p.outcome.at.toDate().getTime() - new Date(p.arrival.dateTime).getTime()) / 60000));
          }
        });
        return {
          type,
          departmentId,
          from,
          to,
          summary: {
            totalArrivals: totalAgg.data().count,
            currentlyActive: activeAgg.data().count,
            criticalRed: redAgg.data().count,
            discharged,
            admitted,
            referred,
            lama,
            absconded,
            deaths,
            avgStayMinutes: closedSnap.size > 0 ? Math.round(staySum / closedSnap.size) : 0
          }
        };
      }

      if (type === 'mortality') {
        const snap = await baseQuery.where('status', '==', 'Deceased').get();
        const rows = snap.docs.map((d) => {
          const p = d.data();
          return {
            id: d.id,
            erNumber: p.erNumber,
            name: p.demographics?.name,
            age: p.demographics?.age,
            gender: p.demographics?.sex,
            deathTime: p.outcome?.date || p.arrival?.dateTime,
            cause: p.outcome?.cause || p.provisionalDiagnosis,
            declaredBy: p.outcome?.declaredBy || p.consultant || 'Dr. Deepak Sharma (HOD)',
            postmortem: Boolean(p.outcome?.postmortem || p.mlc?.isMlc),
            isBid: Boolean(p.outcome?.isBid)
          };
        });
        return { type, departmentId, from, to, rows };
      }

      if (type === 'mlc') {
        const snap = await baseQuery.where('mlc.isMlc', '==', true).get();
        const rows = snap.docs.map((d) => {
          const p = d.data();
          return {
            id: d.id,
            erNumber: p.erNumber,
            mlcNumber: p.mlc?.mlcNumber || 'Pending',
            arrivalDate: p.arrival?.dateTime,
            name: p.demographics?.name,
            age: p.demographics?.age,
            gender: p.demographics?.sex,
            chiefComplaint: p.clinical?.chiefComplaint,
            policeStation: p.mlc?.policeStation || '',
            firNo: p.mlc?.firNo || '',
            broughtBy: p.mlc?.broughtBy || '',
            attendingDoctor: p.assignedPgName || ''
          };
        });
        return { type, departmentId, from, to, rows };
      }

      const snap = await baseQuery.get();
      const buckets: Record<string, number> = {};
      for (let h = 0; h < 24; h++) buckets[`${String(h).padStart(2, '0')}:00`] = 0;
      snap.docs.forEach((d) => {
        const arr = d.data().arrival?.dateTime;
        if (arr) {
          const { hourStr } = getIstDateParts(new Date(arr));
          buckets[hourStr] = (buckets[hourStr] || 0) + 1;
        }
      });
      return { type, departmentId, from, to, rows: Object.entries(buckets).map(([hour, count]) => ({ hour, count })) };
    }

    // ----- AWS S3 Attachment endpoints -----
    case 'getUploadUrl': {
      const caller = await requireActiveUser(req, ['superAdmin', 'hod', 'staff']);
      const patientId = String(data?.patientId || '').trim();
      const rawFileName = String(data?.fileName || '').trim();
      const claimedMime = String(data?.mimeType || '').trim();
      const sizeBytes = Number(data?.sizeBytes || 0);
      const category = String(data?.category || 'Other').trim();
      const hasThumb = Boolean(data?.hasThumb);
      const thumbSizeBytes = Number(data?.thumbSizeBytes || 0);

      const { patientData } = await loadAndAuthorizePatient(adminDb, patientId, caller);
      if (caller.role === 'staff' && patientData.isClosed) {
        throw new RpcError('failed-precondition', 'Case is closed. Staff cannot add attachments.', 412);
      }
      if (!ALLOWED_CATEGORIES.includes(category)) throw new RpcError('invalid-argument', 'Invalid attachment category.');
      if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_FILE_BYTES) {
        throw new RpcError('invalid-argument', 'File size must be between 1 byte and 10 MB.');
      }

      const sanitized = sanitizeFileName(rawFileName);
      const verifiedMime = resolveCanonicalMime(sanitized, claimedMime);

      const activeCount = await adminDb
        .collection('patients')
        .doc(patientId)
        .collection('attachments')
        .where('status', '==', 'active')
        .count()
        .get();
      if (activeCount.data().count >= MAX_ACTIVE_ATTACHMENTS) {
        throw new RpcError('resource-exhausted', `Maximum limit of ${MAX_ACTIVE_ATTACHMENTS} active attachments reached.`, 429);
      }

      const attRef = adminDb.collection('patients').doc(patientId).collection('attachments').doc();
      const attachmentId = attRef.id;
      const s3Key = `patients/${patientData.departmentId}/${patientId}/${attachmentId}/v1-${sanitized}`;
      const thumbKey =
        hasThumb && verifiedMime !== 'application/pdf' && thumbSizeBytes > 0 && thumbSizeBytes <= 1024 * 1024
          ? `patients/${patientData.departmentId}/${patientId}/${attachmentId}/v1-thumb-${sanitized}.webp`
          : null;

      await attRef.set({
        attachmentId,
        patientId,
        departmentId: patientData.departmentId,
        category,
        title: sanitized,
        note: '',
        reportDate: new Date().toISOString().slice(0, 10),
        s3Key,
        thumbKey,
        fileName: sanitized,
        mimeType: verifiedMime,
        sizeBytes,
        version: 1,
        versionHistory: [],
        tags: [],
        status: 'pending',
        uploadedBy: { uid: caller.uid, name: caller.name },
        uploadedAt: FieldValue.serverTimestamp(),
        updatedBy: null,
        updatedAt: FieldValue.serverTimestamp(),
        deletedBy: null,
        deletedAt: null,
        deleteReason: null
      });

      const uploadUrl = await createPresignedUploadUrl({ key: s3Key, contentType: verifiedMime, contentLength: sizeBytes, expiresInSeconds: 300 });
      const thumbUploadUrl = thumbKey
        ? await createPresignedUploadUrl({ key: thumbKey, contentType: 'image/webp', contentLength: thumbSizeBytes, expiresInSeconds: 300 })
        : null;

      await writeAuditLog(adminDb, {
        departmentId: patientData.departmentId,
        actorUid: caller.uid,
        actorName: caller.name,
        actorRole: caller.role,
        action: 'ATTACHMENT_UPLOAD_URL_ISSUED',
        entity: `patients/${patientId}/attachments`,
        entityId: attachmentId,
        patientId,
        patientName: patientData.demographics?.name,
        patientER: patientData.erNumber,
        details: `Issued presigned upload slot for ${sanitized}`
      });

      return { attachmentId, uploadUrl, thumbUploadUrl, s3Key: caller.role === 'superAdmin' ? s3Key : undefined };
    }

    case 'relayUpload': {
      const caller = await requireActiveUser(req, ['superAdmin', 'hod', 'staff']);
      const patientId = String(data?.patientId || '').trim();
      const attachmentId = String(data?.attachmentId || '').trim();
      const fileBase64 = String(data?.fileBase64 || '');
      const thumbBase64 = data?.thumbBase64 ? String(data.thumbBase64) : null;
      const isReplace = Boolean(data?.isReplace);

      if (!fileBase64) throw new RpcError('invalid-argument', 'Missing fileBase64 payload.');

      const { patientData } = await loadAndAuthorizePatient(adminDb, patientId, caller);
      const attRef = adminDb.collection('patients').doc(patientId).collection('attachments').doc(attachmentId);
      const attSnap = await attRef.get();
      if (!attSnap.exists) throw new RpcError('not-found', 'Attachment slot not found.', 404);
      const att = attSnap.data()!;

      if (caller.role === 'staff' && att.uploadedBy?.uid !== caller.uid && !isReplace) {
        throw new RpcError('permission-denied', 'Cannot upload to another user slot.', 403);
      }
      if (isReplace) {
        assertCanModifyAttachment(caller, patientData, att, 'replace');
      } else if (att.status !== 'pending') {
        throw new RpcError('failed-precondition', 'Attachment is not in pending state.', 412);
      }

      const targetKey = isReplace ? att.pendingReplace?.s3Key : att.s3Key;
      const targetThumbKey = isReplace ? att.pendingReplace?.thumbKey : att.thumbKey;
      const targetMime = isReplace ? att.pendingReplace?.mimeType : att.mimeType;

      if (!targetKey) throw new RpcError('failed-precondition', 'Missing S3 target key.', 412);

      const mainBuffer = Buffer.from(fileBase64, 'base64');
      if (mainBuffer.byteLength === 0 || mainBuffer.byteLength > MAX_FILE_BYTES) {
        throw new RpcError('invalid-argument', 'Invalid uploaded buffer size.');
      }

      const { client, bucket } = createS3Client();
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: targetKey,
          Body: mainBuffer,
          ContentType: targetMime
        })
      );

      if (targetThumbKey && thumbBase64) {
        try {
          const thumbBuffer = Buffer.from(thumbBase64, 'base64');
          if (thumbBuffer.byteLength > 0 && thumbBuffer.byteLength <= 1024 * 1024) {
            await client.send(
              new PutObjectCommand({
                Bucket: bucket,
                Key: targetThumbKey,
                Body: thumbBuffer,
                ContentType: 'image/webp'
              })
            );
          }
        } catch {
          // Non-fatal if thumbnail relay fails
        }
      }

      return { uploaded: true, attachmentId };
    }

    case 'confirmUpload': {
      const caller = await requireActiveUser(req, ['superAdmin', 'hod', 'staff']);
      const patientId = String(data?.patientId || '').trim();
      const attachmentId = String(data?.attachmentId || '').trim();
      const title = String(data?.title || '').trim();
      const note = String(data?.note || '').trim();
      const reportDate = String(data?.reportDate || new Date().toISOString().slice(0, 10)).trim();
      const tags = Array.isArray(data?.tags) ? data.tags.map((t: any) => String(t).trim()).filter(Boolean).slice(0, 10) : [];

      const { patientData } = await loadAndAuthorizePatient(adminDb, patientId, caller);
      const attRef = adminDb.collection('patients').doc(patientId).collection('attachments').doc(attachmentId);
      const attSnap = await attRef.get();
      if (!attSnap.exists) throw new RpcError('not-found', 'Attachment document not found.', 404);
      const att = attSnap.data()!;

      if (caller.role === 'staff' && att.uploadedBy?.uid !== caller.uid) {
        throw new RpcError('permission-denied', 'Cannot confirm another user upload.', 403);
      }
      if (att.status !== 'pending') throw new RpcError('failed-precondition', 'Attachment is already confirmed.', 412);

      const head = await verifyS3ObjectExists(att.s3Key);
      if (!head.exists) throw new RpcError('failed-precondition', 'Uploaded object was not found in private S3 bucket.', 412);
      if (Math.abs(head.contentLength - Number(att.sizeBytes)) > 16) {
        throw new RpcError('failed-precondition', 'Uploaded object size mismatch.', 412);
      }

      const finalTitle = title || att.fileName;
      await attRef.update({
        status: 'active',
        title: finalTitle,
        note,
        reportDate,
        tags,
        updatedBy: { uid: caller.uid, name: caller.name },
        updatedAt: FieldValue.serverTimestamp()
      });

      await appendPatientTimelineAndActivity(adminDb, {
        patientId,
        departmentId: patientData.departmentId,
        patientName: patientData.demographics?.name || 'Patient',
        erNumber: patientData.erNumber,
        caller,
        noteText: `Uploaded ${att.category}: "${finalTitle}" (Report Date: ${reportDate})${note ? ` — ${note}` : ''}.`,
        activityText: `added ${att.category} ("${finalTitle}") for ${patientData.demographics?.name}`
      });

      await writeAuditLog(adminDb, {
        departmentId: patientData.departmentId,
        actorUid: caller.uid,
        actorName: caller.name,
        actorRole: caller.role,
        action: 'ATTACHMENT_CONFIRMED',
        entity: `patients/${patientId}/attachments`,
        entityId: attachmentId,
        patientId,
        patientName: patientData.demographics?.name,
        patientER: patientData.erNumber,
        after: { title: finalTitle, category: att.category, reportDate }
      });
      return { attachmentId, status: 'active' };
    }

    case 'getViewUrl': {
      const caller = await requireActiveUser(req, ['superAdmin', 'hod', 'staff']);
      const patientId = String(data?.patientId || '').trim();
      const attachmentId = String(data?.attachmentId || '').trim();
      const requestedVersion = data?.version !== undefined ? Number(data.version) : undefined;
      const isThumb = Boolean(data?.thumb);
      const isDownload = Boolean(data?.download);

      const { patientData } = await loadAndAuthorizePatient(adminDb, patientId, caller);
      const attSnap = await adminDb.collection('patients').doc(patientId).collection('attachments').doc(attachmentId).get();
      if (!attSnap.exists) throw new RpcError('not-found', 'Attachment not found.', 404);
      const att = attSnap.data()!;

      if (att.status === 'deleted' && caller.role === 'staff') {
        throw new RpcError('permission-denied', 'Deleted attachment cannot be viewed by staff.', 403);
      }
      if (att.status === 'pending') throw new RpcError('failed-precondition', 'Attachment upload is still pending.', 412);

      let targetKey = att.s3Key;
      let targetFileName = att.fileName;
      if (isThumb && att.thumbKey && !requestedVersion) {
        targetKey = att.thumbKey;
      } else if (requestedVersion && requestedVersion !== att.version) {
        const hist = (att.versionHistory || []).find((v: any) => Number(v.version) === requestedVersion);
        if (!hist) throw new RpcError('not-found', `Version v${requestedVersion} not found.`, 404);
        targetKey = hist.s3Key;
        targetFileName = hist.fileName || att.fileName;
      }

      const viewUrl = await createPresignedViewUrl({
        key: targetKey,
        expiresInSeconds: 600,
        downloadFileName: isDownload ? targetFileName : undefined
      });

      if (!isThumb) {
        await writeAuditLog(adminDb, {
          departmentId: patientData.departmentId,
          actorUid: caller.uid,
          actorName: caller.name,
          actorRole: caller.role,
          action: isDownload ? 'ATTACHMENT_DOWNLOADED' : 'ATTACHMENT_VIEWED',
          entity: `patients/${patientId}/attachments`,
          entityId: attachmentId,
          patientId,
          patientName: patientData.demographics?.name,
          patientER: patientData.erNumber,
          details: `${isDownload ? 'Downloaded' : 'Viewed'} ${att.category} "${att.title}"`
        });
      }

      return { viewUrl, expiresIn: 600 };
    }

    case 'updateAttachmentMeta': {
      const caller = await requireActiveUser(req, ['superAdmin', 'hod', 'staff']);
      const patientId = String(data?.patientId || '').trim();
      const attachmentId = String(data?.attachmentId || '').trim();
      const category = String(data?.category || '').trim();
      const title = String(data?.title || '').trim();
      const note = String(data?.note || '').trim();
      const reportDate = String(data?.reportDate || '').trim();
      const tags = Array.isArray(data?.tags) ? data.tags.map((t: any) => String(t).trim()).filter(Boolean).slice(0, 10) : [];

      if (!ALLOWED_CATEGORIES.includes(category)) throw new RpcError('invalid-argument', 'Invalid category.');
      if (!title) throw new RpcError('invalid-argument', 'Title is required.');

      const { patientData } = await loadAndAuthorizePatient(adminDb, patientId, caller);
      const attRef = adminDb.collection('patients').doc(patientId).collection('attachments').doc(attachmentId);
      const attSnap = await attRef.get();
      if (!attSnap.exists) throw new RpcError('not-found', 'Attachment not found.', 404);
      const att = attSnap.data()!;
      if (att.status !== 'active') throw new RpcError('failed-precondition', 'Only active attachments can be edited.', 412);

      assertCanModifyAttachment(caller, patientData, att, 'edit');

      const after = { category, title, note, reportDate: reportDate || att.reportDate, tags };
      await attRef.update({ ...after, updatedBy: { uid: caller.uid, name: caller.name }, updatedAt: FieldValue.serverTimestamp() });
      await appendPatientTimelineAndActivity(adminDb, {
        patientId,
        departmentId: patientData.departmentId,
        patientName: patientData.demographics?.name || 'Patient',
        erNumber: patientData.erNumber,
        caller,
        noteText: `Updated attachment details for "${after.title}" (${after.category}).`,
        activityText: `edited ${after.category} metadata ("${after.title}") for ${patientData.demographics?.name}`
      });
      await writeAuditLog(adminDb, {
        departmentId: patientData.departmentId,
        actorUid: caller.uid,
        actorName: caller.name,
        actorRole: caller.role,
        action: 'ATTACHMENT_METADATA_UPDATED',
        entity: `patients/${patientId}/attachments`,
        entityId: attachmentId,
        patientId,
        patientName: patientData.demographics?.name,
        patientER: patientData.erNumber,
        after
      });
      return { attachmentId, updated: true };
    }

    case 'getReplaceUrl': {
      const caller = await requireActiveUser(req, ['superAdmin', 'hod', 'staff']);
      const patientId = String(data?.patientId || '').trim();
      const attachmentId = String(data?.attachmentId || '').trim();
      const rawFileName = String(data?.fileName || '').trim();
      const claimedMime = String(data?.mimeType || '').trim();
      const sizeBytes = Number(data?.sizeBytes || 0);
      const hasThumb = Boolean(data?.hasThumb);
      const thumbSizeBytes = Number(data?.thumbSizeBytes || 0);

      const { patientData } = await loadAndAuthorizePatient(adminDb, patientId, caller);
      const attRef = adminDb.collection('patients').doc(patientId).collection('attachments').doc(attachmentId);
      const attSnap = await attRef.get();
      if (!attSnap.exists) throw new RpcError('not-found', 'Attachment not found.', 404);
      const att = attSnap.data()!;
      if (att.status !== 'active') throw new RpcError('failed-precondition', 'Only active attachments can be replaced.', 412);
      assertCanModifyAttachment(caller, patientData, att, 'replace');

      if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_FILE_BYTES) {
        throw new RpcError('invalid-argument', 'File size must be between 1 byte and 10 MB.');
      }

      const sanitized = sanitizeFileName(rawFileName);
      const verifiedMime = resolveCanonicalMime(sanitized, claimedMime);
      const nextVersion = Number(att.version || 1) + 1;
      const nextS3Key = `patients/${patientData.departmentId}/${patientId}/${attachmentId}/v${nextVersion}-${sanitized}`;
      const nextThumbKey =
        hasThumb && verifiedMime !== 'application/pdf' && thumbSizeBytes > 0 && thumbSizeBytes <= 1024 * 1024
          ? `patients/${patientData.departmentId}/${patientId}/${attachmentId}/v${nextVersion}-thumb-${sanitized}.webp`
          : null;

      await attRef.update({
        pendingReplace: {
          version: nextVersion,
          s3Key: nextS3Key,
          thumbKey: nextThumbKey,
          fileName: sanitized,
          mimeType: verifiedMime,
          sizeBytes,
          requestedBy: { uid: caller.uid, name: caller.name },
          requestedAt: new Date().toISOString()
        }
      });

      const uploadUrl = await createPresignedUploadUrl({ key: nextS3Key, contentType: verifiedMime, contentLength: sizeBytes, expiresInSeconds: 300 });
      const thumbUploadUrl = nextThumbKey
        ? await createPresignedUploadUrl({ key: nextThumbKey, contentType: 'image/webp', contentLength: thumbSizeBytes, expiresInSeconds: 300 })
        : null;

      return { attachmentId, nextVersion, uploadUrl, thumbUploadUrl };
    }

    case 'confirmReplace': {
      const caller = await requireActiveUser(req, ['superAdmin', 'hod', 'staff']);
      const patientId = String(data?.patientId || '').trim();
      const attachmentId = String(data?.attachmentId || '').trim();

      const { patientData } = await loadAndAuthorizePatient(adminDb, patientId, caller);
      const attRef = adminDb.collection('patients').doc(patientId).collection('attachments').doc(attachmentId);
      const attSnap = await attRef.get();
      if (!attSnap.exists) throw new RpcError('not-found', 'Attachment not found.', 404);
      const att = attSnap.data()!;
      assertCanModifyAttachment(caller, patientData, att, 'replace');

      const pending = att.pendingReplace;
      if (!pending || !pending.s3Key) throw new RpcError('failed-precondition', 'No pending file replacement found.', 412);

      const head = await verifyS3ObjectExists(pending.s3Key);
      if (!head.exists) throw new RpcError('failed-precondition', 'Replacement file not found in private S3 bucket.', 412);

      const previousEntry = {
        version: Number(att.version || 1),
        s3Key: att.s3Key,
        thumbKey: att.thumbKey || null,
        fileName: att.fileName,
        mimeType: att.mimeType,
        sizeBytes: att.sizeBytes,
        replacedAt: new Date().toISOString(),
        replacedBy: { uid: caller.uid, name: caller.name }
      };

      await attRef.update({
        s3Key: pending.s3Key,
        thumbKey: pending.thumbKey || null,
        fileName: pending.fileName,
        mimeType: pending.mimeType,
        sizeBytes: pending.sizeBytes,
        version: pending.version,
        versionHistory: [...(att.versionHistory || []), previousEntry],
        pendingReplace: FieldValue.delete(),
        updatedBy: { uid: caller.uid, name: caller.name },
        updatedAt: FieldValue.serverTimestamp()
      });

      await appendPatientTimelineAndActivity(adminDb, {
        patientId,
        departmentId: patientData.departmentId,
        patientName: patientData.demographics?.name || 'Patient',
        erNumber: patientData.erNumber,
        caller,
        noteText: `Replaced file for ${att.category} "${att.title}" with v${pending.version} (${pending.fileName}).`,
        activityText: `uploaded v${pending.version} of ${att.category} ("${att.title}") for ${patientData.demographics?.name}`
      });

      await writeAuditLog(adminDb, {
        departmentId: patientData.departmentId,
        actorUid: caller.uid,
        actorName: caller.name,
        actorRole: caller.role,
        action: 'ATTACHMENT_REPLACED',
        entity: `patients/${patientId}/attachments`,
        entityId: attachmentId,
        patientId,
        patientName: patientData.demographics?.name,
        patientER: patientData.erNumber
      });

      return { attachmentId, version: pending.version };
    }

    case 'deleteAttachment': {
      const caller = await requireActiveUser(req, ['superAdmin', 'hod', 'staff']);
      const patientId = String(data?.patientId || '').trim();
      const attachmentId = String(data?.attachmentId || '').trim();
      const reason = String(data?.reason || '').trim();
      if (reason.length < 3) throw new RpcError('invalid-argument', 'A clear deletion reason (min 3 characters) is required.');

      const { patientData } = await loadAndAuthorizePatient(adminDb, patientId, caller);
      const attRef = adminDb.collection('patients').doc(patientId).collection('attachments').doc(attachmentId);
      const attSnap = await attRef.get();
      if (!attSnap.exists) throw new RpcError('not-found', 'Attachment not found.', 404);
      const att = attSnap.data()!;
      if (att.status === 'deleted') throw new RpcError('failed-precondition', 'Attachment is already deleted.', 412);
      assertCanModifyAttachment(caller, patientData, att, 'delete');

      await attRef.update({
        status: 'deleted',
        deletedBy: { uid: caller.uid, name: caller.name },
        deletedAt: FieldValue.serverTimestamp(),
        deleteReason: reason,
        updatedBy: { uid: caller.uid, name: caller.name },
        updatedAt: FieldValue.serverTimestamp()
      });

      await appendPatientTimelineAndActivity(adminDb, {
        patientId,
        departmentId: patientData.departmentId,
        patientName: patientData.demographics?.name || 'Patient',
        erNumber: patientData.erNumber,
        caller,
        noteText: `Soft-deleted ${att.category} "${att.title}". Reason: ${reason}.`,
        activityText: `deleted ${att.category} ("${att.title}") for ${patientData.demographics?.name}`
      });

      await writeAuditLog(adminDb, {
        departmentId: patientData.departmentId,
        actorUid: caller.uid,
        actorName: caller.name,
        actorRole: caller.role,
        action: 'ATTACHMENT_SOFT_DELETED',
        entity: `patients/${patientId}/attachments`,
        entityId: attachmentId,
        patientId,
        patientName: patientData.demographics?.name,
        patientER: patientData.erNumber,
        after: { status: 'deleted', deleteReason: reason }
      });

      return { attachmentId, status: 'deleted' };
    }

    case 'restoreAttachment': {
      const caller = await requireActiveUser(req, ['superAdmin', 'hod']);
      const patientId = String(data?.patientId || '').trim();
      const attachmentId = String(data?.attachmentId || '').trim();
      const { patientData } = await loadAndAuthorizePatient(adminDb, patientId, caller);
      const attRef = adminDb.collection('patients').doc(patientId).collection('attachments').doc(attachmentId);
      const attSnap = await attRef.get();
      if (!attSnap.exists) throw new RpcError('not-found', 'Attachment not found.', 404);
      const att = attSnap.data()!;
      if (att.status !== 'deleted') throw new RpcError('failed-precondition', 'Only deleted attachments can be restored.', 412);

      await attRef.update({
        status: 'active',
        deletedBy: null,
        deletedAt: null,
        deleteReason: null,
        updatedBy: { uid: caller.uid, name: caller.name },
        updatedAt: FieldValue.serverTimestamp()
      });

      await appendPatientTimelineAndActivity(adminDb, {
        patientId,
        departmentId: patientData.departmentId,
        patientName: patientData.demographics?.name || 'Patient',
        erNumber: patientData.erNumber,
        caller,
        noteText: `Restored previously deleted ${att.category} "${att.title}".`,
        activityText: `restored ${att.category} ("${att.title}") for ${patientData.demographics?.name}`
      });

      await writeAuditLog(adminDb, {
        departmentId: patientData.departmentId,
        actorUid: caller.uid,
        actorName: caller.name,
        actorRole: caller.role,
        action: 'ATTACHMENT_RESTORED',
        entity: `patients/${patientId}/attachments`,
        entityId: attachmentId,
        patientId,
        patientName: patientData.demographics?.name,
        patientER: patientData.erNumber
      });

      return { attachmentId, status: 'active' };
    }

    case 'permanentlyDelete': {
      const caller = await requireActiveUser(req, ['superAdmin']);
      const patientId = String(data?.patientId || '').trim();
      const attachmentId = String(data?.attachmentId || '').trim();
      const confirmFileName = String(data?.confirmFileName || '').trim();

      const { patientData } = await loadAndAuthorizePatient(adminDb, patientId, caller);
      const attRef = adminDb.collection('patients').doc(patientId).collection('attachments').doc(attachmentId);
      const attSnap = await attRef.get();
      if (!attSnap.exists) throw new RpcError('not-found', 'Attachment not found.', 404);
      const att = attSnap.data()!;

      if (confirmFileName !== att.fileName) {
        throw new RpcError('invalid-argument', `Type "${att.fileName}" exactly to permanently delete.`);
      }

      const keysToDelete: string[] = [att.s3Key, att.thumbKey].filter(Boolean);
      for (const h of att.versionHistory || []) {
        if (h.s3Key) keysToDelete.push(h.s3Key);
        if (h.thumbKey) keysToDelete.push(h.thumbKey);
      }

      const deletedVersions = await deleteAllVersionsForKeys(keysToDelete);
      await attRef.delete();

      await writeAuditLog(adminDb, {
        departmentId: patientData.departmentId,
        actorUid: caller.uid,
        actorName: caller.name,
        actorRole: caller.role,
        action: 'ATTACHMENT_PERMANENTLY_DELETED',
        entity: `patients/${patientId}/attachments`,
        entityId: attachmentId,
        patientId,
        patientName: patientData.demographics?.name,
        patientER: patientData.erNumber,
        details: `Permanently deleted "${att.fileName}" (${deletedVersions} S3 versions removed)`
      });

      return { attachmentId, deletedVersions, permanentlyDeleted: true };
    }

    default:
      throw new RpcError('not-found', `Unknown RPC action: ${fn}`, 404);
  }
}

async function readJsonBody(req: IncomingMessage): Promise<any> {
  const existingBody = (req as any).body;
  if (existingBody !== undefined) {
    if (typeof existingBody === 'string') {
      return existingBody ? JSON.parse(existingBody) : {};
    }
    return existingBody || {};
  }

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(JSON.stringify({ ok: false, error: { code: 'method-not-allowed', message: 'Use POST /api/rpc.' } }));
    return;
  }

  try {
    const body = await readJsonBody(req);
    const fn = String(body?.fn || '').trim();
    const data = body?.data ?? {};

    if (!fn) {
      throw new RpcError('invalid-argument', 'Missing RPC function name ("fn").', 400);
    }

    const result = await handleRpc(fn, data, req);
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: true, data: result }));
  } catch (err: any) {
    const status = err instanceof RpcError ? err.status : 500;
    const code = err instanceof RpcError ? err.code : 'internal';
    const message = err?.message || 'Unexpected server error.';
    res.statusCode = status;
    res.end(JSON.stringify({ ok: false, error: { code, message } }));
  }
}
