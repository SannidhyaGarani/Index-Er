import type { Firestore } from 'firebase-admin/firestore';
import { FieldValue, getIstDateParts } from './firebaseAdmin';
import { RpcError } from './errors';

export const UHID_SHARDS = 20;

/**
 * Generates a mathematically collision-free hospital-wide UHID in format
 * IDX-YYMM-NNNNNN using sharded Firestore counters (counters/uhid_YYMM_s{0..19}).
 *
 * Bijection: num = (seq - 1) * UHID_SHARDS + shard + 1
 * - shard 0 -> 1, 21, 41, ...
 * - shard 1 -> 2, 22, 42, ...
 * - shard 19 -> 20, 40, 60, ...
 * Eliminates hot-document contention under 500+ concurrent registrations.
 */
export async function generateNextUhid(
  adminDb: Firestore,
  date: Date = new Date()
): Promise<{ uhid: string; shard: number; seq: number; yyMM: string }> {
  const { yyMM } = getIstDateParts(date);
  const startShard = Math.floor(Math.random() * UHID_SHARDS);
  const maxAttempts = 6;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const shard = (startShard + attempt * 7) % UHID_SHARDS;
    const counterRef = adminDb.collection('counters').doc(`uhid_${yyMM}_s${shard}`);

    try {
      const seq = await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(counterRef);
        const nextSeq = snap.exists ? Number(snap.data()?.seq || 0) + 1 : 1;
        tx.set(
          counterRef,
          {
            type: 'uhid',
            yyMM,
            shard,
            seq: nextSeq,
            updatedAt: FieldValue.serverTimestamp()
          },
          { merge: true }
        );
        return nextSeq;
      });

      const numericId = (seq - 1) * UHID_SHARDS + shard + 1;
      const uhid = `IDX-${yyMM}-${String(numericId).padStart(6, '0')}`;
      return { uhid, shard, seq, yyMM };
    } catch (err: any) {
      const code = String(err?.code || '');
      const isRetryable =
        code === '10' ||
        code.toLowerCase().includes('aborted') ||
        code.toLowerCase().includes('deadline') ||
        code === '4';
      if (!isRetryable || attempt === maxAttempts - 1) {
        if (attempt === maxAttempts - 1) {
          throw new RpcError('resource-exhausted', 'UHID counter contention; please retry registration.', 503);
        }
        throw err;
      }
      await new Promise((r) => setTimeout(r, 20 + Math.floor(Math.random() * 60) * (attempt + 1)));
    }
  }

  throw new RpcError('internal', 'Failed to allocate UHID.', 500);
}
