/**
 * Seed / dry-run manifest for all 15 non-clinical/executive acceptance logins.
 * Run without --commit for dry-run inspection. Pass --commit only with Firebase Admin credentials.
 */
import { DESIGNATION_PERMISSION_TEMPLATES } from '../api/_lib/permissions';

export const FIFTEEN_ACCEPTANCE_USERS = [
  { email: 'receptionist@indexhospital.in', name: 'Reception Desk', role: 'staff', departmentId: 'dept-front', designation: 'Receptionist' },
  { email: 'billing@indexhospital.in', name: 'Billing Clerk', role: 'staff', departmentId: 'dept-bill', designation: 'Billing Clerk' },
  { email: 'tpa@indexhospital.in', name: 'TPA Executive', role: 'staff', departmentId: 'dept-tpa', designation: 'TPA Executive' },
  { email: 'accountant@indexhospital.in', name: 'Chief Accountant', role: 'staff', departmentId: 'dept-accounts', designation: 'Accountant' },
  { email: 'crm@indexhospital.in', name: 'CRM Executive', role: 'staff', departmentId: 'dept-crm', designation: 'CRM Executive' },
  { email: 'marketing@indexhospital.in', name: 'Marketing Executive', role: 'staff', departmentId: 'dept-mkt', designation: 'Marketing Executive' },
  { email: 'hr@indexhospital.in', name: 'HR Executive', role: 'staff', departmentId: 'dept-hr', designation: 'HR Executive' },
  { email: 'stores@indexhospital.in', name: 'Store Keeper', role: 'staff', departmentId: 'dept-stores', designation: 'Store Keeper' },
  { email: 'biomed@indexhospital.in', name: 'Biomedical Engineer', role: 'staff', departmentId: 'dept-biomed', designation: 'Biomedical Engineer' },
  { email: 'housekeeping@indexhospital.in', name: 'HK Supervisor', role: 'staff', departmentId: 'dept-hk', designation: 'Housekeeping Supervisor' },
  { email: 'security@indexhospital.in', name: 'Security Supervisor', role: 'staff', departmentId: 'dept-security', designation: 'Security Guard' },
  { email: 'mrd@indexhospital.in', name: 'MRD Clerk', role: 'staff', departmentId: 'dept-mrd', designation: 'MRD Clerk' },
  { email: 'quality@indexhospital.in', name: 'Quality Officer', role: 'staff', departmentId: 'dept-quality', designation: 'Quality Officer' },
  { email: 'it@indexhospital.in', name: 'IT Support', role: 'staff', departmentId: 'dept-it', designation: 'IT Support' },
  { email: 'md@indexhospital.in', name: 'Managing Director', role: 'hod', departmentId: 'dept-admin', designation: 'MD' }
] as const;

async function main() {
  const isCommit = process.argv.includes('--commit');
  console.log(`[seedBusinessLogins] mode=${isCommit ? 'COMMIT' : 'DRY-RUN'} users=${FIFTEEN_ACCEPTANCE_USERS.length}`);
  if (!isCommit) {
    for (const u of FIFTEEN_ACCEPTANCE_USERS) {
      const perms = DESIGNATION_PERMISSION_TEMPLATES[u.designation] || [];
      console.log(` - ${u.designation} (${u.email}) dept=${u.departmentId} perms=${perms.length}`);
    }
    return;
  }

  const { ensureAdmin, FieldValue } = await import('../api/_lib/firebaseAdmin');
  const { adminAuth, adminDb } = ensureAdmin();
  const tempPassword = process.env.SEED_TEMP_PASSWORD || 'ChangeMe@2026';

  for (const u of FIFTEEN_ACCEPTANCE_USERS) {
    const permissions = DESIGNATION_PERMISSION_TEMPLATES[u.designation] || [];
    let uid: string;
    try {
      const existing = await adminAuth.getUserByEmail(u.email);
      uid = existing.uid;
    } catch {
      const created = await adminAuth.createUser({ email: u.email, password: tempPassword, displayName: u.name, emailVerified: true });
      uid = created.uid;
    }
    await adminAuth.setCustomUserClaims(uid, { role: u.role, departmentId: u.departmentId, permissions });
    await adminDb.collection('users').doc(uid).set(
      { uid, email: u.email, name: u.name, role: u.role, departmentId: u.departmentId, designation: u.designation, permissions, active: true, mustChangePassword: true, updatedAt: FieldValue.serverTimestamp() },
      { merge: true }
    );
    console.log(`Provisioned ${u.email} (${u.designation})`);
  }
}

main().catch((err) => {
  console.error('[seedBusinessLogins] FAILED:', err);
  process.exit(1);
});
