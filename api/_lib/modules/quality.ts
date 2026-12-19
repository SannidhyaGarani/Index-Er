import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { parseInput } from '../schemas';

export function auditMrdCompleteness(rec: {
  hasConsent: boolean;
  hasDischargeSummary: boolean;
  hasIcd10Code: boolean;
  hasDoctorSignature: boolean;
}): { complete: boolean; missing: string[]; scorePct: number } {
  const checks: Array<[string, boolean]> = [
    ['Consent Form', rec.hasConsent],
    ['Discharge Summary', rec.hasDischargeSummary],
    ['ICD-10 Code', rec.hasIcd10Code],
    ['Doctor Sign-Off', rec.hasDoctorSignature]
  ];
  const missing = checks.filter(([, ok]) => !ok).map(([name]) => name);
  const scorePct = Math.round(((checks.length - missing.length) / checks.length) * 100);
  return { complete: missing.length === 0, missing, scorePct };
}

const qualityEntrySchema = z.object({
  section: z.enum(['mrd_audit', 'mrd_roi', 'nabh_indicator', 'incident_capa', 'sop_doc', 'compliance_dpdp']),
  title: z.string().trim().min(2).max(160),
  uhid: z.string().trim().optional().default(''),
  payload: z.record(z.string(), z.any()).default({})
});

const SECTION_COL: Record<string, string> = {
  mrd_audit: 'mrdRecords',
  mrd_roi: 'mrdRoiRequests',
  nabh_indicator: 'nabhIndicators',
  incident_capa: 'qualityIncidents',
  sop_doc: 'qualitySops',
  compliance_dpdp: 'complianceRegister'
};

export async function handleQualitySaveEntry(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(qualityEntrySchema, raw);
  const { adminDb } = ensureAdmin();

  if (data.section === 'mrd_audit') {
    data.payload.audit = auditMrdCompleteness({
      hasConsent: Boolean(data.payload.hasConsent),
      hasDischargeSummary: Boolean(data.payload.hasDischargeSummary),
      hasIcd10Code: Boolean(data.payload.hasIcd10Code),
      hasDoctorSignature: Boolean(data.payload.hasDoctorSignature)
    });
  }

  const col = SECTION_COL[data.section];
  const ref = adminDb.collection(col).doc();
  await ref.set({
    id: ref.id,
    section: data.section,
    uhid: data.uhid || null,
    title: data.title,
    ...data.payload,
    status: data.payload.status || 'open',
    departmentId: data.section.startsWith('mrd') ? 'dept-mrd' : 'dept-quality',
    createdBy: caller.uid,
    createdByName: caller.name,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });

  return { entryId: ref.id, collection: col, audit: data.payload.audit || null };
}
