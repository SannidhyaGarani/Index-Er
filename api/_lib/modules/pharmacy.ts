import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { RpcError } from '../errors';
import { parseInput } from '../schemas';
import { DRUG_MASTER } from '../clinicalCore/masters';

export interface BatchCandidate {
  id: string;
  batchNo: string;
  expiryDate: string;
  qtyAvailable: number;
  unitPrice: number;
  gstPct: number;
}

/**
 * Pure FEFO (First Expired, First Out) selector, ignoring expired batches.
 */
export function selectBatchesFefo(batches: BatchCandidate[], qtyNeeded: number, todayIso = new Date().toISOString().slice(0, 10)) {
  const valid = batches
    .filter((b) => b.qtyAvailable > 0 && b.expiryDate >= todayIso)
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  const allocations: Array<{ batch: BatchCandidate; take: number }> = [];
  let remaining = qtyNeeded;
  for (const b of valid) {
    if (remaining <= 0) break;
    const take = Math.min(b.qtyAvailable, remaining);
    allocations.push({ batch: b, take });
    remaining -= take;
  }
  return { allocations, shortfall: Math.max(0, remaining) };
}

export function computeGstInvoice(lines: Array<{ qty: number; unitPrice: number; gstPct: number }>) {
  let subtotal = 0;
  let gstAmount = 0;
  for (const l of lines) {
    const base = l.qty * l.unitPrice;
    subtotal += base;
    gstAmount += base * (l.gstPct / 100);
  }
  subtotal = Number(subtotal.toFixed(2));
  gstAmount = Number(gstAmount.toFixed(2));
  const total = Number((subtotal + gstAmount).toFixed(2));
  return { subtotal, gstAmount, total };
}

const grnSchema = z.object({
  supplierName: z.string().trim().min(2),
  invoiceNo: z.string().trim().min(1),
  drugId: z.string().trim().min(1),
  batchNo: z.string().trim().min(2),
  expiryDate: z.string().trim().min(8),
  qty: z.number().int().min(1).max(100000),
  unitCost: z.number().min(0.01),
  mrp: z.number().min(0.01).optional()
});

const dispenseSchema = z.object({
  channel: z.enum(['ip_indent', 'op_sale']),
  uhid: z.string().trim().min(1),
  patientName: z.string().trim().min(1),
  orderId: z.string().trim().min(2, 'Dispensing must tie back to a patient order/prescription ID.'),
  drugId: z.string().trim().min(1),
  qty: z.number().int().min(1).max(1000),
  prescribedByName: z.string().trim().optional().default(''),
  substitutedFrom: z.string().trim().optional().default('')
});

const returnSchema = z.object({
  stockId: z.string().trim().min(1),
  qty: z.number().int().min(1).max(1000),
  uhid: z.string().trim().optional().default(''),
  reason: z.string().trim().min(3).max(200)
});

export async function handlePharmacyReceiveGrn(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(grnSchema, raw);
  const { adminDb } = ensureAdmin();

  const drug = DRUG_MASTER.find((d) => d.id === data.drugId);
  if (!drug) throw new RpcError('invalid-argument', `Unknown drugId: ${data.drugId}`);

  const stockRef = adminDb.collection('pharmacyStock').doc();
  const ledgerRef = adminDb.collection('pharmacyLedger').doc();
  const grnNo = `GRN-${Date.now().toString().slice(-6)}`;

  const batch = adminDb.batch();
  batch.set(stockRef, {
    id: stockRef.id,
    grnNo,
    supplierName: data.supplierName,
    invoiceNo: data.invoiceNo,
    drugId: drug.id,
    generic: drug.generic,
    brand: drug.brand,
    strength: drug.strength,
    form: drug.form,
    scheduleH1: Boolean(drug.scheduleH1),
    narcotic: Boolean(drug.narcotic),
    batchNo: data.batchNo,
    expiryDate: data.expiryDate,
    qtyAvailable: data.qty,
    unitCost: data.unitCost,
    unitPrice: data.mrp ?? drug.unitPrice,
    gstPct: drug.gstPct,
    reorderLevel: drug.reorderLevel,
    departmentId: 'dept-pharmacy',
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });

  // Append-only stock ledger
  batch.set(ledgerRef, {
    id: ledgerRef.id,
    type: 'GRN_IN',
    drugId: drug.id,
    generic: drug.generic,
    batchNo: data.batchNo,
    qtyDelta: data.qty,
    refNo: grnNo,
    departmentId: 'dept-pharmacy',
    actorUid: caller.uid,
    actorName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });

  await batch.commit();

  await writeAuditLog(adminDb, {
    departmentId: 'dept-pharmacy',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'PHARMACY_GRN_RECEIVED',
    entity: 'pharmacyStock',
    entityId: stockRef.id,
    requestId: ctx.requestId,
    details: `${grnNo}: ${drug.generic} x${data.qty} (Batch ${data.batchNo}, Exp ${data.expiryDate})`
  });

  return { stockId: stockRef.id, grnNo };
}

