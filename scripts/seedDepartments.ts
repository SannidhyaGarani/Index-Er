/**
 * Idempotent Department Master Seeder for IndexHMS.
 * Usage:
 *   npx tsx scripts/seedDepartments.ts
 *   npx tsx scripts/seedDepartments.ts --file=./custom-departments.json
 */
import fs from 'node:fs';
import { ensureAdmin, FieldValue } from '../api/_lib/firebaseAdmin';
import { DEFAULT_DEPARTMENT_MASTER, type DepartmentSeedEntry } from '../src/data/hmsCatalogue';

async function main() {
  const fileArg = process.argv.find((a) => a.startsWith('--file='));
  let list: DepartmentSeedEntry[] = DEFAULT_DEPARTMENT_MASTER;

  if (fileArg) {
    const filePath = fileArg.split('=')[1];
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!Array.isArray(parsed)) throw new Error('Custom department file must contain a JSON array.');
    list = parsed;
    console.info(`Loaded ${list.length} departments from ${filePath}`);
  } else {
    console.info(`Using DEFAULT_DEPARTMENT_MASTER (${list.length} departments)`);
  }

  const { adminDb } = ensureAdmin();
  const batch = adminDb.batch();
  let totalBeds = 0;

  for (const d of list) {
    totalBeds += Number(d.bedCount || 0);
    const ref = adminDb.collection('departments').doc(d.id);
    batch.set(
      ref,
      {
        id: d.id,
        name: d.name,
        code: d.code.toUpperCase(),
        type: d.type,
        building: d.building,
        floor: d.floor,
        costCentre: d.costCentre,
        enabledModules: d.enabledModules,
        bedCount: d.bedCount,
        totalBeds: d.bedCount,
        active: true,
        updatedAt: FieldValue.serverTimestamp(),
        createdAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    );
  }

  await batch.commit();
  console.info(`Seeded ${list.length} departments successfully (total planned beds: ${totalBeds}).`);
}

main().catch((err) => {
  console.error('Department seed failed:', err);
  process.exit(1);
});
