import { describe, expect, it } from 'vitest';
import { computeGstInvoice, selectBatchesFefo } from '../api/_lib/modules/pharmacy';

describe('Pharmacy FEFO & GST helpers', () => {
  it('picks earliest non-expired batch first and ignores expired stock', () => {
    const res = selectBatchesFefo(
      [
        { id: 'b-exp', batchNo: 'EXP', expiryDate: '2025-01-01', qtyAvailable: 50, unitPrice: 10, gstPct: 12 },
        { id: 'b-late', batchNo: 'LATE', expiryDate: '2028-01-01', qtyAvailable: 20, unitPrice: 10, gstPct: 12 },
        { id: 'b-soon', batchNo: 'SOON', expiryDate: '2027-02-01', qtyAvailable: 12, unitPrice: 10, gstPct: 12 }
      ],
      15,
      '2026-12-19'
    );
    expect(res.shortfall).toBe(0);
    expect(res.allocations.map((a) => `${a.batch.batchNo}:${a.take}`)).toEqual(['SOON:12', 'LATE:3']);
  });

  it('computes GST subtotal, tax and grand total accurately', () => {
    const inv = computeGstInvoice([
      { qty: 10, unitPrice: 100, gstPct: 12 },
      { qty: 2, unitPrice: 50, gstPct: 5 }
    ]);
    expect(inv.subtotal).toBe(1100);
    expect(inv.gstAmount).toBe(125);
    expect(inv.total).toBe(1225);
  });
});
