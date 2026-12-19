/**
 * Seeds the 1,500-bed hierarchy (building > floor > ward > room > bed) plus
 * aggregate counters (wardStats/{wardId}, hospitalStats/census).
 *
 * Defaults to DRY RUN. Pass `--commit` to write in 400-op Firestore batches.
 * Usage:
 *   npx tsx scripts/seedBeds1500.ts --dry-run
 *   npx tsx scripts/seedBeds1500.ts --commit
 */
import { ensureAdmin, FieldValue } from '../api/_lib/firebaseAdmin';

interface WardSpec {
  id: string;
  name: string;
  buildingId: string;
  buildingName: string;
  floorId: string;
  floorName: string;
  departmentId: string;
  bedClass: 'general' | 'semi-private' | 'private' | 'deluxe' | 'ICU' | 'NICU' | 'HDU';
  tariffClass: string;
  count: number;
  bedsPerRoom: number;
  isolationCount?: number;
}

const WARDS: WardSpec[] = [
  { id: 'ward-er-main', name: 'Emergency & Trauma Bay', buildingId: 'bldg-trauma', buildingName: 'Trauma Block', floorId: 'flr-trauma-g', floorName: 'Ground Floor', departmentId: 'dept-er', bedClass: 'HDU', tariffClass: 'T-ER', count: 40, bedsPerRoom: 8, isolationCount: 2 },
  { id: 'ward-med-g1', name: 'Medicine Male General', buildingId: 'bldg-main-a', buildingName: 'Main Block A', floorId: 'flr-ma-2', floorName: '2nd Floor', departmentId: 'dept-med', bedClass: 'general', tariffClass: 'T-GEN', count: 120, bedsPerRoom: 10, isolationCount: 4 },
  { id: 'ward-med-g2', name: 'Medicine Female General', buildingId: 'bldg-main-a', buildingName: 'Main Block A', floorId: 'flr-ma-2', floorName: '2nd Floor', departmentId: 'dept-med', bedClass: 'general', tariffClass: 'T-GEN', count: 100, bedsPerRoom: 10, isolationCount: 4 },
  { id: 'ward-surg-g1', name: 'Surgery General Ward', buildingId: 'bldg-main-a', buildingName: 'Main Block A', floorId: 'flr-ma-3', floorName: '3rd Floor', departmentId: 'dept-surg', bedClass: 'general', tariffClass: 'T-GEN', count: 150, bedsPerRoom: 10 },
  { id: 'ward-surg-sp', name: 'Surgery Semi-Private', buildingId: 'bldg-main-a', buildingName: 'Main Block A', floorId: 'flr-ma-3', floorName: '3rd Floor', departmentId: 'dept-surg', bedClass: 'semi-private', tariffClass: 'T-SEMI', count: 40, bedsPerRoom: 2 },
  { id: 'ward-ortho-g1', name: 'Orthopaedics Ward', buildingId: 'bldg-main-a', buildingName: 'Main Block A', floorId: 'flr-ma-4', floorName: '4th Floor', departmentId: 'dept-ortho', bedClass: 'general', tariffClass: 'T-GEN', count: 120, bedsPerRoom: 6 },
  { id: 'ward-ortho-pv', name: 'Ortho Private Wing', buildingId: 'bldg-main-a', buildingName: 'Main Block A', floorId: 'flr-ma-4', floorName: '4th Floor', departmentId: 'dept-ortho', bedClass: 'private', tariffClass: 'T-PVT', count: 30, bedsPerRoom: 1 },
  { id: 'ward-paed-g1', name: 'Paediatrics General', buildingId: 'bldg-mch', buildingName: 'Mother & Child Block', floorId: 'flr-mch-2', floorName: '2nd Floor', departmentId: 'dept-paed', bedClass: 'general', tariffClass: 'T-GEN', count: 100, bedsPerRoom: 8 },
  { id: 'ward-nicu', name: 'NICU Level III', buildingId: 'bldg-mch', buildingName: 'Mother & Child Block', floorId: 'flr-mch-2', floorName: '2nd Floor', departmentId: 'dept-paed', bedClass: 'NICU', tariffClass: 'T-NICU', count: 40, bedsPerRoom: 8, isolationCount: 4 },
  { id: 'ward-obg-g1', name: 'OBG Maternity Ward', buildingId: 'bldg-mch', buildingName: 'Mother & Child Block', floorId: 'flr-mch-3', floorName: '3rd Floor', departmentId: 'dept-obg', bedClass: 'general', tariffClass: 'T-GEN', count: 120, bedsPerRoom: 6 },
  { id: 'ward-obg-dlx', name: 'OBG Deluxe Suites', buildingId: 'bldg-mch', buildingName: 'Mother & Child Block', floorId: 'flr-mch-3', floorName: '3rd Floor', departmentId: 'dept-obg', bedClass: 'deluxe', tariffClass: 'T-DLX', count: 30, bedsPerRoom: 1 },
  { id: 'ward-icu-main', name: 'Central Multidisciplinary ICU', buildingId: 'bldg-ss', buildingName: 'Super Speciality Block', floorId: 'flr-ss-1', floorName: '1st Floor', departmentId: 'dept-icu', bedClass: 'ICU', tariffClass: 'T-ICU', count: 70, bedsPerRoom: 10, isolationCount: 6 },
  { id: 'ward-hdu-main', name: 'Step-Down HDU', buildingId: 'bldg-ss', buildingName: 'Super Speciality Block', floorId: 'flr-ss-1', floorName: '1st Floor', departmentId: 'dept-icu', bedClass: 'HDU', tariffClass: 'T-HDU', count: 40, bedsPerRoom: 8 },
  { id: 'ward-card', name: 'Cardiology & CCU', buildingId: 'bldg-ss', buildingName: 'Super Speciality Block', floorId: 'flr-ss-2', floorName: '2nd Floor', departmentId: 'dept-card', bedClass: 'ICU', tariffClass: 'T-CCU', count: 90, bedsPerRoom: 6 },
  { id: 'ward-neuro', name: 'Neurology & Stroke Unit', buildingId: 'bldg-ss', buildingName: 'Super Speciality Block', floorId: 'flr-ss-3', floorName: '3rd Floor', departmentId: 'dept-neuro', bedClass: 'HDU', tariffClass: 'T-HDU', count: 70, bedsPerRoom: 5 },
  { id: 'ward-nsurg', name: 'Neurosurgery Ward', buildingId: 'bldg-ss', buildingName: 'Super Speciality Block', floorId: 'flr-ss-3', floorName: '3rd Floor', departmentId: 'dept-nsurg', bedClass: 'semi-private', tariffClass: 'T-SEMI', count: 50, bedsPerRoom: 2 },
  { id: 'ward-neph', name: 'Nephrology & Renal', buildingId: 'bldg-ss', buildingName: 'Super Speciality Block', floorId: 'flr-ss-4', floorName: '4th Floor', departmentId: 'dept-neph', bedClass: 'semi-private', tariffClass: 'T-SEMI', count: 50, bedsPerRoom: 2 },
  { id: 'ward-uro', name: 'Urology Ward', buildingId: 'bldg-ss', buildingName: 'Super Speciality Block', floorId: 'flr-ss-4', floorName: '4th Floor', departmentId: 'dept-uro', bedClass: 'semi-private', tariffClass: 'T-SEMI', count: 40, bedsPerRoom: 2 },
  { id: 'ward-pulm', name: 'Pulmonology & Isolation', buildingId: 'bldg-main-b', buildingName: 'Main Block B', floorId: 'flr-mb-2', floorName: '2nd Floor', departmentId: 'dept-pulm', bedClass: 'general', tariffClass: 'T-GEN', count: 60, bedsPerRoom: 6, isolationCount: 10 },
  { id: 'ward-gast', name: 'Gastroenterology Ward', buildingId: 'bldg-main-b', buildingName: 'Main Block B', floorId: 'flr-mb-3', floorName: '3rd Floor', departmentId: 'dept-gast', bedClass: 'semi-private', tariffClass: 'T-SEMI', count: 40, bedsPerRoom: 2 },
  { id: 'ward-onco', name: 'Oncology & Daycare Chemo', buildingId: 'bldg-ss', buildingName: 'Super Speciality Block', floorId: 'flr-ss-5', floorName: '5th Floor', departmentId: 'dept-onco', bedClass: 'private', tariffClass: 'T-PVT', count: 40, bedsPerRoom: 2 },
  { id: 'ward-ophth-ent', name: 'Ophthalmology & ENT', buildingId: 'bldg-main-b', buildingName: 'Main Block B', floorId: 'flr-mb-1', floorName: '1st Floor', departmentId: 'dept-ophthal', bedClass: 'general', tariffClass: 'T-GEN', count: 45, bedsPerRoom: 5 },
  { id: 'ward-psy-derm', name: 'Psychiatry & Dermatology', buildingId: 'bldg-main-b', buildingName: 'Main Block B', floorId: 'flr-mb-4', floorName: '4th Floor', departmentId: 'dept-psy', bedClass: 'general', tariffClass: 'T-GEN', count: 15, bedsPerRoom: 3 }
];

