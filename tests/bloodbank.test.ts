import { describe, expect, it } from 'vitest';
import { computeComponentExpiry, isBloodGroupCompatible, isScreeningClear } from '../api/_lib/modules/bloodbank';

describe('Blood Bank helpers', () => {
  it('enforces ABO/Rh red-cell compatibility accurately', () => {
    expect(isBloodGroupCompatible('O-', 'AB+')).toBe(true);
    expect(isBloodGroupCompatible('A+', 'B+')).toBe(false);
    expect(isBloodGroupCompatible('B+', 'O-')).toBe(false);
    expect(isBloodGroupCompatible('A-', 'A+')).toBe(true);
  });

  it('computes component expiry dates and blocks TTI-reactive units', () => {
    expect(computeComponentExpiry('2026-01-01', 'Platelets')).toBe('2026-01-06');
    expect(computeComponentExpiry('2026-01-01', 'PRBC')).toBe('2026-02-12');
    expect(isScreeningClear({ hiv: 'non_reactive', hbv: 'non_reactive', hcv: 'non_reactive', syphilis: 'non_reactive', malaria: 'non_reactive' })).toBe(true);
    expect(isScreeningClear({ hiv: 'reactive', hbv: 'non_reactive', hcv: 'non_reactive', syphilis: 'non_reactive', malaria: 'non_reactive' })).toBe(false);
  });
});
