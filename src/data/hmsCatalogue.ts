export type UserRole = 'superAdmin' | 'hod' | 'consultant' | 'pg' | 'staff';
export type DepartmentType = 'clinical' | 'diagnostic' | 'support' | 'business' | 'admin';

export const ROLE_LABELS: Record<UserRole, string> = {
  superAdmin: 'Super Admin',
  hod: 'HOD',
  consultant: 'Consultant',
  pg: 'PG Resident',
  staff: 'Staff'
};

export const ROLE_CREATION_MATRIX: Record<UserRole, UserRole[]> = {
  superAdmin: ['superAdmin', 'hod', 'consultant', 'pg', 'staff'],
  hod: ['consultant', 'pg', 'staff'],
  consultant: ['pg', 'staff'],
  pg: [],
  staff: []
};

export const DEPARTMENT_TYPES: DepartmentType[] = ['clinical', 'diagnostic', 'support', 'business', 'admin'];

export const HOSPITAL_MODULES = [
  { id: 'er', label: 'Emergency (ER)', area: 'Clinical' },
  { id: 'opd', label: 'OPD Clinics', area: 'Clinical' },
  { id: 'ipd', label: 'IPD Wards', area: 'Clinical' },
  { id: 'adt', label: 'Beds & ADT', area: 'Clinical' },
  { id: 'ot', label: 'Operation Theatre', area: 'Clinical' },
  { id: 'lab', label: 'Pathology & Lab', area: 'Diagnostics' },
  { id: 'radiology', label: 'Radiology & Imaging', area: 'Diagnostics' },
  { id: 'bloodbank', label: 'Blood Bank', area: 'Diagnostics' },
  { id: 'pharmacy', label: 'Pharmacy', area: 'Support' },
  { id: 'mrd', label: 'Medical Records (MRD)', area: 'Support' },
  { id: 'inventory', label: 'Stores & CSSD', area: 'Support' },
  { id: 'billing', label: 'Billing & TPA', area: 'Business' },
  { id: 'marketing', label: 'Marketing & Outreach', area: 'Business' },
  { id: 'hr', label: 'HR & Roster', area: 'Admin' },
  { id: 'it', label: 'IT & Helpdesk', area: 'Admin' },
  { id: 'reports', label: 'Reports & Census', area: 'Admin' },
  { id: 'alerts', label: 'WhatsApp Alerts', area: 'Admin' },
  { id: 'audit', label: 'Audit Logs', area: 'Admin' }
] as const;

export type HospitalModuleId = (typeof HOSPITAL_MODULES)[number]['id'];

