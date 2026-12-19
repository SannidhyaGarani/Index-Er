import { describe, expect, it } from 'vitest';
import { CircuitBreaker } from '../api/_lib/circuitBreaker';
import { buildIdempotencyDocId } from '../api/_lib/idempotency';
import { enqueueOfflineEntry, syncOfflineQueue } from '../src/services/offlineDowntimeQueue';

describe('Reliability: Circuit Breaker, Idempotency & Offline Sync', () => {
  it('opens circuit breaker after threshold failures and transitions to HALF_OPEN after cooldown', async () => {
    const cb = new CircuitBreaker(2, 1000);
    await expect(cb.execute(async () => { throw new Error('down'); }, 0)).rejects.toThrow('down');
    await expect(cb.execute(async () => { throw new Error('down'); }, 10)).rejects.toThrow('down');
    expect(cb.getState(100)).toBe('OPEN');
    await expect(cb.execute(async () => 'ok', 200)).rejects.toThrow('OPEN');
    expect(cb.getState(1200)).toBe('HALF_OPEN');
    expect(await cb.execute(async () => 'recovered', 1200)).toBe('recovered');
    expect(cb.getState(1200)).toBe('CLOSED');
  });

  it('produces deterministic idempotency keys and syncs offline queue with zero duplicates', async () => {
    const k1 = buildIdempotencyDocId('u1', 'billingCreateBill', 'key-1');
    const k2 = buildIdempotencyDocId('u1', 'billingCreateBill', 'key-1');
    expect(k1).toBe(k2);

    let queue = enqueueOfflineEntry(
      { idempotencyKey: 'off-1', kind: 'vitals', uhid: 'IDX-1', payload: { pulse: 84 }, recordedAtIso: '2026-12-19T10:00:00Z' },
      []
    );
    // Duplicate enqueue ignored
    queue = enqueueOfflineEntry(
      { idempotencyKey: 'off-1', kind: 'vitals', uhid: 'IDX-1', payload: { pulse: 84 }, recordedAtIso: '2026-12-19T10:00:00Z' },
      queue
    );
    queue = enqueueOfflineEntry(
      { idempotencyKey: 'off-2', kind: 'mar', uhid: 'IDX-1', payload: { drug: 'Ceftriaxone' }, recordedAtIso: '2026-12-19T10:05:00Z' },
      queue
    );
    expect(queue.length).toBe(2);

    const syncedKeys = new Set<string>();
    const sent: string[] = [];
    const r1 = await syncOfflineQueue(
      queue,
      async (item) => {
        if (item.idempotencyKey === 'off-2') throw new Error('API 503');
        sent.push(item.idempotencyKey);
      },
      syncedKeys
    );
    expect(r1.syncedCount).toBe(1);
    expect(r1.failedCount).toBe(1);
    expect(r1.updatedQueue.find((i) => i.idempotencyKey === 'off-2')?.status).toBe('failed');

    // Reconnect retry: off-1 skipped (no duplicate!), off-2 succeeds
    const r2 = await syncOfflineQueue(
      r1.updatedQueue,
      async (item) => { sent.push(item.idempotencyKey); },
      syncedKeys
    );
    expect(r2.skippedDuplicates).toBe(1);
    expect(r2.syncedCount).toBe(1);
    expect(sent).toEqual(['off-1', 'off-2']);
  });
});
