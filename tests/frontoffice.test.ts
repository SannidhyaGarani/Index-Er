import { describe, expect, it } from 'vitest';
import { formatPassCode, isPassActive, TARIFF_LOOKUP_MASTER } from '../api/_lib/modules/frontoffice';

describe('Front Office helpers', () => {
  it('formats visitor/attendant passes and checks expiry window', () => {
    expect(formatPassCode(42, 'ATTENDANT')).toMatch(/^ATT-\d{4}-00042$/);
    expect(formatPassCode(7, 'VISITOR')).toMatch(/^VIS-\d{4}-00007$/);
    expect(isPassActive('2027-01-01T00:00:00.000Z', '2026-12-19T00:00:00.000Z')).toBe(true);
    expect(isPassActive('2026-01-01T00:00:00.000Z', '2026-12-19T00:00:00.000Z')).toBe(false);
  });

  it('exposes multi-payer rates across cash, TPA, PM-JAY and CGHS', () => {
    expect(TARIFF_LOOKUP_MASTER.length).toBeGreaterThanOrEqual(5);
    for (const t of TARIFF_LOOKUP_MASTER) {
      expect(t.cash).toBeGreaterThan(0);
      expect(t.pmjay).toBeGreaterThan(0);
    }
  });
});