export const PERMISSION_GROUPS: Array<{ group: string; permissions: Array<{ key: string; label: string }> }> = [
  {
    group: 'Patients & Encounters',
    permissions: [
      { key: 'patient.chart.view', label: 'View Patient Chart' },
      { key: 'patient.register', label: 'Register Patient (UHID)' },
      { key: 'patient.edit', label: 'Edit Demographics' },
      { key: 'patient.merge', label: 'Merge Duplicate UHIDs' },
      { key: 'patient.delete', label: 'Soft-Delete Patient' },
      { key: 'encounter.create', label: 'Start Encounter' },
      { key: 'encounter.close', label: 'Close Encounter' },
      { key: 'encounter.reopen', label: 'Reopen Closed Case' }
    ]
  },
  {
    group: 'Clinical Care & ER',
    permissions: [
      { key: 'vitals.record', label: 'Record Vitals' },
      { key: 'medications.record', label: 'Chart Medications' },
      { key: 'notes.add', label: 'Add Clinical Notes' },
      { key: 'triage.update', label: 'Update Triage' },
      { key: 'status.update', label: 'Update Patient Status' },
      { key: 'orders.create', label: 'Place Orders' },
      { key: 'orders.update', label: 'Update Order Status' },
      { key: 'er.view', label: 'Access ER Module' },
      { key: 'er.handover', label: 'Shift Handover' },
      { key: 'er.alerts.manage', label: 'Manage WhatsApp Alerts' }
    ]
  },
  {
    group: 'OPD, IPD & Beds (ADT)',
    permissions: [
      { key: 'opd.view', label: 'View OPD' },
      { key: 'opd.consult', label: 'OPD Consultation' },
      { key: 'ipd.view', label: 'View IPD' },
      { key: 'beds.view', label: 'View Census & Beds' },
      { key: 'beds.assign', label: 'Assign Bed' },
      { key: 'beds.transfer', label: 'Transfer Bed' },
      { key: 'beds.release', label: 'Release Bed' },
      { key: 'beds.manage', label: 'Manage Bed Master' }
    ]
  },
  {
    group: 'Diagnostics & Pharmacy',
    permissions: [
      { key: 'lab.order', label: 'Order Lab Tests' },
      { key: 'lab.result.enter', label: 'Enter Lab Results' },
      { key: 'lab.result.verify', label: 'Verify Lab Results' },
      { key: 'radiology.order', label: 'Order Radiology' },
      { key: 'radiology.report.verify', label: 'Verify Radiology Report' },
      { key: 'pharmacy.view', label: 'View Pharmacy' },
      { key: 'pharmacy.dispense', label: 'Dispense Medications' },
      { key: 'bloodbank.issue', label: 'Issue Blood Units' }
    ]
  },
  {
    group: 'Attachments (S3)',
    permissions: [
      { key: 'attachments.view', label: 'View Attachments' },
      { key: 'attachments.upload', label: 'Upload Attachments' },
      { key: 'attachments.edit', label: 'Edit Metadata' },
      { key: 'attachments.delete', label: 'Soft-Delete Attachments' },
      { key: 'attachments.restore', label: 'Restore Deleted' },
      { key: 'attachments.purge', label: 'Permanent S3 Purge' }
    ]
  },
  {
    group: 'Business, Admin & Audit',
    permissions: [
      { key: 'billing.view', label: 'View Billing' },
      { key: 'billing.create', label: 'Create Invoice' },
      { key: 'billing.discount', label: 'Approve Discount' },
      { key: 'billing.refund', label: 'Process Refund' },
      { key: 'mrd.view', label: 'View MRD Archive' },
      { key: 'mrd.merge', label: 'MRD Duplicate Merge' },
      { key: 'hr.view', label: 'View HR Directory' },
      { key: 'hr.manage', label: 'Manage HR Records' },
      { key: 'marketing.view', label: 'View Marketing' },
      { key: 'marketing.manage', label: 'Manage Campaigns' },
      { key: 'it.view', label: 'View IT Console' },
      { key: 'it.manage', label: 'Manage IT Assets' },
      { key: 'reports.view', label: 'View Reports' },
      { key: 'reports.export', label: 'Export Reports' },
      { key: 'audit.view', label: 'View Audit Logs' },
      { key: 'audit.export', label: 'Export Audit CSV' },
      { key: 'users.view', label: 'View Staff Directory' },
      { key: 'users.create', label: 'Create Staff Accounts' },
      { key: 'users.manage', label: 'Manage Permissions & Status' },
      { key: 'departments.view', label: 'View Departments' },
      { key: 'departments.manage', label: 'Manage Departments' }
    ]
  }
];

export const ALL_PERMISSION_KEYS: string[] = PERMISSION_GROUPS.flatMap((g) => g.permissions.map((p) => p.key));

