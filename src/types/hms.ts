export type UserRole = 'superAdmin' | 'hod' | 'consultant' | 'pg' | 'staff';

export type DepartmentType = 'clinical' | 'diagnostic' | 'support' | 'business' | 'admin';

export type StaffDesignation =
  | 'PG'
  | 'Nurse'
  | 'Staff Nurse'
  | 'Consultant'
  | 'HOD'
  | 'Super Admin'
  | 'Billing Clerk'
  | 'Pharmacist'
  | 'Receptionist'
  | 'Lab Technician'
  | 'Radiology Technician'
  | 'MRD Officer'
  | 'HR Executive'
  | 'Marketing Executive'
  | 'IT Support'
  | string;

export type TriageCategory = 'Red' | 'Orange' | 'Yellow' | 'Green' | 'Black';

export type PatientStatus =
  | 'Stable'
  | 'Under Observation'
  | 'Improving'
  | 'Deteriorating'
  | 'Critical'
  | 'Shifted to OT'
  | 'Awaiting Bed'
  | 'Discharged'
  | 'Admitted'
  | 'Referred'
  | 'LAMA / DAMA'
  | 'Absconded'
  | 'Deceased';

export interface UserProfile {
  uid: string;
  id?: string;
  name: string;
  email: string;
  mobile: string;
  role: UserRole;
  designation?: StaffDesignation;
  roleTitle?: string;
  qualification?: string;
  nmcRegNo?: string;
  employeeId?: string;
  reportingTo?: string | null;
  permissions?: string[];
  departmentId: string;
  departmentName?: string;
  shift?: 'Morning' | 'Evening' | 'Night' | 'All' | 'Admin';
  active: boolean;
  mustChangePassword?: boolean;
  lastLoginAt?: any;
  disabledAt?: any;
  fcmTokens?: string[];
  language?: 'en' | 'hi';
  theme?: 'light' | 'dark';
  avatar?: string;
  patientCount?: number;
  createdBy?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  type?: DepartmentType;
  building?: string;
  floor?: string;
  hodUid?: string | null;
  hodName?: string;
  hodEmail?: string;
  hodMobile?: string;
  enabledModules?: string[];
  costCentre?: string;
  bedCount?: number;
  active: boolean;
  totalBeds?: number;
  staffCount?: number;
  activePatients?: number;
  criticalAlerts?: number;
  occupancyRate?: number;
  settings?: {
    longStayThresholdHours?: number;
    erPrefix?: string;
  };
  createdAt?: any;
  updatedAt?: any;
}

export interface PatientVitals {
  id?: string;
  bp: string;
  bpSys?: number;
  bpDia?: number;
  pulse: number;
  spo2: number;
  temp: number;
  rr: number;
  gcs?: string;
  rbs?: number;
  recordedBy?: string;
  recordedByName?: string;
  createdAt?: any;
  time?: string;
}

export interface PatientMedication {
  id?: string;
  name: string;
  dose: string;
  route: string;
  status: 'Given' | 'Ongoing' | 'Due' | 'Overdue';
  givenBy?: string;
  dueAt?: any;
  createdBy?: string;
  createdAt?: any;
  time?: string;
}

