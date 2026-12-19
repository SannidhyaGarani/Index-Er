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
  'billing',
  'mrd',
  'hr',
  'marketing',
  'inventory',
  'it',
  'reports',
  'alerts',
  'audit'
] as const;
export type HospitalModule = (typeof HOSPITAL_MODULES)[number];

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
  // Business / Support / Admin
  'billing.view',
  'billing.create',
  'billing.discount',
  'billing.refund',
  'mrd.view',
  'mrd.merge',
  'hr.view',
  'hr.manage',
  'marketing.view',
  'marketing.manage',
  'it.view',
  'it.manage',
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
  'Billing Clerk': [
    'patient.chart.view', 'billing.view', 'billing.create', 'reports.view'
  ],
  Pharmacist: [
    'patient.chart.view', 'pharmacy.view', 'pharmacy.dispense', 'medications.record'
  ],
  Receptionist: [
    'patient.chart.view', 'patient.register', 'patient.edit',
    'encounter.create', 'opd.view', 'er.view', 'beds.view'
  ],
  'Lab Technician': [
    'patient.chart.view', 'lab.order', 'lab.result.enter', 'orders.update',
    'attachments.view', 'attachments.upload'
  ],
  'Radiology Technician': [
    'patient.chart.view', 'radiology.order', 'orders.update',
    'attachments.view', 'attachments.upload'
  ],
  'MRD Officer': [
    'patient.chart.view', 'patient.edit', 'patient.merge',
    'mrd.view', 'mrd.merge', 'attachments.view', 'attachments.upload', 'reports.view', 'audit.view'
  ],
  'HR Executive': [
    'hr.view', 'hr.manage', 'users.view', 'departments.view', 'reports.view'
  ],
  'Marketing Executive': [
    'marketing.view', 'marketing.manage', 'reports.view'
  ],
  'IT Support': [
    'it.view', 'it.manage', 'users.view', 'departments.view', 'audit.view'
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
