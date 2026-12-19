import { describe, it, expect } from 'vitest';
import { formatOpdToken, isDoctorOnLeave } from '../api/_lib/modules/opd';

describe('OPD module helpers', () => {
  it('formats atomic per-doctor queue tokens cleanly', () => {
    expect(formatOpdToken('med', 1)).toBe('MED-001');
    expect(formatOpdToken('cardio', 42)).toBe('CARD-042');
  });

  it('detects doctor leave dates accurately', () => {
    const leaves = [{ from: '2026-12-20', to: '2026-12-25' }];
    expect(isDoctorOnLeave(leaves, '2026-12-22')).toBe(true);
    expect(isDoctorOnLeave(leaves, '2026-12-19')).toBe(false);
  });
});
