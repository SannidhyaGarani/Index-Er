import { ensureAdmin, FieldValue } from './firebaseAdmin';
import { RpcError } from './errors';

interface BucketEntry {
  count: number;
  resetAt: number;
}

const memoryBuckets = new Map<string, BucketEntry>();

/**
 * Per-uid (or IP) rate limiter. Uses a fast in-memory window plus best-effort
 * Firestore persistence for cross-instance enforcement on serverless cold starts.
 */
export async function enforceRateLimit(
  subjectKey: string,
  action: string,
  maxRequests = 60,
  windowSeconds = 60
): Promise<void> {
  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  const key = `${subjectKey}:${action}`.replace(/[^a-zA-Z0-9_:.-]/g, '_').slice(0, 120);

  // Fast-path memory limit
  const local = memoryBuckets.get(key);
  if (!local || local.resetAt <= now) {
    memoryBuckets.set(key, { count: 1, resetAt: now + windowMs });
  } else {
    local.count += 1;
    if (local.count > maxRequests) {
      throw new RpcError(
        'resource-exhausted',
        `Rate limit exceeded for "${action}". Try again in a moment.`,
        429
      );
    }
  }

  // Opportunistic Firestore bucket for multi-instance protection on sensitive endpoints
  const sensitive = new Set([
    'bootstrapFirstAdmin',
    'createUser',
    'bulkImportUsers',
    'resetUserPassword',
    'mergePatients',
    'permanentlyDelete',
    'initMultipartUpload'
  ]);
  if (!sensitive.has(action)) return;

  try {
    const { adminDb } = ensureAdmin();
    const bucketId = `${key}_${Math.floor(now / windowMs)}`;
    const ref = adminDb.collection('rateLimits').doc(bucketId);
    const allowed = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists ? Number(snap.data()?.count || 0) : 0;
      if (current >= maxRequests) return false;
      tx.set(
        ref,
        {
          subjectKey,
          action,
          count: current + 1,
          expiresAt: new Date(now + windowMs * 2),
          updatedAt: FieldValue.serverTimestamp()
        },
        { merge: true }
      );
      return true;
    });

    if (!allowed) {
      throw new RpcError(
        'resource-exhausted',
        `Rate limit exceeded for "${action}". Try again shortly.`,
        429
      );
    }
  } catch (err) {
    if (err instanceof RpcError) throw err;
    // Do not break clinical workflow if rateLimits write fails transiently
  }
}
