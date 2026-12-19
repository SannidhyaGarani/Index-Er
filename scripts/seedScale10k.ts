/**
 * IndexHMS Scale Seed Script:
 *   10,000 patients | 2,000 encounters | 1,500 beds
 *
 * Defaults to --dry-run (safe, no writes). Pass --commit ONLY against emulator or approved staging DB.
 */
const PATIENT_COUNT = 10_000;
const ENCOUNTER_COUNT = 2_000;
const BED_COUNT = 1_500;
const BATCH_SIZE = 400;

const isCommit = process.argv.includes('--commit');
const DEPARTMENTS = ['dept-er', 'dept-med', 'dept-surg', 'dept-ortho', 'dept-obg', 'dept-paeds', 'dept-icu', 'dept-cardio'];

const pad = (n: number, len = 6) => String(n).padStart(len, '0');

async function main() {
  const patients = Array.from({ length: PATIENT_COUNT }, (_, i) => ({
    uhid: `IDX-2612-${pad(i + 1)}`,
    name: `Patient ${pad(i + 1, 5)}`,
    age: 18 + (i % 65),
    sex: i % 2 === 0 ? 'Male' : 'Female',
    mobile: `9826${pad(i % 1000000, 6)}`,
    departmentId: DEPARTMENTS[i % DEPARTMENTS.length]
  }));

  const encounters = Array.from({ length: ENCOUNTER_COUNT }, (_, i) => ({
    id: `enc-scale-${pad(i + 1, 5)}`,
    uhid: patients[i].uhid,
    type: i % 4 === 0 ? 'IPD' : i % 4 === 1 ? 'OPD' : i % 4 === 2 ? 'ER' : 'DAYCARE',
    departmentId: DEPARTMENTS[i % DEPARTMENTS.length],
    status: i % 3 === 0 ? 'Active' : 'Completed'
  }));

  const beds = Array.from({ length: BED_COUNT }, (_, i) => ({
    id: `bed-scale-${pad(i + 1, 4)}`,
    wardId: `ward-${Math.floor(i / 60) + 1}`,
    departmentId: DEPARTMENTS[i % DEPARTMENTS.length],
    label: `B-${pad(i + 1, 4)}`,
    status: i < 950 ? 'occupied' : 'available'
  }));

  const totalWrites = patients.length + encounters.length + beds.length;
  const batchesNeeded = Math.ceil(totalWrites / BATCH_SIZE);

  console.log(
    `[seedScale10k] mode=${isCommit ? 'COMMIT' : 'DRY-RUN'} patients=${patients.length} encounters=${encounters.length} beds=${beds.length} batches=${batchesNeeded} batchSize=${BATCH_SIZE}`
  );

  if (!isCommit) {
    console.log('[seedScale10k] Dry-run verified. Sample:', {
      firstPatient: patients[0],
      lastPatient: patients[patients.length - 1],
      firstEncounter: encounters[0],
      lastBed: beds[beds.length - 1]
    });
    return;
  }

  const { ensureAdmin, FieldValue } = await import('../api/_lib/firebaseAdmin');
  const { adminDb } = ensureAdmin();

  const writeChunked = async (col: string, rows: Array<Record<string, any>>, idKey: string) => {
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
      const batch = adminDb.batch();
      const slice = rows.slice(i, i + BATCH_SIZE);
      for (const r of slice) {
        batch.set(adminDb.collection(col).doc(r[idKey]), { ...r, createdAt: FieldValue.serverTimestamp() }, { merge: true });
      }
      await batch.commit();
      if ((i / BATCH_SIZE) % 5 === 0) {
        console.log(`[seedScale10k] ${col}: committed ${Math.min(i + BATCH_SIZE, rows.length)}/${rows.length}`);
      }
    }
  };

  await writeChunked('patientsMaster', patients, 'uhid');
  await writeChunked('encounters', encounters, 'id');
  await writeChunked('beds', beds, 'id');
  console.log('[seedScale10k] Complete.');
}

main().catch((err) => {
  console.error('[seedScale10k] FAILED:', err);
  process.exit(1);
});
