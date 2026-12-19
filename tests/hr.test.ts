import { describe, expect, it } from 'vitest';
import { computeMonthlyPayroll, isCredentialExpiringSoon, parseBiometricCsv } from '../api/_lib/modules/hr';

describe('HR, Payroll & Roster helpers', () => {
  it('matches exact manual payroll calculations for 5 sample hospital employees', () => {
    // 1. Ward Boy (ESI applicable, no PT)
    const e1 = computeMonthlyPayroll({ basic: 10000, hra: 4000, allowances: 2000, tdsPct: 0 });
    expect(e1).toEqual({ grossSalary: 16000, pfEmployee: 1200, esiEmployee: 120, professionalTax: 0, tds: 0, totalDeductions: 1320, netSalary: 14680 });

    // 2. Junior Nurse (ESI applicable, PT ₹166)
    const e2 = computeMonthlyPayroll({ basic: 12000, hra: 5000, allowances: 3000, tdsPct: 0 });
    expect(e2).toEqual({ grossSalary: 20000, pfEmployee: 1440, esiEmployee: 150, professionalTax: 166, tds: 0, totalDeductions: 1756, netSalary: 18244 });

    // 3. Senior Nurse (no ESI, PF capped at ₹1,800, PT ₹208)
    const e3 = computeMonthlyPayroll({ basic: 20000, hra: 8000, allowances: 4000, tdsPct: 0 });
    expect(e3).toEqual({ grossSalary: 32000, pfEmployee: 1800, esiEmployee: 0, professionalTax: 208, tds: 0, totalDeductions: 2008, netSalary: 29992 });

    // 4. Lab Tech with 2 LOP days + ₹1,000 OT
    const e4 = computeMonthlyPayroll({ basic: 15000, hra: 6000, allowances: 3000, lopDays: 3, daysInMonth: 30, overtimePay: 1000, tdsPct: 0 });
    // Prorated basic=13500, hra=5400, allow=2700 -> +1000 OT = 22600 (>21k => ESI 0, PT 166)
    expect(e4).toEqual({ grossSalary: 22600, pfEmployee: 1620, esiEmployee: 0, professionalTax: 166, tds: 0, totalDeductions: 1786, netSalary: 20814 });

    // 5. Consultant Physician (TDS 10%, PF capped ₹1,800, PT ₹208)
    const e5 = computeMonthlyPayroll({ basic: 80000, hra: 30000, allowances: 40000, tdsPct: 10 });
    expect(e5).toEqual({ grossSalary: 150000, pfEmployee: 1800, esiEmployee: 0, professionalTax: 208, tds: 15000, totalDeductions: 17008, netSalary: 132992 });
  });

  it('flags expiring credentials and parses biometric attendance CSV', () => {
    expect(isCredentialExpiringSoon('2027-01-10', 60, '2026-12-19')).toBe(true);
    expect(isCredentialExpiringSoon('2028-01-10', 60, '2026-12-19')).toBe(false);
    const rows = parseBiometricCsv('employeeId,date,inTime,outTime\nEMP-101,2026-12-19,08:02,16:05');
    expect(rows).toEqual([{ employeeId: 'EMP-101', date: '2026-12-19', inTime: '08:02', outTime: '16:05' }]);
  });
});
