import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { parseInput } from '../schemas';

/**
 * Net Promoter Score: %Promoters (9-10) minus %Detractors (0-6).
 */
export function computeNpsScore(ratings0to10: number[]): { nps: number; promoters: number; passives: number; detractors: number } {
  if (ratings0to10.length === 0) return { nps: 0, promoters: 0, passives: 0, detractors: 0 };
  let promoters = 0;
  let passives = 0;
  let detractors = 0;
  for (const r of ratings0to10) {
    if (r >= 9) promoters += 1;
    else if (r >= 7) passives += 1;
    else detractors += 1;
  }
  const nps = Math.round(((promoters - detractors) / ratings0to10.length) * 100);
  return { nps, promoters, passives, detractors };
}

export function canSendCrmMessage(consentGiven: boolean, optedOut: boolean): boolean {
  return Boolean(consentGiven && !optedOut);
}

const crmLeadSchema = z.object({
  name: z.string().trim().min(2),
  mobile: z.string().trim().min(8).max(15),
  source: z.string().trim().default('Walk-in'),
  campaignId: z.string().trim().optional().default(''),
  utmSource: z.string().trim().optional().default(''),
  stage: z.enum(['new', 'contacted', 'qualified', 'booked', 'converted', 'lost']).default('new'),
  followUpDate: z.string().trim().optional().default(''),
  isVip: z.boolean().default(false),
  isInternational: z.boolean().default(false),
  consentGiven: z.boolean().default(true),
  optedOut: z.boolean().default(false),
  estimatedRevenue: z.number().min(0).default(0)
});

const crmFeedbackSchema = z.object({
  uhid: z.string().trim().min(1),
  touchpoint: z.enum(['OPD', 'DISCHARGE']),
  rating: z.number().int().min(0).max(10),
  comment: z.string().trim().max(400).optional().default('')
});

const crmGrievanceSchema = z.object({
  uhid: z.string().trim().optional().default(''),
  complainantName: z.string().trim().min(2),
  category: z.enum(['Waiting Time', 'Billing', 'Staff Behaviour', 'Facility', 'Other']).default('Waiting Time'),
  description: z.string().trim().min(5).max(600),
  slaHours: z.number().int().min(1).max(168).default(24),
  escalated: z.boolean().default(false)
});

export async function handleCrmSaveLead(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(crmLeadSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('crmLeads').doc();
  await ref.set({
    id: ref.id,
    ...data,
    ownerUid: caller.uid,
    ownerName: caller.name,
    departmentId: 'dept-crm',
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: 'dept-crm',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'CRM_LEAD_CREATED',
    entity: 'crmLeads',
    entityId: ref.id,
    requestId: ctx.requestId,
    details: `${data.name} (${data.source}/${data.stage})${data.isVip ? ' [VIP]' : ''}`
  });

  return { leadId: ref.id, canMessage: canSendCrmMessage(data.consentGiven, data.optedOut) };
}

export async function handleCrmLogFeedback(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(crmFeedbackSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection('crmFeedback').doc();
  await ref.set({ id: ref.id, ...data, departmentId: 'dept-crm', loggedBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  return { feedbackId: ref.id };
}

export async function handleCrmLogGrievance(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(crmGrievanceSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection('crmGrievances').doc();
  const slaDueAt = new Date(Date.now() + data.slaHours * 3600000).toISOString();
  await ref.set({ id: ref.id, ...data, status: 'open', slaDueAt, departmentId: 'dept-crm', loggedBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  return { grievanceId: ref.id, slaDueAt };
}
