import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
  RulesTestEnvironment
} from '@firebase/rules-unit-testing';
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection } from 'firebase/firestore';

let testEnv: RulesTestEnvironment;
const RULES_PATH = resolve(process.cwd(), 'firestore.rules');

const validPatientDoc = (dept = 'dept-er', createdBy = 'staff-er-1', overrides: Record<string, any> = {}) => ({
  departmentId: dept,
  erNumber: 'ER-2026-000101',
  demographics: {
    name: 'Test Patient',
    age: 45,
    sex: 'Male',
    mobile: '9826011111',
    address: 'Indore, MP',
    aadhaarLast4: '4321',
    attendant: { name: 'Relative', relation: 'Son', mobile: '9826022222' },
    abha: null
  },
  arrival: { dateTime: new Date().toISOString(), mode: 'Walk-in', referredFrom: 'Self' },
  clinical: { chiefComplaint: 'Chest pain', hpi: '2 hours', allergies: [], comorbidities: [] },
  mlc: { isMlc: false },
  triage: 'Red',
  status: 'Critical',
  bed: 'Resus 1',
  assignedPgUid: 'pg-er-1',
  consultant: 'Dr. Consultant',
  initialVitals: { bp: '90/60', pulse: 120, spo2: 91, temp: 98.4, rr: 24 },
  provisionalDiagnosis: 'ACS',
  attachments: [],
  outcome: null,
  isClosed: false,
  isDeleted: false,
  consentGiven: true,
  consentBy: 'Relative',
  createdBy,
  ...overrides
});

