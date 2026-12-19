import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { RpcError } from '../errors';
import { parseInput } from '../schemas';

export const CHART_OF_ACCOUNTS = [
  { code: '1001', name: 'Cash on Hand', group: 'Asset' },
  { code: '1002', name: 'Bank - Operating Account', group: 'Asset' },
  { code: '1201', name: 'TPA / Payer Receivables', group: 'Asset' },
  { code: '2001', name: 'Vendor Payables', group: 'Liability' },
  { code: '2101', name: 'Output GST Payable', group: 'Liability' },
  { code: '4001', name: 'OPD Revenue', group: 'Income' },
  { code: '4002', name: 'IPD & OT Revenue', group: 'Income' },
  { code: '4003', name: 'Pharmacy & Lab Revenue', group: 'Income' },
  { code: '5001', name: 'Doctor Fee Share Expense', group: 'Expense' },
  { code: '5002', name: 'Consumables & Drugs COGS', group: 'Expense' }
];

export interface JournalLine {
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
}

export function isJournalBalanced(lines: JournalLine[]): boolean {
  const dr = lines.reduce((s, l) => s + Number(l.debit || 0), 0);
  const cr = lines.reduce((s, l) => s + Number(l.credit || 0), 0);
  return dr > 0 && Math.abs(dr - cr) < 0.01;
}

export function computeDoctorPayout(params: { grossBilled: number; sharePct: number; tdsPct?: number }) {
  const grossShare = Number(((params.grossBilled * params.sharePct) / 100).toFixed(2));
  const tds = Number(((grossShare * (params.tdsPct ?? 10)) / 100).toFixed(2));
  const netPayable = Number((grossShare - tds).toFixed(2));
  return { grossShare, tds, netPayable };
}

export function formatTallyCsv(entries: Array<{ voucherNo: string; date: string; narration: string; costCentre: string; lines: JournalLine[] }>): string {
  const header = 'VoucherNo,Date,AccountCode,AccountName,Debit,Credit,CostCentre,Narration';
  const rows: string[] = [];
  for (const e of entries) {
    for (const l of e.lines || []) {
      rows.push(`${e.voucherNo},${e.date},${l.accountCode},"${l.accountName}",${l.debit},${l.credit},${e.costCentre},"${(e.narration || '').replace(/"/g, '""')}"`);
    }
  }
  return [header, ...rows].join('\n');
}

const journalSchema = z.object({
  date: z.string().trim().min(8),
  costCentre: z.string().trim().default('CC-ADMIN-01'),
  narration: z.string().trim().min(3).max(300),
  lines: z.array(
    z.object({
      accountCode: z.string().min(1),
      accountName: z.string().min(1),
      debit: z.number().min(0),
      credit: z.number().min(0)
    })
  ).min(2)
});

const bankReconSchema = z.object({
  bankRef: z.string().trim().min(2),
  statementDate: z.string().trim().min(8),
  amount: z.number().min(0.01),
  status: z.enum(['matched', 'unmatched']).default('matched')
});

const payoutSchema = z.object({
  doctorName: z.string().trim().min(2),
  department: z.string().trim().min(2),
  month: z.string().trim().min(7),
  grossBilled: z.number().min(0),
  sharePct: z.number().min(1).max(100),
  tdsPct: z.number().min(0).max(30).default(10)
});

export async function handleAccountsPostJournal(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(journalSchema, raw);
  const { adminDb } = ensureAdmin();

  if (!isJournalBalanced(data.lines)) {
    throw new RpcError('invalid-argument', 'Journal entry is unbalanced: total Debit must equal total Credit.');
  }

  const ref = adminDb.collection('journalEntries').doc();
  const voucherNo = `JV-${ref.id.slice(0, 6).toUpperCase()}`;
  const totalAmount = data.lines.reduce((s, l) => s + l.debit, 0);

  // Append-only double-entry journal
  await ref.set({
    id: ref.id,
    voucherNo,
    ...data,
    totalAmount: Number(totalAmount.toFixed(2)),
    departmentId: 'dept-accounts',
    postedBy: caller.uid,
    postedByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: 'dept-accounts',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'JOURNAL_POSTED',
    entity: 'journalEntries',
    entityId: ref.id,
    requestId: ctx.requestId,
    details: `${voucherNo} (${data.costCentre}) ₹${totalAmount.toFixed(2)}`
  });

  return { journalId: ref.id, voucherNo, totalAmount };
}

export async function handleAccountsBankRecon(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(bankReconSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection('bankReconciliations').doc();
  await ref.set({ id: ref.id, ...data, departmentId: 'dept-accounts', createdBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  return { reconId: ref.id };
}

export async function handleAccountsDoctorPayout(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(payoutSchema, raw);
  const { adminDb } = ensureAdmin();
  const payout = computeDoctorPayout({ grossBilled: data.grossBilled, sharePct: data.sharePct, tdsPct: data.tdsPct });
  const ref = adminDb.collection('doctorPayouts').doc();
  await ref.set({ id: ref.id, ...data, ...payout, departmentId: 'dept-accounts', createdBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  return { payoutId: ref.id, ...payout };
}