export interface PatientOrder {
  id?: string;
  name: string;
  type: 'Lab' | 'Radiology' | 'Bedside' | 'Blood Bank' | 'Microbiology' | 'Diagnostic' | 'Procedure' | 'Consult' | 'Legal';
  status: 'Ordered' | 'Sample sent' | 'Reported';
  result?: string;
  dueAt?: any;
  createdBy?: string;
  createdByName?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface PatientNote {
  id?: string;
  text: string;
  author?: string;
  createdBy?: string;
  createdAt?: any;
  time?: string;
}

export interface PatientAttachment {
  name: string;
  url: string;
  contentType: string;
  size: number;
  uploadedBy: string;
  uploadedAt: string;
}

export interface PatientOutcome {
  type: 'Discharge' | 'Admit' | 'Refer' | 'LAMA' | 'Absconded' | 'Death';
  details?: Record<string, any>;
  summary?: string;
  advice?: string;
  followUp?: string;
  ward?: string;
  bedNo?: string;
  hospital?: string;
  reason?: string;
  ambulance?: string;
  cause?: string;
  declaredBy?: string;
  isBid?: boolean;
  postmortem?: boolean;
  at?: any;
  by?: string;
  byName?: string;
  date?: string;
}

export interface PatientRecord {
  id: string;
  departmentId: string;
  erNumber: string;
  erNo?: string;
  demographics: {
    name: string;
    age: number;
    sex: 'Male' | 'Female' | 'Other';
    mobile: string;
    address: string;
    attendant: {
      name: string;
      relation: string;
      mobile: string;
    };
    abha?: string | null;
  };
  arrival: {
    dateTime: any;
    mode: string;
    referredFrom: string;
  };
  clinical: {
    chiefComplaint: string;
    hpi: string;
    allergies: string[];
    comorbidities: string[];
  };
  mlc: {
    isMlc: boolean;
    mlcNumber?: string;
    policeStation?: string;
    firNo?: string;
    broughtBy?: string;
    ioName?: string;
    ioContact?: string;
    belongings?: string;
  };
  triage: TriageCategory;
  triageReason?: string;
  status: PatientStatus;
  bed: string | null;
  bedId?: string | null;
  assignedPgUid: string;
  assignedPgName?: string;
  consultant: string;
  initialVitals: PatientVitals;
  provisionalDiagnosis: string;
  attachments: PatientAttachment[];
  outcome: PatientOutcome | null;
  isClosed: boolean;
  isDeleted: boolean;
  longStayFlagged?: boolean;
  reopenedReason?: string;
  consentGiven: boolean;
  consentBy: string;
  consentAt: any;
  createdBy: string;
  createdAt: any;
  updatedAt: any;
  lastStatusAt: any;
}

export interface BedDoc {
  id: string;
  departmentId: string;
  area: 'Resus' | 'Red Zone' | 'Yellow Zone' | 'Observation';
  label: string;
  code?: string;
  name?: string;
  status?: 'Available' | 'Occupied' | 'Cleaning';
  patientId: string | null;
  patientName?: string | null;
  triage?: TriageCategory | null;
  updatedAt?: any;
}

export interface AlertSettingsDoc {
  whatsappNumber: string;
  groupChat?: string;
  events: {
    newPatient: boolean;
    critical: boolean;
    deterioration: boolean;
    discharge: boolean;
    death: boolean;
    referral: boolean;
    mlc: boolean;
  };
  quietHours: {
    enabled: boolean;
    start: string;
    end: string;
  };
  updatedAt?: any;
}

export interface AuditLogDoc {
  id: string;
  departmentId: string;
  actorUid: string;
  actorName: string;
  actorRole?: string;
  action: string;
  entity: string;
  entityId: string;
  patientId?: string | null;
  patientName?: string;
  patientER?: string;
  before?: any;
  after?: any;
  details?: string;
  createdAt: any;
}

export interface ActivityDoc {
  id: string;
  departmentId: string;
  text: string;
  authorName?: string;
  patientId: string;
  patientName?: string;
  patientER?: string;
  type?: string;
  actorUid: string;
  createdAt: any;
}

export interface NotificationDoc {
  id: string;
  toUid: string;
  departmentId?: string;
  type: string;
  title?: string;
  body?: string;
  patientId?: string;
  erNumber?: string;
  channel: 'whatsapp' | 'fcm' | 'inapp';
  status: 'sent' | 'failed' | 'pending' | 'retrying';
  read?: boolean;
  sentAt?: any;
  createdAt?: any;
  error?: string | null;
}

export interface DailyStatsDoc {
  id: string;
  departmentId: string;
  dateKey: string;
  arrivalsCount: number;
  dischargedCount: number;
  admittedCount: number;
  referredCount: number;
  lamaCount: number;
  abscondedCount: number;
  deathsCount: number;
  hourlyArrivals: Record<string, number>;
  totalStayMinutesClosed?: number;
  closedCasesCount?: number;
  finalized?: boolean;
  updatedAt?: any;
}
