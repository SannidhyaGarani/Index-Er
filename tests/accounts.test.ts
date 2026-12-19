import { describe, expect, it } from 'vitest';
import { computeDoctorPayout, formatTallyCsv, isJournalBalanced } from '../api/_lib/modules/accounts';

describe('Accounts & Finance helpers', () => {
  it('validates balanced double-entry journals and exports Tally CSV', () => {
    const lines = [
      { accountCode: '1002', accountName: 'Bank', debit: 5000, credit: 0 },
      { accountCode: '4001', accountName: 'OPD Revenue', debit: 0, credit: 5000 }
    ];
    expect(isJournalBalanced(lines)).toBe(true);
    expect(isJournalBalanced([{ ...lines[0] }, { ...lines[1], credit: 4000 }])).toBe(false);
    const csv = formatTallyCsv([{ voucherNo: 'JV-1', date: '2026-12-19', narration: 'Cash deposit', costCentre: 'CC-ER-01', lines }]);
    expect(csv).toContain('VoucherNo,Date,AccountCode');
    expect(csv).toContain('JV-1,2026-12-19,1002,"Bank",5000,0,CC-ER-01');
  });

  it('computes doctor fee-share payout after 10% TDS', () => {
    expect(computeDoctorPayout({ grossBilled: 200000, sharePct: 30, tdsPct: 10 })).toEqual({
      grossShare: 60000,
      tds: 6000,
      netPayable: 54000
    });
  });
});
