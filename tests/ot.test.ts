import { describe, it, expect } from 'vitest';
import { hasOtConflict, isWhoChecklistComplete } from '../api/_lib/modules/ot';

describe('OT scheduling & WHO checklist', () => {
  it('detects overlapping theatre bookings cleanly', () => {
    const existing = [{ theatre: 'OT-1', date: '2026-12-20', startTime: '09:00', endTime: '11:00', status: 'scheduled' }];
    expect(hasOtConflict(existing, { theatre: 'OT-1', date: '2026-12-20', startTime: '10:00', endTime: '12:00' })).toBe(true);
    expect(hasOtConflict(existing, { theatre: 'OT-1', date: '2026-12-20', startTime: '11:00', endTime: '12:00' })).toBe(false);
    expect(hasOtConflict(existing, { theatre: 'OT-2', date: '2026-12-20', startTime: '10:00', endTime: '12:00' })).toBe(false);
  });

  it('requires all 3 WHO phases to complete', () => {
    expect(isWhoChecklistComplete({ signIn: true, timeOut: true, signOut: false })).toBe(false);
    expect(isWhoChecklistComplete({ signIn: true, timeOut: true, signOut: true })).toBe(true);
  });
});
