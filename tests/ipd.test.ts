import { describe, it, expect } from 'vitest';
import { computeMarStatus, canCompleteDischarge } from '../api/_lib/modules/ipd';

describe('IPD module helpers', () => {
  it('computes MAR statuses accurately', () => {
    const now = Date.parse('2026-12-19T12:00:00Z');
    expect(computeMarStatus('2026-12-19T11:00:00Z', null, now)).toBe('OVERDUE');
    expect(computeMarStatus('2026-12-19T12:15:00Z', null, now)).toBe('DUE');
    expect(computeMarStatus('2026-12-19T14:00:00Z', null, now)).toBe('UPCOMING');
    expect(computeMarStatus('2026-12-19T11:00:00Z', '2026-12-19T11:05:00Z', now)).toBe('GIVEN');
  });

  it('requires all 3 clearances before discharge', () => {
    expect(canCompleteDischarge({ nursing: true, pharmacy: true, billing: false })).toBe(false);
    expect(canCompleteDischarge({ nursing: true, pharmacy: true, billing: true })).toBe(true);
  });
});
