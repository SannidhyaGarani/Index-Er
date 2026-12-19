import { z } from 'zod';
import { RpcError } from './errors';
import { DEPARTMENT_TYPES, HOSPITAL_MODULES, VALID_ROLES, VALID_SHIFTS } from './permissions';

export const ALLOWED_ATTACHMENT_CATEGORIES = [
  'Lab Report',
  'X-Ray',
  'CT/MRI',
  'USG',
  'ECG',
  'DICOM Export',
  'Prescription',
  'Medication Chart',
  'Diagnosis/Clinical Photo',
  'Referral Letter',
  'Consent Form',
  'MLC/Police Document',
  'Discharge Summary',
  'ID/Insurance',
  'Other'
] as const;

export const BED_CLASSES = ['general', 'semi-private', 'private', 'deluxe', 'ICU', 'NICU', 'HDU'] as const;
export const BED_STATUSES = ['available', 'occupied', 'cleaning', 'maintenance', 'reserved', 'blocked'] as const;
export const ENCOUNTER_TYPES = ['ER', 'OPD', 'IPD', 'DAYCARE'] as const;
export const ENCOUNTER_STATUSES = [
  'Active',
  'Stable',
  'Under Observation',
  'Improving',
  'Deteriorating',
  'Critical',
  'Shifted to OT',
  'Awaiting Bed',
  'Discharged',
  'Admitted',
  'Referred',
  'LAMA / DAMA',
  'Absconded',
  'Deceased',
  'Completed',
  'Cancelled'
] as const;

const roleEnum = z.enum(VALID_ROLES as [string, ...string[]]);
const shiftEnum = z.enum(VALID_SHIFTS);
const nonEmpty = z.string().trim().min(1);

export const aadhaarLast4Schema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v ? v.replace(/\s+/g, '') : null))
  .refine((v) => !v || /^\d{4}$/.test(v), {
    message: 'Security policy: Store ONLY the last 4 digits of Aadhaar (never the full 12-digit number).'
  });

export const bootstrapFirstAdminSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().transform((s) => s.toLowerCase()),
  password: z.string().min(6).max(128),
  mobile: z.string().trim().max(25).optional().default('')
});

export const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().transform((s) => s.toLowerCase()),
  password: z.string().min(6).max(128),
  mobile: z.string().trim().max(25).optional().default(''),
  role: roleEnum.default('staff'),
  designation: z.string().trim().max(80).optional(),
  qualification: z.string().trim().max(120).optional().default(''),
  nmcRegNo: z.string().trim().max(60).optional().default(''),
  employeeId: z.string().trim().max(40).optional().default(''),
  reportingTo: z.string().trim().max(128).optional().nullable(),
  departmentId: z.string().trim().max(80).optional().default(''),
  shift: shiftEnum.default('Morning'),
  permissions: z.array(z.string().trim()).optional(),
  mustChangePassword: z.boolean().optional().default(true)
});

export const bulkImportUsersSchema = z.object({
  rows: z
    .array(
      z.object({
        name: z.string().trim().min(2),
        email: z.string().trim().email(),
        password: z.string().min(6),
        mobile: z.string().trim().optional().default(''),
        role: roleEnum.default('staff'),
        designation: z.string().trim().optional(),
        qualification: z.string().trim().optional().default(''),
        nmcRegNo: z.string().trim().optional().default(''),
        employeeId: z.string().trim().optional().default(''),
        departmentId: z.string().trim().min(1),
        shift: shiftEnum.default('Morning')
      })
    )
    .min(1)
    .max(50)
});

export const setUserActiveSchema = z.object({
  uid: nonEmpty,
  active: z.boolean()
});

export const resetUserPasswordSchema = z.object({
  uid: nonEmpty,
  temporaryPassword: z.string().min(6).max(128).optional(),
  forceChangeOnLogin: z.boolean().optional().default(true)
});

export const updateUserRoleSchema = z.object({
  uid: nonEmpty,
  role: roleEnum,
  departmentId: z.string().trim().min(1),
  designation: z.string().trim().max(80).optional(),
  permissions: z.array(z.string().trim()).optional()
});

export const updateUserPermissionsSchema = z.object({
  uid: nonEmpty,
  permissions: z.array(z.string().trim()).max(100),
  designation: z.string().trim().max(80).optional()
});

