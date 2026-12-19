/**
 * Safe Migration Script: Existing ER `patients` -> Unified `patients` (UHID) + `encounters` (ER).
 *
 * Defaults to DRY RUN mode (no writes). Pass `--commit` to execute writes.
 * Usage:
 *   npx tsx scripts/migrateErToEncounters.ts --dry-run
 *   npx tsx scripts/migrateErToEncounters.ts --commit
 */
import { ensureAdmin, FieldValue } from '../api/_lib/firebaseAdmin';
import { generateNextUhid } from '../api/_lib/uhid';

const isCommit = process.argv.includes('--commit');
const dryRun = !isCommit || process.argv.includes('--dry-run');

function buildPrefixes(name: string, uhid: string, mobile: string): string[] {
  const tokens = new Set<string>([uhid.toLowerCase()]);
  for (const part of name.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean)) {
    for (let i = 2; i <= Math.min(part.length, 10); i++) tokens.add(part.slice(0, i));
  }
  const digits = mobile.replace(/\D/g, '');
  if (digits.length >= 6) {
    tokens.add(digits.slice(-10));
    tokens.add(digits.slice(-6));
  }
  return Array.from(tokens).slice(0, 40);
}

async function main() {
  console.info(`[migrateErToEncounters] Mode: ${dryRun ? 'DRY-RUN (no writes)' : 'COMMIT (writing to Firestore)'}`);
  const { adminDb } = ensureAdmin();

  let scanned = 0;
  let migrated = 0;
  let skipped = 0;
  let lastDoc: FirebaseFirestore.QueryDocumentSnapshot | null = null;

  while (true) {
    let q = adminDb.collection('patients').orderBy('__name__').limit(100);
    if (lastDoc) q = q.startAfter(lastDoc);
    const snap = await q.get();
    if (snap.empty) break;

    for (const docSnap of snap.docs) {
      scanned++;
      const p = docSnap.data();

      // Skip already-unified UHID master docs or already-migrated ER docs
      if (docSnap.id.startsWith('IDX-') || p.encounterId) {
        skipped++;
        continue;
      }

      const name = p.demographics?.name || 'Unknown';
      const mobile = p.demographics?.mobile || '';
      const arrivalIso = p.arrival?.dateTime || new Date().toISOString();

      if (dryRun) {
        console.info(`  [DRY-RUN] Would migrate ER patient ${docSnap.id} (${p.erNumber || 'no-er'}, "${name}") -> new UHID + ER encounter`);
        migrated++;
        continue;
      }

      const { uhid } = await generateNextUhid(adminDb, new Date(arrivalIso));
      const encRef = adminDb.collection('encounters').doc(`enc-er-${docSnap.id}`);
      const batch = adminDb.batch();

      batch.set(
        adminDb.collection('patients').doc(uhid),
        {
          uhid,
          departmentId: p.departmentId || 'dept-er',
          demographics: {
            ...p.demographics,
            nameLower: name.toLowerCase().trim(),
            mobileNormalized: mobile.replace(/\D/g, '').slice(-10),
            aadhaarLast4: null
          },
          payerType: 'Self',
          bloodGroup: 'Unknown',
          preferredLanguage: 'en',
          allergies: p.clinical?.allergies || [],
          searchPrefixes: buildPrefixes(name, uhid, mobile),
          legacyPatientIds: [docSnap.id],
          isMerged: false,
          mergedInto: null,
          isDeleted: Boolean(p.isDeleted),
          consentGiven: Boolean(p.consentGiven),
          consentBy: p.consentBy || name,
          createdBy: p.createdBy || 'migration',
          createdAt: p.createdAt || FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp()
        },
        { merge: true }
      );

      batch.set(encRef, {
        id: encRef.id,
        uhid,
        type: 'ER',
        departmentId: p.departmentId || 'dept-er',
        doctorUid: p.assignedPgUid || null,
        doctorName: p.assignedPgName || p.consultant || '',
        patientName: name,
        patientAge: p.demographics?.age ?? null,
        patientGender: p.demographics?.sex || 'Male',
        chiefComplaint: p.clinical?.chiefComplaint || '',
        triage: p.triage || null,
        status: p.status || 'Active',
        bedId: p.bedId || null,
        bedLabel: p.bed || null,
        legacyPatientId: docSnap.id,
        erNumber: p.erNumber || null,
        isClosed: Boolean(p.isClosed),
        startAt: arrivalIso,
        endAt: p.isClosed ? p.outcome?.date || arrivalIso : null,
        createdBy: p.createdBy || 'migration',
        createdAt: p.createdAt || FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      });

      // Keep legacy ER doc intact & linked so existing /patients/:id links keep working seamlessly
      batch.update(docSnap.ref, {
        uhid,
        encounterId: encRef.id,
        migratedAt: FieldValue.serverTimestamp()
      });

      await batch.commit();
      migrated++;
    }

    lastDoc = snap.docs[snap.docs.length - 1];
    if (snap.size < 100) break;
  }

  console.info(`[migrateErToEncounters] Done. Scanned=${scanned}, Migrated=${migrated}, Skipped=${skipped}`);
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
