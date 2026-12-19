export type UserRole = 'superAdmin' | 'hod' | 'consultant' | 'pg' | 'staff';

export const VALID_ROLES: UserRole[] = ['superAdmin', 'hod', 'consultant', 'pg', 'staff'];

export const VALID_SHIFTS = ['Morning', 'Evening', 'Night', 'All', 'Admin'] as const;

export const DEPARTMENT_TYPES = ['clinical', 'diagnostic', 'support', 'business', 'admin'] as const;
export type DepartmentType = (typeof DEPARTMENT_TYPES)[number];

export const HOSPITAL_MODULES = [
  'er',
  'opd',
  'ipd',
  'adt',
  'lab',
  'radiology',
  'pharmacy',
  'bloodbank',
  'ot',
  'frontoffice',
  'billing',
  'tpa',
  'accounts',
  'crm',
  'marketing',
  'hr',
  'stores',
  'inventory',
  'biomed',
  'maint',
  'housekeeping',
  'security',
  'laundry',
  'transport',
  'mrd',
  'quality',
  'compliance',
  'it',
  'exec',
  'notifications',
  'reports',
  'alerts',
  'audit'
] as const;
export type HospitalModule = (typeof HOSPITAL_MODULES)[number];

/**
 * Non-clinical business, admin and facility department IDs that must NEVER read clinical notes.
 */
export const NON_CLINICAL_DEPT_IDS = [
  'dept-front',
  'dept-bill',
  'dept-tpa',
  'dept-accounts',
  'dept-crm',
  'dept-mkt',
  'dept-hr',
  'dept-stores',
  'dept-biomed',
  'dept-maint',
  'dept-hk',
  'dept-security',
  'dept-laundry',
  'dept-transport',
  'dept-mrd',
  'dept-quality',
  'dept-it',
  'dept-admin'
] as const;

export function isNonClinicalDepartment(departmentId?: string | null): boolean {
  if (!departmentId) return false;
  return (NON_CLINICAL_DEPT_IDS as readonly string[]).includes(departmentId);
}

export const PERMISSION_CATALOGUE = [
  // Patients & Encounters
  'patient.chart.view',
  'patient.register',
  'patient.edit',
  'patient.merge',
  'patient.delete',
  'encounter.create',
  'encounter.close',
  'encounter.reopen',
  // Clinical Documentation
  'vitals.record',
  'medications.record',
  'notes.add',
  'triage.update',
  'status.update',
  'orders.create',
  'orders.update',
  // Emergency
  'er.view',
  'er.handover',
  'er.alerts.manage',
  // OPD / IPD / Beds (ADT)
  'opd.view',
  'opd.consult',
  'ipd.view',
  'beds.view',
  'beds.assign',
  'beds.transfer',
  'beds.release',
  'beds.manage',
  // Diagnostics
  'lab.order',
  'lab.result.enter',
  'lab.result.verify',
  'radiology.order',
  'radiology.report.verify',
  // Pharmacy & Blood Bank
  'pharmacy.view',
  'pharmacy.dispense',
  'bloodbank.issue',
  // Attachments
  'attachments.view',
  'attachments.upload',
  'attachments.edit',
  'attachments.delete',
  'attachments.restore',
  'attachments.purge',
  // Business: Front Office, Billing, TPA, Accounts, CRM, Marketing
  'frontoffice.view',
  'frontoffice.manage',
  'frontoffice.pass',
  'billing.view',
  'billing.create',
  'billing.discount',
  'billing.refund',
  'billing.close',
  'tpa.view',
  'tpa.manage',
  'accounts.view',
  'accounts.manage',
  'accounts.export',
  'crm.view',
  'crm.manage',
  'marketing.view',
  'marketing.manage',
  // HR, Stores & Inventory
  'hr.view',
  'hr.manage',
  'stores.view',
  'stores.manage',
  'stores.po',
  // Facility & Support
  'biomed.view',
  'biomed.manage',
  'maint.view',
  'maint.manage',
  'housekeeping.view',
  'housekeeping.manage',
  'security.view',
  'security.manage',
  'laundry.view',
  'laundry.manage',
  'transport.view',
  'transport.manage',
  // MRD, Quality, Compliance
  'mrd.view',
  'mrd.merge',
  'mrd.manage',
  'quality.view',
  'quality.manage',
  'compliance.view',
  'compliance.manage',
  // IT, Admin, Executive & Notifications
  'it.view',
  'it.manage',
  'exec.view',
  'notifications.send',
  'reports.view',
  'reports.export',
  'audit.view',
  'audit.export',
  'users.view',
  'users.create',
  'users.manage',
  'departments.view',
  'departments.manage'
] as const;

