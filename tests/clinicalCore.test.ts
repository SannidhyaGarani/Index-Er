import { describe, it, expect } from 'vitest';
import { checkOrderSafety, evaluateLabValue } from '../api/_lib/clinicalCore/cds';

describe('Clinical Core CDS Safety Engine', () => {
  it('flags allergy, duplicate drug, interaction, and dose-range warnings', () => {
    const alerts = checkOrderSafety({
      allergies: ['Penicillin'],
      activeDrugNames: ['Warfarin 5mg', 'Paracetamol 500mg'],
      activeOrderNames: ['CBC'],
      newDrugs: [
        { name: 'Amoxicillin + Clavulanate 625mg', doseMg: 625, frequencyPerDay: 3 },
        { name: 'Ibuprofen 400mg', doseMg: 1200, frequencyPerDay: 3 },
        { name: 'Paracetamol 500mg', doseMg: 500, frequencyPerDay: 3 }
      ],
      newOrders: ['CBC']
    });

    const types = alerts.map((a) => a.type);
    expect(types).toContain('ALLERGY');
    expect(types).toContain('DRUG_INTERACTION');
    expect(types).toContain('DOSE_RANGE');
    expect(types).toContain('DUPLICATE_ORDER');
  });

  it('flags critical lab values accurately by age and sex', () => {
    expect(evaluateLabValue({ testCode: 'LOINC-2823-3', numericValue: 6.5 }).flag).toBe('CRITICAL_HIGH');
    expect(evaluateLabValue({ testCode: 'LOINC-2823-3', numericValue: 2.2 }).flag).toBe('CRITICAL_LOW');
    expect(evaluateLabValue({ testCode: 'LOINC-718-7', numericValue: 12.2, sex: 'Male', age: 30 }).flag).toBe('LOW');
    expect(evaluateLabValue({ testCode: 'LOINC-718-7', numericValue: 12.2, sex: 'Female', age: 30 }).flag).toBe('NORMAL');
    expect(evaluateLabValue({ testCode: 'LOINC-6598-7', numericValue: 150 }).flag).toBe('CRITICAL_HIGH');
  });
});
