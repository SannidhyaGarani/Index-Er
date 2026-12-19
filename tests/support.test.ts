import { describe, expect, it } from 'vitest';
import { canReleaseCssdCycle, canReleaseMortuaryBody, summarizeKitchenMeals } from '../api/_lib/modules/support';

describe('Clinical Support Suite helpers', () => {
  it('tallies active kitchen meals while excluding NPO and inactive orders', () => {
    const counts = summarizeKitchenMeals([
      { dietType: 'Diabetic', active: true },
      { dietType: 'Diabetic', active: true },
      { dietType: 'NPO', active: true },
      { dietType: 'Renal', active: false },
      { dietType: 'Regular', active: true }
    ]);
    expect(counts).toEqual({ Diabetic: 2, Regular: 1 });
  });

  it('enforces CSSD indicator release and MLC mortuary NOC clearance', () => {
    expect(canReleaseCssdCycle('pass', 'pass')).toBe(true);
    expect(canReleaseCssdCycle('pass', 'pending')).toBe(false);
    expect(canReleaseCssdCycle('fail', 'pass')).toBe(false);
    expect(canReleaseMortuaryBody(true, false)).toBe(false);
    expect(canReleaseMortuaryBody(true, true)).toBe(true);
    expect(canReleaseMortuaryBody(false, false)).toBe(true);
  });
});