export async function handlePharmacyDispense(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(dispenseSchema, raw);
  const { adminDb } = ensureAdmin();

  const drug = DRUG_MASTER.find((d) => d.id === data.drugId);
  if (!drug) throw new RpcError('invalid-argument', `Unknown drugId: ${data.drugId}`);

  const stockSnap = await adminDb
    .collection('pharmacyStock')
    .where('drugId', '==', data.drugId)
    .limit(50)
    .get();

  const candidates: BatchCandidate[] = stockSnap.docs.map((d) => {
    const s = d.data();
    return {
      id: d.id,
      batchNo: s.batchNo,
      expiryDate: s.expiryDate,
      qtyAvailable: Number(s.qtyAvailable || 0),
      unitPrice: Number(s.unitPrice ?? drug.unitPrice),
      gstPct: Number(s.gstPct ?? drug.gstPct)
    };
  });

  const fefo = selectBatchesFefo(candidates, data.qty);
  if (fefo.shortfall > 0) {
    throw new RpcError('failed-precondition', `Insufficient non-expired stock for ${drug.generic}. Short by ${fefo.shortfall} units.`);
  }

  const invoiceLines = fefo.allocations.map((a) => ({
    qty: a.take,
    unitPrice: a.batch.unitPrice,
    gstPct: a.batch.gstPct
  }));
  const totals = computeGstInvoice(invoiceLines);
  const invoiceNo = `INV-${Date.now().toString().slice(-6)}`;
  const dispenseRef = adminDb.collection('pharmacyDispenses').doc();

  await adminDb.runTransaction(async (tx) => {
    for (const alloc of fefo.allocations) {
      const sRef = adminDb.collection('pharmacyStock').doc(alloc.batch.id);
      const live = await tx.get(sRef);
      const avail = Number(live.data()?.qtyAvailable || 0);
      if (avail < alloc.take) {
        throw new RpcError('failed-precondition', `Concurrent stock update on batch ${alloc.batch.batchNo}; retry dispense.`);
      }
      tx.update(sRef, {
        qtyAvailable: avail - alloc.take,
        updatedAt: FieldValue.serverTimestamp()
      });

      const ledgerRef = adminDb.collection('pharmacyLedger').doc();
      tx.set(ledgerRef, {
        id: ledgerRef.id,
        type: data.channel === 'ip_indent' ? 'IP_INDENT_OUT' : 'OP_SALE_OUT',
        drugId: drug.id,
        generic: drug.generic,
        batchNo: alloc.batch.batchNo,
        qtyDelta: -alloc.take,
        orderId: data.orderId,
        uhid: data.uhid,
        refNo: invoiceNo,
        departmentId: 'dept-pharmacy',
        actorUid: caller.uid,
        actorName: caller.name,
        createdAt: FieldValue.serverTimestamp()
      });
    }

    tx.set(dispenseRef, {
      id: dispenseRef.id,
      invoiceNo,
      channel: data.channel,
      uhid: data.uhid,
      patientName: data.patientName,
      orderId: data.orderId,
      drugId: drug.id,
      drugName: `${drug.generic} ${drug.strength}`,
      substitutedFrom: data.substitutedFrom || null,
      qty: data.qty,
      allocations: fefo.allocations.map((a) => ({ batchNo: a.batch.batchNo, expiryDate: a.batch.expiryDate, qty: a.take, unitPrice: a.batch.unitPrice, gstPct: a.batch.gstPct })),
      totals,
      prescribedByName: data.prescribedByName,
      scheduleH1: Boolean(drug.scheduleH1),
      narcotic: Boolean(drug.narcotic),
      departmentId: 'dept-pharmacy',
      dispensedBy: caller.uid,
      dispensedByName: caller.name,
      dispensedAt: new Date().toISOString(),
      createdAt: FieldValue.serverTimestamp()
    });

    if (drug.scheduleH1 || drug.narcotic) {
      const ctrlRef = adminDb.collection('pharmacyControlledLog').doc();
      tx.set(ctrlRef, {
        id: ctrlRef.id,
        category: drug.narcotic ? 'NARCOTIC' : 'SCHEDULE_H1',
        invoiceNo,
        orderId: data.orderId,
        uhid: data.uhid,
        patientName: data.patientName,
        drugName: `${drug.generic} ${drug.strength}`,
        qty: data.qty,
        prescribedByName: data.prescribedByName || 'Verified Order',
        dispensedByName: caller.name,
        createdAt: FieldValue.serverTimestamp()
      });
    }

    // Emit non-clinical billing charge event for running IPD bill
    if (data.channel === 'ip_indent') {
      const bcRef = adminDb.collection('billingCharges').doc();
      tx.set(bcRef, {
        id: bcRef.id,
        uhid: data.uhid,
        source: 'PHARMACY',
        refId: invoiceNo,
        item: `Rx: ${drug.generic} ${drug.strength}`,
        category: 'pharmacy',
        qty: data.qty,
        unitPrice: totals.total / data.qty,
        gstPct: 0,
        billed: false,
        departmentId: 'dept-bill',
        createdAt: FieldValue.serverTimestamp()
      });
    }
  });

  await writeAuditLog(adminDb, {
    departmentId: 'dept-pharmacy',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'PHARMACY_DISPENSED',
    entity: 'pharmacyDispenses',
    entityId: dispenseRef.id,
    uhid: data.uhid,
    requestId: ctx.requestId,
    details: `${invoiceNo} (${data.channel}) ${drug.generic} x${data.qty} tied to order ${data.orderId}`
  });

  return { dispenseId: dispenseRef.id, invoiceNo, totals, allocations: fefo.allocations.map((a) => ({ batchNo: a.batch.batchNo, qty: a.take })) };
}

export async function handlePharmacyReturn(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(returnSchema, raw);
  const { adminDb } = ensureAdmin();

  const stockRef = adminDb.collection('pharmacyStock').doc(data.stockId);
  await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(stockRef);
    if (!snap.exists) throw new RpcError('not-found', 'Stock batch not found.');
    const s = snap.data()!;
    tx.update(stockRef, {
      qtyAvailable: Number(s.qtyAvailable || 0) + data.qty,
      updatedAt: FieldValue.serverTimestamp()
    });
    const ledgerRef = adminDb.collection('pharmacyLedger').doc();
    tx.set(ledgerRef, {
      id: ledgerRef.id,
      type: 'PATIENT_RETURN_IN',
      drugId: s.drugId,
      generic: s.generic,
      batchNo: s.batchNo,
      qtyDelta: data.qty,
      uhid: data.uhid || null,
      reason: data.reason,
      departmentId: 'dept-pharmacy',
      actorUid: caller.uid,
      actorName: caller.name,
      createdAt: FieldValue.serverTimestamp()
    });
  });

  return { stockId: data.stockId, returnedQty: data.qty };
}