const isCommit = process.argv.includes('--commit');

async function main() {
  const totalBeds = WARDS.reduce((s, w) => s + w.count, 0);
  console.info(`[seedBeds1500] Mode=${isCommit ? 'COMMIT' : 'DRY-RUN'}, Wards=${WARDS.length}, TotalBeds=${totalBeds}`);

  if (!isCommit) {
    WARDS.forEach((w) => console.info(`  [DRY-RUN] ${w.buildingName} > ${w.floorName} > ${w.name}: ${w.count} ${w.bedClass} beds`));
    return;
  }

  const { adminDb } = ensureAdmin();
  let batch = adminDb.batch();
  let ops = 0;

  const commitIfFull = async () => {
    if (ops >= 380) {
      await batch.commit();
      batch = adminDb.batch();
      ops = 0;
    }
  };

  const seenBuildings = new Set<string>();
  const seenFloors = new Set<string>();

  for (const w of WARDS) {
    if (!seenBuildings.has(w.buildingId)) {
      seenBuildings.add(w.buildingId);
      batch.set(adminDb.collection('buildings').doc(w.buildingId), { id: w.buildingId, name: w.buildingName, active: true, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      ops++;
    }
    if (!seenFloors.has(w.floorId)) {
      seenFloors.add(w.floorId);
      batch.set(adminDb.collection('floors').doc(w.floorId), { id: w.floorId, buildingId: w.buildingId, name: w.floorName, active: true, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      ops++;
    }

    batch.set(
      adminDb.collection('wards').doc(w.id),
      {
        id: w.id,
        name: w.name,
        buildingId: w.buildingId,
        buildingName: w.buildingName,
        floorId: w.floorId,
        floorName: w.floorName,
        departmentId: w.departmentId,
        bedClass: w.bedClass,
        tariffClass: w.tariffClass,
        totalBeds: w.count,
        active: true,
        updatedAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    );
    ops++;

    batch.set(
      adminDb.collection('wardStats').doc(w.id),
      {
        wardId: w.id,
        wardName: w.name,
        buildingName: w.buildingName,
        floorName: w.floorName,
        departmentId: w.departmentId,
        bedClass: w.bedClass,
        total: w.count,
        available: w.count,
        occupied: 0,
        cleaning: 0,
        maintenance: 0,
        reserved: 0,
        blocked: 0,
        updatedAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    );
    ops++;

    const roomCount = Math.ceil(w.count / w.bedsPerRoom);
    for (let r = 1; r <= roomCount; r++) {
      const roomId = `room-${w.id}-${r}`;
      batch.set(
        adminDb.collection('rooms').doc(roomId),
        { id: roomId, wardId: w.id, floorId: w.floorId, buildingId: w.buildingId, departmentId: w.departmentId, label: `Room ${r}`, capacity: w.bedsPerRoom },
        { merge: true }
      );
      ops++;
      await commitIfFull();
    }

    for (let b = 1; b <= w.count; b++) {
      const roomNum = Math.ceil(b / w.bedsPerRoom);
      const roomId = `room-${w.id}-${roomNum}`;
      const bedId = `bed-${w.id}-${b}`;
      const isolation = Boolean(w.isolationCount && b <= w.isolationCount);
      batch.set(
        adminDb.collection('beds').doc(bedId),
        {
          id: bedId,
          departmentId: w.departmentId,
          buildingId: w.buildingId,
          floorId: w.floorId,
          wardId: w.id,
          roomId,
          area: w.name,
          label: `${w.id.replace('ward-', '').toUpperCase()}-${String(b).padStart(3, '0')}`,
          bedClass: w.bedClass,
          tariffClass: w.tariffClass,
          isolationFlag: isolation,
          status: 'available',
          patientId: null,
          encounterId: null,
          uhid: null,
          patientName: null,
          triage: null,
          updatedAt: FieldValue.serverTimestamp()
        },
        { merge: true }
      );
      ops++;
      await commitIfFull();
    }
  }

  batch.set(
    adminDb.collection('hospitalStats').doc('census'),
    {
      total: totalBeds,
      available: totalBeds,
      occupied: 0,
      cleaning: 0,
      maintenance: 0,
      reserved: 0,
      blocked: 0,
      wardsCount: WARDS.length,
      updatedAt: FieldValue.serverTimestamp()
    },
    { merge: true }
  );
  await batch.commit();
  console.info(`Seeded ${totalBeds} beds across ${WARDS.length} wards cleanly.`);
}

main().catch((err) => {
  console.error('Seed beds failed:', err);
  process.exit(1);
});