describe('IndexHMS Firestore Security Rules (5 Roles x Dept x Collections)', () => {
  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: 'demo-index-hms-test',
      firestore: {
        rules: readFileSync(RULES_PATH, 'utf8'),
        host: '127.0.0.1',
        port: 8080
      }
    });
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'users', 'super-1'), { uid: 'super-1', role: 'superAdmin', departmentId: 'ALL', active: true });
      await setDoc(doc(db, 'users', 'hod-er-1'), { uid: 'hod-er-1', role: 'hod', departmentId: 'dept-er', active: true });
      await setDoc(doc(db, 'users', 'hod-ortho-1'), { uid: 'hod-ortho-1', role: 'hod', departmentId: 'dept-ortho', active: true });
      await setDoc(doc(db, 'users', 'cons-er-1'), { uid: 'cons-er-1', role: 'consultant', departmentId: 'dept-er', active: true });
      await setDoc(doc(db, 'users', 'pg-er-1'), { uid: 'pg-er-1', role: 'pg', departmentId: 'dept-er', active: true });
      await setDoc(doc(db, 'users', 'staff-er-1'), { uid: 'staff-er-1', role: 'staff', departmentId: 'dept-er', active: true });
      await setDoc(doc(db, 'users', 'disabled-1'), { uid: 'disabled-1', role: 'staff', departmentId: 'dept-er', active: false });
      await setDoc(doc(db, 'users', 'pharm-1'), { uid: 'pharm-1', role: 'staff', departmentId: 'dept-pharmacy', active: true });
      await setDoc(doc(db, 'users', 'lab-1'), { uid: 'lab-1', role: 'staff', departmentId: 'dept-lab', active: true });
      await setDoc(doc(db, 'users', 'nurse-med-a'), { uid: 'nurse-med-a', role: 'staff', departmentId: 'dept-med', active: true });
      await setDoc(doc(db, 'users', 'nurse-surg-b'), { uid: 'nurse-surg-b', role: 'staff', departmentId: 'dept-surg', active: true });

      await setDoc(doc(db, 'departments', 'dept-er'), { id: 'dept-er', name: 'ER', code: 'ER', active: true });
      await setDoc(doc(db, 'departments', 'dept-ortho'), { id: 'dept-ortho', name: 'Ortho', code: 'ORTHO', active: true });

      await setDoc(doc(db, 'patients', 'p-er-1'), validPatientDoc('dept-er', 'staff-er-1'));
      await setDoc(doc(db, 'patients', 'p-er-closed'), validPatientDoc('dept-er', 'staff-er-1', { isClosed: true, status: 'Discharged' }));
      await setDoc(doc(db, 'patients', 'p-ortho-1'), validPatientDoc('dept-ortho', 'hod-ortho-1'));

      await setDoc(doc(db, 'encounters', 'enc-er-1'), { id: 'enc-er-1', uhid: 'IDX-2612-000001', departmentId: 'dept-er', type: 'ER', isClosed: false, createdBy: 'pg-er-1' });
      await setDoc(doc(db, 'encounters', 'enc-ortho-1'), { id: 'enc-ortho-1', uhid: 'IDX-2612-000002', departmentId: 'dept-ortho', type: 'OPD', isClosed: false, createdBy: 'hod-ortho-1' });

      await setDoc(doc(db, 'wardStats', 'ward-er-main'), { wardId: 'ward-er-main', departmentId: 'dept-er', total: 40, available: 40, occupied: 0 });
      await setDoc(doc(db, 'hospitalStats', 'census'), { total: 1500, available: 1500, occupied: 0 });
      await setDoc(doc(db, 'auditLogs', 'log-er-1'), { departmentId: 'dept-er', action: 'TEST', actorUid: 'super-1' });
      await setDoc(doc(db, 'auditLogs', 'log-ortho-1'), { departmentId: 'dept-ortho', action: 'TEST', actorUid: 'super-1' });
      await setDoc(doc(db, 'mergeLogs', 'm-1'), { primaryUhid: 'IDX-2612-000001', duplicateUhid: 'IDX-2612-000009' });
      await setDoc(doc(db, 'patients/p-er-1/attachments', 'att-1'), { departmentId: 'dept-er', status: 'active', uploadedBy: { uid: 'staff-er-1' } });
      await setDoc(doc(db, 'patients/p-er-1/attachments', 'att-del'), { departmentId: 'dept-er', status: 'deleted', uploadedBy: { uid: 'staff-er-1' } });

      // Clinical module fixtures
      await setDoc(doc(db, 'publicOpdQueue', 'dept-med'), { departmentId: 'dept-med', nowServing: [{ token: 'MED-001', room: 'OPD-1' }], waiting: [] });
      await setDoc(doc(db, 'opdConsults', 'c-1'), { departmentId: 'dept-med', uhid: 'IDX-2612-000001', rxItems: [{ name: 'Paracetamol' }] });
      await setDoc(doc(db, 'ipdAdmissions', 'adm-med-1'), { departmentId: 'dept-med', grantedDepts: ['dept-med'], uhid: 'IDX-2612-000001' });
      await setDoc(doc(db, 'ipdAdmissions', 'adm-surg-1'), { departmentId: 'dept-surg', grantedDepts: ['dept-surg'], uhid: 'IDX-2612-000002' });
      await setDoc(doc(db, 'ipdAdmissions', 'adm-surg-consult'), { departmentId: 'dept-surg', grantedDepts: ['dept-surg', 'dept-med'], uhid: 'IDX-2612-000003' });
      await setDoc(doc(db, 'ipdRounds', 'rnd-1'), { departmentId: 'dept-med', grantedDepts: ['dept-med'], soap: { assessment: 'Improving' } });
      await setDoc(doc(db, 'pharmacyDispenses', 'ph-d-1'), { departmentId: 'dept-pharmacy', orderId: 'rx-1', qty: 10 });
      await setDoc(doc(db, 'labOrders', 'lab-1'), { departmentId: 'dept-med', testCode: 'LOINC-718-7', status: 'ordered' });
    });
  });

  const ctxFor = (uid: string, role: string, departmentId: string, permissions: string[] = []) =>
    testEnv.authenticatedContext(uid, { role, departmentId, permissions }).firestore();

  it('HOD of dept A cannot read or write dept B patients, encounters, or audit logs', async () => {
    const hodEr = ctxFor('hod-er-1', 'hod', 'dept-er');
    await assertSucceeds(getDoc(doc(hodEr, 'patients', 'p-er-1')));
    await assertFails(getDoc(doc(hodEr, 'patients', 'p-ortho-1')));
    await assertFails(setDoc(doc(hodEr, 'patients', 'p-ortho-hack'), validPatientDoc('dept-ortho', 'hod-er-1')));
    await assertFails(getDoc(doc(hodEr, 'encounters', 'enc-ortho-1')));
    await assertFails(updateDoc(doc(hodEr, 'encounters', 'enc-ortho-1'), { status: 'Completed' }));
    await assertSucceeds(getDoc(doc(hodEr, 'auditLogs', 'log-er-1')));
    await assertFails(getDoc(doc(hodEr, 'auditLogs', 'log-ortho-1')));
  });

  it('Consultant cannot create an HOD directly or via provisioning queue', async () => {
    const consEr = ctxFor('cons-er-1', 'consultant', 'dept-er');
    // Direct user creation is ALWAYS denied for all clients
    await assertFails(setDoc(doc(consEr, 'users', 'new-hod'), { role: 'hod', departmentId: 'dept-er', active: true }));
    // Chain-of-control rule on userProvisionRequests
    await assertFails(
      setDoc(doc(consEr, 'userProvisionRequests', 'req-bad'), {
        requestedBy: 'cons-er-1',
        targetRole: 'hod',
        departmentId: 'dept-er'
      })
    );
    await assertSucceeds(
      setDoc(doc(consEr, 'userProvisionRequests', 'req-ok'), {
        requestedBy: 'cons-er-1',
        targetRole: 'pg',
        departmentId: 'dept-er'
      })
    );
    // PG and Staff cannot request any user creation
    const pgEr = ctxFor('pg-er-1', 'pg', 'dept-er');
    await assertFails(
      setDoc(doc(pgEr, 'userProvisionRequests', 'req-pg'), {
        requestedBy: 'pg-er-1',
        targetRole: 'staff',
        departmentId: 'dept-er'
      })
    );
  });

  it('Deactivated user is locked out immediately even with valid JWT claims', async () => {
    const disabled = ctxFor('disabled-1', 'staff', 'dept-er');
    await assertFails(getDoc(doc(disabled, 'patients', 'p-er-1')));
    await assertFails(getDoc(doc(disabled, 'hospitalStats', 'census')));
    await assertFails(setDoc(doc(disabled, 'patients', 'p-bad'), validPatientDoc('dept-er', 'disabled-1')));
  });

  it('Nobody (not even superAdmin or staff) can write auditLogs, mergeLogs, wardStats, hospitalStats, rateLimits, or attachments', async () => {
    const staffEr = ctxFor('staff-er-1', 'staff', 'dept-er');
    const superAdmin = ctxFor('super-1', 'superAdmin', 'ALL');

    await assertFails(setDoc(doc(staffEr, 'auditLogs', 'a1'), { action: 'FORGE' }));
    await assertFails(setDoc(doc(superAdmin, 'auditLogs', 'a2'), { action: 'FORGE' }));
    await assertFails(setDoc(doc(superAdmin, 'mergeLogs', 'm2'), { reason: 'FORGE' }));
    await assertFails(setDoc(doc(superAdmin, 'wardStats', 'ward-er-main'), { occupied: 99 }));
    await assertFails(setDoc(doc(superAdmin, 'hospitalStats', 'census'), { occupied: 99 }));
    await assertFails(setDoc(doc(superAdmin, 'rateLimits', 'rl-1'), { count: 0 }));
    await assertFails(setDoc(doc(superAdmin, 'patients/p-er-1/attachments', 'att-x'), { status: 'active' }));
  });

  it('Rejects full 12-digit Aadhaar storage on patients', async () => {
    const staffEr = ctxFor('staff-er-1', 'staff', 'dept-er');
    await assertFails(
      setDoc(
        doc(staffEr, 'patients', 'p-full-aadhaar'),
        validPatientDoc('dept-er', 'staff-er-1', {
          demographics: { name: 'Bad', age: 30, sex: 'Male', aadhaar: '123456789012' }
        })
      )
    );
    await assertFails(
      setDoc(
        doc(staffEr, 'patients', 'p-bad-last4'),
        validPatientDoc('dept-er', 'staff-er-1', {
          demographics: { name: 'Bad', age: 30, sex: 'Male', aadhaarLast4: '123456789012' }
        })
      )
    );
  });

  it('Enforces append-only subcollections and deleted-attachment visibility', async () => {
    const staffEr = ctxFor('staff-er-1', 'staff', 'dept-er');
    const hodEr = ctxFor('hod-er-1', 'hod', 'dept-er');
    const vRef = doc(collection(staffEr, 'patients/p-er-1/vitals'));
    await assertSucceeds(setDoc(vRef, { pulse: 84, recordedBy: 'staff-er-1' }));
    await assertFails(updateDoc(vRef, { pulse: 99 }));
    await assertFails(deleteDoc(vRef));
    await assertFails(getDoc(doc(staffEr, 'patients/p-er-1/attachments', 'att-del')));
    await assertSucceeds(getDoc(doc(hodEr, 'patients/p-er-1/attachments', 'att-del')));
  });

  it('Pharmacy cannot read clinical notes/consults/rounds and can read only pharmacy collections', async () => {
    const pharm = ctxFor('pharm-1', 'staff', 'dept-pharmacy');
    await assertSucceeds(getDoc(doc(pharm, 'pharmacyDispenses', 'ph-d-1')));
    await assertFails(getDoc(doc(pharm, 'opdConsults', 'c-1')));
    await assertFails(getDoc(doc(pharm, 'ipdRounds', 'rnd-1')));
    await assertFails(getDoc(doc(pharm, 'ipdAdmissions', 'adm-med-1')));
  });

  it('Lab cannot read prescriptions/consults or pharmacy dispenses beyond lab orders', async () => {
    const lab = ctxFor('lab-1', 'staff', 'dept-lab');
    await assertSucceeds(getDoc(doc(lab, 'labOrders', 'lab-1')));
    await assertFails(getDoc(doc(lab, 'opdConsults', 'c-1')));
    await assertFails(getDoc(doc(lab, 'pharmacyDispenses', 'ph-d-1')));
  });

  it('Nurse from Ward A cannot open Ward B chart without transfer/consult grant', async () => {
    const nurseMed = ctxFor('nurse-med-a', 'staff', 'dept-med');
    await assertSucceeds(getDoc(doc(nurseMed, 'ipdAdmissions', 'adm-med-1')));
    await assertFails(getDoc(doc(nurseMed, 'ipdAdmissions', 'adm-surg-1')));
    await assertSucceeds(getDoc(doc(nurseMed, 'ipdAdmissions', 'adm-surg-consult')));
  });

  it('Signed note is immutable while append-only addendum succeeds; public TV queue is read-only', async () => {
    const nurseMed = ctxFor('nurse-med-a', 'staff', 'dept-med');
    await assertFails(updateDoc(doc(nurseMed, 'ipdRounds', 'rnd-1'), { soap: { assessment: 'TAMPERED' } }));
    await assertFails(deleteDoc(doc(nurseMed, 'ipdRounds', 'rnd-1')));
    await assertSucceeds(setDoc(doc(collection(nurseMed, 'ipdRounds/rnd-1/addenda')), { text: 'Addendum note', reason: 'Clarification', createdBy: 'nurse-med-a' }));

    const anon = testEnv.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(anon, 'publicOpdQueue', 'dept-med')));
    await assertFails(setDoc(doc(anon, 'publicOpdQueue', 'dept-med'), { hacked: true }));
  });

  it('Blocks ALL 15 non-clinical/admin/facility logins from reading clinical notes', async () => {
    const nonClinicalPersonas = [
      ['rec-1', 'dept-front'],
      ['bill-1', 'dept-bill'],
      ['tpa-1', 'dept-tpa'],
      ['acct-1', 'dept-accounts'],
      ['crm-1', 'dept-crm'],
      ['mkt-1', 'dept-mkt'],
      ['hr-1', 'dept-hr'],
      ['store-1', 'dept-stores'],
      ['bme-1', 'dept-biomed'],
      ['hk-1', 'dept-hk'],
      ['sec-1', 'dept-security'],
      ['mrd-1', 'dept-mrd'],
      ['qual-1', 'dept-quality'],
      ['it-1', 'dept-it'],
      ['md-1', 'dept-admin']
    ];

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      for (const [uid, dept] of nonClinicalPersonas) {
        await setDoc(doc(db, 'users', uid), { uid, role: uid === 'md-1' ? 'hod' : 'staff', departmentId: dept, active: true });
      }
      await setDoc(doc(db, 'patients/p-er-1/notes', 'note-1'), { text: 'Confidential ER note', createdBy: 'pg-er-1' });
    });

    for (const [uid, dept] of nonClinicalPersonas) {
      const client = ctxFor(uid, uid === 'md-1' ? 'hod' : 'staff', dept);
      await assertFails(getDoc(doc(client, 'opdConsults', 'c-1')));
      await assertFails(getDoc(doc(client, 'ipdRounds', 'rnd-1')));
      await assertFails(getDoc(doc(client, 'patients/p-er-1/notes', 'note-1')));
    }
  });
});
