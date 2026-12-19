/**
 * One-time bootstrap script to create the initial Super Admin account
 * with fixed credentials AND initialize the Emergency Department (dept-er) & beds.
 *
 * Fixed Admin Credentials (override via env vars if desired):
 *   Email   : admin@indexhospital.org
 *   Password: IndexAdmin@2026
 *
 * Usage:
 *   $env:GOOGLE_APPLICATION_CREDENTIALS="path\to\serviceAccount.json"
 *   npm run seed:superadmin
 */
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const projectId = process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || 'index-5a2b0';

if (getApps().length === 0) {
  initializeApp({ projectId });
}

const auth = getAuth();
const db = getFirestore();

async function ensureDefaultErDepartment() {
  const deptRef = db.collection('departments').doc('dept-er');
  const snap = await deptRef.get();
  if (!snap.exists) {
    await deptRef.set({
      id: 'dept-er',
      name: 'Emergency & Trauma Medicine',
      code: 'ER',
      hodUid: null,
      hodName: 'Dr. Deepak Sharma, MD',
      hodEmail: '',
      hodMobile: '',
      active: true,
      totalBeds: 28,
      floor: 'Ground Floor - East Wing',
      settings: {
        longStayThresholdHours: 6,
        erPrefix: 'ER'
      },
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
    console.log('Initialized Emergency Department (dept-er).');
  }

  // Ensure default 28 ER beds exist
  const bedsSnap = await db.collection('beds').where('departmentId', '==', 'dept-er').limit(1).get();
  if (bedsSnap.empty) {
    const zones = [
      { prefix: 'resus', labelPrefix: 'Resus', area: 'Resus', count: 4 },
      { prefix: 'red', labelPrefix: 'Red', area: 'Red Zone', count: 6 },
      { prefix: 'yellow', labelPrefix: 'Yellow', area: 'Yellow Zone', count: 10 },
      { prefix: 'obs', labelPrefix: 'Obs', area: 'Observation', count: 8 }
    ];

    for (const z of zones) {
      for (let i = 1; i <= z.count; i++) {
        const id = `${z.prefix}-${i}`;
        const label = `${z.labelPrefix}-${i}`;
        await db.collection('beds').doc(id).set({
          id,
          departmentId: 'dept-er',
          area: z.area,
          label,
          code: label,
          name: label,
          status: 'Available',
          patientId: null,
          patientName: null,
          triage: null,
          updatedAt: FieldValue.serverTimestamp()
        });
      }
    }
    console.log('Initialized 28 default ER beds (Resus 1-4, Red 1-6, Yellow 1-10, Obs 1-8).');
  }
}

async function main() {
  const email = (process.env.SUPER_ADMIN_EMAIL || 'admin@indexhospital.org').trim().toLowerCase();
  const password = process.env.SUPER_ADMIN_PASSWORD || 'IndexAdmin@2026';
  const name = process.env.SUPER_ADMIN_NAME || 'Super Admin (Index Hospital)';
  const mobile = process.env.SUPER_ADMIN_MOBILE || '+91 98260 00001';

  let uid: string;
  try {
    const existing = await auth.getUserByEmail(email);
    uid = existing.uid;
    await auth.updateUser(uid, {
      password,
      displayName: name,
      disabled: false
    });
    console.log(`Updated existing Admin Auth user for ${email}: ${uid}`);
  } catch {
    const created = await auth.createUser({
      email,
      password,
      displayName: name,
      disabled: false
    });
    uid = created.uid;
    console.log(`Created Admin Auth user: ${uid}`);
  }

  await auth.setCustomUserClaims(uid, {
    role: 'superAdmin',
    departmentId: 'ALL'
  });

  await db.collection('users').doc(uid).set(
    {
      uid,
      name,
      email,
      mobile,
      role: 'superAdmin',
      designation: 'Super Admin',
      roleTitle: 'Super Administrator',
      qualification: 'Hospital Administration',
      departmentId: 'ALL',
      shift: 'All',
      active: true,
      mustChangePassword: false,
      fcmTokens: [],
      language: 'en',
      theme: 'light',
      createdBy: 'bootstrap-script',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    },
    { merge: true }
  );

  await ensureDefaultErDepartment();

  console.log('\n====================================================');
  console.log('Admin Panel Access Provisioned for index-5a2b0!');
  console.log(`  Admin Login URL : /admin/login`);
  console.log(`  Admin Email     : ${email}`);
  console.log(`  Fixed Password  : ${password}`);
  console.log('====================================================\n');
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Bootstrap failed:', err);
    process.exit(1);
  });
