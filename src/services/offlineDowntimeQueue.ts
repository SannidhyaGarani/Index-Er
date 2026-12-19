export interface OfflineQueueItem {
  idempotencyKey: string;
  kind: 'vitals' | 'nursing_note' | 'mar';
  uhid: string;
  payload: Record<string, unknown>;
  recordedAtIso: string;
  status: 'queued' | 'synced' | 'failed';
  attempts: number;
  lastError?: string;
}

export interface DowntimeSnapshot {
  cachedAtIso: string;
  wardName: string;
  census: Array<{ uhid: string; bed: string; name: string; status: string }>;
  activeMeds: Array<{ uhid: string; drug: string; dose: string; dueAt: string }>;
  handoverRoster: Array<{ shift: string; staffName: string; role: string }>;
}

const CACHE_KEY = 'indexhms_downtime_snapshot_v1';
const QUEUE_KEY = 'indexhms_offline_queue_v1';

export function saveDowntimeSnapshot(snapshot: DowntimeSnapshot, store: Storage = localStorage): void {
  store.setItem(CACHE_KEY, JSON.stringify(snapshot));
}

export function loadDowntimeSnapshot(store: Storage = localStorage): DowntimeSnapshot | null {
  try {
    const raw = store.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as DowntimeSnapshot) : null;
  } catch {
    return null;
  }
}

export function loadOfflineQueue(store?: Storage): OfflineQueueItem[] {
  const s = store ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  if (!s) return [];
  try {
    const raw = s.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as OfflineQueueItem[]) : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineEntry(
  item: Omit<OfflineQueueItem, 'status' | 'attempts'>,
  queue: OfflineQueueItem[]
): OfflineQueueItem[] {
  // Prevent duplicate idempotency keys in local queue
  if (queue.some((q) => q.idempotencyKey === item.idempotencyKey)) {
    return queue;
  }
  return [...queue, { ...item, status: 'queued', attempts: 0 }];
}

/**
 * Syncs queued offline ward entries (vitals, nursing notes, MAR) exactly once.
 * Never swallows errors: failed items stay visible with status='failed' and lastError.
 */
export async function syncOfflineQueue(
  queue: OfflineQueueItem[],
  sender: (item: OfflineQueueItem) => Promise<void>,
  alreadySyncedKeys: Set<string> = new Set()
): Promise<{
  updatedQueue: OfflineQueueItem[];
  syncedCount: number;
  failedCount: number;
  skippedDuplicates: number;
}> {
  let syncedCount = 0;
  let failedCount = 0;
  let skippedDuplicates = 0;
  const updatedQueue: OfflineQueueItem[] = [];

  for (const item of queue) {
    if (item.status === 'synced' || alreadySyncedKeys.has(item.idempotencyKey)) {
      skippedDuplicates += 1;
      updatedQueue.push({ ...item, status: 'synced' });
      continue;
    }
    try {
      await sender(item);
      alreadySyncedKeys.add(item.idempotencyKey);
      syncedCount += 1;
      updatedQueue.push({ ...item, status: 'synced', attempts: item.attempts + 1, lastError: undefined });
    } catch (err: any) {
      failedCount += 1;
      updatedQueue.push({
        ...item,
        status: 'failed',
        attempts: item.attempts + 1,
        lastError: err?.message || 'Sync failed — retry when online'
      });
    }
  }

  return { updatedQueue, syncedCount, failedCount, skippedDuplicates };
}
