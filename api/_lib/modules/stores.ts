import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { writeAuditLog } from '../audit';
import { RpcError } from '../errors';
import { parseInput } from '../schemas';

const P2P_SEQUENCE = ['indent', 'rfq', 'po', 'grn', 'invoice_matched', 'paid'];

export function canTransitionP2P(from: string, to: string): boolean {
  const fi = P2P_SEQUENCE.indexOf(from);
  const ti = P2P_SEQUENCE.indexOf(to);
  return fi !== -1 && ti === fi + 1;
}

export function computeStraightLineDepreciation(params: {
  purchaseCost: number;
  salvageValue: number;
  usefulLifeYears: number;
  yearsElapsed: number;
}) {
  const annual = (params.purchaseCost - params.salvageValue) / Math.max(1, params.usefulLifeYears);
  const accumulated = Math.min(params.purchaseCost - params.salvageValue, Math.max(0, annual * params.yearsElapsed));
  const bookValue = Number((params.purchaseCost - accumulated).toFixed(2));
  return { annualDepreciation: Number(annual.toFixed(2)), accumulatedDepreciation: Number(accumulated.toFixed(2)), bookValue };
}

const p2pSchema = z.object({
  docId: z.string().trim().optional(),
  itemName: z.string().trim().min(2),
  category: z.enum(['medical_consumable', 'surgical', 'implant', 'general', 'housekeeping']).default('medical_consumable'),
  vendorName: z.string().trim().optional().default(''),
  storeLocation: z.enum(['Main Store', 'OT Store', 'Ward Sub-Store']).default('Main Store'),
  qty: z.number().int().min(1),
  unitCost: z.number().min(0).default(0),
  batchNo: z.string().trim().optional().default(''),
  expiryDate: z.string().trim().optional().default(''),
  stage: z.enum(['indent', 'rfq', 'po', 'grn', 'invoice_matched', 'paid']).default('indent')
});

const issueStockSchema = z.object({
  stockId: z.string().trim().min(1),
  qty: z.number().int().min(1),
  issuedToDepartment: z.string().trim().min(2),
  patientUhid: z.string().trim().optional().default('') // Mandatory for implants traceability
});

const assetSchema = z.object({
  assetCode: z.string().trim().min(2),
  name: z.string().trim().min(2),
  department: z.string().trim().default('Radiology'),
  purchaseCost: z.number().min(1),
  salvageValue: z.number().min(0).default(0),
  usefulLifeYears: z.number().min(1).max(30).default(7),
  yearsElapsed: z.number().min(0).default(0)
});

export async function handleStoresUpsertP2P(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(p2pSchema, raw);
  const { adminDb } = ensureAdmin();

  if (data.docId) {
    const ref = adminDb.collection('storesProcurement').doc(data.docId);
    const snap = await ref.get();
    if (!snap.exists) throw new RpcError('not-found', 'Procurement record not found.');
    const cur = snap.data()!;
    if (!canTransitionP2P(cur.stage, data.stage)) {
      throw new RpcError('failed-precondition', `Invalid P2P transition: ${cur.stage} -> ${data.stage}`);
    }
    await ref.update({ stage: data.stage, vendorName: data.vendorName || cur.vendorName, updatedAt: FieldValue.serverTimestamp() });
    if (data.stage === 'grn') {
      const stkRef = adminDb.collection('storesInventory').doc();
      await stkRef.set({
        id: stkRef.id,
        itemName: cur.itemName,
        category: cur.category,
        storeLocation: cur.storeLocation,
        qtyAvailable: cur.qty,
        minLevel: 10,
        batchNo: data.batchNo || cur.batchNo || `B-${Date.now().toString().slice(-4)}`,
        expiryDate: data.expiryDate || cur.expiryDate || '2028-12-31',
        unitCost: cur.unitCost,
        departmentId: 'dept-stores',
        createdAt: FieldValue.serverTimestamp()
      });
    }
    return { docId: data.docId, stage: data.stage };
  }

  const ref = adminDb.collection('storesProcurement').doc();
  await ref.set({ id: ref.id, ...data, departmentId: 'dept-stores', createdBy: caller.uid, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
  return { docId: ref.id, stage: data.stage };
}

export async function handleStoresIssueItem(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(issueStockSchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('storesInventory').doc(data.stockId);
  await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new RpcError('not-found', 'Stock item not found.');
    const s = snap.data()!;
    if (s.category === 'implant' && !data.patientUhid) {
      throw new RpcError('invalid-argument', 'Patient UHID is required for implant batch traceability.');
    }
    if (Number(s.qtyAvailable || 0) < data.qty) {
      throw new RpcError('failed-precondition', 'Insufficient stock quantity.');
    }
    tx.update(ref, { qtyAvailable: Number(s.qtyAvailable) - data.qty });
    const issueRef = adminDb.collection('storesIssues').doc();
    tx.set(issueRef, {
      id: issueRef.id,
      stockId: data.stockId,
      itemName: s.itemName,
      category: s.category,
      batchNo: s.batchNo,
      qty: data.qty,
      issuedToDepartment: data.issuedToDepartment,
      patientUhid: data.patientUhid || null,
      departmentId: 'dept-stores',
      issuedBy: caller.uid,
      createdAt: FieldValue.serverTimestamp()
    });
  });

  await writeAuditLog(adminDb, {
    departmentId: 'dept-stores',
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: 'STORES_ITEM_ISSUED',
    entity: 'storesInventory',
    entityId: data.stockId,
    uhid: data.patientUhid || null,
    requestId: ctx.requestId,
    details: `Issued x${data.qty} to ${data.issuedToDepartment}`
  });

  return { stockId: data.stockId, issued: true };
}

export async function handleStoresSaveAsset(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(assetSchema, raw);
  const { adminDb } = ensureAdmin();
  const dep = computeStraightLineDepreciation(data);
  const ref = adminDb.collection('hospitalAssets').doc(data.assetCode);
  await ref.set({ ...data, ...dep, departmentId: 'dept-stores', createdBy: caller.uid, createdAt: FieldValue.serverTimestamp() }, { merge: true });
  return { assetCode: data.assetCode, ...dep };
}
