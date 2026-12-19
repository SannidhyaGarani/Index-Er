import { describe, it, expect } from 'vitest';
import { computeGcs, computeApgar, computeSofaScore, computeApacheII } from '../api/_lib/modules/icu';

describe('Critical Care ICU scores', () => {
  it('calculates GCS, Apgar, SOFA, and APACHE II accurately', () => {
    expect(computeGcs(4, 5, 6)).toBe(15);
    expect(computeApgar({ appearance: 2, pulse: 2, grimace: 1, activity: 2, respiration: 2 })).toBe(9);
    expect(computeSofaScore({ pao2Fio2: 180, platelets: 45, bilirubin: 2.5, mapMmHg: 65, gcs: 11, creatinine: 2.1 })).toBe(13);
    expect(computeApacheII({ age: 68, gcs: 10, mapMmHg: 60, hr: 145, tempC: 39.2 })).toBe(18);
  });
});
