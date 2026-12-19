import { describe, expect, it } from 'vitest';
import { canFreeBedAfterCleaning, computeDowntimeMinutes } from '../api/_lib/modules/facility';

describe('Facility & Housekeeping helpers', () => {
  it('computes biomedical equipment breakdown downtime accurately', () => {
    expect(computeDowntimeMinutes('2026-12-19T10:00:00Z', '2026-12-19T12:30:00Z')).toBe(150);
  });

  it('frees a bed only when status is cleaning and checklist is complete', () => {
    expect(canFreeBedAfterCleaning('cleaning', true)).toBe(true);
    expect(canFreeBedAfterCleaning('cleaning', false)).toBe(false);
    expect(canFreeBedAfterCleaning('occupied', true)).toBe(false);
  });
});
