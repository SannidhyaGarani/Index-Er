import { describe, expect, it } from 'vitest';
import {
  evaluateLoginLockout,
  isMfaRequiredForRole,
  validatePasswordPolicy
} from '../api/_lib/security/authControls';

describe('Auth & Access Control hardening', () => {
  it('requires MFA for superAdmin, hod and consultant only', () => {
    expect(isMfaRequiredForRole('superAdmin')).toBe(true);
    expect(isMfaRequiredForRole('hod')).toBe(true);
    expect(isMfaRequiredForRole('consultant')).toBe(true);
    expect(isMfaRequiredForRole('pg')).toBe(false);
    expect(isMfaRequiredForRole('staff')).toBe(false);
  });

  it('enforces strong 12+ char password policy', () => {
    expect(validatePasswordPolicy('weak').valid).toBe(false);
    expect(validatePasswordPolicy('Hospital@2026!').valid).toBe(true);
  });

  it('locks accounts for 15 min after 5 failed attempts', () => {
    const t0 = 1_000_000;
    expect(evaluateLoginLockout(4, t0, t0 + 1000).locked).toBe(false);
    expect(evaluateLoginLockout(5, t0, t0 + 60_000).locked).toBe(true);
    expect(evaluateLoginLockout(5, t0, t0 + 16 * 60_000).locked).toBe(false);
  });
});
