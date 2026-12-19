import { describe, expect, it } from 'vitest';
import { computeClaimAgeingBuckets, computeSettlementReconciliation } from '../api/_lib/modules/tpa';

describe('TPA & Government Schemes helpers', () => {
  it('reconciles short payments after TDS and disallowed deductions', () => {
    const r = computeSettlementReconciliation({ claimedAmount: 50000, settledAmount: 42000, tdsDeducted: 2000, disallowedAmount: 1500 });
    expect(r.shortPayment).toBe(4500);
  });

  it('buckets open claims into 0-30, 31-60, 61-90 and 90+ ageing bands', () => {
    const b = computeClaimAgeingBuckets(
      [
        { submittedAtIso: '2026-12-10T00:00:00Z', status: 'claim_submitted' },
        { submittedAtIso: '2026-11-01T00:00:00Z', status: 'claim_submitted' },
        { submittedAtIso: '2026-08-01T00:00:00Z', status: 'query_raised' },
        { submittedAtIso: '2026-01-01T00:00:00Z', status: 'settled' }
      ],
      '2026-12-19T00:00:00Z'
    );
    expect(b).toEqual({ '0-30': 1, '31-60': 1, '61-90': 0, '90+': 1 });
  });
});