export type PermissionKey = (typeof PERMISSION_CATALOGUE)[number];

export const ALL_PERMISSIONS: PermissionKey[] = [...PERMISSION_CATALOGUE];

export const ROLE_CREATION_MATRIX: Record<UserRole, UserRole[]> = {
  superAdmin: ['superAdmin', 'hod', 'consultant', 'pg', 'staff'],
  hod: ['consultant', 'pg', 'staff'],
  consultant: ['pg', 'staff'],
  pg: [],
  staff: []
};

export const DESIGNATION_PERMISSION_TEMPLATES: Record<string, PermissionKey[]> = {
  'Super Admin': ALL_PERMISSIONS,
  HOD: [
    'patient.chart.view', 'patient.register', 'patient.edit', 'patient.merge', 'patient.delete',
    'encounter.create', 'encounter.close', 'encounter.reopen',
    'vitals.record', 'medications.record', 'notes.add', 'triage.update', 'status.update', 'orders.create', 'orders.update',
    'er.view', 'er.handover', 'er.alerts.manage',
    'opd.view', 'opd.consult', 'ipd.view',
    'beds.view', 'beds.assign', 'beds.transfer', 'beds.release', 'beds.manage',
    'lab.order', 'lab.result.verify', 'radiology.order', 'radiology.report.verify',
    'attachments.view', 'attachments.upload', 'attachments.edit', 'attachments.delete', 'attachments.restore',
    'mrd.view', 'mrd.merge',
    'reports.view', 'reports.export', 'audit.view', 'audit.export',
    'users.view', 'users.create', 'users.manage', 'departments.view'
  ],
  Consultant: [
    'patient.chart.view', 'patient.register', 'patient.edit',
    'encounter.create', 'encounter.close',
    'vitals.record', 'medications.record', 'notes.add', 'triage.update', 'status.update', 'orders.create', 'orders.update',
    'er.view', 'er.handover',
    'opd.view', 'opd.consult', 'ipd.view',
    'beds.view', 'beds.assign', 'beds.transfer', 'beds.release',
    'lab.order', 'radiology.order',
    'attachments.view', 'attachments.upload', 'attachments.edit', 'attachments.delete',
    'reports.view', 'users.view', 'users.create'
  ],
  PG: [
    'patient.chart.view', 'patient.register',
    'encounter.create', 'encounter.close',
    'vitals.record', 'medications.record', 'notes.add', 'triage.update', 'status.update', 'orders.create', 'orders.update',
    'er.view', 'er.handover', 'opd.view', 'ipd.view',
    'beds.view', 'beds.assign', 'beds.transfer', 'beds.release',
    'lab.order', 'radiology.order',
    'attachments.view', 'attachments.upload', 'attachments.edit', 'attachments.delete'
  ],
  Nurse: [
    'patient.chart.view', 'vitals.record', 'medications.record', 'notes.add',
    'triage.update', 'status.update', 'er.view', 'er.handover', 'ipd.view',
    'beds.view', 'beds.assign', 'beds.release',
    'attachments.view', 'attachments.upload'
  ],
  // Non-clinical Business, Admin & Facility templates — NEVER grant clinical note permissions
  Receptionist: [
    'frontoffice.view', 'frontoffice.manage', 'frontoffice.pass',
    'patient.register', 'patient.edit', 'encounter.create', 'opd.view', 'beds.view'
  ],
  'Billing Clerk': [
    'billing.view', 'billing.create', 'billing.close', 'reports.view'
  ],
  'TPA Executive': [
    'tpa.view', 'tpa.manage', 'billing.view', 'attachments.view', 'attachments.upload', 'reports.view'
  ],
  Accountant: [
    'accounts.view', 'accounts.manage', 'accounts.export', 'billing.view', 'billing.discount', 'billing.refund', 'reports.view', 'reports.export'
  ],
  'CRM Executive': [
    'crm.view', 'crm.manage', 'notifications.send', 'reports.view'
  ],
  'Marketing Executive': [
    'marketing.view', 'marketing.manage', 'crm.view', 'reports.view'
  ],
  'HR Executive': [
    'hr.view', 'hr.manage', 'users.view', 'departments.view', 'attachments.view', 'attachments.upload', 'reports.view'
  ],
  'Store Keeper': [
    'stores.view', 'stores.manage', 'stores.po', 'reports.view'
  ],
  'Biomedical Engineer': [
    'biomed.view', 'biomed.manage', 'maint.view', 'reports.view'
  ],
  'Housekeeping Supervisor': [
    'housekeeping.view', 'housekeeping.manage', 'beds.view'
  ],
  'Security Guard': [
    'security.view', 'security.manage', 'frontoffice.pass'
  ],
  'MRD Clerk': [
    'mrd.view', 'mrd.manage', 'mrd.merge', 'patient.edit', 'patient.merge',
    'attachments.view', 'attachments.upload', 'reports.view', 'audit.view'
  ],
  'MRD Officer': [
    'mrd.view', 'mrd.manage', 'mrd.merge', 'patient.edit', 'patient.merge',
    'attachments.view', 'attachments.upload', 'reports.view', 'audit.view'
  ],
  'Quality Officer': [
    'quality.view', 'quality.manage', 'compliance.view', 'compliance.manage', 'reports.view', 'audit.view'
  ],
  'IT Support': [
    'it.view', 'it.manage', 'users.view', 'departments.view', 'audit.view', 'notifications.send'
  ],
  MD: [
    'exec.view', 'reports.view', 'reports.export', 'audit.view', 'audit.export',
    'billing.view', 'tpa.view', 'accounts.view', 'hr.view', 'marketing.view',
    'quality.view', 'compliance.view', 'departments.view', 'beds.view', 'notifications.send'
  ],
  Pharmacist: ['pharmacy.view', 'pharmacy.dispense', 'medications.record'],
  'Lab Technician': [
    'patient.chart.view', 'lab.order', 'lab.result.enter', 'orders.update',
    'attachments.view', 'attachments.upload'
  ],
  'Radiology Technician': [
    'patient.chart.view', 'radiology.order', 'orders.update',
    'attachments.view', 'attachments.upload'
  ]
};

