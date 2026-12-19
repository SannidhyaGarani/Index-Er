export interface ModuleNavEntry {
  to: string;
  label: string;
  desc: string;
  area: 'Clinical' | 'Diagnostics' | 'Business' | 'Facility' | 'Governance' | 'Admin';
  iconKey: string;
  requiredPerms?: string[]; // User needs ANY of these (or superAdmin)
  clinicalOnly?: boolean;
}

/**
 * Single source of truth for Sidebar, BottomNav More Sheet, and Dashboard Module Tiles.
 * Every non-clinical login sees ONLY its authorized entries.
 */
export const HMS_MODULE_ENTRIES: ModuleNavEntry[] = [
  // Clinical & Diagnostics
  { to: '/patients', label: 'ER Patients', desc: 'Active trauma & triage queue', area: 'Clinical', iconKey: 'Stethoscope', requiredPerms: ['er.view'], clinicalOnly: true },
  { to: '/opd', label: 'OPD & Token Queue', desc: 'Doctor schedules, TV board & e-Rx', area: 'Clinical', iconKey: 'CalendarClock', requiredPerms: ['opd.view', 'opd.consult', 'frontoffice.view'] },
  { to: '/ipd', label: 'IPD Wards & MAR', desc: 'Admissions, SOAP, MAR & discharge', area: 'Clinical', iconKey: 'ClipboardList', requiredPerms: ['ipd.view'], clinicalOnly: true },
  { to: '/icu', label: 'Critical Care (ICU)', desc: 'Ventilator, pumps, SOFA/APACHE & bundles', area: 'Clinical', iconKey: 'HeartPulse', requiredPerms: ['ipd.view'], clinicalOnly: true },
  { to: '/ot', label: 'Operation Theatre', desc: 'OT booking, WHO checklist & implants', area: 'Clinical', iconKey: 'Scissors', requiredPerms: ['ipd.view', 'orders.create'], clinicalOnly: true },
  { to: '/obg', label: 'Labour Room / OBG', desc: 'ANC, WHO partograph & delivery link', area: 'Clinical', iconKey: 'Baby', requiredPerms: ['ipd.view', 'opd.consult'], clinicalOnly: true },
  { to: '/lis', label: 'Laboratory (LIS)', desc: 'Barcodes, LOINC, verify & micro', area: 'Diagnostics', iconKey: 'FlaskConical', requiredPerms: ['lab.order', 'lab.result.enter', 'lab.result.verify'] },
  { to: '/ris', label: 'Radiology & Cardiac', desc: 'CT/MRI/USG/X-Ray/Echo/TMT & PACS', area: 'Diagnostics', iconKey: 'ScanLine', requiredPerms: ['radiology.order', 'radiology.report.verify'] },
  { to: '/bloodbank', label: 'Blood Bank', desc: 'Donors, TTI screen & cross-match', area: 'Diagnostics', iconKey: 'Droplets', requiredPerms: ['bloodbank.issue', 'orders.create'], clinicalOnly: true },
  { to: '/pharmacy', label: 'Hospital Pharmacy', desc: 'FEFO batches, Sch H1 & GST bills', area: 'Diagnostics', iconKey: 'Pill', requiredPerms: ['pharmacy.view', 'pharmacy.dispense'] },
  // Business & Finance
  { to: '/front-office', label: 'Front Office & Desk', desc: 'UHID, visits, passes, enquiry & calls', area: 'Business', iconKey: 'UserPlus', requiredPerms: ['frontoffice.view', 'frontoffice.manage'] },
  { to: '/billing', label: 'Billing (OPD/IPD/ER)', desc: 'Charge master, running bill, GST & closing', area: 'Business', iconKey: 'Receipt', requiredPerms: ['billing.view', 'billing.create'] },
  { to: '/tpa', label: 'Insurance, TPA & PM-JAY', desc: 'Pre-auth, claims, ageing & schemes', area: 'Business', iconKey: 'ShieldCheck', requiredPerms: ['tpa.view', 'tpa.manage'] },
  { to: '/accounts', label: 'Accounts & Finance', desc: 'COA, journals, AR/AP, P&L & Tally CSV', area: 'Business', iconKey: 'Landmark', requiredPerms: ['accounts.view', 'accounts.manage'] },
  { to: '/crm', label: 'CRM & Patient Relations', desc: 'Leads, 360, recalls, NPS & grievances', area: 'Business', iconKey: 'HeartHandshake', requiredPerms: ['crm.view', 'crm.manage'] },
  { to: '/marketing', label: 'Marketing & BD', desc: 'Campaigns, camps, referrals & CPL/ROI', area: 'Business', iconKey: 'Megaphone', requiredPerms: ['marketing.view', 'marketing.manage'] },
  // HR, Stores & Facility
  { to: '/hr', label: 'HR, Payroll & Roster', desc: 'Employees, attendance, PF/ESI/TDS & CME', area: 'Admin', iconKey: 'Users', requiredPerms: ['hr.view', 'hr.manage'] },
  { to: '/stores', label: 'Purchase & Stores', desc: 'Indent, RFQ, PO, GRN, multi-store & assets', area: 'Facility', iconKey: 'Package', requiredPerms: ['stores.view', 'stores.manage'] },
  { to: '/facility', label: 'Facility & Support Ops', desc: 'Biomed, Maint, HK, Security, Laundry, Fleet', area: 'Facility', iconKey: 'Wrench', requiredPerms: ['biomed.view', 'maint.view', 'housekeeping.view', 'security.view', 'laundry.view', 'transport.view'] },
  { to: '/support', label: 'Clinical Support Suite', desc: 'Dietary, CSSD, mortuary, dialysis & HAI', area: 'Facility', iconKey: 'Activity', requiredPerms: ['ipd.view', 'beds.view'], clinicalOnly: true },
  // Governance & Admin
  { to: '/quality', label: 'Quality, MRD & Compliance', desc: 'MRD audit, NABH KPIs, CAPA, SOPs & DPDP', area: 'Governance', iconKey: 'Award', requiredPerms: ['mrd.view', 'quality.view', 'compliance.view'] },
  { to: '/admin-office', label: 'IT, MD & Notifications', desc: 'Executive KPIs, IT tickets & multi-channel sends', area: 'Admin', iconKey: 'BarChart3', requiredPerms: ['it.view', 'exec.view', 'notifications.send'] }
];

const NON_CLINICAL_DEPTS = new Set([
  'dept-front', 'dept-bill', 'dept-tpa', 'dept-accounts', 'dept-crm', 'dept-mkt',
  'dept-hr', 'dept-stores', 'dept-biomed', 'dept-maint', 'dept-hk', 'dept-security',
  'dept-laundry', 'dept-transport', 'dept-mrd', 'dept-quality', 'dept-it', 'dept-admin'
]);

export function getVisibleModulesForUser(user: {
  role?: string;
  departmentId?: string;
  permissions?: string[];
} | null | undefined): ModuleNavEntry[] {
  if (!user) return [];
  if (user.role === 'superAdmin') return HMS_MODULE_ENTRIES;
  const perms = new Set(user.permissions || []);
  const isNonClinical = Boolean(user.departmentId && NON_CLINICAL_DEPTS.has(user.departmentId));
  return HMS_MODULE_ENTRIES.filter((entry) => {
    if (entry.clinicalOnly && isNonClinical) return false;
    if (!entry.requiredPerms || entry.requiredPerms.length === 0) return true;
    return entry.requiredPerms.some((p) => perms.has(p));
  });
}