export const changeDepartmentSchema = z.object({
  uid: nonEmpty,
  departmentId: nonEmpty
});

export const updateUserProfileSchema = z.object({
  uid: nonEmpty,
  designation: z.string().trim().max(80).optional(),
  qualification: z.string().trim().max(120).optional(),
  nmcRegNo: z.string().trim().max(60).optional(),
  employeeId: z.string().trim().max(40).optional(),
  reportingTo: z.string().trim().max(128).optional().nullable(),
  mobile: z.string().trim().max(25).optional(),
  shift: shiftEnum.optional()
});

export const recordSessionSchema = z.object({
  sessionId: z.string().trim().min(6).max(80),
  deviceLabel: z.string().trim().max(160).optional().default('Web Browser')
});

export const revokeSessionSchema = z.object({
  uid: nonEmpty,
  sessionId: z.string().trim().optional(),
  revokeAll: z.boolean().optional().default(false)
});

export const createDepartmentSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(12),
  type: z.enum(DEPARTMENT_TYPES).default('clinical'),
  building: z.string().trim().max(80).optional().default('Main Block'),
  floor: z.string().trim().max(80).optional().default('Ground Floor'),
  hodUid: z.string().trim().optional().nullable(),
  hodName: z.string().trim().max(120).optional().default(''),
  hodEmail: z.string().trim().max(120).optional().default(''),
  hodMobile: z.string().trim().max(25).optional().default(''),
  enabledModules: z.array(z.enum(HOSPITAL_MODULES)).optional(),
  costCentre: z.string().trim().max(40).optional().default(''),
  bedCount: z.number().int().min(0).max(1500).optional(),
  totalBeds: z.number().int().min(0).max(1500).optional()
});

export const updateDepartmentSchema = z.object({
  departmentId: nonEmpty,
  name: z.string().trim().min(2).max(120).optional(),
  type: z.enum(DEPARTMENT_TYPES).optional(),
  building: z.string().trim().max(80).optional(),
  floor: z.string().trim().max(80).optional(),
  costCentre: z.string().trim().max(40).optional(),
  bedCount: z.number().int().min(0).max(1500).optional(),
  enabledModules: z.array(z.enum(HOSPITAL_MODULES)).optional(),
  active: z.boolean().optional()
});

export const assignHodSchema = z.object({
  departmentId: nonEmpty,
  hodUid: nonEmpty
});

export const registerPatientSchema = z.object({
  name: z.string().trim().min(2).max(120),
  age: z.number().min(0).max(130).optional(),
  dob: z.string().trim().max(20).optional().nullable(),
  gender: z.enum(['Male', 'Female', 'Other']).default('Male'),
  mobile: z.string().trim().max(25).optional().default(''),
  photoUrl: z.string().trim().max(500).optional().nullable(),
  abhaId: z.string().trim().max(30).optional().nullable(),
  aadhaarLast4: aadhaarLast4Schema,
  guardian: z
    .object({
      name: z.string().trim().max(120).optional().default(''),
      relation: z.string().trim().max(40).optional().default('Relative'),
      mobile: z.string().trim().max(25).optional().default('')
    })
    .optional(),
  address: z.string().trim().max(300).optional().default(''),
  payerType: z.enum(['Self', 'Ayushman/PMJAY', 'CGHS/ECHS', 'TPA/Insurance', 'Corporate', 'Scheme']).default('Self'),
  allergies: z.array(z.string().trim().max(80)).max(30).optional().default([]),
  bloodGroup: z.string().trim().max(10).optional().default('Unknown'),
  preferredLanguage: z.enum(['en', 'hi']).optional().default('en'),
  departmentId: z.string().trim().optional().default('dept-er'),
  consentGiven: z.boolean().default(true),
  consentBy: z.string().trim().max(120).optional().default('')
});

