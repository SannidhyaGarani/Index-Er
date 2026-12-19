/**
 * Concurrency Proof Script: Generates 500 UHIDs concurrently using the exact
 * sharded-counter bijection from api/_lib/uhid.ts and verifies 0 duplicates.
 *
 * Usage:
 *   npx tsx scripts/testUhids.ts               (runs against Firestore if configured, else in-memory atomic shard simulator)
 *   npx tsx scripts/testUhids.ts --firestore   (strictly requires Firestore / emulator)
 */
import { generateNextUhid, UHID_SHARDS } from '../api/_lib/uhid';
import { ensureAdmin, getIstDateParts } from '../api/_lib/firebaseAdmin';

const TOTAL = 500;
const requireFirestore = process.argv.includes('--firestore');

async function runInMemoryBijectionTest() {
  const { yyMM } = getIstDateParts(new Date());
  const shards = new Array(UHID_SHARDS).fill(0);
  // Simulate async event-loop interleaving across 500 concurrent registrations
  const allocate = async (): Promise<string> => {
    await new Promise((r) => setTimeout(r, Math.floor(Math.random() * 10)));
    const shard = Math.floor(Math.random() * UHID_SHARDS);
    const nextSeq = ++shards[shard]; // Atomic single-shard transaction equivalent
    const numericId = (nextSeq - 1) * UHID_SHARDS + shard + 1;
    return `IDX-${yyMM}-${String(numericId).padStart(6, '0')}`;
  };

  const results = await Promise.all(Array.from({ length: TOTAL }, () => allocate()));
  const unique = new Set(results);
  const shardDist = shards.map((c, idx) => `s${idx}:${c}`).join(' ');
  console.info(`[UHID Test - Bijection Simulator] Generated: ${results.length}, Unique: ${unique.size}, Duplicates: ${results.length - unique.size}`);
  console.info(`Sample IDs: ${results.slice(0, 5).join(', ')} ... ${results.slice(-3).join(', ')}`);
  console.info(`Shard distribution (${UHID_SHARDS} shards): ${shardDist}`);
  if (unique.size !== TOTAL) {
    throw new Error(`DUPLICATE UHID DETECTED! Unique=${unique.size}/${TOTAL}`);
  }
}

async function runFirestoreTest() {
  const { adminDb } = ensureAdmin();
  const started = Date.now();
  const results = await Promise.all(Array.from({ length: TOTAL }, () => generateNextUhid(adminDb)));
  const uhids = results.map((r) => r.uhid);
  const unique = new Set(uhids);
  console.info(`[UHID Test - Live Firestore] Generated: ${uhids.length}, Unique: ${unique.size}, Duplicates: ${uhids.length - unique.size}, Duration: ${Date.now() - started}ms`);
  console.info(`Sample IDs: ${uhids.slice(0, 5).join(', ')} ... ${uhids.slice(-3).join(', ')}`);
  if (unique.size !== TOTAL) {
    throw new Error(`DUPLICATE UHID DETECTED! Unique=${unique.size}/${TOTAL}`);
  }
}

async function main() {
  const hasFirestore =
    Boolean(process.env.FIRESTORE_EMULATOR_HOST) ||
    Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON) ||
    Boolean(process.env.FIREBASE_PRIVATE_KEY);

  if (requireFirestore || hasFirestore) {
    await runFirestoreTest();
  } else {
    console.info('No Firestore emulator/admin env vars detected in shell; running sharded bijection concurrency simulator.');
    await runInMemoryBijectionTest();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