export const DESIGNATION_PERMISSION_TEMPLATES: Record<string, string[]> = {
  'Super Admin': ALL_PERMISSION_KEYS,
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
    'er.view', 'er.handover', 'opd.view', 'opd.consult', 'ipd.view',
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
  'Billing Clerk': ['patient.chart.view', 'billing.view', 'billing.create', 'reports.view'],
  Pharmacist: ['patient.chart.view', 'pharmacy.view', 'pharmacy.dispense', 'medications.record'],
  Receptionist: ['patient.chart.view', 'patient.register', 'patient.edit', 'encounter.create', 'opd.view', 'er.view', 'beds.view'],
  'Lab Technician': ['patient.chart.view', 'lab.order', 'lab.result.enter', 'orders.update', 'attachments.view', 'attachments.upload'],
  'Radiology Technician': ['patient.chart.view', 'radiology.order', 'orders.update', 'attachments.view', 'attachments.upload'],
  'MRD Officer': ['patient.chart.view', 'patient.edit', 'patient.merge', 'mrd.view', 'mrd.merge', 'attachments.view', 'attachments.upload', 'reports.view', 'audit.view'],
  'HR Executive': ['hr.view', 'hr.manage', 'users.view', 'departments.view', 'reports.view'],
  'Marketing Executive': ['marketing.view', 'marketing.manage', 'reports.view'],
  'IT Support': ['it.view', 'it.manage', 'users.view', 'departments.view', 'audit.view']
};

export interface DepartmentSeedEntry {
  id: string;
  name: string;
  code: string;
  type: DepartmentType;
  building: string;
  floor: string;
  bedCount: number;
  costCentre: string;
  enabledModules: HospitalModuleId[];
}

/**
 * Default 1,500-bed multispeciality hospital department master for
 * Index Superspeciality Hospital, Indore. Edit or pass --file to scripts/seedDepartments.ts.
 */
