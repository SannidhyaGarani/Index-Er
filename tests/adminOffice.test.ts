import { describe, expect, it } from 'vitest';
import { isWithinQuietHours, renderTemplate, retryWithBackoff } from '../api/_lib/modules/notifications';

describe('Notifications pipeline helpers', () => {
  it('renders templates and evaluates overnight quiet hours with critical bypass', () => {
    expect(renderTemplate('MD_DAILY_DIGEST', { date: '2026-12-19', occupancy: 82, revenue: '18L', pendingBills: 9, openClaims: '40L' })).toContain('82%');
    expect(isWithinQuietHours('23:30', '22:00', '07:00', false)).toBe(true);
    expect(isWithinQuietHours('06:15', '22:00', '07:00', false)).toBe(true);
    expect(isWithinQuietHours('14:00', '22:00', '07:00', false)).toBe(false);
    expect(isWithinQuietHours('23:30', '22:00', '07:00', true, true)).toBe(false);
  });

  it('retries transient failures with backoff until success', async () => {
    let calls = 0;
    const res = await retryWithBackoff(async () => {
      calls += 1;
      if (calls < 3) throw new Error('temporary network glitch');
      return 'sent';
    }, 3, 5);
    expect(res).toEqual({ ok: true, attempts: 3, result: 'sent' });
  });
});
