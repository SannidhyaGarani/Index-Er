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

export async function writeAuditLog(adminDb: Firestore, entry: AuditEntry): Promise<void> {
  await adminDb.collection('auditLogs').add({
    departmentId: entry.departmentId || 'ALL',
    actorUid: entry.actorUid,
    actorName: entry.actorName,
    actorRole: entry.actorRole,
    action: entry.action,
    entity: entry.entity,
    entityId: entry.entityId,
    requestId: entry.requestId || null,
    uhid: entry.uhid || null,
    encounterId: entry.encounterId || null,
    patientId: entry.patientId || null,
    patientName: entry.patientName || null,
    patientER: entry.patientER || null,
    before: entry.before ?? null,
    after: entry.after ?? null,
    details: entry.details || '',
    createdAt: FieldValue.serverTimestamp()
  });
}
