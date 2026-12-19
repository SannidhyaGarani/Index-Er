import { describe, expect, it } from 'vitest';
import { calculateEddFromLmp, evaluatePartographProgress } from '../api/_lib/modules/obg';

describe('Labour Room & Obstetrics helpers', () => {
  it('classifies WHO partograph zones correctly across alert and action lines', () => {
    expect(evaluatePartographProgress(2, 6).zone).toBe('NORMAL');
    expect(evaluatePartographProgress(4, 6).zone).toBe('ALERT');
    expect(evaluatePartographProgress(6, 5).zone).toBe('ACTION');
  });

  it('computes EDD via Naegele rule (+280 days from LMP)', () => {
    expect(calculateEddFromLmp('2026-01-01')).toBe('2026-10-08');
    expect(calculateEddFromLmp('invalid')).toBe('');
  });
});
