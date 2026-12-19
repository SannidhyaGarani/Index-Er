import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { RpcError } from '../errors';
import { parseInput } from '../schemas';

export type PriceListType = 'Cash' | 'Corporate' | 'TPA' | 'PM-JAY' | 'CGHS/ECHS';

export interface ChargeMasterItem {
  code: string;
  service: string;
  department: string;
  gstPct: 0 | 5 | 12 | 18;
  effectiveFrom: string;
  prices: Record<PriceListType, number>;
}

export const CHARGE_MASTER: ChargeMasterItem[] = [
  { code: 'OPD-GEN', service: 'General OPD Consultation', department: 'Medicine', gstPct: 0, effectiveFrom: '2026-04-01', prices: { Cash: 400, Corporate: 500, TPA: 600, 'PM-JAY': 300, 'CGHS/ECHS': 350 } },
  { code: 'ER-TRIAGE', service: 'ER Triage & Resuscitation Base', department: 'Emergency', gstPct: 0, effectiveFrom: '2026-04-01', prices: { Cash: 1200, Corporate: 1500, TPA: 1800, 'PM-JAY': 900, 'CGHS/ECHS': 1000 } },
  { code: 'BED-GEN', service: 'General Ward Bed (per day)', department: 'IPD', gstPct: 0, effectiveFrom: '2026-04-01', prices: { Cash: 1800, Corporate: 2200, TPA: 2500, 'PM-JAY': 1500, 'CGHS/ECHS': 1600 } },
  { code: 'BED-PVT', service: 'Private Room (> ₹5000, 5% GST)', department: 'IPD', gstPct: 5, effectiveFrom: '2026-04-01', prices: { Cash: 6500, Corporate: 7000, TPA: 7500, 'PM-JAY': 3500, 'CGHS/ECHS': 4000 } },
  { code: 'BED-ICU', service: 'ICU Bed Day', department: 'Critical Care', gstPct: 0, effectiveFrom: '2026-04-01', prices: { Cash: 9500, Corporate: 11000, TPA: 12000, 'PM-JAY': 5400, 'CGHS/ECHS': 6500 } },
  { code: 'DOC-VISIT', service: 'IPD Consultant Visit', department: 'Medicine', gstPct: 0, effectiveFrom: '2026-04-01', prices: { Cash: 800, Corporate: 950, TPA: 1100, 'PM-JAY': 500, 'CGHS/ECHS': 600 } },
  { code: 'PKG-LAP-CHOL', service: 'Package: Lap Cholecystectomy (incl. 2d bed, OT)', department: 'Surgery', gstPct: 0, effectiveFrom: '2026-04-01', prices: { Cash: 48000, Corporate: 54000, TPA: 60000, 'PM-JAY': 22000, 'CGHS/ECHS': 28500 } }
];

export function getDiscountLimitPct(role: string, permissions: string[] = []): number {
  if (role === 'superAdmin') return 100;
  if (role === 'hod' || permissions.includes('billing.discount')) return 25;
  return 5;
}

export interface BillLineInput {
  item: string;
  qty: number;
  unitPrice: number;
  gstPct?: number;
  category?: string;
}

export function computeBillTotals(params: {
  lines: BillLineInput[];
  discountPct?: number;
  advancePaid?: number;
}) {
  let grossSubtotal = 0;
  let gstAmount = 0;
  const discPct = Math.max(0, Math.min(100, params.discountPct || 0));

  for (const l of params.lines) {
    const base = l.qty * l.unitPrice;
    grossSubtotal += base;
    const discountedBase = base * (1 - discPct / 100);
    gstAmount += discountedBase * ((l.gstPct || 0) / 100);
  }

  grossSubtotal = Number(grossSubtotal.toFixed(2));
  const discountAmount = Number(((grossSubtotal * discPct) / 100).toFixed(2));
  gstAmount = Number(gstAmount.toFixed(2));
  const netTotal = Number((grossSubtotal - discountAmount + gstAmount).toFixed(2));
  const advancePaid = Number((params.advancePaid || 0).toFixed(2));
  const balanceDue = Number((netTotal - advancePaid).toFixed(2));

  return { grossSubtotal, discountAmount, gstAmount, netTotal, advancePaid, balanceDue };
}

const createBillSchema = z.object({
  uhid: z.string().trim().min(1),
  patientName: z.string().trim().min(1),
  encounterType: z.enum(['OPD', 'IPD', 'ER']),
  billType: z.enum(['estimate', 'interim', 'final', 'package', 'opd_receipt']).default('final'),
  priceList: z.enum(['Cash', 'Corporate', 'TPA', 'PM-JAY', 'CGHS/ECHS']).default('Cash'),
  packageExclusions: z.array(z.string()).default([]),
  lines: z.array(
    z.object({
      item: z.string().min(1),
      qty: z.number().min(0.1),
      unitPrice: z.number().min(0),
      gstPct: z.number().min(0).max(28).default(0),
      category: z.string().default('service')
    })
  ).min(1),
  discountPct: z.number().min(0).max(100).default(0),
  discountReason: z.string().optional().default(''),
  advancePaid: z.number().min(0).default(0),
  paymentMode: z.enum(['Cash', 'Card', 'UPI', 'Cheque', 'Credit_TPA']).default('Cash'),
  counterId: z.string().default('COUNTER-1'),
  pullAccruedChargeIds: z.array(z.string()).default([])
});

