import { describe, expect, it } from 'vitest';
import { canSendCrmMessage, computeNpsScore } from '../api/_lib/modules/crm';

describe('CRM & Patient Relations helpers', () => {
  it('computes NPS accurately across promoters, passives and detractors', () => {
    const res = computeNpsScore([10, 9, 9, 8, 5]);
    // 3 promoters (60%) - 1 detractor (20%) = +40
    expect(res).toEqual({ nps: 40, promoters: 3, passives: 1, detractors: 1 });
  });

  it('blocks promotional messaging when consent is missing or opted out', () => {
    expect(canSendCrmMessage(true, false)).toBe(true);
    expect(canSendCrmMessage(true, true)).toBe(false);
    expect(canSendCrmMessage(false, false)).toBe(false);
  });
});
