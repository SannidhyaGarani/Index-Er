import { describe, expect, it } from 'vitest';
import { auditMrdCompleteness } from '../api/_lib/modules/quality';

describe('Quality & MRD helpers', () => {
  it('detects missing discharge summary/consent and calculates completeness percentage', () => {
    expect(auditMrdCompleteness({ hasConsent: true, hasDischargeSummary: false, hasIcd10Code: true, hasDoctorSignature: false })).toEqual({
      complete: false,
      missing: ['Discharge Summary', 'Doctor Sign-Off'],
      scorePct: 50
    });
    expect(auditMrdCompleteness({ hasConsent: true, hasDischargeSummary: true, hasIcd10Code: true, hasDoctorSignature: true })).toEqual({
      complete: true,
      missing: [],
      scorePct: 100
    });
  });
});
