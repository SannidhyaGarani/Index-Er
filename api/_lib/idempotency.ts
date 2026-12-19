import crypto from 'node:crypto';
import { ensureAdmin, FieldValue } from './firebaseAdmin';

export function buildIdempotencyDocId(actorKey: string, action: string, idempotencyKey: string): string {
  const hash = crypto.createHash('sha256').update(`${actorKey}:${action}:${idempotencyKey}`).digest('hex');
  return hash.slice(0, 40);
}

/**
 * Wraps any mutating RPC call so retries carrying the same X-Idempotency-Key
 * return the original stored result instead of double-billing or double-administering.
 */
export async function executeWithIdempotency<T>(params: {
  actorKey: string;
  action: string;
  idempotencyKey?: string;
  fn: () => Promise<T>;
}): Promise<{ data: T; replayed: boolean }> {
  const key = params.idempotencyKey?.trim();
  if (!key) {
    return { data: await params.fn(), replayed: false };
  }

  const { adminDb } = ensureAdmin();
  const docId = buildIdempotencyDocId(params.actorKey, params.action, key);
  const ref = adminDb.collection('idempotencyKeys').doc(docId);

  const existing = await ref.get();
  if (existing.exists && existing.data()?.status === 'completed') {
    return { data: existing.data()!.response as T, replayed: true };
  }

  const data = await params.fn();
  await ref.set({
    action: params.action,
    status: 'completed',
    response: data ?? null,
    expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    createdAt: FieldValue.serverTimestamp()
  });

  return { data, replayed: false };
}