const reversalSchema = z.object({
  billId: z.string().trim().min(1),
  kind: z.enum(['cancellation_reversal', 'credit_note', 'refund']),
  amount: z.number().min(0.01),
  reason: z.string().trim().min(4).max(300)
});

const closeCounterSchema = z.object({
  counterId: z.string().trim().min(1),
  date: z.string().trim().min(8),
  expectedCash: z.number().min(0),
  countedCash: z.number().min(0),
  cardTotal: z.number().min(0).default(0),
  upiTotal: z.number().min(0).default(0),
  chequeTotal: z.number().min(0).default(0)
});

export async function handleBillingCreateBill(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(createBillSchema, raw);
  const { adminDb } = ensureAdmin();

  const maxDisc = getDiscountLimitPct(caller.role, caller.permissions);
  if (data.discountPct > maxDisc) {
    throw new RpcError('permission-denied', `Discount ${data.discountPct}% exceeds your role approval limit (${maxDisc}%).`);
  }

  const totals = computeBillTotals({
    lines: data.lines,
    discountPct: data.discountPct,
    advancePaid: data.advancePaid
  });

  const billRef = adminDb.collection('bills').doc();
  const billNo = `BILL-${new Date().getFullYear()}-${billRef.id.slice(0, 6).toUpperCase()}`;
  const batch = adminDb.batch();

  batch.set(billRef, {
    id: billRef.id,
    billNo,
    ...data,
    totals,
    status: data.billType === 'estimate' ? 'estimate' : totals.balanceDue <= 0 ? 'paid' : 'open',
    departmentId: 'dept-bill',
    createdBy: caller.uid,
    createdByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });

  if (data.billType !== 'estimate' && data.paymentMode !== 'Credit_TPA') {
    const receiptAmount = data.advancePaid > 0 ? data.advancePaid : totals.netTotal;
    const rcptRef = adminDb.collection('billingReceipts').doc();
    batch.set(rcptRef, {
      id: rcptRef.id,
      receiptNo: `RCPT-${rcptRef.id.slice(0, 6).toUpperCase()}`,
      billId: billRef.id,
      billNo,
      uhid: data.uhid,
      patientName: data.patientName,
      amount: receiptAmount,
      paymentMode: data.paymentMode,
      counterId: data.counterId,
      departmentId: 'dept-bill',
      receivedBy: caller.uid,
      receivedByName: caller.name,
      createdAt: FieldValue.serverTimestamp()
    });
  }

  // Mark pulled billingCharges as billed (status link only; original charge preserved)
  for (const cid of data.pullAccruedChargeIds) {
    batch.set(adminDb.collection('billingCharges').doc(cid), { billed: true, billNo, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  }

  await batch.commit();

  await writeAuditLog(adminDb, {
    departmentId: 'dept-bill',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'BILL_CREATED',
    entity: 'bills',
    entityId: billRef.id,
    uhid: data.uhid,
    requestId: ctx.requestId,
    details: `${billNo} (${data.encounterType}/${data.priceList}) Net ₹${totals.netTotal}`
  });

  return { billId: billRef.id, billNo, totals };
}

export async function handleBillingCreateReversal(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(reversalSchema, raw);
  const { adminDb } = ensureAdmin();

  const billSnap = await adminDb.collection('bills').doc(data.billId).get();
  if (!billSnap.exists) throw new RpcError('not-found', 'Original bill not found.');
  const bill = billSnap.data()!;

  // Append-only reversal: original bill doc is NEVER mutated or deleted!
  const revRef = adminDb.collection('billReversals').doc();
  await revRef.set({
    id: revRef.id,
    billId: data.billId,
    billNo: bill.billNo,
    uhid: bill.uhid,
    kind: data.kind,
    amount: -Math.abs(data.amount),
    reason: data.reason,
    approverUid: caller.uid,
    approverName: caller.name,
    departmentId: 'dept-bill',
    createdAt: FieldValue.serverTimestamp()
  });

  await writeAuditLog(adminDb, {
    departmentId: 'dept-bill',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: `BILL_${data.kind.toUpperCase()}`,
    entity: 'billReversals',
    entityId: revRef.id,
    uhid: bill.uhid,
    requestId: ctx.requestId,
    details: `Reversal ₹${data.amount} against ${bill.billNo} (reason: ${data.reason})`
  });

  return { reversalId: revRef.id, billNo: bill.billNo };
}

export async function handleBillingCloseCounter(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(closeCounterSchema, raw);
  const { adminDb } = ensureAdmin();

  const variance = Number((data.countedCash - data.expectedCash).toFixed(2));
  const ref = adminDb.collection('counterClosings').doc();
  await ref.set({
    id: ref.id,
    ...data,
    variance,
    departmentId: 'dept-bill',
    closedBy: caller.uid,
    closedByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });

  return { closingId: ref.id, variance };
}
