import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { RpcError } from '../errors';
import { parseInput } from '../schemas';

/**
 * Indian medical-record retention minimums (years).
 * DPDP deletion/anonymisation MUST respect statutory healthcare retention periods.
 */
export const RETENTION_POLICY_YEARS = {
  opd: 3,
  clinical_ipd: 3,
  clinical_mlc: 10,
  paediatric: 21,
  billing_gst: 8,
  audit_log: 7,
  marketing_lead: 1
} as const;

export type RecordRetentionType = keyof typeof RETENTION_POLICY_YEARS;

export const SENSITIVE_FIELDS = ['hivStatus', 'psychiatricNotes', 'mlc', 'abha'] as const;

export function canDeleteOrAnonymise(
  recordType: RecordRetentionType,
  recordDateIso: string,
  nowIso = new Date().toISOString()
): { allowed: boolean; retainUntilIso: string; reason: string } {
  const start = new Date(recordDateIso);
  const retainUntil = new Date(start);
  retainUntil.setUTCFullYear(retainUntil.getUTCFullYear() + RETENTION_POLICY_YEARS[recordType]);
  const retainUntilIso = retainUntil.toISOString().slice(0, 10);
  const allowed = nowIso.slice(0, 10) >= retainUntilIso;
  return {
    allowed,
    retainUntilIso,
    reason: allowed
      ? `Retention period (${RETENTION_POLICY_YEARS[recordType]}y) elapsed; safe to anonymise.`
      : `Protected under retention law until ${retainUntilIso} (${RETENTION_POLICY_YEARS[recordType]} years).`
  };
}

export function canReadSensitiveField(caller: { role: string; permissions: string[] }): boolean {
  return caller.role === 'superAdmin' || caller.permissions.includes('sensitive.view');
}

const consentSchema = z.object({
  uhid: z.string().trim().min(1),
  purpose: z.enum(['treatment', 'marketing', 'research']),
  granted: z.boolean(),
  channel: z.enum(['digital_tablet', 'paper_scan', 'portal']).default('digital_tablet'),
  capturedByName: z.string().trim().default('')
});

const dataRequestSchema = z.object({
  uhid: z.string().trim().min(1),
  requestType: z.enum(['access', 'correction', 'erasure', 'withdraw_consent']),
  recordType: z.enum(['opd', 'clinical_ipd', 'clinical_mlc', 'paediatric', 'billing_gst', 'audit_log', 'marketing_lead']).default('clinical_ipd'),
  recordDateIso: z.string().trim().min(8),
  details: z.string().trim().min(4).max(500)
});

export async function handleDpdpRecordConsent(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(consentSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('dpdpConsents').doc();
  await ref.set({
    id: ref.id,
    ...data,
    action: data.granted ? 'GRANTED' : 'WITHDRAWN',
    recordedBy: caller.uid,
    recordedAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: caller.departmentId || 'dept-quality',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: data.granted ? 'DPDP_CONSENT_GRANTED' : 'DPDP_CONSENT_WITHDRAWN',
    entity: 'dpdpConsents',
    entityId: ref.id,
    uhid: data.uhid,
    requestId: ctx.requestId,
    details: `Purpose: ${data.purpose} (${data.granted ? 'granted' : 'withdrawn'})`
  });

  return { consentId: ref.id, purpose: data.purpose, granted: data.granted };
}

export async function handleDpdpDataRequest(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(dataRequestSchema, raw);
  const { adminDb } = ensureAdmin();

  const retentionCheck =
    data.requestType === 'erasure'
      ? canDeleteOrAnonymise(data.recordType, data.recordDateIso)
      : { allowed: true, retainUntilIso: '', reason: 'Non-erasure request logged.' };

  const ref = adminDb.collection('dpdpDataRequests').doc();
  const status = data.requestType === 'erasure' && !retentionCheck.allowed ? 'blocked_statutory_retention' : 'logged';
  await ref.set({
    id: ref.id,
    ...data,
    status,
    retentionCheck,
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp()
  });

  return { requestId: ref.id, status, retentionCheck };
}

const sensitiveReadSchema = z.object({
  uhid: z.string().trim().min(1),
  field: z.enum(SENSITIVE_FIELDS),
  reason: z.string().trim().min(5).max(300)
});

export async function handleSensitiveFieldAccessLog(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  if (!canReadSensitiveField(caller)) {
    throw new RpcError('permission-denied', 'Explicit sensitive.view permission required for HIV/psychiatric/MLC/ABHA access.', 403);
  }
  const data = parseInput(sensitiveReadSchema, raw);
  const { adminDb } = ensureAdmin();

  await writeAuditLog(adminDb, {
    departmentId: caller.departmentId || 'ALL',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: `SENSITIVE_FIELD_VIEW_${data.field.toUpperCase()}`,
    entity: 'patientsMaster',
    entityId: data.uhid,
    uhid: data.uhid,
    requestId: ctx.requestId,
    details: `Reason: ${data.reason}`
  });

  return { allowed: true, audited: true };
}