export const updatePatientMasterSchema = z.object({
  uhid: nonEmpty,
  name: z.string().trim().min(2).max(120).optional(),
  dob: z.string().trim().max(20).optional().nullable(),
  age: z.number().min(0).max(130).optional(),
  gender: z.enum(['Male', 'Female', 'Other']).optional(),
  mobile: z.string().trim().max(25).optional(),
  photoUrl: z.string().trim().max(500).optional().nullable(),
  abhaId: z.string().trim().max(30).optional().nullable(),
  aadhaarLast4: aadhaarLast4Schema,
  address: z.string().trim().max(300).optional(),
  payerType: z.enum(['Self', 'Ayushman/PMJAY', 'CGHS/ECHS', 'TPA/Insurance', 'Corporate', 'Scheme']).optional(),
  bloodGroup: z.string().trim().max(10).optional(),
  preferredLanguage: z.enum(['en', 'hi']).optional(),
  allergies: z.array(z.string().trim().max(80)).max(30).optional(),
  guardian: z
    .object({
      name: z.string().trim().max(120),
      relation: z.string().trim().max(40),
      mobile: z.string().trim().max(25)
    })
    .optional()
});

export const detectDuplicatesSchema = z.object({
  mobile: z.string().trim().optional().default(''),
  name: z.string().trim().optional().default(''),
  dob: z.string().trim().optional().default(''),
  gender: z.string().trim().optional().default(''),
  abhaId: z.string().trim().optional().default('')
});

export const mergePatientsSchema = z.object({
  primaryUhid: nonEmpty,
  duplicateUhid: nonEmpty,
  reason: z.string().trim().min(5).max(300)
});

export const createEncounterSchema = z.object({
  uhid: nonEmpty,
  type: z.enum(ENCOUNTER_TYPES),
  departmentId: nonEmpty,
  doctorUid: z.string().trim().optional().nullable(),
  doctorName: z.string().trim().max(120).optional().default(''),
  chiefComplaint: z.string().trim().max(300).optional().default(''),
  triage: z.enum(['Red', 'Orange', 'Yellow', 'Green', 'Black']).optional(),
  status: z.enum(ENCOUNTER_STATUSES).optional().default('Active'),
  legacyPatientId: z.string().trim().optional().nullable(),
  erNumber: z.string().trim().optional().nullable()
});

export const updateEncounterSchema = z.object({
  encounterId: nonEmpty,
  status: z.enum(ENCOUNTER_STATUSES).optional(),
  doctorUid: z.string().trim().optional(),
  departmentId: z.string().trim().optional(),
  endAt: z.string().trim().optional().nullable(),
  reason: z.string().trim().max(300).optional()
});

export const searchPatientsSchema = z.object({
  query: z.string().trim().min(2).max(80),
  limit: z.number().int().min(1).max(30).optional().default(12)
});

export const assignBedSchema = z.object({
  bedId: nonEmpty,
  encounterId: nonEmpty.optional(),
  patientId: nonEmpty.optional(),
  uhid: z.string().trim().optional(),
  patientName: z.string().trim().min(1).max(120),
  triage: z.enum(['Red', 'Orange', 'Yellow', 'Green', 'Black']).optional().nullable(),
  departmentId: z.string().trim().optional()
});

export const transferBedSchema = z.object({
  fromBedId: nonEmpty,
  toBedId: nonEmpty,
  encounterId: nonEmpty.optional(),
  patientId: nonEmpty.optional(),
  uhid: z.string().trim().optional(),
  patientName: z.string().trim().min(1).max(120),
  triage: z.enum(['Red', 'Orange', 'Yellow', 'Green', 'Black']).optional().nullable(),
  reason: z.string().trim().max(250).optional().default('Clinical transfer')
});

export const releaseBedSchema = z.object({
  bedId: nonEmpty,
  nextStatus: z.enum(['available', 'cleaning', 'maintenance']).optional().default('cleaning'),
  reason: z.string().trim().max(250).optional().default('Discharged / Vacated')
});

export const setBedStatusSchema = z.object({
  bedId: nonEmpty,
  status: z.enum(BED_STATUSES),
  isolationFlag: z.boolean().optional(),
  reason: z.string().trim().max(250).optional().default('')
});

export const updateOrderStatusSchema = z.object({
  patientId: nonEmpty,
  orderId: nonEmpty,
  status: z.enum(['Ordered', 'Sample sent', 'Reported']),
  result: z.string().max(2000).optional()
});

export const logPatientViewSchema = z.object({
  patientId: nonEmpty,
  encounterId: z.string().trim().optional(),
  uhid: z.string().trim().optional()
});

