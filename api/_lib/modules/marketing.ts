import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { parseInput } from '../schemas';

/**
 * Pure marketing analytics calculator (aggregate/lead data only — zero clinical data).
 */
export function computeCampaignMetrics(params: {
  budget: number;
  leadsCount: number;
  convertedCount: number;
  revenueGenerated: number;
}) {
  const costPerLead = params.leadsCount > 0 ? Number((params.budget / params.leadsCount).toFixed(2)) : 0;
  const conversionRatePct = params.leadsCount > 0 ? Number(((params.convertedCount / params.leadsCount) * 100).toFixed(1)) : 0;
  const roiPct = params.budget > 0 ? Number((((params.revenueGenerated - params.budget) / params.budget) * 100).toFixed(1)) : 0;
  return { costPerLead, conversionRatePct, roiPct };
}

export function aggregateRevenueBySource(leads: Array<{ source: string; stage: string; estimatedRevenue: number }>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const l of leads) {
    if (l.stage !== 'converted') continue;
    const key = l.source || 'Unknown';
    out[key] = Number(((out[key] || 0) + Number(l.estimatedRevenue || 0)).toFixed(2));
  }
  return out;
}

const campaignSchema = z.object({
  name: z.string().trim().min(2),
  channel: z.enum(['Google Ads', 'Meta / Instagram', 'Health Camp', 'Referral', 'Outdoor / Print', 'WhatsApp']),
  utmSource: z.string().trim().default('direct'),
  targetDepartment: z.string().trim().default('Cardiology'),
  budget: z.number().min(0),
  leadsCount: z.number().int().min(0).default(0),
  convertedCount: z.number().int().min(0).default(0),
  revenueGenerated: z.number().min(0).default(0),
  startDate: z.string().trim().min(8),
  endDate: z.string().trim().min(8)
});

const campSchema = z.object({
  title: z.string().trim().min(2),
  location: z.string().trim().min(2),
  date: z.string().trim().min(8),
  attendees: z.number().int().min(0).default(0),
  convertedToOpd: z.number().int().min(0).default(0)
});

const referralPartnerSchema = z.object({
  name: z.string().trim().min(2),
  type: z.enum(['Doctor', 'Hospital', 'Corporate']),
  referralCount: z.number().int().min(0).default(0),
  revenueAttributed: z.number().min(0).default(0),
  payoutRulePct: z.number().min(0).max(30).default(5)
});

const packageSchema = z.object({
  name: z.string().trim().min(2),
  price: z.number().min(100),
  inclusions: z.string().trim().min(2),
  approved: z.boolean().default(false)
});

export async function handleMktCreateCampaign(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(campaignSchema, raw);
  const { adminDb } = ensureAdmin();
  const metrics = computeCampaignMetrics(data);
  const ref = adminDb.collection('marketingCampaigns').doc();
  await ref.set({ id: ref.id, ...data, metrics, departmentId: 'dept-mkt', createdBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  return { campaignId: ref.id, metrics };
}

export async function handleMktSaveCamp(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(campSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection('healthCamps').doc();
  await ref.set({ id: ref.id, ...data, departmentId: 'dept-mkt', createdBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  return { campId: ref.id };
}

export async function handleMktSaveReferral(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(referralPartnerSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection('referralPartners').doc();
  await ref.set({ id: ref.id, ...data, departmentId: 'dept-mkt', createdBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  return { partnerId: ref.id };
}

export async function handleMktSavePackage(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(packageSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection('marketingPackages').doc();
  await ref.set({ id: ref.id, ...data, departmentId: 'dept-mkt', createdBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  return { packageId: ref.id };
}
