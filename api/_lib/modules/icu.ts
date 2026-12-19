import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { parseInput } from '../schemas';

export function computeGcs(eye: number, verbal: number, motor: number): number {
  return Math.max(3, Math.min(15, eye + verbal + motor));
}

export function computeApgar(input: {
  appearance: number;
  pulse: number;
  grimace: number;
  activity: number;
  respiration: number;
}): number {
  return input.appearance + input.pulse + input.grimace + input.activity + input.respiration;
}

export function computeSofaScore(input: {
  pao2Fio2?: number;
  platelets?: number;
  bilirubin?: number;
  mapMmHg?: number;
  gcs?: number;
  creatinine?: number;
}): number {
  let score = 0;
  if (input.pao2Fio2 !== undefined) {
    if (input.pao2Fio2 < 100) score += 4;
    else if (input.pao2Fio2 < 200) score += 3;
    else if (input.pao2Fio2 < 300) score += 2;
    else if (input.pao2Fio2 < 400) score += 1;
  }
  if (input.platelets !== undefined) {
    if (input.platelets < 20) score += 4;
    else if (input.platelets < 50) score += 3;
    else if (input.platelets < 100) score += 2;
    else if (input.platelets < 150) score += 1;
  }
  if (input.bilirubin !== undefined) {
    if (input.bilirubin >= 12) score += 4;
    else if (input.bilirubin >= 6) score += 3;
    else if (input.bilirubin >= 2) score += 2;
    else if (input.bilirubin >= 1.2) score += 1;
  }
  if (input.mapMmHg !== undefined && input.mapMmHg < 70) score += 1;
  if (input.gcs !== undefined) {
    if (input.gcs < 6) score += 4;
    else if (input.gcs <= 9) score += 3;
    else if (input.gcs <= 12) score += 2;
    else if (input.gcs <= 14) score += 1;
  }
  if (input.creatinine !== undefined) {
    if (input.creatinine >= 5.0) score += 4;
    else if (input.creatinine >= 3.5) score += 3;
    else if (input.creatinine >= 2.0) score += 2;
    else if (input.creatinine >= 1.2) score += 1;
  }
  return score;
}

export function computeApacheII(input: { age: number; gcs: number; mapMmHg: number; hr: number; tempC: number }): number {
  let pts = 0;
  if (input.age >= 75) pts += 6;
  else if (input.age >= 65) pts += 5;
  else if (input.age >= 55) pts += 3;
  else if (input.age >= 45) pts += 2;
  pts += 15 - Math.max(3, Math.min(15, input.gcs));
  if (input.mapMmHg < 50 || input.mapMmHg >= 160) pts += 4;
  else if (input.mapMmHg < 70 || input.mapMmHg >= 110) pts += 2;
  if (input.hr >= 180 || input.hr < 40) pts += 4;
  else if (input.hr >= 140 || input.hr < 55) pts += 3;
  if (input.tempC >= 41 || input.tempC < 30) pts += 4;
  else if (input.tempC >= 39 || input.tempC < 34) pts += 3;
  return pts;
}

const icuEntrySchema = z.object({
  uhid: z.string().trim().min(1),
  unit: z.enum(['ICU', 'NICU', 'PICU', 'CCU', 'HDU']).default('ICU'),
  departmentId: z.string().trim().default('dept-icu'),
  entryType: z.enum(['flowsheet', 'ventilator', 'infusion', 'lines_tubes', 'scores', 'bundle', 'family_update']),
  data: z.record(z.string(), z.any())
});

export async function handleIcuAddEntry(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const input = parseInput(icuEntrySchema, raw);
  const { adminDb } = ensureAdmin();

  const ref = adminDb.collection('icuEntries').doc();
  await ref.set({
    id: ref.id,
    ...input,
    recordedBy: caller.uid,
    recordedByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });

  return { entryId: ref.id, entryType: input.entryType };
}
