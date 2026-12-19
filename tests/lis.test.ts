import { describe, expect, it } from 'vitest';
import { canTransitionLabOrder, computeTatSummary, generateSampleBarcode } from '../api/_lib/modules/lis';

describe('Laboratory LIS helpers', () => {
  it('generates deterministic sample barcodes and enforces workflow transitions', () => {
    expect(generateSampleBarcode('abc123456', 'LOINC-718-7')).toBe('LAB-7187-ABC123');
    expect(canTransitionLabOrder('ordered', 'collected')).toBe(true);
    expect(canTransitionLabOrder('ordered', 'verified')).toBe(false);
    expect(canTransitionLabOrder('verified', 'result_entered')).toBe(false);
  });

  it('computes TAT average and SLA compliance percentage', () => {
    const res = computeTatSummary([
      { orderedAtMs: 0, verifiedAtMs: 30 * 60000, targetTatMinutes: 45 },
      { orderedAtMs: 0, verifiedAtMs: 60 * 60000, targetTatMinutes: 45 }
    ]);
    expect(res.count).toBe(2);
    expect(res.avgTatMinutes).toBe(45);
    expect(res.slaCompliancePct).toBe(50);
  });
});
