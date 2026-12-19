import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { parseInput } from '../schemas';

export const TARIFF_LOOKUP_MASTER = [
  { code: 'OPD-GEN', label: 'General OPD Consultation', department: 'Medicine', cash: 400, tpa: 600, pmjay: 300, cghs: 350 },
  { code: 'OPD-SUP', label: 'Super-Speciality Consultation', department: 'Cardiology / Neuro', cash: 900, tpa: 1200, pmjay: 500, cghs: 600 },
  { code: 'BED-GEN', label: 'General Ward Bed / Day', department: 'IPD', cash: 1800, tpa: 2500, pmjay: 1500, cghs: 1600 },
  { code: 'BED-PVT', label: 'Private Deluxe Room / Day', department: 'IPD', cash: 6500, tpa: 7500, pmjay: 3500, cghs: 4000 },
  { code: 'BED-ICU', label: 'ICU Bed / Day (excl. ventilator)', department: 'Critical Care', cash: 9500, tpa: 12000, pmjay: 5400, cghs: 6500 },
  { code: 'ER-REG', label: 'Emergency Triage & Registration', department: 'Emergency', cash: 750, tpa: 1000, pmjay: 500, cghs: 550 }
];

export function formatPassCode(seq: number, type: 'VISITOR' | 'ATTENDANT'): string {
  return `${type === 'ATTENDANT' ? 'ATT' : 'VIS'}-${new Date().getFullYear()}-${String(seq).padStart(5, '0')}`;
}

export function isPassActive(validUntilIso: string, nowIso = new Date().toISOString()): boolean {
  return validUntilIso >= nowIso;
}

const createVisitSchema = z.object({
  uhid: z.string().trim().min(1),
  patientName: z.string().trim().min(1),
  visitType: z.enum(['OPD', 'IPD', 'DAYCARE']),
  departmentId: z.string().trim().min(1),
  doctorName: z.string().trim().default('Duty Doctor'),
  payerType: z.enum(['Cash', 'Corporate', 'TPA', 'PM-JAY', 'CGHS/ECHS']).default('Cash'),
  idType: z.enum(['None', 'Aadhaar', 'PAN', 'DrivingLicence', 'Passport']).default('None'),
  aadhaarLast4: z.string().regex(/^[0-9]{4}$/, 'Store last 4 digits of Aadhaar only').optional().or(z.literal('')),
  idS3Ref: z.string().trim().max(200).optional().default('')
});

const issuePassSchema = z.object({
  passType: z.enum(['VISITOR', 'ATTENDANT']),
  holderName: z.string().trim().min(2),
  mobile: z.string().trim().min(8).max(15),
  patientUhid: z.string().trim().min(1),
  wardOrRoom: z.string().trim().min(1),
  validHours: z.number().int().min(1).max(168).default(24)
});

const enquiryCallSchema = z.object({
  kind: z.enum(['enquiry', 'call_log']),
  callerName: z.string().trim().min(2),
  mobile: z.string().trim().min(8).max(15),
  topic: z.string().trim().min(2).max(200),
  department: z.string().trim().default('General'),
  callbackDueAt: z.string().trim().optional().default(''),
  status: z.enum(['open', 'callback_scheduled', 'resolved']).default('open')
});

export async function handleFoCreateVisit(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(createVisitSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('frontOfficeVisits').doc();
  await ref.set({
    id: ref.id,
    ...data,
    status: 'registered',
    departmentId: data.departmentId,
    createdBy: caller.uid,
    createdByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: 'dept-front',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'FO_VISIT_CREATED',
    entity: 'frontOfficeVisits',
    entityId: ref.id,
    uhid: data.uhid,
    requestId: ctx.requestId,
    details: `${data.visitType} visit (${data.payerType}) for ${data.uhid}`
  });

  return { visitId: ref.id, status: 'registered' };
}

export async function handleFoIssuePass(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(issuePassSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('visitorPasses').doc();
  const seq = Date.now() % 100000;
  const passCode = formatPassCode(seq, data.passType);
  const validUntil = new Date(Date.now() + data.validHours * 3600000).toISOString();

  await ref.set({
    id: ref.id,
    passCode,
    ...data,
    validUntil,
    active: true,
    departmentId: 'dept-front',
    issuedBy: caller.uid,
    issuedByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });

  return { passId: ref.id, passCode, validUntil };
}

export async function handleFoLogEnquiryOrCall(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(enquiryCallSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('frontOfficeEnquiries').doc();
  await ref.set({
    id: ref.id,
    ...data,
    departmentId: 'dept-front',
    loggedBy: caller.uid,
    loggedByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });

  return { entryId: ref.id, status: data.status };
}
