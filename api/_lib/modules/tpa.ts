import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { RpcError } from '../errors';
import { parseInput } from '../schemas';

export const PAYER_MASTER = [
  { id: 'payer-pmjay', name: 'Ayushman Bharat PM-JAY', scheme: 'PM-JAY', avgTatDays: 21 },
  { id: 'payer-cghs', name: 'CGHS / ECHS', scheme: 'CGHS/ECHS', avgTatDays: 45 },
  { id: 'payer-star', name: 'Star Health TPA', scheme: 'TPA', avgTatDays: 14 },
  { id: 'payer-medi', name: 'Medi Assist TPA', scheme: 'TPA', avgTatDays: 18 },
  { id: 'payer-hdfc', name: 'HDFC ERGO Health', scheme: 'Corporate', avgTatDays: 12 }
];

export const GOV_SCHEME_PACKAGES = [
  { code: 'PMJAY-S01', scheme: 'PM-JAY', procedure: 'Laparoscopic Cholecystectomy', rate: 22000 },
  { code: 'PMJAY-C04', scheme: 'PM-JAY', procedure: 'PTCA (Single Stent)', rate: 65000 },
  { code: 'CGHS-O12', scheme: 'CGHS/ECHS', procedure: 'Total Knee Replacement (Unilateral)', rate: 112000 }
];

export function computeSettlementReconciliation(params: {
  claimedAmount: number;
  settledAmount: number;
  tdsDeducted?: number;
  disallowedAmount?: number;
}) {
  const tds = params.tdsDeducted || 0;
  const disallowed = params.disallowedAmount || 0;
  const shortPayment = Number((params.claimedAmount - params.settledAmount - tds - disallowed).toFixed(2));
  return { claimedAmount: params.claimedAmount, settledAmount: params.settledAmount, tds, disallowed, shortPayment };
}

export function computeClaimAgeingBuckets(
  claims: Array<{ submittedAtIso: string; status: string }>,
  nowIso = new Date().toISOString()
) {
  const nowMs = new Date(nowIso).getTime();
  const buckets = { '0-30': 0, '31-60': 0, '61-90': 0, '90+': 0 };
  for (const c of claims) {
    if (c.status === 'settled' || c.status === 'rejected') continue;
    const days = Math.max(0, Math.floor((nowMs - new Date(c.submittedAtIso).getTime()) / 86400000));
    if (days <= 30) buckets['0-30'] += 1;
    else if (days <= 60) buckets['31-60'] += 1;
    else if (days <= 90) buckets['61-90'] += 1;
    else buckets['90+'] += 1;
  }
  return buckets;
}

const createClaimSchema = z.object({
  uhid: z.string().trim().min(1),
  patientName: z.string().trim().min(1),
  payerName: z.string().trim().min(2),
  scheme: z.enum(['TPA', 'Corporate', 'PM-JAY', 'CGHS/ECHS']).default('TPA'),
  policyNo: z.string().trim().min(2),
  packageCode: z.string().trim().optional().default(''),
  estimatedAmount: z.number().min(1),
  docsS3Keys: z.array(z.string()).default([])
});

const updateClaimSchema = z.object({
  claimId: z.string().trim().min(1),
  status: z.enum(['preauth_requested', 'preauth_approved', 'enhancement_requested', 'claim_submitted', 'query_raised', 'settled', 'rejected']),
  approvedAmount: z.number().min(0).optional(),
  claimedAmount: z.number().min(0).optional(),
  settledAmount: z.number().min(0).optional(),
  tdsDeducted: z.number().min(0).optional(),
  disallowedAmount: z.number().min(0).optional(),
  note: z.string().trim().max(400).optional().default('')
});

export async function handleTpaCreateClaim(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(createClaimSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('tpaClaims').doc();
  const claimNo = `CLM-${new Date().getFullYear()}-${ref.id.slice(0, 6).toUpperCase()}`;
  await ref.set({
    id: ref.id,
    claimNo,
    ...data,
    status: 'preauth_requested',
    approvedAmount: 0,
    claimedAmount: data.estimatedAmount,
    settledAmount: 0,
    submittedAtIso: new Date().toISOString(),
    departmentId: 'dept-tpa',
    createdBy: caller.uid,
    createdByName: caller.name,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: 'dept-tpa',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'TPA_PREAUTH_CREATED',
    entity: 'tpaClaims',
    entityId: ref.id,
    uhid: data.uhid,
    requestId: ctx.requestId,
    details: `${claimNo} • ${data.payerName} (${data.scheme}) ₹${data.estimatedAmount}`
  });

  return { claimId: ref.id, claimNo, status: 'preauth_requested' };
}

export async function handleTpaUpdateClaim(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(updateClaimSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('tpaClaims').doc(data.claimId);
  const snap = await ref.get();
  if (!snap.exists) throw new RpcError('not-found', 'TPA claim not found.');
  const existing = snap.data()!;

  const updates: Record<string, any> = {
    status: data.status,
    lastNote: data.note,
    updatedBy: caller.uid,
    updatedAt: FieldValue.serverTimestamp()
  };
  if (data.approvedAmount !== undefined) updates.approvedAmount = data.approvedAmount;
  if (data.claimedAmount !== undefined) updates.claimedAmount = data.claimedAmount;
  if (data.status === 'claim_submitted') updates.submittedAtIso = new Date().toISOString();
  if (data.status === 'settled' && data.settledAmount !== undefined) {
    const recon = computeSettlementReconciliation({
      claimedAmount: data.claimedAmount ?? existing.claimedAmount ?? 0,
      settledAmount: data.settledAmount,
      tdsDeducted: data.tdsDeducted,
      disallowedAmount: data.disallowedAmount
    });
    updates.settledAmount = recon.settledAmount;
    updates.reconciliation = recon;
  }

  await ref.update(updates);
  return { claimId: data.claimId, status: data.status, reconciliation: updates.reconciliation || null };
}