export const DEFAULT_DEPARTMENT_MASTER: DepartmentSeedEntry[] = [
  { id: 'dept-er', name: 'Emergency & Trauma Medicine', code: 'ER', type: 'clinical', building: 'Trauma Block', floor: 'Ground Floor', bedCount: 40, costCentre: 'CC-ER-01', enabledModules: ['er', 'adt', 'lab', 'radiology', 'pharmacy', 'bloodbank', 'reports', 'alerts', 'audit'] },
  { id: 'dept-med', name: 'General Medicine', code: 'MED', type: 'clinical', building: 'Main Block A', floor: '2nd Floor', bedCount: 220, costCentre: 'CC-MED-01', enabledModules: ['opd', 'ipd', 'adt', 'lab', 'radiology', 'pharmacy', 'reports'] },
  { id: 'dept-surg', name: 'General Surgery', code: 'SURG', type: 'clinical', building: 'Main Block A', floor: '3rd Floor', bedCount: 200, costCentre: 'CC-SURG-01', enabledModules: ['opd', 'ipd', 'adt', 'ot', 'lab', 'radiology', 'pharmacy', 'bloodbank', 'reports'] },
  { id: 'dept-ortho', name: 'Orthopaedics & Joint Replacement', code: 'ORTHO', type: 'clinical', building: 'Main Block A', floor: '4th Floor', bedCount: 150, costCentre: 'CC-ORTHO-01', enabledModules: ['opd', 'ipd', 'adt', 'ot', 'radiology', 'pharmacy', 'reports'] },
  { id: 'dept-paed', name: 'Paediatrics & Neonatology', code: 'PAED', type: 'clinical', building: 'Mother & Child Block', floor: '2nd Floor', bedCount: 140, costCentre: 'CC-PAED-01', enabledModules: ['opd', 'ipd', 'adt', 'lab', 'pharmacy', 'reports'] },
  { id: 'dept-obg', name: 'Obstetrics & Gynaecology', code: 'OBG', type: 'clinical', building: 'Mother & Child Block', floor: '3rd Floor', bedCount: 150, costCentre: 'CC-OBG-01', enabledModules: ['opd', 'ipd', 'adt', 'ot', 'bloodbank', 'lab', 'pharmacy', 'reports'] },
  { id: 'dept-icu', name: 'Anaesthesiology & Critical Care', code: 'ICU', type: 'clinical', building: 'Super Speciality Block', floor: '1st Floor', bedCount: 110, costCentre: 'CC-ICU-01', enabledModules: ['er', 'ipd', 'adt', 'ot', 'lab', 'radiology', 'pharmacy', 'bloodbank', 'reports', 'alerts'] },
  { id: 'dept-card', name: 'Cardiology & Cath Lab', code: 'CARD', type: 'clinical', building: 'Super Speciality Block', floor: '2nd Floor', bedCount: 90, costCentre: 'CC-CARD-01', enabledModules: ['opd', 'ipd', 'adt', 'ot', 'lab', 'radiology', 'pharmacy', 'reports'] },
  { id: 'dept-neuro', name: 'Neurology', code: 'NEURO', type: 'clinical', building: 'Super Speciality Block', floor: '3rd Floor', bedCount: 70, costCentre: 'CC-NEURO-01', enabledModules: ['opd', 'ipd', 'adt', 'lab', 'radiology', 'pharmacy', 'reports'] },
  { id: 'dept-nsurg', name: 'Neurosurgery', code: 'NSURG', type: 'clinical', building: 'Super Speciality Block', floor: '3rd Floor', bedCount: 50, costCentre: 'CC-NSURG-01', enabledModules: ['opd', 'ipd', 'adt', 'ot', 'radiology', 'bloodbank', 'reports'] },
  { id: 'dept-neph', name: 'Nephrology & Dialysis', code: 'NEPH', type: 'clinical', building: 'Super Speciality Block', floor: '4th Floor', bedCount: 50, costCentre: 'CC-NEPH-01', enabledModules: ['opd', 'ipd', 'adt', 'lab', 'pharmacy', 'reports'] },
  { id: 'dept-uro', name: 'Urology', code: 'URO', type: 'clinical', building: 'Super Speciality Block', floor: '4th Floor', bedCount: 40, costCentre: 'CC-URO-01', enabledModules: ['opd', 'ipd', 'adt', 'ot', 'lab', 'radiology', 'reports'] },
  { id: 'dept-pulm', name: 'Pulmonology & Respiratory Medicine', code: 'PULM', type: 'clinical', building: 'Main Block B', floor: '2nd Floor', bedCount: 60, costCentre: 'CC-PULM-01', enabledModules: ['opd', 'ipd', 'adt', 'lab', 'radiology', 'pharmacy', 'reports'] },
  { id: 'dept-gast', name: 'Gastroenterology', code: 'GAST', type: 'clinical', building: 'Main Block B', floor: '3rd Floor', bedCount: 40, costCentre: 'CC-GAST-01', enabledModules: ['opd', 'ipd', 'adt', 'ot', 'lab', 'radiology', 'reports'] },
  { id: 'dept-onco', name: 'Oncology & Daycare Chemo', code: 'ONCO', type: 'clinical', building: 'Super Speciality Block', floor: '5th Floor', bedCount: 40, costCentre: 'CC-ONCO-01', enabledModules: ['opd', 'ipd', 'adt', 'lab', 'radiology', 'pharmacy', 'reports'] },
  { id: 'dept-ophthal', name: 'Ophthalmology', code: 'OPHTH', type: 'clinical', building: 'Main Block B', floor: '1st Floor', bedCount: 30, costCentre: 'CC-OPHTH-01', enabledModules: ['opd', 'ipd', 'ot', 'pharmacy', 'reports'] },
  { id: 'dept-ent', name: 'ENT (Otorhinolaryngology)', code: 'ENT', type: 'clinical', building: 'Main Block B', floor: '1st Floor', bedCount: 30, costCentre: 'CC-ENT-01', enabledModules: ['opd', 'ipd', 'ot', 'pharmacy', 'reports'] },
  { id: 'dept-derm', name: 'Dermatology', code: 'DERM', type: 'clinical', building: 'OPD Wing', floor: '1st Floor', bedCount: 15, costCentre: 'CC-DERM-01', enabledModules: ['opd', 'pharmacy', 'reports'] },
  { id: 'dept-psy', name: 'Psychiatry', code: 'PSY', type: 'clinical', building: 'Main Block B', floor: '4th Floor', bedCount: 25, costCentre: 'CC-PSY-01', enabledModules: ['opd', 'ipd', 'pharmacy', 'reports'] },
  { id: 'dept-rad', name: 'Radiology & Imaging', code: 'RAD', type: 'diagnostic', building: 'Diagnostics Block', floor: 'Ground Floor', bedCount: 0, costCentre: 'CC-RAD-01', enabledModules: ['radiology', 'reports'] },
  { id: 'dept-lab', name: 'Pathology & Lab Medicine', code: 'LAB', type: 'diagnostic', building: 'Diagnostics Block', floor: '1st Floor', bedCount: 0, costCentre: 'CC-LAB-01', enabledModules: ['lab', 'reports'] },
  { id: 'dept-micro', name: 'Microbiology', code: 'MICRO', type: 'diagnostic', building: 'Diagnostics Block', floor: '1st Floor', bedCount: 0, costCentre: 'CC-MICRO-01', enabledModules: ['lab', 'reports'] },
  { id: 'dept-bb', name: 'Blood Bank & Transfusion', code: 'BB', type: 'diagnostic', building: 'Diagnostics Block', floor: 'Ground Floor', bedCount: 0, costCentre: 'CC-BB-01', enabledModules: ['bloodbank', 'lab', 'reports'] },
  { id: 'dept-pharm', name: 'Central Pharmacy', code: 'PHARM', type: 'support', building: 'Main Block A', floor: 'Ground Floor', bedCount: 0, costCentre: 'CC-PHARM-01', enabledModules: ['pharmacy', 'inventory', 'reports'] },
  { id: 'dept-mrd', name: 'Medical Records (MRD)', code: 'MRD', type: 'support', building: 'Admin Block', floor: 'Ground Floor', bedCount: 0, costCentre: 'CC-MRD-01', enabledModules: ['mrd', 'reports', 'audit'] },
  { id: 'dept-physio', name: 'Physiotherapy & Rehab', code: 'PHYSIO', type: 'support', building: 'Main Block B', floor: 'Ground Floor', bedCount: 0, costCentre: 'CC-PHYSIO-01', enabledModules: ['opd', 'ipd', 'reports'] },
  { id: 'dept-bill', name: 'Billing & Insurance / TPA', code: 'BILL', type: 'business', building: 'Admin Block', floor: 'Ground Floor', bedCount: 0, costCentre: 'CC-BILL-01', enabledModules: ['billing', 'reports'] },
  { id: 'dept-front', name: 'Front Office & Registration', code: 'FRONT', type: 'business', building: 'Main Block A', floor: 'Ground Floor', bedCount: 0, costCentre: 'CC-FRONT-01', enabledModules: ['opd', 'er', 'adt', 'billing'] },
  { id: 'dept-mkt', name: 'Marketing & Outreach', code: 'MKT', type: 'business', building: 'Admin Block', floor: '2nd Floor', bedCount: 0, costCentre: 'CC-MKT-01', enabledModules: ['marketing', 'reports'] },
  { id: 'dept-hr', name: 'HR & Payroll', code: 'HR', type: 'admin', building: 'Admin Block', floor: '2nd Floor', bedCount: 0, costCentre: 'CC-HR-01', enabledModules: ['hr', 'reports', 'audit'] },
  { id: 'dept-it', name: 'IT & Digital Health', code: 'IT', type: 'admin', building: 'Admin Block', floor: '3rd Floor', bedCount: 0, costCentre: 'CC-IT-01', enabledModules: ['it', 'audit', 'reports'] },
  { id: 'dept-admin', name: 'Hospital Administration', code: 'ADMIN', type: 'admin', building: 'Admin Block', floor: '3rd Floor', bedCount: 0, costCentre: 'CC-ADMIN-01', enabledModules: ['reports', 'audit', 'hr', 'billing', 'mrd'] }
];
