import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { parseInput } from '../schemas';
import { dispatchNotification } from './notifications';

const ticketSchema = z.object({
  title: z.string().trim().min(3),
  category: z.enum(['Hardware', 'Network', 'HMS Software', 'Printer / Barcode', 'Access / Role']).default('HMS Software'),
  priority: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  assigneeName: z.string().trim().default('IT Helpdesk'),
  slaHours: z.number().int().min(1).max(72).default(4)
});

const mdDigestSchema = z.object({
  mdEmail: z.string().trim().email().default('md@indexhospital.in'),
  mdWhatsapp: z.string().trim().default('+919826000000'),
  occupancyPct: z.number().min(0).max(100).default(78),
  revenueToday: z.number().min(0).default(1850000),
  pendingBills: z.number().int().min(0).default(14),
  openClaimsAmount: z.number().min(0).default(4200000)
});

export async function handleItCreateTicket(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(ticketSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection('itTickets').doc();
  const slaDueAt = new Date(Date.now() + data.slaHours * 3600000).toISOString();
  await ref.set({
    id: ref.id,
    ticketNo: `IT-${ref.id.slice(0, 6).toUpperCase()}`,
    ...data,
    status: 'open',
    slaDueAt,
    departmentId: 'dept-it',
    createdBy: caller.uid,
    createdByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });
  return { ticketId: ref.id, slaDueAt };
}

export async function handleMdSendDailyDigest(raw: unknown, ctx: RpcContext) {
  await requireActiveUser(ctx);
  const data = parseInput(mdDigestSchema, raw);
  const vars = {
    date: new Date().toISOString().slice(0, 10),
    occupancy: data.occupancyPct,
    revenue: data.revenueToday.toLocaleString('en-IN'),
    pendingBills: data.pendingBills,
    openClaims: data.openClaimsAmount.toLocaleString('en-IN')
  };

  const [emailRes, waRes] = await Promise.all([
    dispatchNotification({ channel: 'email', to: data.mdEmail, template: 'MD_DAILY_DIGEST', vars, severity: 'normal', nowHhMm: '09:00' }),
    dispatchNotification({ channel: 'whatsapp', to: data.mdWhatsapp, template: 'MD_DAILY_DIGEST', vars, severity: 'normal', nowHhMm: '09:00' })
  ]);

  return { email: emailRes, whatsapp: waRes };
}
