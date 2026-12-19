import { describe, expect, it } from 'vitest';
import { DESIGNATION_PERMISSION_TEMPLATES, isNonClinicalDepartment } from '../api/_lib/permissions';
import { getVisibleModulesForUser } from '../src/data/moduleRegistry';

const FIFTEEN_ACCEPTANCE_ROLES = [
  'Receptionist',
  'Billing Clerk',
  'TPA Executive',
  'Accountant',
  'CRM Executive',
  'Marketing Executive',
  'HR Executive',
  'Store Keeper',
  'Biomedical Engineer',
  'Housekeeping Supervisor',
  'Security Guard',
  'MRD Clerk',
  'Quality Officer',
  'IT Support',
  'MD'
] as const;

const CLINICAL_NOTE_PERMS = ['patient.chart.view', 'notes.add', 'vitals.record', 'medications.record', 'opd.consult'];

describe('Business/Admin/Facility permission templates & isolation', () => {
  it('defines all 15 acceptance designations without clinical note permissions', () => {
    for (const desig of FIFTEEN_ACCEPTANCE_ROLES) {
      const perms = DESIGNATION_PERMISSION_TEMPLATES[desig];
      expect(perms, `missing template for ${desig}`).toBeDefined();
      for (const forbidden of CLINICAL_NOTE_PERMS) {
        expect(perms, `${desig} must NOT hold ${forbidden}`).not.toContain(forbidden);
      }
    }
  });

  it('scopes sidebar module visibility strictly per designation & department', () => {
    expect(isNonClinicalDepartment('dept-bill')).toBe(true);
    expect(isNonClinicalDepartment('dept-er')).toBe(false);

    const billingMods = getVisibleModulesForUser({
      role: 'staff',
      departmentId: 'dept-bill',
      permissions: DESIGNATION_PERMISSION_TEMPLATES['Billing Clerk']
    }).map((m) => m.to);
    expect(billingMods).toContain('/billing');
    expect(billingMods).not.toContain('/ipd');
    expect(billingMods).not.toContain('/patients');
    expect(billingMods).not.toContain('/icu');

    const hkMods = getVisibleModulesForUser({
      role: 'staff',
      departmentId: 'dept-hk',
      permissions: DESIGNATION_PERMISSION_TEMPLATES['Housekeeping Supervisor']
    }).map((m) => m.to);
    expect(hkMods).toEqual(['/facility']);

    const mdMods = getVisibleModulesForUser({
      role: 'hod',
      departmentId: 'dept-admin',
      permissions: DESIGNATION_PERMISSION_TEMPLATES.MD
    }).map((m) => m.to);
    expect(mdMods).toContain('/admin-office');
    expect(mdMods).not.toContain('/patients');
  });
});