export function defaultPermissionsForRole(role: UserRole, designation?: string): PermissionKey[] {
  if (role === 'superAdmin') return [...ALL_PERMISSIONS];
  if (designation && DESIGNATION_PERMISSION_TEMPLATES[designation]) {
    return [...DESIGNATION_PERMISSION_TEMPLATES[designation]];
  }
  if (role === 'hod') return [...DESIGNATION_PERMISSION_TEMPLATES.HOD];
  if (role === 'consultant') return [...DESIGNATION_PERMISSION_TEMPLATES.Consultant];
  if (role === 'pg') return [...DESIGNATION_PERMISSION_TEMPLATES.PG];
  return [...DESIGNATION_PERMISSION_TEMPLATES.Nurse];
}

export function canCreateInChain(
  actorRole: UserRole,
  actorDeptId: string,
  targetRole: UserRole,
  targetDeptId: string
): boolean {
  const allowedTargets = ROLE_CREATION_MATRIX[actorRole] || [];
  if (!allowedTargets.includes(targetRole)) return false;
  if (actorRole === 'superAdmin') return true;
  if (targetRole === 'superAdmin') return false;
  return Boolean(actorDeptId && targetDeptId && actorDeptId === targetDeptId);
}

export function sanitizePermissions(input?: unknown[]): PermissionKey[] {
  if (!Array.isArray(input)) return [];
  const validSet = new Set<string>(PERMISSION_CATALOGUE);
  return Array.from(new Set(input.map((p) => String(p).trim()).filter((p) => validSet.has(p)))) as PermissionKey[];
}

export function callerHasPermission(
  caller: { role: UserRole; permissions: string[] },
  perm: PermissionKey
): boolean {
  if (caller.role === 'superAdmin') return true;
  return caller.permissions.includes(perm);
}
