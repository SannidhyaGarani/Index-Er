import { describe, expect, it } from 'vitest';
import { computeBillTotals, getDiscountLimitPct } from '../api/_lib/modules/billing';

describe('Billing helpers', () => {
  it('calculates GST, discount, advance and balance accurately', () => {
    const res = computeBillTotals({
      lines: [
        { item: 'Private Room', qty: 2, unitPrice: 6000, gstPct: 5 },
        { item: 'Consultation', qty: 1, unitPrice: 1000, gstPct: 0 }
      ],
      discountPct: 10,
      advancePaid: 5000
    });
    expect(res.grossSubtotal).toBe(13000);
    expect(res.discountAmount).toBe(1300);
    expect(res.gstAmount).toBe(540); // 10800 * 5%
    expect(res.netTotal).toBe(12240);
    expect(res.balanceDue).toBe(7240);
  });

  it('enforces role-based discount approval limits', () => {
    expect(getDiscountLimitPct('staff', ['billing.create'])).toBe(5);
    expect(getDiscountLimitPct('staff', ['billing.discount'])).toBe(25);
    expect(getDiscountLimitPct('superAdmin', [])).toBe(100);
  });
});
