import crypto from 'node:crypto';
import { FieldValue } from './firebaseAdmin';
import type { Firestore } from 'firebase-admin/firestore';

export interface AuditEntry {
  departmentId: string;
  actorUid: string;
  actorName: string;
  actorRole: string;
  action: string;
  entity: string;
  entityId: string;
  requestId?: string;
  uhid?: string | null;
  encounterId?: string | null;
  patientId?: string | null;
  patientName?: string | null;
  patientER?: string | null;
  before?: unknown;
  after?: unknown;
  details?: string;
}

export interface ChainedAuditRecord {
  prevHash: string;
  entryHash: string;
  action: string;
  actorUid: string;
  entity: string;
  entityId: string;
  departmentId: string;
  details: string;
}

export function computeAuditHash(prevHash: string, payload: Omit<ChainedAuditRecord, 'prevHash' | 'entryHash'>): string {
  const canonical = JSON.stringify({
    prevHash,
    action: payload.action,
    actorUid: payload.actorUid,
    entity: payload.entity,
    entityId: payload.entityId,
    departmentId: payload.departmentId,
    details: payload.details
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

/**
 * Verifies the cryptographic integrity of a sequence of audit records.
 * Any insertion, deletion, or mutation breaks the hash chain.
 */
export function verifyAuditChain(records: ChainedAuditRecord[]): { valid: boolean; brokenAtIndex: number | null } {
  let expectedPrev = 'GENESIS';
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    if (r.prevHash !== expectedPrev) return { valid: false, brokenAtIndex: i };
    const expectedHash = computeAuditHash(r.prevHash, {
      action: r.action,
      actorUid: r.actorUid,
      entity: r.entity,
      entityId: r.entityId,
      departmentId: r.departmentId,
      details: r.details
    });
    if (r.entryHash !== expectedHash) return { valid: false, brokenAtIndex: i };
    expectedPrev = r.entryHash;
  }
  return { valid: true, brokenAtIndex: null };
}

export async function writeAuditLog(adminDb: Firestore, entry: AuditEntry): Promise<void> {
  const headRef = adminDb.collection('systemConfig').doc('auditHead');
  const logRef = adminDb.collection('auditLogs').doc();

  await adminDb.runTransaction(async (tx) => {
    const headSnap = await tx.get(headRef);
    const prevHash = headSnap.exists ? String(headSnap.data()?.lastHash || 'GENESIS') : 'GENESIS';
    const core = {
      action: entry.action,
      actorUid: entry.actorUid,
      entity: entry.entity,
      entityId: entry.entityId,
      departmentId: entry.departmentId || 'ALL',
      details: entry.details || ''
    };
    const entryHash = computeAuditHash(prevHash, core);

    tx.set(logRef, {
      ...core,
      prevHash,
      entryHash,
      actorName: entry.actorName,
      actorRole: entry.actorRole,
      requestId: entry.requestId || null,
      uhid: entry.uhid || null,
      encounterId: entry.encounterId || null,
      patientId: entry.patientId || null,
      patientName: entry.patientName || null,
      patientER: entry.patientER || null,
      before: entry.before ?? null,
      after: entry.after ?? null,
      createdAt: FieldValue.serverTimestamp()
    });
    tx.set(headRef, { lastHash: entryHash, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  });
}
