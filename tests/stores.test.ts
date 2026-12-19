import { describe, expect, it } from 'vitest';
import { canTransitionP2P, computeStraightLineDepreciation } from '../api/_lib/modules/stores';

describe('Purchase, Stores & Inventory helpers', () => {
  it('enforces sequential P2P workflow transitions', () => {
    expect(canTransitionP2P('indent', 'rfq')).toBe(true);
    expect(canTransitionP2P('po', 'grn')).toBe(true);
    expect(canTransitionP2P('indent', 'paid')).toBe(false);
    expect(canTransitionP2P('grn', 'po')).toBe(false);
  });

  it('computes straight-line asset depreciation and book value accurately', () => {
    expect(computeStraightLineDepreciation({ purchaseCost: 1000000, salvageValue: 100000, usefulLifeYears: 9, yearsElapsed: 3 })).toEqual({
      annualDepreciation: 100000,
      accumulatedDepreciation: 300000,
      bookValue: 700000
    });
  });
});