export const getReportSchema = z.object({
  type: z.enum(['census', 'mortality', 'mlc', 'hourly']).default('census'),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  departmentId: z.string().trim().optional()
});

export const exportAuditLogsSchema = z.object({
  departmentId: z.string().trim().optional(),
  actionPrefix: z.string().trim().optional(),
  fromDate: z.string().trim().optional(),
  toDate: z.string().trim().optional(),
  limit: z.number().int().min(1).max(1000).optional().default(500)
});

export const getUploadUrlSchema = z.object({
  patientId: nonEmpty,
  encounterId: z.string().trim().optional(),
  uhid: z.string().trim().optional(),
  fileName: z.string().trim().min(1).max(180),
  mimeType: z.string().trim().max(120).optional().default(''),
  sizeBytes: z.number().int().positive().max(200 * 1024 * 1024),
  category: z.enum(ALLOWED_ATTACHMENT_CATEGORIES).default('Other'),
  hasThumb: z.boolean().optional().default(false),
  thumbSizeBytes: z.number().int().min(0).max(2 * 1024 * 1024).optional().default(0)
});

export const relayUploadSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty,
  fileBase64: z.string().min(1),
  thumbBase64: z.string().optional().nullable(),
  isReplace: z.boolean().optional().default(false)
});

export const initMultipartUploadSchema = z.object({
  patientId: nonEmpty,
  encounterId: z.string().trim().optional(),
  uhid: z.string().trim().optional(),
  fileName: z.string().trim().min(1).max(180),
  mimeType: z.string().trim().max(120).optional().default(''),
  sizeBytes: z.number().int().positive().max(200 * 1024 * 1024),
  category: z.enum(ALLOWED_ATTACHMENT_CATEGORIES).default('Other'),
  partCount: z.number().int().min(1).max(100)
});

export const completeMultipartUploadSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty,
  uploadId: nonEmpty,
  parts: z
    .array(
      z.object({
        partNumber: z.number().int().min(1).max(10000),
        etag: z.string().trim().min(1)
      })
    )
    .min(1),
  title: z.string().trim().max(200).optional().default(''),
  note: z.string().trim().max(1000).optional().default(''),
  reportDate: z.string().trim().max(20).optional(),
  tags: z.array(z.string().trim().max(40)).max(10).optional().default([])
});

export const abortMultipartUploadSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty,
  uploadId: nonEmpty
});

export const confirmUploadSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty,
  title: z.string().trim().max(200).optional().default(''),
  note: z.string().trim().max(1000).optional().default(''),
  reportDate: z.string().trim().max(20).optional(),
  tags: z.array(z.string().trim().max(40)).max(10).optional().default([])
});

export const getViewUrlSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty,
  version: z.number().int().positive().optional(),
  thumb: z.boolean().optional().default(false),
  download: z.boolean().optional().default(false)
});

export const updateAttachmentMetaSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty,
  category: z.enum(ALLOWED_ATTACHMENT_CATEGORIES),
  title: z.string().trim().min(1).max(200),
  note: z.string().trim().max(1000).optional().default(''),
  reportDate: z.string().trim().max(20).optional(),
  tags: z.array(z.string().trim().max(40)).max(10).optional().default([])
});

export const getReplaceUrlSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty,
  fileName: z.string().trim().min(1).max(180),
  mimeType: z.string().trim().max(120).optional().default(''),
  sizeBytes: z.number().int().positive().max(200 * 1024 * 1024),
  hasThumb: z.boolean().optional().default(false),
  thumbSizeBytes: z.number().int().min(0).max(2 * 1024 * 1024).optional().default(0)
});

export const confirmReplaceSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty
});

export const deleteAttachmentSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty,
  reason: z.string().trim().min(3).max(400)
});

export const restoreAttachmentSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty
});

export const permanentlyDeleteSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty,
  confirmFileName: nonEmpty
});

export function parseInput<T>(schema: z.ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw ?? {});
  if (!result.success) {
    const first = result.error.issues[0];
    const path = first?.path?.join('.');
    const msg = first ? `${path ? `${path}: ` : ''}${first.message}` : 'Invalid request payload.';
    throw new RpcError('invalid-argument', msg, 400, result.error.issues);
  }
  return result.data;
}
