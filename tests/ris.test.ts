import { describe, expect, it } from 'vitest';
import { hasRisSlotConflict, MODALITY_PREP_INSTRUCTIONS } from '../api/_lib/modules/ris';

describe('Radiology RIS & Cardiac helpers', () => {
  it('detects modality slot collisions and ignores cancelled bookings', () => {
    const existing = [
      { modality: 'MRI', date: '2026-12-20', slotTime: '10:00', status: 'scheduled' },
      { modality: 'CT', date: '2026-12-20', slotTime: '11:00', status: 'cancelled' }
    ];
    expect(hasRisSlotConflict(existing, { modality: 'MRI', date: '2026-12-20', slotTime: '10:00' })).toBe(true);
    expect(hasRisSlotConflict(existing, { modality: 'CT', date: '2026-12-20', slotTime: '11:00' })).toBe(false);
    expect(hasRisSlotConflict(existing, { modality: 'Echo', date: '2026-12-20', slotTime: '10:00' })).toBe(false);
  });

  it('provides prep instructions for all radiology & cardiac modalities', () => {
    ['X-Ray', 'CT', 'MRI', 'USG', 'ECG', 'Echo', 'TMT'].forEach((m) => {
      expect(MODALITY_PREP_INSTRUCTIONS[m as keyof typeof MODALITY_PREP_INSTRUCTIONS].length).toBeGreaterThan(10);
    });
  });
});
