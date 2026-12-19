import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { RpcError } from '../errors';
import { parseInput } from '../schemas';

export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';
export type BloodComponent = 'PRBC' | 'FFP' | 'Platelets' | 'Cryo';

const SHELF_LIFE_DAYS: Record<BloodComponent, number> = {
  PRBC: 42,
  FFP: 365,
  Platelets: 5,
  Cryo: 365
};

export function computeComponentExpiry(donationDateIso: string, component: BloodComponent): string {
  const d = new Date(`${donationDateIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  d.setUTCDate(d.getUTCDate() + SHELF_LIFE_DAYS[component]);
  return d.toISOString().slice(0, 10);
}

export function isBloodGroupCompatible(donor: BloodGroup, recipient: BloodGroup): boolean {
  const rbcCompat: Record<BloodGroup, BloodGroup[]> = {
    'O-': ['O-'],
    'O+': ['O-', 'O+'],
    'A-': ['O-', 'A-'],
    'A+': ['O-', 'O+', 'A-', 'A+'],
    'B-': ['O-', 'B-'],
    'B+': ['O-', 'O+', 'B-', 'B+'],
    'AB-': ['O-', 'A-', 'B-', 'AB-'],
    'AB+': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+']
  };
  return Boolean(rbcCompat[recipient]?.includes(donor));
}

export function isScreeningClear(screening: {
  hiv: string;
  hbv: string;
  hcv: string;
  syphilis: string;
  malaria: string;
}): boolean {
  return Object.values(screening).every((v) => v === 'non_reactive');
}

const bloodGroupEnum = z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']);

const registerDonationSchema = z.object({
  donorName: z.string().trim().min(2),
  age: z.number().int().min(18).max(65),
  mobile: z.string().trim().min(8).max(15),
  bloodGroup: bloodGroupEnum,
  donationDate: z.string().trim().min(8),
  bagNo: z.string().trim().min(3),
  volumeMl: z.number().min(250).max(500).default(350),
  screening: z.object({
    hiv: z.enum(['non_reactive', 'reactive']),
    hbv: z.enum(['non_reactive', 'reactive']),
    hcv: z.enum(['non_reactive', 'reactive']),
    syphilis: z.enum(['non_reactive', 'reactive']),
    malaria: z.enum(['non_reactive', 'reactive'])
  }),
  separateComponents: z.array(z.enum(['PRBC', 'FFP', 'Platelets', 'Cryo'])).default(['PRBC', 'FFP'])
});

const issueUnitSchema = z.object({
  unitId: z.string().trim().min(1),
  patientUhid: z.string().trim().min(1),
  patientName: z.string().trim().min(1),
  recipientGroup: bloodGroupEnum,
  crossMatchStatus: z.enum(['compatible', 'incompatible']),
  indication: z.string().trim().min(2).max(200)
});

const returnUnitSchema = z.object({
  unitId: z.string().trim().min(1),
  reason: z.string().trim().min(3).max(200),
  quarantine: z.boolean().default(true)
});

const reactionSchema = z.object({
  unitId: z.string().trim().min(1),
  patientUhid: z.string().trim().min(1),
  reactionType: z.enum(['febrile', 'allergic', 'haemolytic', 'taco', 'trali', 'other']),
  severity: z.enum(['mild', 'moderate', 'severe']),
  symptoms: z.string().trim().min(3).max(600),
  actionTaken: z.string().trim().min(3).max(600)
});

export async function handleBloodRegisterDonation(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(registerDonationSchema, raw);
  const { adminDb } = ensureAdmin();

  const clear = isScreeningClear(data.screening);
  const donorRef = adminDb.collection('bloodDonors').doc();
  const batch = adminDb.batch();

  batch.set(donorRef, {
    id: donorRef.id,
    donorName: data.donorName,
    age: data.age,
    mobile: data.mobile,
    bloodGroup: data.bloodGroup,
    donationDate: data.donationDate,
    bagNo: data.bagNo,
    volumeMl: data.volumeMl,
    screening: data.screening,
    screeningClear: clear,
    departmentId: 'dept-bloodbank',
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp()
  });

  const createdUnits: string[] = [];
  if (clear) {
    for (const comp of data.separateComponents) {
      const unitRef = adminDb.collection('bloodUnits').doc();
      const expiryDate = computeComponentExpiry(data.donationDate, comp);
      createdUnits.push(unitRef.id);
      batch.set(unitRef, {
        id: unitRef.id,
        donorId: donorRef.id,
        bagNo: `${data.bagNo}-${comp}`,
        bloodGroup: data.bloodGroup,
        component: comp,
        collectionDate: data.donationDate,
        expiryDate,
        status: 'available',
        departmentId: 'dept-bloodbank',
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      });
    }
  }

  await batch.commit();

  await writeAuditLog(adminDb, {
    departmentId: 'dept-bloodbank',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: clear ? 'BLOOD_DONATION_SEPARATED' : 'BLOOD_DONATION_DISCARDED_TTI',
    entity: 'bloodDonors',
    entityId: donorRef.id,
    requestId: ctx.requestId,
    details: `Bag ${data.bagNo} (${data.bloodGroup}) • ${clear ? `${createdUnits.length} components released` : 'TTI reactive — quarantined'}`
  });

  return { donorId: donorRef.id, screeningClear: clear, unitIds: createdUnits };
}

export async function handleBloodIssueUnit(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(issueUnitSchema, raw);
  const { adminDb } = ensureAdmin();

  if (data.crossMatchStatus !== 'compatible') {
    throw new RpcError('failed-precondition', 'Cannot issue unit with incompatible cross-match.');
  }

  const unitRef = adminDb.collection('bloodUnits').doc(data.unitId);
  const issuedUnit = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(unitRef);
    if (!snap.exists) throw new RpcError('not-found', 'Blood unit not found.');
    const unit = snap.data()!;
    if (unit.status !== 'available') {
      throw new RpcError('failed-precondition', `Unit is not available (current: ${unit.status}).`);
    }
    const today = new Date().toISOString().slice(0, 10);
    if (unit.expiryDate && unit.expiryDate < today) {
      throw new RpcError('failed-precondition', `Unit expired on ${unit.expiryDate}.`);
    }
    if (!isBloodGroupCompatible(unit.bloodGroup as BloodGroup, data.recipientGroup as BloodGroup)) {
      throw new RpcError('failed-precondition', `ABO/Rh mismatch: donor ${unit.bloodGroup} -> recipient ${data.recipientGroup}.`);
    }
    tx.update(unitRef, {
      status: 'issued',
      issuedToUhid: data.patientUhid,
      issuedToName: data.patientName,
      recipientGroup: data.recipientGroup,
      indication: data.indication,
      issuedBy: caller.uid,
      issuedAt: new Date().toISOString(),
      updatedAt: FieldValue.serverTimestamp()
    });
    return unit;
  });

  await writeAuditLog(adminDb, {
    departmentId: 'dept-bloodbank',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'BLOOD_UNIT_ISSUED',
    entity: 'bloodUnits',
    entityId: data.unitId,
    uhid: data.patientUhid,
    requestId: ctx.requestId,
    details: `Issued ${issuedUnit.bagNo} (${issuedUnit.bloodGroup}) to ${data.patientUhid} (${data.recipientGroup})`
  });

  return { unitId: data.unitId, status: 'issued', bagNo: issuedUnit.bagNo };
}

export async function handleBloodReturnUnit(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(returnUnitSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('bloodUnits').doc(data.unitId);
  await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new RpcError('not-found', 'Blood unit not found.');
    if (snap.data()!.status !== 'issued') {
      throw new RpcError('failed-precondition', 'Only issued units can be returned.');
    }
    tx.update(ref, {
      status: data.quarantine ? 'quarantined' : 'available',
      returnReason: data.reason,
      returnedBy: caller.uid,
      returnedAt: new Date().toISOString(),
      updatedAt: FieldValue.serverTimestamp()
    });
  });

  return { unitId: data.unitId, status: data.quarantine ? 'quarantined' : 'available' };
}

export async function handleBloodLogReaction(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(reactionSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('bloodReactions').doc();
  await ref.set({
    id: ref.id,
    ...data,
    reportedBy: caller.uid,
    reportedByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });

  await adminDb.collection('notifications').add({
    departmentId: 'dept-bloodbank',
    type: 'TRANSFUSION_REACTION',
    severity: data.severity === 'severe' ? 'CRITICAL' : 'HIGH',
    uhid: data.patientUhid,
    message: `Transfusion reaction (${data.reactionType}/${data.severity}) for unit ${data.unitId}`,
    read: false,
    createdAt: FieldValue.serverTimestamp()
  });

  return { reactionId: ref.id };
}
