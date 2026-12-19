import { UserProfile, PatientRecord } from '../types/hms';

export const ATTACHMENT_CATEGORIES = [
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

export const CATEGORY_MAX_MB: Record<string, number> = {
  'DICOM Export': 150,
  'CT/MRI': 100,
  'X-Ray': 30,
  USG: 30,
  'Lab Report': 20,
  'Discharge Summary': 20,
  'MLC/Police Document': 20,
  'Referral Letter': 15,
  'Consent Form': 15,
  ECG: 15,
  Prescription: 10,
  'Medication Chart': 10,
  'Diagnosis/Clinical Photo': 10,
  'ID/Insurance': 10,
  Other: 15
};

export type AttachmentCategory = (typeof ATTACHMENT_CATEGORIES)[number];

export interface AttachmentVersionEntry {
  version: number;
  s3Key?: string;
  thumbKey?: string | null;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  replacedAt: string;
  replacedBy: { uid: string; name: string };
}

export interface AttachmentDoc {
  attachmentId: string;
  patientId: string;
  departmentId: string;
  category: AttachmentCategory;
  title: string;
  note: string;
  reportDate: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  version: number;
  versionHistory: AttachmentVersionEntry[];
  tags: string[];
  status: 'pending' | 'active' | 'deleted';
  thumbKey?: string | null;
  uploadedBy: { uid: string; name: string };
  uploadedAt: any;
  updatedBy?: { uid: string; name: string } | null;
  updatedAt?: any;
  deletedBy?: { uid: string; name: string } | null;
  deletedAt?: any;
  deleteReason?: string | null;
}

const EDIT_WINDOW_MS = 60 * 60 * 1000;
const DELETE_WINDOW_MS = 30 * 60 * 1000;

export interface AttachmentPermissions {
  canAdd: boolean;
  canView: boolean;
  canViewDeleted: boolean;
  canEdit: boolean;
  canReplace: boolean;
  canSoftDelete: boolean;
  canRestore: boolean;
  canPermanentDelete: boolean;
  isLockedByClosedCase: boolean;
  editMinutesLeft: number;
  deleteMinutesLeft: number;
}

export function getAttachmentPermissions(
  user: UserProfile | null | undefined,
  patient: PatientRecord | null | undefined,
  attachment?: AttachmentDoc | null
): AttachmentPermissions {
  const empty: AttachmentPermissions = {
    canAdd: false,
    canView: false,
    canViewDeleted: false,
    canEdit: false,
    canReplace: false,
    canSoftDelete: false,
    canRestore: false,
    canPermanentDelete: false,
    isLockedByClosedCase: false,
    editMinutesLeft: 0,
    deleteMinutesLeft: 0
  };

  if (!user || !user.active || !patient) return empty;

  const isSuperAdmin = user.role === 'superAdmin';
  const sameDept = isSuperAdmin || user.departmentId === patient.departmentId;
  if (!sameDept) return empty;

  const isHod = user.role === 'hod';
  const isStaff = user.role === 'staff' || user.role === 'pg' || user.role === 'consultant';
  const isClosed = Boolean(patient.isClosed);

  const canAdd = isSuperAdmin || isHod || (isStaff && !isClosed);
  const canViewDeleted = isSuperAdmin || isHod;

  if (!attachment) {
    return {
      ...empty,
      canAdd,
      canView: true,
      canViewDeleted,
      isLockedByClosedCase: isStaff && isClosed
    };
  }

  const isDeleted = attachment.status === 'deleted';
  const isOwnUpload = attachment.uploadedBy?.uid === user.uid;
  const uploadedMs = attachment.uploadedAt?.toDate
    ? attachment.uploadedAt.toDate().getTime()
    : typeof attachment.uploadedAt === 'string'
    ? new Date(attachment.uploadedAt).getTime()
    : Date.now();
  const elapsed = Math.max(0, Date.now() - uploadedMs);

  const editMinutesLeft = isOwnUpload && elapsed < EDIT_WINDOW_MS ? Math.ceil((EDIT_WINDOW_MS - elapsed) / 60000) : 0;
  const deleteMinutesLeft =
    isOwnUpload && elapsed < DELETE_WINDOW_MS ? Math.ceil((DELETE_WINDOW_MS - elapsed) / 60000) : 0;

  const canEdit =
    !isDeleted && (isSuperAdmin || isHod || (isStaff && !isClosed && isOwnUpload && elapsed <= EDIT_WINDOW_MS));
  const canReplace = canEdit;
  const canSoftDelete =
    !isDeleted && (isSuperAdmin || isHod || (isStaff && !isClosed && isOwnUpload && elapsed <= DELETE_WINDOW_MS));
  const canRestore = isDeleted && (isSuperAdmin || isHod);
  const canPermanentDelete = isSuperAdmin;

  return {
    canAdd,
    canView: !isDeleted || canViewDeleted,
    canViewDeleted,
    canEdit,
    canReplace,
    canSoftDelete,
    canRestore,
    canPermanentDelete,
    isLockedByClosedCase: isStaff && isClosed,
    editMinutesLeft,
    deleteMinutesLeft
  };
}
