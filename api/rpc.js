// api/_lib/errors.ts
var CODE_TO_STATUS = {
  unauthenticated: 401,
  "permission-denied": 403,
  "invalid-argument": 400,
  "not-found": 404,
  "already-exists": 409,
  "failed-precondition": 412,
  "resource-exhausted": 429,
  "method-not-allowed": 405,
  internal: 500
};
var RpcError = class extends Error {
  code;
  status;
  details;
  constructor(code, message, status, details) {
    super(message);
    this.name = "RpcError";
    this.code = code;
    this.status = status ?? CODE_TO_STATUS[code] ?? 500;
    this.details = details;
  }
};
function normalizeError(err) {
  if (err instanceof RpcError) {
    return {
      status: err.status,
      code: err.code,
      message: err.message,
      ...err.details !== void 0 ? { details: err.details } : {}
    };
  }
  const maybe = err;
  if (maybe?.code === "auth/email-already-exists") {
    return { status: 409, code: "already-exists", message: "An account with this email already exists." };
  }
  if (maybe?.code === "auth/user-not-found") {
    return { status: 404, code: "not-found", message: "User account not found." };
  }
  return {
    status: 500,
    code: "internal",
    message: maybe?.message || "Unexpected server error."
  };
}

// api/_lib/logger.ts
import crypto from "node:crypto";
var REDACTED_KEYS = /* @__PURE__ */ new Set([
  "password",
  "temporaryPassword",
  "privateKey",
  "private_key",
  "authorization",
  "token",
  "secret",
  "uploadUrl",
  "viewUrl",
  "aadhaar",
  "aadhaarLast4",
  "abha",
  "fileBase64",
  "thumbBase64",
  // PHI fields (strict scrubbing)
  "patientName",
  "motherName",
  "fatherName",
  "name",
  "mobile",
  "phone",
  "email",
  "address",
  "diagnosis",
  "provisionalDiagnosis",
  "chiefComplaint",
  "complaints",
  "hpi",
  "notes",
  "hivStatus",
  "psychiatricNotes",
  "textResult",
  "findings"
]);
function scrubPhiString(input) {
  let out = input.replace(/https?:\/\/[^\s"']*[?&]X-Amz-Signature=[^\s"']*/gi, "[REDACTED_PRESIGNED_URL]").replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]").replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, "[REDACTED_ID12]").replace(/\b(?:\+91[\s-]?)?[6-9]\d{9}\b/g, "[REDACTED_MOBILE]");
  if (out.length > 300) out = `${out.slice(0, 300)}...[truncated]`;
  return out;
}
function redactPhi(value, depth = 0) {
  if (depth > 4 || value === null || value === void 0) return value;
  if (typeof value === "string") return scrubPhiString(value);
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redactPhi(v, depth + 1));
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = REDACTED_KEYS.has(k) ? "[REDACTED]" : redactPhi(v, depth + 1);
    }
    return out;
  }
  return value;
}
function generateRequestId() {
  return `req_${crypto.randomBytes(8).toString("hex")}`;
}
function createRequestLogger(requestId) {
  const emit = (level, event, meta) => {
    const line = JSON.stringify({
      ts: (/* @__PURE__ */ new Date()).toISOString(),
      level,
      requestId,
      event,
      ...meta ? redactPhi(meta) : {}
    });
    if (level === "error") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.info(line);
  };
  return {
    requestId,
    info: (event, meta) => emit("info", event, meta),
    warn: (event, meta) => emit("warn", event, meta),
    error: (event, meta) => emit("error", event, meta)
  };
}

// api/_lib/firebaseAdmin.ts
import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue, Timestamp } from "firebase-admin/firestore";
function getServiceAccountFromEnv() {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (typeof parsed.private_key === "string") {
        parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
      }
      return parsed;
    } catch {
      throw new RpcError(
        "failed-precondition",
        "FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON in Environment Variables.",
        500
      );
    }
  }
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();
  if (projectId && clientEmail && privateKey) {
    return { projectId, clientEmail, privateKey };
  }
  throw new RpcError(
    "failed-precondition",
    "Server is missing Firebase Admin credentials (FIREBASE_SERVICE_ACCOUNT_JSON or FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY).",
    500
  );
}
function ensureAdmin() {
  if (getApps().length === 0) {
    if (process.env.FIRESTORE_EMULATOR_HOST && process.env.FIREBASE_AUTH_EMULATOR_HOST) {
      initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID || "demo-index-hms" });
    } else {
      initializeApp({ credential: cert(getServiceAccountFromEnv()) });
    }
  }
  return {
    adminAuth: getAuth(),
    adminDb: getFirestore()
  };
}
function getDeployEnv() {
  const raw = String(process.env.INDEX_ENV || process.env.VERCEL_ENV || process.env.NODE_ENV || "dev").toLowerCase();
  if (raw === "production" || raw === "prod") return "prod";
  if (raw === "preview" || raw === "staging") return "staging";
  return "dev";
}
function getIstDateParts(date = /* @__PURE__ */ new Date()) {
  const istOffsetMs = 330 * 60 * 1e3;
  const ist = new Date(date.getTime() + istOffsetMs);
  const year = ist.getUTCFullYear();
  const month = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const day = String(ist.getUTCDate()).padStart(2, "0");
  const hourNum = ist.getUTCHours();
  const minsNum = ist.getUTCMinutes();
  return {
    dateKey: `${year}${month}${day}`,
    yyMM: `${String(year).slice(-2)}${month}`,
    isoDate: `${year}-${month}-${day}`,
    hourStr: `${String(hourNum).padStart(2, "0")}:00`,
    hourNum,
    hhmm: `${String(hourNum).padStart(2, "0")}:${String(minsNum).padStart(2, "0")}`
  };
}
function toUtcRangeFromIstDates(fromDateStr, toDateStr) {
  const istOffsetMs = 330 * 60 * 1e3;
  const fromUtc = (/* @__PURE__ */ new Date(`${fromDateStr}T00:00:00.000Z`)).getTime() - istOffsetMs;
  const toUtc = (/* @__PURE__ */ new Date(`${toDateStr}T23:59:59.999Z`)).getTime() - istOffsetMs;
  return {
    fromIso: new Date(fromUtc).toISOString(),
    toIso: new Date(toUtc).toISOString()
  };
}

// api/_lib/permissions.ts
var VALID_ROLES = ["superAdmin", "hod", "consultant", "pg", "staff"];
var VALID_SHIFTS = ["Morning", "Evening", "Night", "All", "Admin"];
var DEPARTMENT_TYPES = ["clinical", "diagnostic", "support", "business", "admin"];
var HOSPITAL_MODULES = [
  "er",
  "opd",
  "ipd",
  "adt",
  "lab",
  "radiology",
  "pharmacy",
  "bloodbank",
  "ot",
  "frontoffice",
  "billing",
  "tpa",
  "accounts",
  "crm",
  "marketing",
  "hr",
  "stores",
  "inventory",
  "biomed",
  "maint",
  "housekeeping",
  "security",
  "laundry",
  "transport",
  "mrd",
  "quality",
  "compliance",
  "it",
  "exec",
  "notifications",
  "reports",
  "alerts",
  "audit"
];
var PERMISSION_CATALOGUE = [
  // Patients & Encounters
  "patient.chart.view",
  "patient.register",
  "patient.edit",
  "patient.merge",
  "patient.delete",
  "encounter.create",
  "encounter.close",
  "encounter.reopen",
  // Clinical Documentation
  "vitals.record",
  "medications.record",
  "notes.add",
  "triage.update",
  "status.update",
  "orders.create",
  "orders.update",
  // Emergency
  "er.view",
  "er.handover",
  "er.alerts.manage",
  // OPD / IPD / Beds (ADT)
  "opd.view",
  "opd.consult",
  "ipd.view",
  "beds.view",
  "beds.assign",
  "beds.transfer",
  "beds.release",
  "beds.manage",
  // Diagnostics
  "lab.order",
  "lab.result.enter",
  "lab.result.verify",
  "radiology.order",
  "radiology.report.verify",
  // Pharmacy & Blood Bank
  "pharmacy.view",
  "pharmacy.dispense",
  "bloodbank.issue",
  // Attachments
  "attachments.view",
  "attachments.upload",
  "attachments.edit",
  "attachments.delete",
  "attachments.restore",
  "attachments.purge",
  // Business: Front Office, Billing, TPA, Accounts, CRM, Marketing
  "frontoffice.view",
  "frontoffice.manage",
  "frontoffice.pass",
  "billing.view",
  "billing.create",
  "billing.discount",
  "billing.refund",
  "billing.close",
  "tpa.view",
  "tpa.manage",
  "accounts.view",
  "accounts.manage",
  "accounts.export",
  "crm.view",
  "crm.manage",
  "marketing.view",
  "marketing.manage",
  // HR, Stores & Inventory
  "hr.view",
  "hr.manage",
  "stores.view",
  "stores.manage",
  "stores.po",
  // Facility & Support
  "biomed.view",
  "biomed.manage",
  "maint.view",
  "maint.manage",
  "housekeeping.view",
  "housekeeping.manage",
  "security.view",
  "security.manage",
  "laundry.view",
  "laundry.manage",
  "transport.view",
  "transport.manage",
  // MRD, Quality, Compliance
  "mrd.view",
  "mrd.merge",
  "mrd.manage",
  "quality.view",
  "quality.manage",
  "compliance.view",
  "compliance.manage",
  // IT, Admin, Executive & Notifications
  "it.view",
  "it.manage",
  "exec.view",
  "notifications.send",
  "reports.view",
  "reports.export",
  "audit.view",
  "audit.export",
  "users.view",
  "users.create",
  "users.manage",
  "departments.view",
  "departments.manage"
];
var ALL_PERMISSIONS = [...PERMISSION_CATALOGUE];
var ROLE_CREATION_MATRIX = {
  superAdmin: ["superAdmin", "hod", "consultant", "pg", "staff"],
  hod: ["consultant", "pg", "staff"],
  consultant: ["pg", "staff"],
  pg: [],
  staff: []
};
var DESIGNATION_PERMISSION_TEMPLATES = {
  "Super Admin": ALL_PERMISSIONS,
  HOD: [
    "patient.chart.view",
    "patient.register",
    "patient.edit",
    "patient.merge",
    "patient.delete",
    "encounter.create",
    "encounter.close",
    "encounter.reopen",
    "vitals.record",
    "medications.record",
    "notes.add",
    "triage.update",
    "status.update",
    "orders.create",
    "orders.update",
    "er.view",
    "er.handover",
    "er.alerts.manage",
    "opd.view",
    "opd.consult",
    "ipd.view",
    "beds.view",
    "beds.assign",
    "beds.transfer",
    "beds.release",
    "beds.manage",
    "lab.order",
    "lab.result.verify",
    "radiology.order",
    "radiology.report.verify",
    "attachments.view",
    "attachments.upload",
    "attachments.edit",
    "attachments.delete",
    "attachments.restore",
    "mrd.view",
    "mrd.merge",
    "reports.view",
    "reports.export",
    "audit.view",
    "audit.export",
    "users.view",
    "users.create",
    "users.manage",
    "departments.view"
  ],
  Consultant: [
    "patient.chart.view",
    "patient.register",
    "patient.edit",
    "encounter.create",
    "encounter.close",
    "vitals.record",
    "medications.record",
    "notes.add",
    "triage.update",
    "status.update",
    "orders.create",
    "orders.update",
    "er.view",
    "er.handover",
    "opd.view",
    "opd.consult",
    "ipd.view",
    "beds.view",
    "beds.assign",
    "beds.transfer",
    "beds.release",
    "lab.order",
    "radiology.order",
    "attachments.view",
    "attachments.upload",
    "attachments.edit",
    "attachments.delete",
    "reports.view",
    "users.view",
    "users.create"
  ],
  PG: [
    "patient.chart.view",
    "patient.register",
    "encounter.create",
    "encounter.close",
    "vitals.record",
    "medications.record",
    "notes.add",
    "triage.update",
    "status.update",
    "orders.create",
    "orders.update",
    "er.view",
    "er.handover",
    "opd.view",
    "ipd.view",
    "beds.view",
    "beds.assign",
    "beds.transfer",
    "beds.release",
    "lab.order",
    "radiology.order",
    "attachments.view",
    "attachments.upload",
    "attachments.edit",
    "attachments.delete"
  ],
  Nurse: [
    "patient.chart.view",
    "vitals.record",
    "medications.record",
    "notes.add",
    "triage.update",
    "status.update",
    "er.view",
    "er.handover",
    "ipd.view",
    "beds.view",
    "beds.assign",
    "beds.release",
    "attachments.view",
    "attachments.upload"
  ],
  // Non-clinical Business, Admin & Facility templates — NEVER grant clinical note permissions
  Receptionist: [
    "frontoffice.view",
    "frontoffice.manage",
    "frontoffice.pass",
    "patient.register",
    "patient.edit",
    "encounter.create",
    "opd.view",
    "beds.view"
  ],
  "Billing Clerk": [
    "billing.view",
    "billing.create",
    "billing.close",
    "reports.view"
  ],
  "TPA Executive": [
    "tpa.view",
    "tpa.manage",
    "billing.view",
    "attachments.view",
    "attachments.upload",
    "reports.view"
  ],
  Accountant: [
    "accounts.view",
    "accounts.manage",
    "accounts.export",
    "billing.view",
    "billing.discount",
    "billing.refund",
    "reports.view",
    "reports.export"
  ],
  "CRM Executive": [
    "crm.view",
    "crm.manage",
    "notifications.send",
    "reports.view"
  ],
  "Marketing Executive": [
    "marketing.view",
    "marketing.manage",
    "crm.view",
    "reports.view"
  ],
  "HR Executive": [
    "hr.view",
    "hr.manage",
    "users.view",
    "departments.view",
    "attachments.view",
    "attachments.upload",
    "reports.view"
  ],
  "Store Keeper": [
    "stores.view",
    "stores.manage",
    "stores.po",
    "reports.view"
  ],
  "Biomedical Engineer": [
    "biomed.view",
    "biomed.manage",
    "maint.view",
    "reports.view"
  ],
  "Housekeeping Supervisor": [
    "housekeeping.view",
    "housekeeping.manage",
    "beds.view"
  ],
  "Security Guard": [
    "security.view",
    "security.manage",
    "frontoffice.pass"
  ],
  "MRD Clerk": [
    "mrd.view",
    "mrd.manage",
    "mrd.merge",
    "patient.edit",
    "patient.merge",
    "attachments.view",
    "attachments.upload",
    "reports.view",
    "audit.view"
  ],
  "MRD Officer": [
    "mrd.view",
    "mrd.manage",
    "mrd.merge",
    "patient.edit",
    "patient.merge",
    "attachments.view",
    "attachments.upload",
    "reports.view",
    "audit.view"
  ],
  "Quality Officer": [
    "quality.view",
    "quality.manage",
    "compliance.view",
    "compliance.manage",
    "reports.view",
    "audit.view"
  ],
  "IT Support": [
    "it.view",
    "it.manage",
    "users.view",
    "departments.view",
    "audit.view",
    "notifications.send"
  ],
  MD: [
    "exec.view",
    "reports.view",
    "reports.export",
    "audit.view",
    "audit.export",
    "billing.view",
    "tpa.view",
    "accounts.view",
    "hr.view",
    "marketing.view",
    "quality.view",
    "compliance.view",
    "departments.view",
    "beds.view",
    "notifications.send"
  ],
  Pharmacist: ["pharmacy.view", "pharmacy.dispense", "medications.record"],
  "Lab Technician": [
    "patient.chart.view",
    "lab.order",
    "lab.result.enter",
    "orders.update",
    "attachments.view",
    "attachments.upload"
  ],
  "Radiology Technician": [
    "patient.chart.view",
    "radiology.order",
    "orders.update",
    "attachments.view",
    "attachments.upload"
  ]
};
function defaultPermissionsForRole(role, designation) {
  if (role === "superAdmin") return [...ALL_PERMISSIONS];
  if (designation && DESIGNATION_PERMISSION_TEMPLATES[designation]) {
    return [...DESIGNATION_PERMISSION_TEMPLATES[designation]];
  }
  if (role === "hod") return [...DESIGNATION_PERMISSION_TEMPLATES.HOD];
  if (role === "consultant") return [...DESIGNATION_PERMISSION_TEMPLATES.Consultant];
  if (role === "pg") return [...DESIGNATION_PERMISSION_TEMPLATES.PG];
  return [...DESIGNATION_PERMISSION_TEMPLATES.Nurse];
}
function canCreateInChain(actorRole, actorDeptId, targetRole, targetDeptId) {
  const allowedTargets = ROLE_CREATION_MATRIX[actorRole] || [];
  if (!allowedTargets.includes(targetRole)) return false;
  if (actorRole === "superAdmin") return true;
  if (targetRole === "superAdmin") return false;
  return Boolean(actorDeptId && targetDeptId && actorDeptId === targetDeptId);
}
function sanitizePermissions(input) {
  if (!Array.isArray(input)) return [];
  const validSet = new Set(PERMISSION_CATALOGUE);
  return Array.from(new Set(input.map((p) => String(p).trim()).filter((p) => validSet.has(p))));
}
function callerHasPermission(caller, perm) {
  if (caller.role === "superAdmin") return true;
  return caller.permissions.includes(perm);
}

// api/_lib/auth.ts
async function requireActiveUser(ctx, opts) {
  const { adminAuth, adminDb } = ensureAdmin();
  const match = String(ctx.authHeader || "").match(/^Bearer\s+(.+)$/i);
  if (!match) {
    throw new RpcError("unauthenticated", "Authentication token required.", 401);
  }
  let decoded;
  try {
    decoded = await adminAuth.verifyIdToken(match[1], true);
  } catch {
    throw new RpcError("unauthenticated", "Invalid, expired, or revoked session. Please sign in again.", 401);
  }
  const uid = decoded.uid;
  const userSnap = await adminDb.collection("users").doc(uid).get();
  if (!userSnap.exists) {
    throw new RpcError("permission-denied", "User profile not found in system.", 403);
  }
  const userData = userSnap.data();
  if (userData.active !== true) {
    throw new RpcError("permission-denied", "User account is disabled. Contact your HOD or Super Admin.", 403);
  }
  const claimRole = decoded.role || userData.role;
  if (!VALID_ROLES.includes(claimRole)) {
    throw new RpcError("permission-denied", "Invalid or missing role claim.", 403);
  }
  const claimDeptId = String(decoded.departmentId || userData.departmentId || "");
  const claimPerms = Array.isArray(decoded.permissions) ? decoded.permissions : Array.isArray(userData.permissions) ? userData.permissions : defaultPermissionsForRole(claimRole, userData.designation);
  const caller = {
    uid,
    email: userData.email || decoded.email || "",
    name: userData.name || "Hospital Staff",
    role: claimRole,
    departmentId: claimDeptId,
    permissions: claimPerms,
    designation: userData.designation,
    employeeId: userData.employeeId
  };
  if (opts?.allowedRoles && !opts.allowedRoles.includes(caller.role)) {
    throw new RpcError(
      "permission-denied",
      `Role "${caller.role}" is not authorized for this action.`,
      403
    );
  }
  if (opts?.requiredPermission && !callerHasPermission(caller, opts.requiredPermission)) {
    throw new RpcError(
      "permission-denied",
      `Missing permission "${opts.requiredPermission}".`,
      403
    );
  }
  return caller;
}

// api/_lib/audit.ts
import crypto2 from "node:crypto";
function computeAuditHash(prevHash, payload) {
  const canonical = JSON.stringify({
    prevHash,
    action: payload.action,
    actorUid: payload.actorUid,
    entity: payload.entity,
    entityId: payload.entityId,
    departmentId: payload.departmentId,
    details: payload.details
  });
  return crypto2.createHash("sha256").update(canonical).digest("hex");
}
async function writeAuditLog(adminDb, entry) {
  const headRef = adminDb.collection("systemConfig").doc("auditHead");
  const logRef = adminDb.collection("auditLogs").doc();
  await adminDb.runTransaction(async (tx) => {
    const headSnap = await tx.get(headRef);
    const prevHash = headSnap.exists ? String(headSnap.data()?.lastHash || "GENESIS") : "GENESIS";
    const core = {
      action: entry.action,
      actorUid: entry.actorUid,
      entity: entry.entity,
      entityId: entry.entityId,
      departmentId: entry.departmentId || "ALL",
      details: entry.details || ""
    };
    const entryHash = computeAuditHash(prevHash, core);
    tx.set(logRef, {
      ...core,
      prevHash,
      entryHash,
      actorName: entry.actorName,
      actorRole: entry.actorRole,
      requestId: entry.requestId || null,
      uhid: entry.uhid || null,
      encounterId: entry.encounterId || null,
      patientId: entry.patientId || null,
      patientName: entry.patientName || null,
      patientER: entry.patientER || null,
      before: entry.before ?? null,
      after: entry.after ?? null,
      createdAt: FieldValue.serverTimestamp()
    });
    tx.set(headRef, { lastHash: entryHash, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  });
}

// api/_lib/rateLimit.ts
var memoryBuckets = /* @__PURE__ */ new Map();
async function enforceRateLimit(subjectKey, action, maxRequests = 60, windowSeconds = 60) {
  const now = Date.now();
  const windowMs = windowSeconds * 1e3;
  const key = `${subjectKey}:${action}`.replace(/[^a-zA-Z0-9_:.-]/g, "_").slice(0, 120);
  const local = memoryBuckets.get(key);
  if (!local || local.resetAt <= now) {
    memoryBuckets.set(key, { count: 1, resetAt: now + windowMs });
  } else {
    local.count += 1;
    if (local.count > maxRequests) {
      throw new RpcError(
        "resource-exhausted",
        `Rate limit exceeded for "${action}". Try again in a moment.`,
        429
      );
    }
  }
  const sensitive = /* @__PURE__ */ new Set([
    "bootstrapFirstAdmin",
    "createUser",
    "bulkImportUsers",
    "resetUserPassword",
    "mergePatients",
    "permanentlyDelete",
    "initMultipartUpload"
  ]);
  if (!sensitive.has(action)) return;
  try {
    const { adminDb } = ensureAdmin();
    const bucketId = `${key}_${Math.floor(now / windowMs)}`;
    const ref = adminDb.collection("rateLimits").doc(bucketId);
    const allowed = await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists ? Number(snap.data()?.count || 0) : 0;
      if (current >= maxRequests) return false;
      tx.set(
        ref,
        {
          subjectKey,
          action,
          count: current + 1,
          expiresAt: new Date(now + windowMs * 2),
          updatedAt: FieldValue.serverTimestamp()
        },
        { merge: true }
      );
      return true;
    });
    if (!allowed) {
      throw new RpcError(
        "resource-exhausted",
        `Rate limit exceeded for "${action}". Try again shortly.`,
        429
      );
    }
  } catch (err) {
    if (err instanceof RpcError) throw err;
  }
}

// api/_lib/schemas.ts
import { z } from "zod";
var ALLOWED_ATTACHMENT_CATEGORIES = [
  "Lab Report",
  "X-Ray",
  "CT/MRI",
  "USG",
  "ECG",
  "DICOM Export",
  "Prescription",
  "Medication Chart",
  "Diagnosis/Clinical Photo",
  "Referral Letter",
  "Consent Form",
  "MLC/Police Document",
  "Discharge Summary",
  "ID/Insurance",
  "Other"
];
var BED_STATUSES = ["available", "occupied", "cleaning", "maintenance", "reserved", "blocked"];
var ENCOUNTER_TYPES = ["ER", "OPD", "IPD", "DAYCARE"];
var ENCOUNTER_STATUSES = [
  "Active",
  "Stable",
  "Under Observation",
  "Improving",
  "Deteriorating",
  "Critical",
  "Shifted to OT",
  "Awaiting Bed",
  "Discharged",
  "Admitted",
  "Referred",
  "LAMA / DAMA",
  "Absconded",
  "Deceased",
  "Completed",
  "Cancelled"
];
var roleEnum = z.enum(VALID_ROLES);
var shiftEnum = z.enum(VALID_SHIFTS);
var nonEmpty = z.string().trim().min(1);
var aadhaarLast4Schema = z.string().trim().optional().nullable().transform((v) => v ? v.replace(/\s+/g, "") : null).refine((v) => !v || /^\d{4}$/.test(v), {
  message: "Security policy: Store ONLY the last 4 digits of Aadhaar (never the full 12-digit number)."
});
var bootstrapFirstAdminSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().transform((s) => s.toLowerCase()),
  password: z.string().min(6).max(128),
  mobile: z.string().trim().max(25).optional().default("")
});
var createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().transform((s) => s.toLowerCase()),
  password: z.string().min(6).max(128),
  mobile: z.string().trim().max(25).optional().default(""),
  role: roleEnum.default("staff"),
  designation: z.string().trim().max(80).optional(),
  qualification: z.string().trim().max(120).optional().default(""),
  nmcRegNo: z.string().trim().max(60).optional().default(""),
  employeeId: z.string().trim().max(40).optional().default(""),
  reportingTo: z.string().trim().max(128).optional().nullable(),
  departmentId: z.string().trim().max(80).optional().default(""),
  shift: shiftEnum.default("Morning"),
  permissions: z.array(z.string().trim()).optional(),
  mustChangePassword: z.boolean().optional().default(true)
});
var bulkImportUsersSchema = z.object({
  rows: z.array(
    z.object({
      name: z.string().trim().min(2),
      email: z.string().trim().email(),
      password: z.string().min(6),
      mobile: z.string().trim().optional().default(""),
      role: roleEnum.default("staff"),
      designation: z.string().trim().optional(),
      qualification: z.string().trim().optional().default(""),
      nmcRegNo: z.string().trim().optional().default(""),
      employeeId: z.string().trim().optional().default(""),
      departmentId: z.string().trim().min(1),
      shift: shiftEnum.default("Morning")
    })
  ).min(1).max(50)
});
var setUserActiveSchema = z.object({
  uid: nonEmpty,
  active: z.boolean()
});
var resetUserPasswordSchema = z.object({
  uid: nonEmpty,
  temporaryPassword: z.string().min(6).max(128).optional(),
  forceChangeOnLogin: z.boolean().optional().default(true)
});
var updateUserRoleSchema = z.object({
  uid: nonEmpty,
  role: roleEnum,
  departmentId: z.string().trim().min(1),
  designation: z.string().trim().max(80).optional(),
  permissions: z.array(z.string().trim()).optional()
});
var updateUserPermissionsSchema = z.object({
  uid: nonEmpty,
  permissions: z.array(z.string().trim()).max(100),
  designation: z.string().trim().max(80).optional()
});
var changeDepartmentSchema = z.object({
  uid: nonEmpty,
  departmentId: nonEmpty
});
var updateUserProfileSchema = z.object({
  uid: nonEmpty,
  designation: z.string().trim().max(80).optional(),
  qualification: z.string().trim().max(120).optional(),
  nmcRegNo: z.string().trim().max(60).optional(),
  employeeId: z.string().trim().max(40).optional(),
  reportingTo: z.string().trim().max(128).optional().nullable(),
  mobile: z.string().trim().max(25).optional(),
  shift: shiftEnum.optional()
});
var recordSessionSchema = z.object({
  sessionId: z.string().trim().min(6).max(80),
  deviceLabel: z.string().trim().max(160).optional().default("Web Browser")
});
var revokeSessionSchema = z.object({
  uid: nonEmpty,
  sessionId: z.string().trim().optional(),
  revokeAll: z.boolean().optional().default(false)
});
var createDepartmentSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(12),
  type: z.enum(DEPARTMENT_TYPES).default("clinical"),
  building: z.string().trim().max(80).optional().default("Main Block"),
  floor: z.string().trim().max(80).optional().default("Ground Floor"),
  hodUid: z.string().trim().optional().nullable(),
  hodName: z.string().trim().max(120).optional().default(""),
  hodEmail: z.string().trim().max(120).optional().default(""),
  hodMobile: z.string().trim().max(25).optional().default(""),
  enabledModules: z.array(z.enum(HOSPITAL_MODULES)).optional(),
  costCentre: z.string().trim().max(40).optional().default(""),
  bedCount: z.number().int().min(0).max(1500).optional(),
  totalBeds: z.number().int().min(0).max(1500).optional()
});
var updateDepartmentSchema = z.object({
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
var assignHodSchema = z.object({
  departmentId: nonEmpty,
  hodUid: nonEmpty
});
var registerPatientSchema = z.object({
  name: z.string().trim().min(2).max(120),
  age: z.number().min(0).max(130).optional(),
  dob: z.string().trim().max(20).optional().nullable(),
  gender: z.enum(["Male", "Female", "Other"]).default("Male"),
  mobile: z.string().trim().max(25).optional().default(""),
  photoUrl: z.string().trim().max(500).optional().nullable(),
  abhaId: z.string().trim().max(30).optional().nullable(),
  aadhaarLast4: aadhaarLast4Schema,
  guardian: z.object({
    name: z.string().trim().max(120).optional().default(""),
    relation: z.string().trim().max(40).optional().default("Relative"),
    mobile: z.string().trim().max(25).optional().default("")
  }).optional(),
  address: z.string().trim().max(300).optional().default(""),
  payerType: z.enum(["Self", "Ayushman/PMJAY", "CGHS/ECHS", "TPA/Insurance", "Corporate", "Scheme"]).default("Self"),
  allergies: z.array(z.string().trim().max(80)).max(30).optional().default([]),
  bloodGroup: z.string().trim().max(10).optional().default("Unknown"),
  preferredLanguage: z.enum(["en", "hi"]).optional().default("en"),
  departmentId: z.string().trim().optional().default("dept-er"),
  consentGiven: z.boolean().default(true),
  consentBy: z.string().trim().max(120).optional().default("")
});
var updatePatientMasterSchema = z.object({
  uhid: nonEmpty,
  name: z.string().trim().min(2).max(120).optional(),
  dob: z.string().trim().max(20).optional().nullable(),
  age: z.number().min(0).max(130).optional(),
  gender: z.enum(["Male", "Female", "Other"]).optional(),
  mobile: z.string().trim().max(25).optional(),
  photoUrl: z.string().trim().max(500).optional().nullable(),
  abhaId: z.string().trim().max(30).optional().nullable(),
  aadhaarLast4: aadhaarLast4Schema,
  address: z.string().trim().max(300).optional(),
  payerType: z.enum(["Self", "Ayushman/PMJAY", "CGHS/ECHS", "TPA/Insurance", "Corporate", "Scheme"]).optional(),
  bloodGroup: z.string().trim().max(10).optional(),
  preferredLanguage: z.enum(["en", "hi"]).optional(),
  allergies: z.array(z.string().trim().max(80)).max(30).optional(),
  guardian: z.object({
    name: z.string().trim().max(120),
    relation: z.string().trim().max(40),
    mobile: z.string().trim().max(25)
  }).optional()
});
var detectDuplicatesSchema = z.object({
  mobile: z.string().trim().optional().default(""),
  name: z.string().trim().optional().default(""),
  dob: z.string().trim().optional().default(""),
  gender: z.string().trim().optional().default(""),
  abhaId: z.string().trim().optional().default("")
});
var mergePatientsSchema = z.object({
  primaryUhid: nonEmpty,
  duplicateUhid: nonEmpty,
  reason: z.string().trim().min(5).max(300)
});
var createEncounterSchema = z.object({
  uhid: nonEmpty,
  type: z.enum(ENCOUNTER_TYPES),
  departmentId: nonEmpty,
  doctorUid: z.string().trim().optional().nullable(),
  doctorName: z.string().trim().max(120).optional().default(""),
  chiefComplaint: z.string().trim().max(300).optional().default(""),
  triage: z.enum(["Red", "Orange", "Yellow", "Green", "Black"]).optional(),
  status: z.enum(ENCOUNTER_STATUSES).optional().default("Active"),
  legacyPatientId: z.string().trim().optional().nullable(),
  erNumber: z.string().trim().optional().nullable()
});
var updateEncounterSchema = z.object({
  encounterId: nonEmpty,
  status: z.enum(ENCOUNTER_STATUSES).optional(),
  doctorUid: z.string().trim().optional(),
  departmentId: z.string().trim().optional(),
  endAt: z.string().trim().optional().nullable(),
  reason: z.string().trim().max(300).optional()
});
var searchPatientsSchema = z.object({
  query: z.string().trim().min(2).max(80),
  limit: z.number().int().min(1).max(30).optional().default(12)
});
var assignBedSchema = z.object({
  bedId: nonEmpty,
  encounterId: nonEmpty.optional(),
  patientId: nonEmpty.optional(),
  uhid: z.string().trim().optional(),
  patientName: z.string().trim().min(1).max(120),
  triage: z.enum(["Red", "Orange", "Yellow", "Green", "Black"]).optional().nullable(),
  departmentId: z.string().trim().optional()
});
var transferBedSchema = z.object({
  fromBedId: nonEmpty,
  toBedId: nonEmpty,
  encounterId: nonEmpty.optional(),
  patientId: nonEmpty.optional(),
  uhid: z.string().trim().optional(),
  patientName: z.string().trim().min(1).max(120),
  triage: z.enum(["Red", "Orange", "Yellow", "Green", "Black"]).optional().nullable(),
  reason: z.string().trim().max(250).optional().default("Clinical transfer")
});
var releaseBedSchema = z.object({
  bedId: nonEmpty,
  nextStatus: z.enum(["available", "cleaning", "maintenance"]).optional().default("cleaning"),
  reason: z.string().trim().max(250).optional().default("Discharged / Vacated")
});
var setBedStatusSchema = z.object({
  bedId: nonEmpty,
  status: z.enum(BED_STATUSES),
  isolationFlag: z.boolean().optional(),
  reason: z.string().trim().max(250).optional().default("")
});
var updateOrderStatusSchema = z.object({
  patientId: nonEmpty,
  orderId: nonEmpty,
  status: z.enum(["Ordered", "Sample sent", "Reported"]),
  result: z.string().max(2e3).optional()
});
var logPatientViewSchema = z.object({
  patientId: nonEmpty,
  encounterId: z.string().trim().optional(),
  uhid: z.string().trim().optional()
});
var getReportSchema = z.object({
  type: z.enum(["census", "mortality", "mlc", "hourly"]).default("census"),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  departmentId: z.string().trim().optional()
});
var exportAuditLogsSchema = z.object({
  departmentId: z.string().trim().optional(),
  actionPrefix: z.string().trim().optional(),
  fromDate: z.string().trim().optional(),
  toDate: z.string().trim().optional(),
  limit: z.number().int().min(1).max(1e3).optional().default(500)
});
var getUploadUrlSchema = z.object({
  patientId: nonEmpty,
  encounterId: z.string().trim().optional(),
  uhid: z.string().trim().optional(),
  fileName: z.string().trim().min(1).max(180),
  mimeType: z.string().trim().max(120).optional().default(""),
  sizeBytes: z.number().int().positive().max(200 * 1024 * 1024),
  category: z.enum(ALLOWED_ATTACHMENT_CATEGORIES).default("Other"),
  hasThumb: z.boolean().optional().default(false),
  thumbSizeBytes: z.number().int().min(0).max(2 * 1024 * 1024).optional().default(0)
});
var relayUploadSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty,
  fileBase64: z.string().min(1),
  thumbBase64: z.string().optional().nullable(),
  isReplace: z.boolean().optional().default(false)
});
var initMultipartUploadSchema = z.object({
  patientId: nonEmpty,
  encounterId: z.string().trim().optional(),
  uhid: z.string().trim().optional(),
  fileName: z.string().trim().min(1).max(180),
  mimeType: z.string().trim().max(120).optional().default(""),
  sizeBytes: z.number().int().positive().max(200 * 1024 * 1024),
  category: z.enum(ALLOWED_ATTACHMENT_CATEGORIES).default("Other"),
  partCount: z.number().int().min(1).max(100)
});
var completeMultipartUploadSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty,
  uploadId: nonEmpty,
  parts: z.array(
    z.object({
      partNumber: z.number().int().min(1).max(1e4),
      etag: z.string().trim().min(1)
    })
  ).min(1),
  title: z.string().trim().max(200).optional().default(""),
  note: z.string().trim().max(1e3).optional().default(""),
  reportDate: z.string().trim().max(20).optional(),
  tags: z.array(z.string().trim().max(40)).max(10).optional().default([])
});
var abortMultipartUploadSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty,
  uploadId: nonEmpty
});
var confirmUploadSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty,
  title: z.string().trim().max(200).optional().default(""),
  note: z.string().trim().max(1e3).optional().default(""),
  reportDate: z.string().trim().max(20).optional(),
  tags: z.array(z.string().trim().max(40)).max(10).optional().default([])
});
var getViewUrlSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty,
  version: z.number().int().positive().optional(),
  thumb: z.boolean().optional().default(false),
  download: z.boolean().optional().default(false)
});
var updateAttachmentMetaSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty,
  category: z.enum(ALLOWED_ATTACHMENT_CATEGORIES),
  title: z.string().trim().min(1).max(200),
  note: z.string().trim().max(1e3).optional().default(""),
  reportDate: z.string().trim().max(20).optional(),
  tags: z.array(z.string().trim().max(40)).max(10).optional().default([])
});
var getReplaceUrlSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty,
  fileName: z.string().trim().min(1).max(180),
  mimeType: z.string().trim().max(120).optional().default(""),
  sizeBytes: z.number().int().positive().max(200 * 1024 * 1024),
  hasThumb: z.boolean().optional().default(false),
  thumbSizeBytes: z.number().int().min(0).max(2 * 1024 * 1024).optional().default(0)
});
var confirmReplaceSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty
});
var deleteAttachmentSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty,
  reason: z.string().trim().min(3).max(400)
});
var restoreAttachmentSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty
});
var permanentlyDeleteSchema = z.object({
  patientId: nonEmpty,
  attachmentId: nonEmpty,
  confirmFileName: nonEmpty
});
function parseInput(schema, raw) {
  const result = schema.safeParse(raw ?? {});
  if (!result.success) {
    const first = result.error.issues[0];
    const path = first?.path?.join(".");
    const msg = first ? `${path ? `${path}: ` : ""}${first.message}` : "Invalid request payload.";
    throw new RpcError("invalid-argument", msg, 400, result.error.issues);
  }
  return result.data;
}

// api/_lib/users.ts
async function handleBootstrapFirstAdmin(raw, ctx) {
  await enforceRateLimit(ctx.clientIp || "anon", "bootstrapFirstAdmin", 10, 60);
  const data = parseInput(bootstrapFirstAdminSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();
  const existingAdmin = await adminDb.collection("users").where("role", "==", "superAdmin").limit(1).get();
  if (!existingAdmin.empty) {
    throw new RpcError("not-found", "Endpoint not found.", 404);
  }
  let userRecord;
  try {
    userRecord = await adminAuth.createUser({
      email: data.email,
      password: data.password,
      displayName: data.name,
      emailVerified: true,
      disabled: false
    });
  } catch (err) {
    if (err?.code === "auth/email-already-exists") {
      throw new RpcError("already-exists", "An account with this email already exists in Firebase Auth.");
    }
    throw new RpcError("internal", err?.message || "Failed to create Super Admin account.");
  }
  await adminAuth.setCustomUserClaims(userRecord.uid, {
    role: "superAdmin",
    departmentId: "ALL",
    permissions: ALL_PERMISSIONS
  });
  await adminDb.collection("users").doc(userRecord.uid).set({
    uid: userRecord.uid,
    name: data.name,
    email: data.email,
    mobile: data.mobile,
    role: "superAdmin",
    designation: "Super Admin",
    roleTitle: "Super Administrator",
    qualification: "",
    nmcRegNo: "",
    employeeId: "IDX-ADMIN-001",
    reportingTo: null,
    departmentId: "ALL",
    shift: "Admin",
    permissions: ALL_PERMISSIONS,
    active: true,
    mustChangePassword: false,
    fcmTokens: [],
    language: "en",
    theme: "dark",
    createdBy: userRecord.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });
  const erRef = adminDb.collection("departments").doc("dept-er");
  const erSnap = await erRef.get();
  if (!erSnap.exists) {
    await erRef.set({
      id: "dept-er",
      name: "Emergency & Trauma Medicine",
      code: "ER",
      type: "clinical",
      building: "Emergency & Trauma Block",
      floor: "Ground Floor",
      hodUid: null,
      hodName: "Dr. Deepak Sharma",
      enabledModules: ["er", "adt", "lab", "radiology", "pharmacy", "bloodbank", "reports", "alerts", "audit"],
      costCentre: "CC-ER-001",
      bedCount: 28,
      totalBeds: 28,
      active: true,
      settings: { longStayThresholdHours: 6, erPrefix: "ER" },
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
  }
  const existingBeds = await adminDb.collection("beds").where("departmentId", "==", "dept-er").limit(1).get();
  if (existingBeds.empty) {
    const batch = adminDb.batch();
    const areas = [
      { area: "Resus", bedClass: "ICU", count: 4 },
      { area: "Red Zone", bedClass: "HDU", count: 6 },
      { area: "Yellow Zone", bedClass: "semi-private", count: 10 },
      { area: "Observation", bedClass: "general", count: 8 }
    ];
    for (const group of areas) {
      for (let i = 1; i <= group.count; i++) {
        const bedId = `bed-er-${group.area.toLowerCase().replace(/\s+/g, "-")}-${i}`;
        batch.set(adminDb.collection("beds").doc(bedId), {
          id: bedId,
          departmentId: "dept-er",
          buildingId: "bldg-trauma",
          floorId: "flr-trauma-g",
          wardId: "ward-er-main",
          roomId: `room-er-${group.area.toLowerCase().replace(/\s+/g, "-")}`,
          area: group.area,
          label: `${group.area} ${i}`,
          bedClass: group.bedClass,
          tariffClass: group.bedClass === "ICU" ? "T-ICU" : group.bedClass === "HDU" ? "T-HDU" : "T-GEN",
          isolationFlag: false,
          status: "available",
          patientId: null,
          encounterId: null,
          uhid: null,
          patientName: null,
          triage: null,
          updatedAt: FieldValue.serverTimestamp()
        });
      }
    }
    await batch.commit();
  }
  await writeAuditLog(adminDb, {
    departmentId: "ALL",
    actorUid: userRecord.uid,
    actorName: data.name,
    actorRole: "superAdmin",
    action: "BOOTSTRAP_FIRST_ADMIN",
    entity: "users",
    entityId: userRecord.uid,
    requestId: ctx.requestId,
    details: `Created first Super Admin (${data.email}).`
  });
  return { uid: userRecord.uid, email: data.email, role: "superAdmin" };
}
async function handleCreateUser(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant"] });
  await enforceRateLimit(caller.uid, "createUser", 40, 60);
  const data = parseInput(createUserSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();
  const targetRole = data.role;
  const targetDeptId = targetRole === "superAdmin" ? "ALL" : caller.role === "superAdmin" ? data.departmentId : caller.departmentId;
  if (targetRole !== "superAdmin" && !targetDeptId) {
    throw new RpcError("invalid-argument", "departmentId is required for non-SuperAdmin accounts.");
  }
  if (!canCreateInChain(caller.role, caller.departmentId, targetRole, targetDeptId)) {
    throw new RpcError(
      "permission-denied",
      `Chain of control violation: "${caller.role}" (${caller.departmentId}) cannot create "${targetRole}" in "${targetDeptId}".`
    );
  }
  if (targetRole !== "superAdmin") {
    const deptSnap = await adminDb.collection("departments").doc(targetDeptId).get();
    if (!deptSnap.exists) {
      throw new RpcError("not-found", `Department "${targetDeptId}" does not exist.`);
    }
  }
  const designation = data.designation || (targetRole === "superAdmin" ? "Super Admin" : targetRole === "hod" ? "HOD" : targetRole === "consultant" ? "Consultant" : targetRole === "pg" ? "PG" : "Nurse");
  const permissions = data.permissions && data.permissions.length > 0 ? sanitizePermissions(data.permissions) : defaultPermissionsForRole(targetRole, designation);
  const userRecord = await adminAuth.createUser({
    email: data.email,
    password: data.password,
    displayName: data.name,
    disabled: false
  });
  await adminAuth.setCustomUserClaims(userRecord.uid, {
    role: targetRole,
    departmentId: targetDeptId,
    permissions
  });
  const userDoc = {
    uid: userRecord.uid,
    name: data.name,
    email: data.email,
    mobile: data.mobile,
    role: targetRole,
    designation,
    roleTitle: designation,
    qualification: data.qualification,
    nmcRegNo: data.nmcRegNo,
    employeeId: data.employeeId || `IDX-${targetDeptId.replace(/^dept-/, "").toUpperCase().slice(0, 4)}-${String(Date.now()).slice(-4)}`,
    reportingTo: data.reportingTo ?? caller.uid,
    departmentId: targetDeptId,
    shift: data.shift,
    permissions,
    active: true,
    mustChangePassword: data.mustChangePassword,
    fcmTokens: [],
    language: "en",
    theme: "dark",
    lastLoginAt: null,
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  };
  await adminDb.collection("users").doc(userRecord.uid).set(userDoc);
  if (targetRole === "hod" && targetDeptId !== "ALL") {
    await adminDb.collection("departments").doc(targetDeptId).set(
      {
        hodUid: userRecord.uid,
        hodName: data.name,
        hodEmail: data.email,
        hodMobile: data.mobile,
        updatedAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    );
  }
  await writeAuditLog(adminDb, {
    departmentId: targetDeptId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "USER_CREATED",
    entity: "users",
    entityId: userRecord.uid,
    requestId: ctx.requestId,
    after: {
      name: data.name,
      email: data.email,
      role: targetRole,
      departmentId: targetDeptId,
      designation,
      employeeId: userDoc.employeeId,
      shift: data.shift
    },
    details: `${caller.name} (${caller.role}) created ${targetRole} login for ${data.name} (${data.email})`
  });
  return {
    uid: userRecord.uid,
    email: data.email,
    role: targetRole,
    departmentId: targetDeptId,
    permissions,
    message: `User ${data.name} (${designation}) created successfully.`
  };
}
async function handleBulkImportUsers(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod"] });
  await enforceRateLimit(caller.uid, "bulkImportUsers", 10, 60);
  const data = parseInput(bulkImportUsersSchema, raw);
  const results = [];
  for (const row of data.rows) {
    try {
      const created = await handleCreateUser({ ...row, mustChangePassword: true }, ctx);
      results.push({ email: row.email, ok: true, uid: created.uid });
    } catch (err) {
      results.push({ email: row.email, ok: false, error: err?.message || "Failed" });
    }
  }
  const succeeded = results.filter((r) => r.ok).length;
  return { total: data.rows.length, succeeded, failed: data.rows.length - succeeded, results };
}
async function handleSetUserActive(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant"] });
  await enforceRateLimit(caller.uid, "setUserActive", 30, 60);
  const data = parseInput(setUserActiveSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();
  if (data.uid === caller.uid && !data.active) {
    throw new RpcError("failed-precondition", "You cannot deactivate your own account.");
  }
  const targetRef = adminDb.collection("users").doc(data.uid);
  const targetSnap = await targetRef.get();
  if (!targetSnap.exists) throw new RpcError("not-found", "Target user not found.");
  const target = targetSnap.data();
  if (!canCreateInChain(caller.role, caller.departmentId, target.role, target.departmentId)) {
    throw new RpcError("permission-denied", "You cannot modify this user under the hospital chain of control.");
  }
  await adminAuth.updateUser(data.uid, { disabled: !data.active });
  if (!data.active) {
    await adminAuth.revokeRefreshTokens(data.uid);
    const activeSessions = await targetRef.collection("sessions").where("active", "==", true).limit(20).get();
    if (!activeSessions.empty) {
      const batch = adminDb.batch();
      activeSessions.forEach((docSnap) => {
        batch.update(docSnap.ref, { active: false, revokedAt: FieldValue.serverTimestamp(), revokedBy: caller.uid });
      });
      await batch.commit();
    }
  }
  await targetRef.update({
    active: data.active,
    ...data.active ? {} : { disabledAt: FieldValue.serverTimestamp() },
    updatedAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: target.departmentId || caller.departmentId || "ALL",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: data.active ? "USER_ACTIVATED" : "USER_DEACTIVATED",
    entity: "users",
    entityId: data.uid,
    requestId: ctx.requestId,
    before: { active: target.active },
    after: { active: data.active },
    details: `${data.active ? "Activated" : "Deactivated & revoked tokens for"} ${target.name} (${target.email})`
  });
  return { uid: data.uid, active: data.active };
}
async function handleResetUserPassword(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant"] });
  await enforceRateLimit(caller.uid, "resetUserPassword", 20, 60);
  const data = parseInput(resetUserPasswordSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();
  const targetRef = adminDb.collection("users").doc(data.uid);
  const targetSnap = await targetRef.get();
  if (!targetSnap.exists) throw new RpcError("not-found", "Target user not found.");
  const target = targetSnap.data();
  if (caller.role !== "superAdmin") {
    if (!canCreateInChain(caller.role, caller.departmentId, target.role, target.departmentId)) {
      throw new RpcError("permission-denied", "Cannot reset password for users outside your chain of control.");
    }
  }
  let resetLink;
  let tempPasswordSet = false;
  if (data.temporaryPassword) {
    await adminAuth.updateUser(data.uid, { password: data.temporaryPassword });
    await adminAuth.revokeRefreshTokens(data.uid);
    tempPasswordSet = true;
  } else {
    resetLink = await adminAuth.generatePasswordResetLink(target.email);
  }
  await targetRef.update({
    mustChangePassword: data.forceChangeOnLogin,
    updatedAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: target.departmentId || "ALL",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "USER_PASSWORD_RESET",
    entity: "users",
    entityId: data.uid,
    requestId: ctx.requestId,
    details: tempPasswordSet ? `Set temporary password (mustChangePassword=${data.forceChangeOnLogin}) for ${target.name}.` : `Generated password reset link for ${target.email}.`
  });
  return {
    uid: data.uid,
    resetLink,
    tempPasswordSet,
    message: tempPasswordSet ? `Temporary password saved for ${target.name}.` : `Password reset link generated for ${target.email}.`
  };
}
async function handleUpdateUserRole(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin"] });
  const data = parseInput(updateUserRoleSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();
  const targetRef = adminDb.collection("users").doc(data.uid);
  const targetSnap = await targetRef.get();
  if (!targetSnap.exists) throw new RpcError("not-found", "User not found.");
  const before = targetSnap.data();
  const targetRole = data.role;
  const finalDept = targetRole === "superAdmin" ? "ALL" : data.departmentId;
  const designation = data.designation || before.designation || targetRole;
  const permissions = data.permissions && data.permissions.length > 0 ? sanitizePermissions(data.permissions) : defaultPermissionsForRole(targetRole, designation);
  await adminAuth.setCustomUserClaims(data.uid, { role: targetRole, departmentId: finalDept, permissions });
  await targetRef.update({
    role: targetRole,
    departmentId: finalDept,
    designation,
    roleTitle: designation,
    permissions,
    updatedAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: finalDept,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "USER_ROLE_UPDATED",
    entity: "users",
    entityId: data.uid,
    requestId: ctx.requestId,
    before: { role: before.role, departmentId: before.departmentId },
    after: { role: targetRole, departmentId: finalDept, designation },
    details: `Updated ${before.name} role to ${targetRole} (${finalDept}).`
  });
  return { uid: data.uid, role: targetRole, departmentId: finalDept, permissions };
}
async function handleUpdateUserPermissions(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod"] });
  const data = parseInput(updateUserPermissionsSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();
  const targetRef = adminDb.collection("users").doc(data.uid);
  const targetSnap = await targetRef.get();
  if (!targetSnap.exists) throw new RpcError("not-found", "User not found.");
  const target = targetSnap.data();
  if (caller.role !== "superAdmin") {
    if (!canCreateInChain(caller.role, caller.departmentId, target.role, target.departmentId)) {
      throw new RpcError("permission-denied", "Cannot edit permissions outside your department/chain.");
    }
  }
  const nextPerms = sanitizePermissions(data.permissions);
  const updates = {
    permissions: nextPerms,
    updatedAt: FieldValue.serverTimestamp()
  };
  if (data.designation) {
    updates.designation = data.designation;
    updates.roleTitle = data.designation;
  }
  await adminAuth.setCustomUserClaims(data.uid, {
    role: target.role,
    departmentId: target.departmentId,
    permissions: nextPerms
  });
  await targetRef.update(updates);
  await writeAuditLog(adminDb, {
    departmentId: target.departmentId || "ALL",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "USER_PERMISSIONS_UPDATED",
    entity: "users",
    entityId: data.uid,
    requestId: ctx.requestId,
    before: { permissionsCount: (target.permissions || []).length },
    after: { permissionsCount: nextPerms.length, designation: data.designation || target.designation },
    details: `Updated permissions (${nextPerms.length}) for ${target.name}.`
  });
  return { uid: data.uid, permissions: nextPerms };
}
async function handleChangeDepartment(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin"] });
  const data = parseInput(changeDepartmentSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();
  const deptSnap = await adminDb.collection("departments").doc(data.departmentId).get();
  if (!deptSnap.exists) throw new RpcError("not-found", `Department ${data.departmentId} does not exist.`);
  const targetRef = adminDb.collection("users").doc(data.uid);
  const targetSnap = await targetRef.get();
  if (!targetSnap.exists) throw new RpcError("not-found", "User not found.");
  const before = targetSnap.data();
  await adminAuth.setCustomUserClaims(data.uid, {
    role: before.role,
    departmentId: data.departmentId,
    permissions: before.permissions || defaultPermissionsForRole(before.role, before.designation)
  });
  await targetRef.update({ departmentId: data.departmentId, updatedAt: FieldValue.serverTimestamp() });
  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "USER_DEPARTMENT_CHANGED",
    entity: "users",
    entityId: data.uid,
    requestId: ctx.requestId,
    before: { departmentId: before.departmentId },
    after: { departmentId: data.departmentId },
    details: `Transferred ${before.name} to ${data.departmentId}.`
  });
  return { uid: data.uid, departmentId: data.departmentId };
}
async function handleUpdateUserProfile(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant"] });
  const data = parseInput(updateUserProfileSchema, raw);
  const { adminDb } = ensureAdmin();
  const targetRef = adminDb.collection("users").doc(data.uid);
  const targetSnap = await targetRef.get();
  if (!targetSnap.exists) throw new RpcError("not-found", "User not found.");
  const target = targetSnap.data();
  if (caller.role !== "superAdmin" && caller.departmentId !== target.departmentId) {
    throw new RpcError("permission-denied", "Cannot update users from another department.");
  }
  const updates = { updatedAt: FieldValue.serverTimestamp() };
  for (const k of ["designation", "qualification", "nmcRegNo", "employeeId", "reportingTo", "mobile", "shift"]) {
    if (data[k] !== void 0) updates[k] = data[k];
  }
  if (data.designation) updates.roleTitle = data.designation;
  await targetRef.update(updates);
  await writeAuditLog(adminDb, {
    departmentId: target.departmentId || "ALL",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "USER_PROFILE_UPDATED",
    entity: "users",
    entityId: data.uid,
    requestId: ctx.requestId,
    after: updates,
    details: `Updated HR/clinical profile for ${target.name}.`
  });
  return { uid: data.uid, updated: true };
}
async function handleClearMustChangePassword(_raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const { adminDb } = ensureAdmin();
  await adminDb.collection("users").doc(caller.uid).update({
    mustChangePassword: false,
    updatedAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: caller.departmentId || "ALL",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "FIRST_LOGIN_PASSWORD_CHANGED",
    entity: "users",
    entityId: caller.uid,
    requestId: ctx.requestId,
    details: `${caller.name} completed first-login password update.`
  });
  return { cleared: true };
}
async function handleRecordSession(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(recordSessionSchema, raw);
  const { adminDb } = ensureAdmin();
  const userRef = adminDb.collection("users").doc(caller.uid);
  const sessionRef = userRef.collection("sessions").doc(data.sessionId);
  await Promise.all([
    userRef.update({ lastLoginAt: FieldValue.serverTimestamp() }),
    sessionRef.set(
      {
        sessionId: data.sessionId,
        deviceLabel: data.deviceLabel,
        ip: ctx.clientIp || "unknown",
        userAgent: (ctx.userAgent || "").slice(0, 180),
        active: true,
        lastSeenAt: FieldValue.serverTimestamp(),
        startedAt: FieldValue.serverTimestamp()
      },
      { merge: true }
    )
  ]);
  return { recorded: true, sessionId: data.sessionId };
}
async function handleRevokeSession(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(revokeSessionSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();
  const isSelf = caller.uid === data.uid;
  if (!isSelf && caller.role !== "superAdmin" && caller.role !== "hod") {
    throw new RpcError("permission-denied", "Cannot revoke another user session.");
  }
  const userRef = adminDb.collection("users").doc(data.uid);
  const targetSnap = await userRef.get();
  if (!targetSnap.exists) throw new RpcError("not-found", "User not found.");
  const target = targetSnap.data();
  if (caller.role === "hod" && !isSelf && target.departmentId !== caller.departmentId) {
    throw new RpcError("permission-denied", "Cannot revoke sessions outside your department.");
  }
  if (data.revokeAll) {
    await adminAuth.revokeRefreshTokens(data.uid);
    const snap = await userRef.collection("sessions").where("active", "==", true).limit(30).get();
    const batch = adminDb.batch();
    snap.forEach((s) => batch.update(s.ref, { active: false, revokedAt: FieldValue.serverTimestamp() }));
    await batch.commit();
  } else if (data.sessionId) {
    await userRef.collection("sessions").doc(data.sessionId).set(
      { active: false, revokedAt: FieldValue.serverTimestamp() },
      { merge: true }
    );
  }
  await writeAuditLog(adminDb, {
    departmentId: target.departmentId || "ALL",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: data.revokeAll ? "USER_ALL_SESSIONS_REVOKED" : "USER_SESSION_REVOKED",
    entity: "users",
    entityId: data.uid,
    requestId: ctx.requestId,
    details: `Revoked ${data.revokeAll ? "all sessions" : `session ${data.sessionId}`} for ${target.name}.`
  });
  return { revoked: true };
}

// api/_lib/departments.ts
async function handleCreateDepartment(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin"] });
  const data = parseInput(createDepartmentSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();
  const code = data.code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const deptId = `dept-${code.toLowerCase()}`;
  const deptRef = adminDb.collection("departments").doc(deptId);
  if ((await deptRef.get()).exists) {
    throw new RpcError("already-exists", `Department with code "${code}" already exists.`);
  }
  const bedCount = data.bedCount ?? data.totalBeds ?? 0;
  const defaultModules = data.enabledModules && data.enabledModules.length > 0 ? data.enabledModules : data.type === "clinical" ? ["opd", "ipd", "adt", "lab", "radiology", "pharmacy", "reports"] : data.type === "diagnostic" ? ["lab", "radiology", "reports"] : data.type === "business" ? ["billing", "reports", "marketing"] : data.type === "support" ? ["inventory", "pharmacy", "mrd", "reports"] : ["hr", "it", "audit", "reports"];
  await deptRef.set({
    id: deptId,
    name: data.name,
    code,
    type: data.type,
    building: data.building,
    floor: data.floor,
    hodUid: data.hodUid || null,
    hodName: data.hodName,
    hodEmail: data.hodEmail,
    hodMobile: data.hodMobile,
    enabledModules: defaultModules,
    costCentre: data.costCentre || `CC-${code}-001`,
    bedCount,
    totalBeds: bedCount,
    active: true,
    settings: { longStayThresholdHours: 6, erPrefix: code },
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });
  if (data.hodUid) {
    const userRef = adminDb.collection("users").doc(data.hodUid);
    const userSnap = await userRef.get();
    if (userSnap.exists) {
      const ud = userSnap.data();
      const perms = defaultPermissionsForRole("hod", "HOD");
      await adminAuth.setCustomUserClaims(data.hodUid, { role: "hod", departmentId: deptId, permissions: perms });
      await userRef.update({
        role: "hod",
        departmentId: deptId,
        designation: "HOD",
        roleTitle: "HOD",
        permissions: perms,
        updatedAt: FieldValue.serverTimestamp()
      });
      await deptRef.update({
        hodUid: data.hodUid,
        hodName: ud.name,
        hodEmail: ud.email,
        hodMobile: ud.mobile || "",
        updatedAt: FieldValue.serverTimestamp()
      });
    }
  }
  await writeAuditLog(adminDb, {
    departmentId: deptId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "DEPARTMENT_CREATED",
    entity: "departments",
    entityId: deptId,
    requestId: ctx.requestId,
    after: { name: data.name, code, type: data.type, building: data.building, floor: data.floor, bedCount, enabledModules: defaultModules },
    details: `Created department ${data.name} (${code})`
  });
  return { departmentId: deptId, code, name: data.name, enabledModules: defaultModules };
}
async function handleUpdateDepartment(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin"] });
  const data = parseInput(updateDepartmentSchema, raw);
  const { adminDb } = ensureAdmin();
  const deptRef = adminDb.collection("departments").doc(data.departmentId);
  const snap = await deptRef.get();
  if (!snap.exists) throw new RpcError("not-found", "Department not found.");
  const before = snap.data();
  const updates = { updatedAt: FieldValue.serverTimestamp() };
  if (data.name !== void 0) updates.name = data.name;
  if (data.type !== void 0) updates.type = data.type;
  if (data.building !== void 0) updates.building = data.building;
  if (data.floor !== void 0) updates.floor = data.floor;
  if (data.costCentre !== void 0) updates.costCentre = data.costCentre;
  if (data.bedCount !== void 0) {
    updates.bedCount = data.bedCount;
    updates.totalBeds = data.bedCount;
  }
  if (data.enabledModules !== void 0) updates.enabledModules = data.enabledModules;
  if (data.active !== void 0) updates.active = data.active;
  await deptRef.update(updates);
  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: data.active === false ? "DEPARTMENT_DISABLED" : "DEPARTMENT_UPDATED",
    entity: "departments",
    entityId: data.departmentId,
    requestId: ctx.requestId,
    before: { name: before.name, active: before.active, enabledModules: before.enabledModules },
    after: updates,
    details: `Updated department ${before.name} (${data.departmentId})`
  });
  return { departmentId: data.departmentId, updated: true };
}
async function handleAssignHod(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin"] });
  const data = parseInput(assignHodSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();
  const deptRef = adminDb.collection("departments").doc(data.departmentId);
  const deptSnap = await deptRef.get();
  if (!deptSnap.exists) throw new RpcError("not-found", "Department not found.");
  const userRef = adminDb.collection("users").doc(data.hodUid);
  const userSnap = await userRef.get();
  if (!userSnap.exists) throw new RpcError("not-found", "Selected HOD user account does not exist.");
  const userData = userSnap.data();
  const perms = defaultPermissionsForRole("hod", "HOD");
  await adminAuth.setCustomUserClaims(data.hodUid, {
    role: "hod",
    departmentId: data.departmentId,
    permissions: perms
  });
  await userRef.update({
    role: "hod",
    departmentId: data.departmentId,
    designation: "HOD",
    roleTitle: "HOD",
    permissions: perms,
    updatedAt: FieldValue.serverTimestamp()
  });
  await deptRef.update({
    hodUid: data.hodUid,
    hodName: userData.name,
    hodEmail: userData.email,
    hodMobile: userData.mobile || "",
    updatedAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "HOD_ASSIGNED",
    entity: "departments",
    entityId: data.departmentId,
    requestId: ctx.requestId,
    after: { hodUid: data.hodUid, hodName: userData.name },
    details: `Assigned ${userData.name} as HOD of ${deptSnap.data().name}`
  });
  return { departmentId: data.departmentId, hodUid: data.hodUid };
}

// api/_lib/uhid.ts
var UHID_SHARDS = 20;
async function generateNextUhid(adminDb, date = /* @__PURE__ */ new Date()) {
  const { yyMM } = getIstDateParts(date);
  const startShard = Math.floor(Math.random() * UHID_SHARDS);
  const maxAttempts = 6;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const shard = (startShard + attempt * 7) % UHID_SHARDS;
    const counterRef = adminDb.collection("counters").doc(`uhid_${yyMM}_s${shard}`);
    try {
      const seq = await adminDb.runTransaction(async (tx) => {
        const snap = await tx.get(counterRef);
        const nextSeq = snap.exists ? Number(snap.data()?.seq || 0) + 1 : 1;
        tx.set(
          counterRef,
          {
            type: "uhid",
            yyMM,
            shard,
            seq: nextSeq,
            updatedAt: FieldValue.serverTimestamp()
          },
          { merge: true }
        );
        return nextSeq;
      });
      const numericId = (seq - 1) * UHID_SHARDS + shard + 1;
      const uhid = `IDX-${yyMM}-${String(numericId).padStart(6, "0")}`;
      return { uhid, shard, seq, yyMM };
    } catch (err) {
      const code = String(err?.code || "");
      const isRetryable = code === "10" || code.toLowerCase().includes("aborted") || code.toLowerCase().includes("deadline") || code === "4";
      if (!isRetryable || attempt === maxAttempts - 1) {
        if (attempt === maxAttempts - 1) {
          throw new RpcError("resource-exhausted", "UHID counter contention; please retry registration.", 503);
        }
        throw err;
      }
      await new Promise((r) => setTimeout(r, 20 + Math.floor(Math.random() * 60) * (attempt + 1)));
    }
  }
  throw new RpcError("internal", "Failed to allocate UHID.", 500);
}

// api/_lib/patients.ts
function buildSearchPrefixes(name, uhid, mobile) {
  const tokens = /* @__PURE__ */ new Set();
  const normUhid = uhid.toLowerCase();
  if (normUhid) tokens.add(normUhid);
  const parts = name.toLowerCase().replace(/[^a-z0-9\s]/g, "").split(/\s+/).filter(Boolean);
  for (const part of parts) {
    for (let i = 2; i <= Math.min(part.length, 10); i++) tokens.add(part.slice(0, i));
  }
  const digits = mobile.replace(/\D/g, "");
  if (digits.length >= 6) {
    tokens.add(digits.slice(-10));
    tokens.add(digits.slice(-6));
  }
  return Array.from(tokens).slice(0, 40);
}
async function handleRegisterPatient(raw, ctx) {
  const caller = await requireActiveUser(ctx, { requiredPermission: "patient.register" });
  await enforceRateLimit(caller.uid, "registerPatient", 60, 60);
  const data = parseInput(registerPatientSchema, raw);
  const { adminDb } = ensureAdmin();
  const { uhid } = await generateNextUhid(adminDb);
  const searchPrefixes = buildSearchPrefixes(data.name, uhid, data.mobile);
  const nameLower = data.name.toLowerCase().trim();
  const mobileDigits = data.mobile.replace(/\D/g, "").slice(-10);
  const docData = {
    uhid,
    departmentId: data.departmentId || caller.departmentId || "dept-er",
    demographics: {
      name: data.name,
      nameLower,
      age: data.age ?? null,
      dob: data.dob || null,
      sex: data.gender,
      mobile: data.mobile,
      mobileNormalized: mobileDigits,
      photoUrl: data.photoUrl || null,
      abha: data.abhaId || null,
      aadhaarLast4: data.aadhaarLast4 || null,
      address: data.address,
      attendant: {
        name: data.guardian?.name || "",
        relation: data.guardian?.relation || "Relative",
        mobile: data.guardian?.mobile || ""
      },
      guardian: {
        name: data.guardian?.name || "",
        relation: data.guardian?.relation || "Relative",
        mobile: data.guardian?.mobile || ""
      }
    },
    payerType: data.payerType,
    bloodGroup: data.bloodGroup,
    preferredLanguage: data.preferredLanguage,
    allergies: data.allergies,
    searchPrefixes,
    mergedInto: null,
    isMerged: false,
    isDeleted: false,
    consentGiven: data.consentGiven,
    consentBy: data.consentBy || data.guardian?.name || data.name,
    consentAt: FieldValue.serverTimestamp(),
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  };
  await adminDb.collection("patients").doc(uhid).set(docData);
  await writeAuditLog(adminDb, {
    departmentId: docData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "PATIENT_UHID_REGISTERED",
    entity: "patients",
    entityId: uhid,
    requestId: ctx.requestId,
    uhid,
    patientId: uhid,
    patientName: data.name,
    after: { uhid, name: data.name, gender: data.gender, payerType: data.payerType, aadhaarLast4: data.aadhaarLast4 },
    details: `Registered hospital patient master record ${uhid} (${data.name})`
  });
  return { uhid, name: data.name };
}
async function handleUpdatePatientMaster(raw, ctx) {
  const caller = await requireActiveUser(ctx, { requiredPermission: "patient.edit" });
  const data = parseInput(updatePatientMasterSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("patients").doc(data.uhid);
  const snap = await ref.get();
  if (!snap.exists) throw new RpcError("not-found", `Patient ${data.uhid} not found.`);
  const existing = snap.data();
  const demo = { ...existing.demographics || {} };
  if (data.name !== void 0) {
    demo.name = data.name;
    demo.nameLower = data.name.toLowerCase().trim();
  }
  if (data.dob !== void 0) demo.dob = data.dob;
  if (data.age !== void 0) demo.age = data.age;
  if (data.gender !== void 0) demo.sex = data.gender;
  if (data.mobile !== void 0) {
    demo.mobile = data.mobile;
    demo.mobileNormalized = data.mobile.replace(/\D/g, "").slice(-10);
  }
  if (data.photoUrl !== void 0) demo.photoUrl = data.photoUrl;
  if (data.abhaId !== void 0) demo.abha = data.abhaId;
  if (data.aadhaarLast4 !== void 0) demo.aadhaarLast4 = data.aadhaarLast4;
  if (data.address !== void 0) demo.address = data.address;
  if (data.guardian !== void 0) {
    demo.guardian = data.guardian;
    demo.attendant = data.guardian;
  }
  const updates = {
    demographics: demo,
    searchPrefixes: buildSearchPrefixes(demo.name || "", data.uhid, demo.mobile || ""),
    updatedAt: FieldValue.serverTimestamp()
  };
  if (data.payerType !== void 0) updates.payerType = data.payerType;
  if (data.bloodGroup !== void 0) updates.bloodGroup = data.bloodGroup;
  if (data.preferredLanguage !== void 0) updates.preferredLanguage = data.preferredLanguage;
  if (data.allergies !== void 0) updates.allergies = data.allergies;
  await ref.update(updates);
  await writeAuditLog(adminDb, {
    departmentId: existing.departmentId || caller.departmentId || "ALL",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "PATIENT_MASTER_UPDATED",
    entity: "patients",
    entityId: data.uhid,
    requestId: ctx.requestId,
    uhid: data.uhid,
    patientId: data.uhid,
    patientName: demo.name,
    details: `Updated demographics for ${data.uhid}`
  });
  return { uhid: data.uhid, updated: true };
}
async function handleDetectDuplicates(raw, ctx) {
  await requireActiveUser(ctx, { requiredPermission: "patient.chart.view" });
  const data = parseInput(detectDuplicatesSchema, raw);
  const { adminDb } = ensureAdmin();
  const matches = /* @__PURE__ */ new Map();
  const mobileDigits = data.mobile.replace(/\D/g, "").slice(-10);
  if (mobileDigits.length >= 6) {
    const snap = await adminDb.collection("patients").where("demographics.mobileNormalized", "==", mobileDigits).limit(10).get();
    snap.forEach((d) => {
      const p = d.data();
      if (!p.isMerged && !p.isDeleted) {
        matches.set(d.id, { id: d.id, uhid: p.uhid || d.id, reason: "mobile", name: p.demographics?.name, dob: p.demographics?.dob, age: p.demographics?.age, gender: p.demographics?.sex, mobile: p.demographics?.mobile, abha: p.demographics?.abha });
      }
    });
  }
  if (data.abhaId && data.abhaId.length >= 8) {
    const snap = await adminDb.collection("patients").where("demographics.abha", "==", data.abhaId).limit(5).get();
    snap.forEach((d) => {
      const p = d.data();
      if (!p.isMerged && !p.isDeleted) {
        matches.set(d.id, { id: d.id, uhid: p.uhid || d.id, reason: "abha", name: p.demographics?.name, dob: p.demographics?.dob, age: p.demographics?.age, gender: p.demographics?.sex, mobile: p.demographics?.mobile, abha: p.demographics?.abha });
      }
    });
  }
  if (data.name && data.dob && data.gender) {
    const snap = await adminDb.collection("patients").where("demographics.nameLower", "==", data.name.toLowerCase().trim()).limit(10).get();
    snap.forEach((d) => {
      const p = d.data();
      if (!p.isMerged && !p.isDeleted && p.demographics?.dob === data.dob && p.demographics?.sex === data.gender) {
        matches.set(d.id, { id: d.id, uhid: p.uhid || d.id, reason: "name+dob+gender", name: p.demographics?.name, dob: p.demographics?.dob, age: p.demographics?.age, gender: p.demographics?.sex, mobile: p.demographics?.mobile, abha: p.demographics?.abha });
      }
    });
  }
  return { matches: Array.from(matches.values()) };
}
async function handleMergePatients(raw, ctx) {
  const caller = await requireActiveUser(ctx, { requiredPermission: "patient.merge" });
  await enforceRateLimit(caller.uid, "mergePatients", 15, 60);
  const data = parseInput(mergePatientsSchema, raw);
  const { adminDb } = ensureAdmin();
  if (data.primaryUhid === data.duplicateUhid) {
    throw new RpcError("invalid-argument", "Primary UHID and duplicate UHID cannot be the same.");
  }
  const primaryRef = adminDb.collection("patients").doc(data.primaryUhid);
  const dupRef = adminDb.collection("patients").doc(data.duplicateUhid);
  const [pSnap, dSnap] = await Promise.all([primaryRef.get(), dupRef.get()]);
  if (!pSnap.exists || !dSnap.exists) throw new RpcError("not-found", "One or both patient records do not exist.");
  const primary = pSnap.data();
  const dup = dSnap.data();
  if (dup.isMerged) throw new RpcError("failed-precondition", `${data.duplicateUhid} was already merged into ${dup.mergedInto}.`);
  const encSnap = await adminDb.collection("encounters").where("uhid", "==", data.duplicateUhid).limit(200).get();
  const batch = adminDb.batch();
  encSnap.forEach((docSnap) => {
    batch.update(docSnap.ref, {
      uhid: data.primaryUhid,
      mergedFromUhid: data.duplicateUhid,
      updatedAt: FieldValue.serverTimestamp()
    });
  });
  const mergedAllergies = Array.from(/* @__PURE__ */ new Set([...primary.allergies || [], ...dup.allergies || []]));
  batch.update(primaryRef, {
    allergies: mergedAllergies,
    mergedFromUhids: FieldValue.arrayUnion(data.duplicateUhid),
    updatedAt: FieldValue.serverTimestamp()
  });
  batch.update(dupRef, {
    isMerged: true,
    mergedInto: data.primaryUhid,
    mergedAt: FieldValue.serverTimestamp(),
    mergedBy: caller.uid,
    mergeReason: data.reason,
    updatedAt: FieldValue.serverTimestamp()
  });
  const mergeLogRef = adminDb.collection("mergeLogs").doc();
  batch.set(mergeLogRef, {
    primaryUhid: data.primaryUhid,
    duplicateUhid: data.duplicateUhid,
    movedEncountersCount: encSnap.size,
    reason: data.reason,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    primarySnapshot: { name: primary.demographics?.name, mobile: primary.demographics?.mobile },
    duplicateSnapshot: { name: dup.demographics?.name, mobile: dup.demographics?.mobile },
    createdAt: FieldValue.serverTimestamp()
  });
  await batch.commit();
  await writeAuditLog(adminDb, {
    departmentId: primary.departmentId || caller.departmentId || "ALL",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "PATIENTS_MERGED",
    entity: "mergeLogs",
    entityId: mergeLogRef.id,
    requestId: ctx.requestId,
    uhid: data.primaryUhid,
    before: { duplicateUhid: data.duplicateUhid },
    after: { primaryUhid: data.primaryUhid, movedEncountersCount: encSnap.size },
    details: `Merged ${data.duplicateUhid} -> ${data.primaryUhid} (${encSnap.size} encounters repointed). Reason: ${data.reason}`
  });
  return {
    mergeId: mergeLogRef.id,
    primaryUhid: data.primaryUhid,
    duplicateUhid: data.duplicateUhid,
    movedEncountersCount: encSnap.size
  };
}
async function handleCreateEncounter(raw, ctx) {
  const caller = await requireActiveUser(ctx, { requiredPermission: "encounter.create" });
  const data = parseInput(createEncounterSchema, raw);
  const { adminDb } = ensureAdmin();
  const patientSnap = await adminDb.collection("patients").doc(data.uhid).get();
  if (!patientSnap.exists) throw new RpcError("not-found", `Patient UHID ${data.uhid} not found.`);
  const patient = patientSnap.data();
  const effectiveUhid = patient.mergedInto || data.uhid;
  const encRef = adminDb.collection("encounters").doc();
  const payload = {
    id: encRef.id,
    uhid: effectiveUhid,
    type: data.type,
    departmentId: data.departmentId,
    doctorUid: data.doctorUid || caller.uid,
    doctorName: data.doctorName || caller.name,
    patientName: patient.demographics?.name || "Patient",
    patientAge: patient.demographics?.age ?? null,
    patientGender: patient.demographics?.sex || "Male",
    chiefComplaint: data.chiefComplaint,
    triage: data.triage || null,
    status: data.status,
    bedId: null,
    bedLabel: null,
    wardId: null,
    legacyPatientId: data.legacyPatientId || null,
    erNumber: data.erNumber || null,
    isClosed: false,
    startAt: (/* @__PURE__ */ new Date()).toISOString(),
    endAt: null,
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  };
  await encRef.set(payload);
  const { dateKey } = getIstDateParts();
  await adminDb.collection("dailyStats").doc(`${data.departmentId}_${dateKey}`).set(
    {
      departmentId: data.departmentId,
      dateKey,
      [`${data.type.toLowerCase()}Count`]: FieldValue.increment(1),
      arrivalsCount: FieldValue.increment(1),
      updatedAt: FieldValue.serverTimestamp()
    },
    { merge: true }
  );
  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "ENCOUNTER_CREATED",
    entity: "encounters",
    entityId: encRef.id,
    requestId: ctx.requestId,
    uhid: effectiveUhid,
    encounterId: encRef.id,
    patientName: payload.patientName,
    details: `Started ${data.type} encounter in ${data.departmentId} for ${effectiveUhid}`
  });
  return { encounterId: encRef.id, uhid: effectiveUhid, type: data.type };
}
async function handleUpdateEncounter(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant", "pg", "staff"] });
  const data = parseInput(updateEncounterSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("encounters").doc(data.encounterId);
  const snap = await ref.get();
  if (!snap.exists) throw new RpcError("not-found", "Encounter not found.");
  const enc = snap.data();
  if (caller.role !== "superAdmin" && caller.departmentId !== enc.departmentId) {
    throw new RpcError("permission-denied", "Cannot modify encounter in another department.");
  }
  const updates = { updatedAt: FieldValue.serverTimestamp() };
  if (data.status) updates.status = data.status;
  if (data.doctorUid) updates.doctorUid = data.doctorUid;
  if (data.departmentId && caller.role === "superAdmin") updates.departmentId = data.departmentId;
  if (data.endAt !== void 0) {
    updates.endAt = data.endAt;
    updates.isClosed = Boolean(data.endAt);
  }
  if (data.status && ["Discharged", "Completed", "Deceased", "LAMA / DAMA", "Absconded", "Cancelled"].includes(data.status)) {
    updates.isClosed = true;
    updates.endAt = updates.endAt || (/* @__PURE__ */ new Date()).toISOString();
  }
  await ref.update(updates);
  await writeAuditLog(adminDb, {
    departmentId: enc.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "ENCOUNTER_UPDATED",
    entity: "encounters",
    entityId: data.encounterId,
    requestId: ctx.requestId,
    uhid: enc.uhid,
    encounterId: data.encounterId,
    before: { status: enc.status, isClosed: enc.isClosed },
    after: updates,
    details: data.reason || `Updated encounter ${data.encounterId} status`
  });
  return { encounterId: data.encounterId, updated: true };
}
async function handleSearchPatients(raw, ctx) {
  await requireActiveUser(ctx, { requiredPermission: "patient.chart.view" });
  const data = parseInput(searchPatientsSchema, raw);
  const { adminDb } = ensureAdmin();
  const qRaw = data.query.trim();
  const qLower = qRaw.toLowerCase();
  const digits = qRaw.replace(/\D/g, "");
  const results = /* @__PURE__ */ new Map();
  if (/^idx-/i.test(qRaw)) {
    const snap = await adminDb.collection("patients").doc(qRaw.toUpperCase()).get();
    if (snap.exists) {
      const p = snap.data();
      results.set(snap.id, {
        id: snap.id,
        uhid: p.uhid || snap.id,
        erNumber: p.erNumber || null,
        name: p.demographics?.name || "",
        age: p.demographics?.age ?? null,
        gender: p.demographics?.sex || "",
        mobile: p.demographics?.mobile || "",
        departmentId: p.departmentId || "",
        status: p.status || "",
        triage: p.triage || null,
        isLegacyEr: Boolean(p.erNumber && !p.uhid)
      });
    }
  }
  const prefixSnap = await adminDb.collection("patients").where("searchPrefixes", "array-contains", qLower.slice(0, 10)).limit(data.limit).get();
  prefixSnap.forEach((docSnap) => {
    const p = docSnap.data();
    if (p.isMerged || p.isDeleted) return;
    results.set(docSnap.id, {
      id: docSnap.id,
      uhid: p.uhid || null,
      erNumber: p.erNumber || null,
      name: p.demographics?.name || "",
      age: p.demographics?.age ?? null,
      gender: p.demographics?.sex || "",
      mobile: p.demographics?.mobile || "",
      departmentId: p.departmentId || "",
      status: p.status || "",
      triage: p.triage || null,
      isLegacyEr: Boolean(p.erNumber && !p.uhid)
    });
  });
  if (digits.length >= 6 && results.size < data.limit) {
    const mSnap = await adminDb.collection("patients").where("demographics.mobile", "==", qRaw).limit(data.limit).get();
    mSnap.forEach((docSnap) => {
      const p = docSnap.data();
      if (p.isDeleted || p.isMerged) return;
      results.set(docSnap.id, {
        id: docSnap.id,
        uhid: p.uhid || null,
        erNumber: p.erNumber || null,
        name: p.demographics?.name || "",
        age: p.demographics?.age ?? null,
        gender: p.demographics?.sex || "",
        mobile: p.demographics?.mobile || "",
        departmentId: p.departmentId || "",
        status: p.status || "",
        triage: p.triage || null,
        isLegacyEr: Boolean(p.erNumber && !p.uhid)
      });
    });
  }
  return { results: Array.from(results.values()).slice(0, data.limit) };
}
async function handleUpdateOrderStatus(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant", "pg", "staff"] });
  const data = parseInput(updateOrderStatusSchema, raw);
  const { adminDb } = ensureAdmin();
  const patientSnap = await adminDb.collection("patients").doc(data.patientId).get();
  if (!patientSnap.exists) throw new RpcError("not-found", "Patient not found.");
  const patientData = patientSnap.data();
  if (caller.role !== "superAdmin" && caller.departmentId !== patientData.departmentId) {
    throw new RpcError("permission-denied", "Cannot modify orders for another department.");
  }
  if (patientData.isClosed && (caller.role === "staff" || caller.role === "pg")) {
    throw new RpcError("failed-precondition", "Cannot update orders on a closed case.");
  }
  const orderRef = adminDb.collection("patients").doc(data.patientId).collection("orders").doc(data.orderId);
  if (!(await orderRef.get()).exists) throw new RpcError("not-found", "Order not found.");
  const updates = {
    status: data.status,
    updatedBy: caller.uid,
    updatedAt: FieldValue.serverTimestamp()
  };
  if (data.result !== void 0) updates.result = data.result;
  await orderRef.update(updates);
  await adminDb.collection("patients").doc(data.patientId).update({ updatedAt: FieldValue.serverTimestamp() });
  return { patientId: data.patientId, orderId: data.orderId, status: data.status };
}
async function handleLogPatientView(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(logPatientViewSchema, raw);
  const { adminDb } = ensureAdmin();
  const patientSnap = await adminDb.collection("patients").doc(data.patientId).get();
  if (!patientSnap.exists) return { logged: false };
  const p = patientSnap.data();
  if (caller.role !== "superAdmin" && caller.departmentId !== p.departmentId) {
    throw new RpcError("permission-denied", "Cannot access patient from another department.");
  }
  await writeAuditLog(adminDb, {
    departmentId: p.departmentId || "ALL",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "PATIENT_RECORD_VIEWED",
    entity: "patients",
    entityId: data.patientId,
    requestId: ctx.requestId,
    uhid: data.uhid || p.uhid || null,
    encounterId: data.encounterId || p.encounterId || null,
    patientId: data.patientId,
    patientName: p.demographics?.name,
    patientER: p.erNumber,
    details: `${caller.name} opened patient record`
  });
  return { logged: true };
}
function isMissingIndexError(err) {
  return err?.code === 9 || err?.code === "failed-precondition" || String(err?.message || "").includes("requires an index");
}
async function handleGetReport(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant"] });
  const data = parseInput(getReportSchema, raw);
  const { adminDb } = ensureAdmin();
  const { isoDate } = getIstDateParts();
  const from = data.from || isoDate;
  const to = data.to || isoDate;
  const departmentId = caller.role === "superAdmin" ? data.departmentId || "dept-er" : caller.departmentId;
  const { fromIso, toIso } = toUtcRangeFromIstDates(from, to);
  let docs;
  try {
    const snap = await adminDb.collection("patients").where("departmentId", "==", departmentId).where("isDeleted", "==", false).where("arrival.dateTime", ">=", fromIso).where("arrival.dateTime", "<=", toIso).limit(1e3).get();
    docs = snap.docs;
  } catch (err) {
    if (!isMissingIndexError(err)) throw err;
    const snap = await adminDb.collection("patients").where("departmentId", "==", departmentId).limit(1e3).get();
    docs = snap.docs.filter((d) => {
      const p = d.data();
      if (p.isDeleted === true) return false;
      const arr = String(p.arrival?.dateTime || "");
      return arr >= fromIso && arr <= toIso;
    });
  }
  if (data.type === "census") {
    let totalArrivals = 0, currentlyActive = 0, criticalRed = 0;
    let discharged = 0, admitted = 0, referred = 0, lama = 0, absconded = 0, deaths = 0, staySum = 0, closedCount = 0;
    for (const docSnap of docs) {
      const p = docSnap.data();
      totalArrivals++;
      if (!p.isClosed) currentlyActive++;
      if (p.triage === "Red") criticalRed++;
      if (p.isClosed) {
        closedCount++;
        const oType = p.outcome?.type;
        if (oType === "Discharge") discharged++;
        else if (oType === "Admit") admitted++;
        else if (oType === "Refer") referred++;
        else if (oType === "LAMA") lama++;
        else if (oType === "Absconded") absconded++;
        else if (oType === "Death") deaths++;
        if (p.arrival?.dateTime && p.outcome?.at?.toDate) {
          staySum += Math.max(1, Math.round((p.outcome.at.toDate().getTime() - new Date(p.arrival.dateTime).getTime()) / 6e4));
        }
      }
    }
    return {
      type: data.type,
      departmentId,
      from,
      to,
      summary: {
        totalArrivals,
        currentlyActive,
        criticalRed,
        discharged,
        admitted,
        referred,
        lama,
        absconded,
        deaths,
        avgStayMinutes: closedCount > 0 ? Math.round(staySum / closedCount) : 0
      }
    };
  }
  if (data.type === "mortality") {
    const filtered = docs.filter((d) => d.data().status === "Deceased");
    return {
      type: data.type,
      departmentId,
      from,
      to,
      rows: filtered.map((d) => {
        const p = d.data();
        return {
          id: d.id,
          erNumber: p.erNumber,
          uhid: p.uhid || null,
          name: p.demographics?.name,
          age: p.demographics?.age,
          gender: p.demographics?.sex,
          deathTime: p.outcome?.date || p.arrival?.dateTime,
          cause: p.outcome?.cause || p.provisionalDiagnosis,
          declaredBy: p.outcome?.declaredBy || p.consultant || "Dr. Deepak Sharma (HOD)",
          postmortem: Boolean(p.outcome?.postmortem || p.mlc?.isMlc),
          isBid: Boolean(p.outcome?.isBid)
        };
      })
    };
  }
  if (data.type === "mlc") {
    const filtered = docs.filter((d) => Boolean(d.data().mlc?.isMlc));
    return {
      type: data.type,
      departmentId,
      from,
      to,
      rows: filtered.map((d) => {
        const p = d.data();
        return {
          id: d.id,
          erNumber: p.erNumber,
          uhid: p.uhid || null,
          mlcNumber: p.mlc?.mlcNumber || "Pending",
          arrivalDate: p.arrival?.dateTime,
          name: p.demographics?.name,
          age: p.demographics?.age,
          gender: p.demographics?.sex,
          chiefComplaint: p.clinical?.chiefComplaint,
          policeStation: p.mlc?.policeStation || "",
          firNo: p.mlc?.firNo || "",
          broughtBy: p.mlc?.broughtBy || "",
          attendingDoctor: p.assignedPgName || ""
        };
      })
    };
  }
  const buckets = {};
  for (let h = 0; h < 24; h++) buckets[`${String(h).padStart(2, "0")}:00`] = 0;
  docs.forEach((d) => {
    const arr = d.data().arrival?.dateTime;
    if (arr) {
      const { hourStr } = getIstDateParts(new Date(arr));
      buckets[hourStr] = (buckets[hourStr] || 0) + 1;
    }
  });
  return {
    type: data.type,
    departmentId,
    from,
    to,
    rows: Object.entries(buckets).map(([hour, count]) => ({ hour, count }))
  };
}
async function handleExportAuditLogs(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod"] });
  const data = parseInput(exportAuditLogsSchema, raw);
  const { adminDb } = ensureAdmin();
  let snap;
  const deptFilter = caller.role === "superAdmin" ? data.departmentId : caller.departmentId;
  try {
    let q = adminDb.collection("auditLogs");
    if (deptFilter && deptFilter !== "ALL") {
      q = q.where("departmentId", "==", deptFilter);
    }
    q = q.orderBy("createdAt", "desc").limit(data.limit);
    snap = await q.get();
  } catch (err) {
    if (!isMissingIndexError(err)) throw err;
    const fq = deptFilter && deptFilter !== "ALL" ? adminDb.collection("auditLogs").where("departmentId", "==", deptFilter).limit(data.limit) : adminDb.collection("auditLogs").limit(data.limit);
    snap = await fq.get();
  }
  const rows = snap.docs.map((d) => {
    const x = d.data();
    const ts = x.createdAt?.toDate ? x.createdAt.toDate().toISOString() : "";
    return {
      id: d.id,
      timestamp: ts,
      departmentId: x.departmentId || "",
      actorName: x.actorName || "",
      actorRole: x.actorRole || "",
      action: x.action || "",
      entity: x.entity || "",
      entityId: x.entityId || "",
      uhid: x.uhid || "",
      encounterId: x.encounterId || "",
      patientER: x.patientER || "",
      requestId: x.requestId || "",
      details: x.details || ""
    };
  }).filter((r) => {
    if (data.actionPrefix && !r.action.startsWith(data.actionPrefix)) return false;
    if (data.fromDate && r.timestamp && r.timestamp.slice(0, 10) < data.fromDate) return false;
    if (data.toDate && r.timestamp && r.timestamp.slice(0, 10) > data.toDate) return false;
    return true;
  });
  return { rows, count: rows.length };
}

// api/_lib/beds.ts
function normalizeBedStatus(raw) {
  const s = String(raw || "available").toLowerCase();
  if (s === "occupied") return "occupied";
  if (s === "cleaning") return "cleaning";
  if (s === "maintenance") return "maintenance";
  if (s === "reserved") return "reserved";
  if (s === "blocked") return "blocked";
  return "available";
}
function statField(status) {
  switch (normalizeBedStatus(status)) {
    case "occupied":
      return "occupied";
    case "cleaning":
      return "cleaning";
    case "maintenance":
      return "maintenance";
    case "reserved":
      return "reserved";
    case "blocked":
      return "blocked";
    default:
      return "available";
  }
}
async function handleAssignBed(raw, ctx) {
  const caller = await requireActiveUser(ctx, { requiredPermission: "beds.assign" });
  const data = parseInput(assignBedSchema, raw);
  const { adminDb } = ensureAdmin();
  const bedRef = adminDb.collection("beds").doc(data.bedId);
  const historyRef = adminDb.collection("bedHistory").doc();
  const result = await adminDb.runTransaction(async (tx) => {
    const bedSnap = await tx.get(bedRef);
    if (!bedSnap.exists) throw new RpcError("not-found", "Bed not found.");
    const bed = bedSnap.data();
    if (caller.role !== "superAdmin" && caller.departmentId !== bed.departmentId) {
      throw new RpcError("permission-denied", "Cannot assign beds outside your department.");
    }
    const oldStatus = normalizeBedStatus(bed.status);
    if (bed.patientId && bed.patientId !== (data.patientId || data.encounterId)) {
      throw new RpcError("failed-precondition", `Bed ${bed.label} is already occupied.`);
    }
    if (oldStatus === "maintenance" || oldStatus === "blocked") {
      throw new RpcError("failed-precondition", `Bed ${bed.label} is currently ${oldStatus}.`);
    }
    const targetEncRef = data.encounterId ? adminDb.collection("encounters").doc(data.encounterId) : null;
    const targetPatRef = data.patientId ? adminDb.collection("patients").doc(data.patientId) : null;
    const encSnap = targetEncRef ? await tx.get(targetEncRef) : null;
    const patSnap = targetPatRef ? await tx.get(targetPatRef) : null;
    const oldBedId = encSnap?.exists ? encSnap.data()?.bedId : patSnap?.exists ? patSnap.data()?.bedId : null;
    let oldBedSnap = null;
    let oldBedRef = null;
    if (oldBedId && oldBedId !== data.bedId) {
      oldBedRef = adminDb.collection("beds").doc(oldBedId);
      oldBedSnap = await tx.get(oldBedRef);
    }
    if (oldBedRef && oldBedSnap?.exists) {
      const ob = oldBedSnap.data();
      const obOldStatus = normalizeBedStatus(ob.status);
      tx.update(oldBedRef, {
        status: "cleaning",
        patientId: null,
        encounterId: null,
        uhid: null,
        patientName: null,
        triage: null,
        updatedAt: FieldValue.serverTimestamp()
      });
      if (ob.wardId) {
        tx.set(
          adminDb.collection("wardStats").doc(ob.wardId),
          {
            [statField(obOldStatus)]: FieldValue.increment(-1),
            cleaning: FieldValue.increment(1),
            updatedAt: FieldValue.serverTimestamp()
          },
          { merge: true }
        );
      }
      tx.set(
        adminDb.collection("hospitalStats").doc("census"),
        {
          [statField(obOldStatus)]: FieldValue.increment(-1),
          cleaning: FieldValue.increment(1),
          updatedAt: FieldValue.serverTimestamp()
        },
        { merge: true }
      );
    }
    tx.update(bedRef, {
      status: "occupied",
      patientId: data.patientId || null,
      encounterId: data.encounterId || null,
      uhid: data.uhid || null,
      patientName: data.patientName,
      triage: data.triage || null,
      occupiedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
    if (oldStatus !== "occupied") {
      if (bed.wardId) {
        tx.set(
          adminDb.collection("wardStats").doc(bed.wardId),
          {
            wardId: bed.wardId,
            departmentId: bed.departmentId,
            [statField(oldStatus)]: FieldValue.increment(-1),
            occupied: FieldValue.increment(1),
            updatedAt: FieldValue.serverTimestamp()
          },
          { merge: true }
        );
      }
      tx.set(
        adminDb.collection("hospitalStats").doc("census"),
        {
          [statField(oldStatus)]: FieldValue.increment(-1),
          occupied: FieldValue.increment(1),
          updatedAt: FieldValue.serverTimestamp()
        },
        { merge: true }
      );
    }
    if (targetEncRef && encSnap?.exists) {
      tx.update(targetEncRef, { bedId: data.bedId, bedLabel: bed.label, wardId: bed.wardId || null, updatedAt: FieldValue.serverTimestamp() });
    }
    if (targetPatRef && patSnap?.exists) {
      tx.update(targetPatRef, { bedId: data.bedId, bed: bed.label, updatedAt: FieldValue.serverTimestamp() });
    }
    tx.set(historyRef, {
      action: "ASSIGN",
      bedId: data.bedId,
      bedLabel: bed.label,
      wardId: bed.wardId || null,
      departmentId: bed.departmentId,
      fromBedId: oldBedId || null,
      patientId: data.patientId || null,
      encounterId: data.encounterId || null,
      uhid: data.uhid || null,
      patientName: data.patientName,
      actorUid: caller.uid,
      actorName: caller.name,
      requestId: ctx.requestId,
      createdAt: FieldValue.serverTimestamp()
    });
    return { bedId: data.bedId, bedLabel: bed.label, departmentId: bed.departmentId, wardId: bed.wardId || null };
  });
  await writeAuditLog(adminDb, {
    departmentId: result.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "BED_ASSIGNED",
    entity: "beds",
    entityId: data.bedId,
    requestId: ctx.requestId,
    uhid: data.uhid || null,
    encounterId: data.encounterId || null,
    patientId: data.patientId || null,
    patientName: data.patientName,
    details: `Assigned ${data.patientName} to ${result.bedLabel}`
  });
  return result;
}
async function handleTransferBed(raw, ctx) {
  const caller = await requireActiveUser(ctx, { requiredPermission: "beds.transfer" });
  const data = parseInput(transferBedSchema, raw);
  const { adminDb } = ensureAdmin();
  if (data.fromBedId === data.toBedId) {
    throw new RpcError("invalid-argument", "Source and destination beds must differ.");
  }
  const fromRef = adminDb.collection("beds").doc(data.fromBedId);
  const toRef = adminDb.collection("beds").doc(data.toBedId);
  const historyRef = adminDb.collection("bedHistory").doc();
  const res = await adminDb.runTransaction(async (tx) => {
    const [fromSnap, toSnap] = await Promise.all([tx.get(fromRef), tx.get(toRef)]);
    if (!fromSnap.exists || !toSnap.exists) throw new RpcError("not-found", "Source or destination bed not found.");
    const fromBed = fromSnap.data();
    const toBed = toSnap.data();
    if (caller.role !== "superAdmin" && caller.departmentId !== fromBed.departmentId && caller.departmentId !== toBed.departmentId) {
      throw new RpcError("permission-denied", "Cross-department transfer requires Super Admin or involved department.");
    }
    const toOldStatus = normalizeBedStatus(toBed.status);
    if (toOldStatus === "occupied" || toOldStatus === "blocked" || toOldStatus === "maintenance") {
      throw new RpcError("failed-precondition", `Target bed ${toBed.label} is not available (${toOldStatus}).`);
    }
    const fromOldStatus = normalizeBedStatus(fromBed.status);
    tx.update(fromRef, {
      status: "cleaning",
      patientId: null,
      encounterId: null,
      uhid: null,
      patientName: null,
      triage: null,
      updatedAt: FieldValue.serverTimestamp()
    });
    tx.update(toRef, {
      status: "occupied",
      patientId: data.patientId || fromBed.patientId || null,
      encounterId: data.encounterId || fromBed.encounterId || null,
      uhid: data.uhid || fromBed.uhid || null,
      patientName: data.patientName || fromBed.patientName || "Patient",
      triage: data.triage || fromBed.triage || null,
      occupiedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
    if (fromBed.wardId && fromBed.wardId !== toBed.wardId) {
      tx.set(
        adminDb.collection("wardStats").doc(fromBed.wardId),
        { [statField(fromOldStatus)]: FieldValue.increment(-1), cleaning: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() },
        { merge: true }
      );
      if (toBed.wardId) {
        tx.set(
          adminDb.collection("wardStats").doc(toBed.wardId),
          { [statField(toOldStatus)]: FieldValue.increment(-1), occupied: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() },
          { merge: true }
        );
      }
    } else if (fromBed.wardId) {
      const counts = {};
      const addDelta = (s, d) => {
        const k = statField(s);
        counts[k] = (counts[k] || 0) + d;
      };
      addDelta(fromOldStatus, -1);
      addDelta("cleaning", 1);
      addDelta(toOldStatus, -1);
      addDelta("occupied", 1);
      const delta = { updatedAt: FieldValue.serverTimestamp() };
      for (const [k, v] of Object.entries(counts)) {
        if (v !== 0) delta[k] = FieldValue.increment(v);
      }
      tx.set(adminDb.collection("wardStats").doc(fromBed.wardId), delta, { merge: true });
    }
    if (toOldStatus !== "cleaning") {
      tx.set(
        adminDb.collection("hospitalStats").doc("census"),
        { [statField(toOldStatus)]: FieldValue.increment(-1), cleaning: FieldValue.increment(1), updatedAt: FieldValue.serverTimestamp() },
        { merge: true }
      );
    }
    const encId = data.encounterId || fromBed.encounterId;
    if (encId) {
      tx.set(
        adminDb.collection("encounters").doc(encId),
        { bedId: data.toBedId, bedLabel: toBed.label, wardId: toBed.wardId || null, departmentId: toBed.departmentId, updatedAt: FieldValue.serverTimestamp() },
        { merge: true }
      );
    }
    const patId = data.patientId || fromBed.patientId;
    if (patId) {
      tx.set(
        adminDb.collection("patients").doc(patId),
        { bedId: data.toBedId, bed: toBed.label, updatedAt: FieldValue.serverTimestamp() },
        { merge: true }
      );
    }
    tx.set(historyRef, {
      action: "TRANSFER",
      fromBedId: data.fromBedId,
      fromBedLabel: fromBed.label,
      toBedId: data.toBedId,
      toBedLabel: toBed.label,
      wardId: toBed.wardId || null,
      departmentId: toBed.departmentId,
      patientId: patId || null,
      encounterId: encId || null,
      uhid: data.uhid || fromBed.uhid || null,
      patientName: data.patientName,
      reason: data.reason,
      actorUid: caller.uid,
      actorName: caller.name,
      requestId: ctx.requestId,
      createdAt: FieldValue.serverTimestamp()
    });
    return { fromBedLabel: fromBed.label, toBedLabel: toBed.label, departmentId: toBed.departmentId };
  });
  await writeAuditLog(adminDb, {
    departmentId: res.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "BED_TRANSFERRED",
    entity: "beds",
    entityId: data.toBedId,
    requestId: ctx.requestId,
    uhid: data.uhid || null,
    encounterId: data.encounterId || null,
    patientId: data.patientId || null,
    patientName: data.patientName,
    details: `Transferred ${data.patientName}: ${res.fromBedLabel} -> ${res.toBedLabel} (${data.reason})`
  });
  return res;
}
async function handleReleaseBed(raw, ctx) {
  const caller = await requireActiveUser(ctx, { requiredPermission: "beds.release" });
  const data = parseInput(releaseBedSchema, raw);
  const { adminDb } = ensureAdmin();
  const bedRef = adminDb.collection("beds").doc(data.bedId);
  const historyRef = adminDb.collection("bedHistory").doc();
  const res = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(bedRef);
    if (!snap.exists) throw new RpcError("not-found", "Bed not found.");
    const bed = snap.data();
    if (caller.role !== "superAdmin" && caller.departmentId !== bed.departmentId) {
      throw new RpcError("permission-denied", "Cannot release beds outside your department.");
    }
    const oldStatus = normalizeBedStatus(bed.status);
    const nextStatus = data.nextStatus;
    tx.update(bedRef, {
      status: nextStatus,
      patientId: null,
      encounterId: null,
      uhid: null,
      patientName: null,
      triage: null,
      updatedAt: FieldValue.serverTimestamp()
    });
    if (oldStatus !== nextStatus) {
      if (bed.wardId) {
        tx.set(
          adminDb.collection("wardStats").doc(bed.wardId),
          {
            [statField(oldStatus)]: FieldValue.increment(-1),
            [statField(nextStatus)]: FieldValue.increment(1),
            updatedAt: FieldValue.serverTimestamp()
          },
          { merge: true }
        );
      }
      tx.set(
        adminDb.collection("hospitalStats").doc("census"),
        {
          [statField(oldStatus)]: FieldValue.increment(-1),
          [statField(nextStatus)]: FieldValue.increment(1),
          updatedAt: FieldValue.serverTimestamp()
        },
        { merge: true }
      );
    }
    tx.set(historyRef, {
      action: "RELEASE",
      bedId: data.bedId,
      bedLabel: bed.label,
      wardId: bed.wardId || null,
      departmentId: bed.departmentId,
      patientId: bed.patientId || null,
      encounterId: bed.encounterId || null,
      uhid: bed.uhid || null,
      patientName: bed.patientName || null,
      nextStatus,
      reason: data.reason,
      actorUid: caller.uid,
      actorName: caller.name,
      requestId: ctx.requestId,
      createdAt: FieldValue.serverTimestamp()
    });
    return { bedId: data.bedId, bedLabel: bed.label, status: nextStatus, departmentId: bed.departmentId };
  });
  await writeAuditLog(adminDb, {
    departmentId: res.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "BED_RELEASED",
    entity: "beds",
    entityId: data.bedId,
    requestId: ctx.requestId,
    details: `Released ${res.bedLabel} -> ${res.status} (${data.reason})`
  });
  return res;
}
async function handleSetBedStatus(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant", "staff", "pg"] });
  const data = parseInput(setBedStatusSchema, raw);
  const { adminDb } = ensureAdmin();
  const bedRef = adminDb.collection("beds").doc(data.bedId);
  const res = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(bedRef);
    if (!snap.exists) throw new RpcError("not-found", "Bed not found.");
    const bed = snap.data();
    if (caller.role !== "superAdmin" && caller.departmentId !== bed.departmentId) {
      throw new RpcError("permission-denied", "Cannot update bed status outside your department.");
    }
    const oldStatus = normalizeBedStatus(bed.status);
    if (oldStatus === "occupied" && data.status !== "occupied" && bed.patientId) {
      throw new RpcError("failed-precondition", "Bed is occupied. Use releaseBed or transferBed first.");
    }
    const updates = {
      status: data.status,
      updatedAt: FieldValue.serverTimestamp()
    };
    if (data.isolationFlag !== void 0) updates.isolationFlag = data.isolationFlag;
    tx.update(bedRef, updates);
    if (oldStatus !== data.status) {
      if (bed.wardId) {
        tx.set(
          adminDb.collection("wardStats").doc(bed.wardId),
          {
            [statField(oldStatus)]: FieldValue.increment(-1),
            [statField(data.status)]: FieldValue.increment(1),
            updatedAt: FieldValue.serverTimestamp()
          },
          { merge: true }
        );
      }
      tx.set(
        adminDb.collection("hospitalStats").doc("census"),
        {
          [statField(oldStatus)]: FieldValue.increment(-1),
          [statField(data.status)]: FieldValue.increment(1),
          updatedAt: FieldValue.serverTimestamp()
        },
        { merge: true }
      );
    }
    tx.set(adminDb.collection("bedHistory").doc(), {
      action: "STATUS_CHANGE",
      bedId: data.bedId,
      bedLabel: bed.label,
      wardId: bed.wardId || null,
      departmentId: bed.departmentId,
      fromStatus: oldStatus,
      toStatus: data.status,
      isolationFlag: data.isolationFlag ?? bed.isolationFlag ?? false,
      reason: data.reason,
      actorUid: caller.uid,
      actorName: caller.name,
      requestId: ctx.requestId,
      createdAt: FieldValue.serverTimestamp()
    });
    return { bedId: data.bedId, status: data.status, departmentId: bed.departmentId, label: bed.label };
  });
  await writeAuditLog(adminDb, {
    departmentId: res.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "BED_STATUS_CHANGED",
    entity: "beds",
    entityId: data.bedId,
    requestId: ctx.requestId,
    details: `Set ${res.label} to ${data.status}${data.reason ? ` (${data.reason})` : ""}`
  });
  return res;
}

// api/_lib/attachments.ts
import crypto3 from "node:crypto";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectsCommand,
  ListObjectVersionsCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
var MB = 1024 * 1024;
var CATEGORY_MAX_BYTES = {
  "DICOM Export": 150 * MB,
  "CT/MRI": 100 * MB,
  "X-Ray": 30 * MB,
  USG: 30 * MB,
  "Lab Report": 20 * MB,
  "Discharge Summary": 20 * MB,
  "MLC/Police Document": 20 * MB,
  "Referral Letter": 15 * MB,
  "Consent Form": 15 * MB,
  ECG: 15 * MB,
  Prescription: 10 * MB,
  "Medication Chart": 10 * MB,
  "Diagnosis/Clinical Photo": 10 * MB,
  "ID/Insurance": 10 * MB,
  Other: 15 * MB
};
var EXT_TO_MIME = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heic",
  pdf: "application/pdf",
  dcm: "application/dicom",
  zip: "application/zip"
};
var MAX_ACTIVE_ATTACHMENTS = 50;
var EDIT_REPLACE_WINDOW_MS = 60 * 60 * 1e3;
var DELETE_WINDOW_MS = 30 * 60 * 1e3;
function createS3Client() {
  const bucket = String(process.env.S3_BUCKET || "").trim();
  const region = String(process.env.S3_REGION || "ap-south-1").trim();
  const accessKeyId = String(process.env.AWS_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = String(process.env.AWS_SECRET_ACCESS_KEY || "").trim();
  const kmsKeyId = String(process.env.S3_KMS_KEY_ID || "").trim();
  if (!bucket || !accessKeyId || !secretAccessKey) {
    throw new RpcError(
      "failed-precondition",
      "AWS S3 environment variables (S3_BUCKET, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY) are not configured."
    );
  }
  return {
    bucket,
    region,
    kmsKeyId,
    client: new S3Client({
      region,
      followRegionRedirects: true,
      credentials: { accessKeyId, secretAccessKey }
    })
  };
}
function encryptionParams(kmsKeyId) {
  if (kmsKeyId) {
    return { ServerSideEncryption: "aws:kms", SSEKMSKeyId: kmsKeyId };
  }
  return {};
}
function sanitizeFileName(rawName) {
  const base = String(rawName || "file").trim().replace(/[/\\?%*:|"<>]/g, "_").replace(/[^a-zA-Z0-9._-]/g, "_");
  return base.slice(0, 120) || "report";
}
function slugCategory(category) {
  return category.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "other";
}
function buildS3Key(params) {
  const env = getDeployEnv();
  const safeUhid = params.uhid.replace(/[^a-zA-Z0-9_-]/g, "_");
  const safeEnc = params.encounterId.replace(/[^a-zA-Z0-9_-]/g, "_");
  const cat = slugCategory(params.category);
  const id = crypto3.randomUUID();
  return `${env}/${safeUhid}/${safeEnc}/${cat}/${id}${params.ext ? `.${params.ext}` : ""}`;
}
function resolveCanonicalMime(fileName, claimedMime) {
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  const canonical = EXT_TO_MIME[ext];
  if (!canonical) {
    throw new RpcError(
      "invalid-argument",
      "Unsupported file extension. Allowed: jpg, jpeg, png, webp, heic, pdf, dcm, zip."
    );
  }
  const normalizedClaim = String(claimedMime || "").toLowerCase().trim();
  if (normalizedClaim) {
    const isCompatible = normalizedClaim === canonical || canonical === "image/jpeg" && normalizedClaim === "image/jpg" || canonical === "image/heic" && normalizedClaim === "image/heif" || canonical === "application/dicom" && (normalizedClaim === "application/octet-stream" || normalizedClaim === "application/dicom") || canonical === "application/zip" && normalizedClaim.includes("zip") || canonical.startsWith("image/") && normalizedClaim.startsWith("image/");
    if (!isCompatible) {
      throw new RpcError("invalid-argument", "File extension does not match its content type.");
    }
  }
  return { mime: canonical, ext };
}
function assertCategorySize(category, sizeBytes) {
  const limit = CATEGORY_MAX_BYTES[category] || 15 * MB;
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > limit) {
    throw new RpcError(
      "invalid-argument",
      `File size exceeds limit for "${category}" (max ${Math.round(limit / MB)} MB).`
    );
  }
}
async function runVirusScanHook(_s3Key, _mimeType) {
  return { status: "clean" };
}
async function loadAndAuthorizePatient(patientId, caller) {
  const { adminDb } = ensureAdmin();
  const snap = await adminDb.collection("patients").doc(patientId).get();
  if (!snap.exists) throw new RpcError("not-found", "Patient record not found.");
  const p = snap.data();
  if (p.isDeleted) throw new RpcError("not-found", "Patient record has been deleted.");
  if (caller.role !== "superAdmin" && caller.departmentId !== p.departmentId) {
    throw new RpcError("permission-denied", "Cross-department patient access denied.");
  }
  return { patientData: p };
}
function assertCanModifyAttachment(caller, patientData, attData, mode) {
  if (caller.role === "superAdmin") return;
  if (caller.role === "hod") {
    if (caller.departmentId !== patientData.departmentId) {
      throw new RpcError("permission-denied", "HOD cannot modify another department attachment.");
    }
    return;
  }
  if (patientData.isClosed) {
    throw new RpcError("failed-precondition", "Case is closed. Staff cannot modify attachments.");
  }
  if (attData.uploadedBy?.uid !== caller.uid) {
    throw new RpcError("permission-denied", "Users can only modify their own uploads.");
  }
  const uploadedMs = attData.uploadedAt?.toDate ? attData.uploadedAt.toDate().getTime() : 0;
  const limitMs = mode === "delete" ? DELETE_WINDOW_MS : EDIT_REPLACE_WINDOW_MS;
  const mins = mode === "delete" ? 30 : 60;
  if (uploadedMs === 0 || Date.now() - uploadedMs > limitMs) {
    throw new RpcError(
      "permission-denied",
      `Time window expired (${mins} minutes after upload). Ask HOD to perform this change.`
    );
  }
}
async function verifyS3ObjectExists(key) {
  const { client, bucket } = createS3Client();
  try {
    const res = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return { exists: true, contentLength: Number(res.ContentLength || 0) };
  } catch {
    return { exists: false, contentLength: 0 };
  }
}
async function appendPatientTimelineAndActivity(params) {
  const { adminDb } = ensureAdmin();
  await Promise.all([
    adminDb.collection("patients").doc(params.patientId).collection("notes").add({
      text: params.noteText,
      author: `${params.caller.name} (${params.caller.designation || params.caller.role})`,
      createdBy: params.caller.uid,
      createdAt: FieldValue.serverTimestamp()
    }),
    adminDb.collection("activity").add({
      departmentId: params.departmentId,
      text: params.activityText,
      authorName: params.caller.name,
      patientId: params.patientId,
      patientName: params.patientName,
      patientER: params.erNumber || null,
      uhid: params.uhid || null,
      type: "attachment",
      actorUid: params.caller.uid,
      createdAt: FieldValue.serverTimestamp()
    }),
    adminDb.collection("patients").doc(params.patientId).update({ updatedAt: FieldValue.serverTimestamp() })
  ]);
}
async function handleGetUploadUrl(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant", "pg", "staff"] });
  await enforceRateLimit(caller.uid, "getUploadUrl", 40, 60);
  const data = parseInput(getUploadUrlSchema, raw);
  const { adminDb } = ensureAdmin();
  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  if ((caller.role === "staff" || caller.role === "pg") && patientData.isClosed) {
    throw new RpcError("failed-precondition", "Case is closed. Cannot add attachments.");
  }
  assertCategorySize(data.category, data.sizeBytes);
  const sanitized = sanitizeFileName(data.fileName);
  const { mime: verifiedMime, ext } = resolveCanonicalMime(sanitized, data.mimeType);
  const activeCount = await adminDb.collection("patients").doc(data.patientId).collection("attachments").where("status", "==", "active").count().get();
  if (activeCount.data().count >= MAX_ACTIVE_ATTACHMENTS) {
    throw new RpcError("resource-exhausted", `Maximum ${MAX_ACTIVE_ATTACHMENTS} active attachments reached.`);
  }
  const effectiveUhid = data.uhid || patientData.uhid || data.patientId;
  const effectiveEncounterId = data.encounterId || patientData.encounterId || data.patientId;
  const attRef = adminDb.collection("patients").doc(data.patientId).collection("attachments").doc();
  const s3Key = buildS3Key({ uhid: effectiveUhid, encounterId: effectiveEncounterId, category: data.category, ext });
  const thumbKey = data.hasThumb && verifiedMime.startsWith("image/") && data.thumbSizeBytes > 0 ? buildS3Key({ uhid: effectiveUhid, encounterId: effectiveEncounterId, category: `${data.category}-thumb`, ext: "webp" }) : null;
  await attRef.set({
    attachmentId: attRef.id,
    patientId: data.patientId,
    uhid: effectiveUhid,
    encounterId: effectiveEncounterId,
    departmentId: patientData.departmentId,
    category: data.category,
    title: sanitized,
    note: "",
    reportDate: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
    s3Key,
    thumbKey,
    fileName: sanitized,
    mimeType: verifiedMime,
    sizeBytes: data.sizeBytes,
    encryption: process.env.S3_KMS_KEY_ID?.trim() ? "aws:kms" : "bucket-default",
    virusScanStatus: "pending",
    version: 1,
    versionHistory: [],
    tags: [],
    status: "pending",
    uploadedBy: { uid: caller.uid, name: caller.name },
    uploadedAt: FieldValue.serverTimestamp(),
    updatedBy: null,
    updatedAt: FieldValue.serverTimestamp(),
    deletedBy: null,
    deletedAt: null,
    deleteReason: null
  });
  const { client, bucket, kmsKeyId } = createS3Client();
  const uploadUrl = await getSignedUrl(
    client,
    new PutObjectCommand({ Bucket: bucket, Key: s3Key, ContentType: verifiedMime, ...encryptionParams(kmsKeyId) }),
    { expiresIn: 600 }
  );
  const thumbUploadUrl = thumbKey ? await getSignedUrl(
    client,
    new PutObjectCommand({ Bucket: bucket, Key: thumbKey, ContentType: "image/webp", ...encryptionParams(kmsKeyId) }),
    { expiresIn: 600 }
  ) : null;
  await writeAuditLog(adminDb, {
    departmentId: patientData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "ATTACHMENT_UPLOAD_URL_ISSUED",
    entity: `patients/${data.patientId}/attachments`,
    entityId: attRef.id,
    requestId: ctx.requestId,
    uhid: effectiveUhid,
    encounterId: effectiveEncounterId,
    patientId: data.patientId,
    patientName: patientData.demographics?.name,
    patientER: patientData.erNumber,
    details: `Issued presigned KMS PUT URL for ${sanitized} (${data.category})`
  });
  return {
    attachmentId: attRef.id,
    uploadUrl,
    thumbUploadUrl,
    s3Key: caller.role === "superAdmin" ? s3Key : void 0
  };
}
async function handleRelayUpload(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant", "pg", "staff"] });
  const data = parseInput(relayUploadSchema, raw);
  const { adminDb } = ensureAdmin();
  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  const attRef = adminDb.collection("patients").doc(data.patientId).collection("attachments").doc(data.attachmentId);
  const attSnap = await attRef.get();
  if (!attSnap.exists) throw new RpcError("not-found", "Attachment slot not found.");
  const att = attSnap.data();
  if ((caller.role === "staff" || caller.role === "pg") && att.uploadedBy?.uid !== caller.uid && !data.isReplace) {
    throw new RpcError("permission-denied", "Cannot upload to another user slot.");
  }
  if (data.isReplace) assertCanModifyAttachment(caller, patientData, att, "replace");
  else if (att.status !== "pending") throw new RpcError("failed-precondition", "Attachment is not pending.");
  const targetKey = data.isReplace ? att.pendingReplace?.s3Key : att.s3Key;
  const targetThumbKey = data.isReplace ? att.pendingReplace?.thumbKey : att.thumbKey;
  const targetMime = data.isReplace ? att.pendingReplace?.mimeType : att.mimeType;
  if (!targetKey) throw new RpcError("failed-precondition", "Missing S3 target key.");
  const mainBuffer = Buffer.from(data.fileBase64, "base64");
  if (mainBuffer.byteLength === 0 || mainBuffer.byteLength > 4 * MB) {
    throw new RpcError("invalid-argument", "Relay upload supports files up to 3 MB; use multipart upload for larger files.");
  }
  const { client, bucket, kmsKeyId } = createS3Client();
  await client.send(
    new PutObjectCommand({ Bucket: bucket, Key: targetKey, Body: mainBuffer, ContentType: targetMime, ...encryptionParams(kmsKeyId) })
  );
  if (targetThumbKey && data.thumbBase64) {
    try {
      const thumbBuf = Buffer.from(data.thumbBase64, "base64");
      if (thumbBuf.byteLength > 0 && thumbBuf.byteLength <= MB) {
        await client.send(
          new PutObjectCommand({ Bucket: bucket, Key: targetThumbKey, Body: thumbBuf, ContentType: "image/webp", ...encryptionParams(kmsKeyId) })
        );
      }
    } catch {
    }
  }
  return { uploaded: true, attachmentId: data.attachmentId };
}
async function handleInitMultipartUpload(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant", "pg", "staff"] });
  await enforceRateLimit(caller.uid, "initMultipartUpload", 20, 60);
  const data = parseInput(initMultipartUploadSchema, raw);
  const { adminDb } = ensureAdmin();
  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  assertCategorySize(data.category, data.sizeBytes);
  const sanitized = sanitizeFileName(data.fileName);
  const { mime: verifiedMime, ext } = resolveCanonicalMime(sanitized, data.mimeType);
  const effectiveUhid = data.uhid || patientData.uhid || data.patientId;
  const effectiveEncounterId = data.encounterId || patientData.encounterId || data.patientId;
  const attRef = adminDb.collection("patients").doc(data.patientId).collection("attachments").doc();
  const s3Key = buildS3Key({ uhid: effectiveUhid, encounterId: effectiveEncounterId, category: data.category, ext });
  const { client, bucket, kmsKeyId } = createS3Client();
  const mp = await client.send(
    new CreateMultipartUploadCommand({
      Bucket: bucket,
      Key: s3Key,
      ContentType: verifiedMime,
      ...encryptionParams(kmsKeyId)
    })
  );
  if (!mp.UploadId) throw new RpcError("internal", "Failed to initialize S3 multipart upload.");
  const partUrls = [];
  for (let partNumber = 1; partNumber <= data.partCount; partNumber++) {
    const url = await getSignedUrl(
      client,
      new UploadPartCommand({ Bucket: bucket, Key: s3Key, UploadId: mp.UploadId, PartNumber: partNumber }),
      { expiresIn: 600 }
    );
    partUrls.push({ partNumber, url });
  }
  await attRef.set({
    attachmentId: attRef.id,
    patientId: data.patientId,
    uhid: effectiveUhid,
    encounterId: effectiveEncounterId,
    departmentId: patientData.departmentId,
    category: data.category,
    title: sanitized,
    note: "",
    reportDate: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
    s3Key,
    thumbKey: null,
    fileName: sanitized,
    mimeType: verifiedMime,
    sizeBytes: data.sizeBytes,
    multipartUploadId: mp.UploadId,
    encryption: kmsKeyId ? "aws:kms" : "bucket-default",
    virusScanStatus: "pending",
    version: 1,
    versionHistory: [],
    tags: [],
    status: "pending",
    uploadedBy: { uid: caller.uid, name: caller.name },
    uploadedAt: FieldValue.serverTimestamp(),
    updatedBy: null,
    updatedAt: FieldValue.serverTimestamp(),
    deletedBy: null,
    deletedAt: null,
    deleteReason: null
  });
  await writeAuditLog(adminDb, {
    departmentId: patientData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "ATTACHMENT_MULTIPART_INIT",
    entity: `patients/${data.patientId}/attachments`,
    entityId: attRef.id,
    requestId: ctx.requestId,
    uhid: effectiveUhid,
    encounterId: effectiveEncounterId,
    details: `Started multipart upload (${data.partCount} parts, ${data.sizeBytes} bytes) for ${sanitized}`
  });
  return { attachmentId: attRef.id, uploadId: mp.UploadId, partUrls };
}
async function handleCompleteMultipartUpload(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant", "pg", "staff"] });
  const data = parseInput(completeMultipartUploadSchema, raw);
  const { adminDb } = ensureAdmin();
  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  const attRef = adminDb.collection("patients").doc(data.patientId).collection("attachments").doc(data.attachmentId);
  const attSnap = await attRef.get();
  if (!attSnap.exists) throw new RpcError("not-found", "Attachment slot not found.");
  const att = attSnap.data();
  const { client, bucket } = createS3Client();
  await client.send(
    new CompleteMultipartUploadCommand({
      Bucket: bucket,
      Key: att.s3Key,
      UploadId: data.uploadId,
      MultipartUpload: {
        Parts: data.parts.slice().sort((a, b) => a.partNumber - b.partNumber).map((p) => ({ PartNumber: p.partNumber, ETag: p.etag }))
      }
    })
  );
  const scan = await runVirusScanHook(att.s3Key, att.mimeType);
  const finalTitle = data.title || att.fileName;
  const reportDate = data.reportDate || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  await attRef.update({
    status: scan.status === "infected" ? "quarantined" : "active",
    virusScanStatus: scan.status,
    title: finalTitle,
    note: data.note,
    reportDate,
    tags: data.tags,
    multipartUploadId: FieldValue.delete(),
    updatedBy: { uid: caller.uid, name: caller.name },
    updatedAt: FieldValue.serverTimestamp()
  });
  await appendPatientTimelineAndActivity({
    patientId: data.patientId,
    departmentId: patientData.departmentId,
    patientName: patientData.demographics?.name || "Patient",
    erNumber: patientData.erNumber,
    uhid: att.uhid,
    caller,
    noteText: `Uploaded ${att.category} (multipart): "${finalTitle}"`,
    activityText: `added ${att.category} ("${finalTitle}")`
  });
  await writeAuditLog(adminDb, {
    departmentId: patientData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "ATTACHMENT_MULTIPART_COMPLETED",
    entity: `patients/${data.patientId}/attachments`,
    entityId: data.attachmentId,
    requestId: ctx.requestId,
    uhid: att.uhid,
    encounterId: att.encounterId,
    after: { title: finalTitle, category: att.category, virusScanStatus: scan.status }
  });
  return { attachmentId: data.attachmentId, status: scan.status === "infected" ? "quarantined" : "active" };
}
async function handleAbortMultipartUpload(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(abortMultipartUploadSchema, raw);
  const { adminDb } = ensureAdmin();
  await loadAndAuthorizePatient(data.patientId, caller);
  const attRef = adminDb.collection("patients").doc(data.patientId).collection("attachments").doc(data.attachmentId);
  const attSnap = await attRef.get();
  if (!attSnap.exists) return { aborted: true };
  const att = attSnap.data();
  try {
    const { client, bucket } = createS3Client();
    await client.send(new AbortMultipartUploadCommand({ Bucket: bucket, Key: att.s3Key, UploadId: data.uploadId }));
  } catch {
  }
  await attRef.delete();
  return { aborted: true };
}
async function handleConfirmUpload(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant", "pg", "staff"] });
  const data = parseInput(confirmUploadSchema, raw);
  const { adminDb } = ensureAdmin();
  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  const attRef = adminDb.collection("patients").doc(data.patientId).collection("attachments").doc(data.attachmentId);
  const attSnap = await attRef.get();
  if (!attSnap.exists) throw new RpcError("not-found", "Attachment document not found.");
  const att = attSnap.data();
  if ((caller.role === "staff" || caller.role === "pg") && att.uploadedBy?.uid !== caller.uid) {
    throw new RpcError("permission-denied", "Cannot confirm another user upload.");
  }
  if (att.status !== "pending") throw new RpcError("failed-precondition", "Attachment is already confirmed.");
  const head = await verifyS3ObjectExists(att.s3Key);
  if (!head.exists) throw new RpcError("failed-precondition", "Uploaded object not found in private S3 bucket.");
  if (Math.abs(head.contentLength - Number(att.sizeBytes)) > 64) {
    throw new RpcError("failed-precondition", "Uploaded object size mismatch.");
  }
  const scan = await runVirusScanHook(att.s3Key, att.mimeType);
  const finalTitle = data.title || att.fileName;
  const reportDate = data.reportDate || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  await attRef.update({
    status: scan.status === "infected" ? "quarantined" : "active",
    virusScanStatus: scan.status,
    title: finalTitle,
    note: data.note,
    reportDate,
    tags: data.tags,
    updatedBy: { uid: caller.uid, name: caller.name },
    updatedAt: FieldValue.serverTimestamp()
  });
  await appendPatientTimelineAndActivity({
    patientId: data.patientId,
    departmentId: patientData.departmentId,
    patientName: patientData.demographics?.name || "Patient",
    erNumber: patientData.erNumber,
    uhid: att.uhid,
    caller,
    noteText: `Uploaded ${att.category}: "${finalTitle}" (Report Date: ${reportDate})${data.note ? ` \u2014 ${data.note}` : ""}.`,
    activityText: `added ${att.category} ("${finalTitle}") for ${patientData.demographics?.name}`
  });
  await writeAuditLog(adminDb, {
    departmentId: patientData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "ATTACHMENT_CONFIRMED",
    entity: `patients/${data.patientId}/attachments`,
    entityId: data.attachmentId,
    requestId: ctx.requestId,
    uhid: att.uhid,
    encounterId: att.encounterId,
    patientId: data.patientId,
    patientName: patientData.demographics?.name,
    patientER: patientData.erNumber,
    after: { title: finalTitle, category: att.category, reportDate, virusScanStatus: scan.status }
  });
  return { attachmentId: data.attachmentId, status: scan.status === "infected" ? "quarantined" : "active" };
}
async function handleGetViewUrl(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant", "pg", "staff"] });
  const data = parseInput(getViewUrlSchema, raw);
  const { adminDb } = ensureAdmin();
  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  const attSnap = await adminDb.collection("patients").doc(data.patientId).collection("attachments").doc(data.attachmentId).get();
  if (!attSnap.exists) throw new RpcError("not-found", "Attachment not found.");
  const att = attSnap.data();
  if (att.status === "deleted" && caller.role !== "superAdmin" && caller.role !== "hod") {
    throw new RpcError("permission-denied", "Deleted attachment cannot be viewed.");
  }
  if (att.status === "pending") throw new RpcError("failed-precondition", "Attachment upload is still pending.");
  let targetKey = att.s3Key;
  let targetFileName = att.fileName;
  if (data.thumb && att.thumbKey && !data.version) {
    targetKey = att.thumbKey;
  } else if (data.version && data.version !== att.version) {
    const hist = (att.versionHistory || []).find((v) => Number(v.version) === data.version);
    if (!hist) throw new RpcError("not-found", `Version v${data.version} not found.`);
    targetKey = hist.s3Key;
    targetFileName = hist.fileName || att.fileName;
  }
  const { client, bucket } = createS3Client();
  const viewUrl = await getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: bucket,
      Key: targetKey,
      ResponseContentDisposition: data.download ? `attachment; filename="${String(targetFileName).replace(/"/g, "")}"` : void 0
    }),
    { expiresIn: 600 }
  );
  await writeAuditLog(adminDb, {
    departmentId: patientData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: data.download ? "ATTACHMENT_DOWNLOADED" : data.thumb ? "ATTACHMENT_THUMB_VIEWED" : "ATTACHMENT_VIEWED",
    entity: `patients/${data.patientId}/attachments`,
    entityId: data.attachmentId,
    requestId: ctx.requestId,
    uhid: att.uhid || null,
    encounterId: att.encounterId || null,
    patientId: data.patientId,
    patientName: patientData.demographics?.name,
    patientER: patientData.erNumber,
    details: `${data.download ? "Downloaded" : data.thumb ? "Previewed" : "Viewed"} ${att.category} "${att.title}"`
  });
  return { viewUrl, expiresIn: 600 };
}
async function handleUpdateAttachmentMeta(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(updateAttachmentMetaSchema, raw);
  const { adminDb } = ensureAdmin();
  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  const attRef = adminDb.collection("patients").doc(data.patientId).collection("attachments").doc(data.attachmentId);
  const attSnap = await attRef.get();
  if (!attSnap.exists) throw new RpcError("not-found", "Attachment not found.");
  const att = attSnap.data();
  if (att.status !== "active") throw new RpcError("failed-precondition", "Only active attachments can be edited.");
  assertCanModifyAttachment(caller, patientData, att, "edit");
  const after = { category: data.category, title: data.title, note: data.note, reportDate: data.reportDate || att.reportDate, tags: data.tags };
  await attRef.update({ ...after, updatedBy: { uid: caller.uid, name: caller.name }, updatedAt: FieldValue.serverTimestamp() });
  await appendPatientTimelineAndActivity({
    patientId: data.patientId,
    departmentId: patientData.departmentId,
    patientName: patientData.demographics?.name || "Patient",
    erNumber: patientData.erNumber,
    uhid: att.uhid,
    caller,
    noteText: `Updated attachment metadata for "${after.title}" (${after.category}).`,
    activityText: `edited ${after.category} ("${after.title}")`
  });
  await writeAuditLog(adminDb, {
    departmentId: patientData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "ATTACHMENT_METADATA_UPDATED",
    entity: `patients/${data.patientId}/attachments`,
    entityId: data.attachmentId,
    requestId: ctx.requestId,
    uhid: att.uhid,
    encounterId: att.encounterId,
    after
  });
  return { attachmentId: data.attachmentId, updated: true };
}
async function handleGetReplaceUrl(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(getReplaceUrlSchema, raw);
  const { adminDb } = ensureAdmin();
  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  const attRef = adminDb.collection("patients").doc(data.patientId).collection("attachments").doc(data.attachmentId);
  const attSnap = await attRef.get();
  if (!attSnap.exists) throw new RpcError("not-found", "Attachment not found.");
  const att = attSnap.data();
  if (att.status !== "active") throw new RpcError("failed-precondition", "Only active attachments can be replaced.");
  assertCanModifyAttachment(caller, patientData, att, "replace");
  assertCategorySize(att.category, data.sizeBytes);
  const sanitized = sanitizeFileName(data.fileName);
  const { mime: verifiedMime, ext } = resolveCanonicalMime(sanitized, data.mimeType);
  const nextVersion = Number(att.version || 1) + 1;
  const nextS3Key = buildS3Key({ uhid: att.uhid || data.patientId, encounterId: att.encounterId || data.patientId, category: att.category, ext });
  const nextThumbKey = data.hasThumb && verifiedMime.startsWith("image/") && data.thumbSizeBytes > 0 ? buildS3Key({ uhid: att.uhid || data.patientId, encounterId: att.encounterId || data.patientId, category: `${att.category}-thumb`, ext: "webp" }) : null;
  await attRef.update({
    pendingReplace: {
      version: nextVersion,
      s3Key: nextS3Key,
      thumbKey: nextThumbKey,
      fileName: sanitized,
      mimeType: verifiedMime,
      sizeBytes: data.sizeBytes,
      requestedBy: { uid: caller.uid, name: caller.name },
      requestedAt: (/* @__PURE__ */ new Date()).toISOString()
    }
  });
  const { client, bucket, kmsKeyId } = createS3Client();
  const uploadUrl = await getSignedUrl(
    client,
    new PutObjectCommand({ Bucket: bucket, Key: nextS3Key, ContentType: verifiedMime, ...encryptionParams(kmsKeyId) }),
    { expiresIn: 600 }
  );
  const thumbUploadUrl = nextThumbKey ? await getSignedUrl(
    client,
    new PutObjectCommand({ Bucket: bucket, Key: nextThumbKey, ContentType: "image/webp", ...encryptionParams(kmsKeyId) }),
    { expiresIn: 600 }
  ) : null;
  return { attachmentId: data.attachmentId, nextVersion, uploadUrl, thumbUploadUrl };
}
async function handleConfirmReplace(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(confirmReplaceSchema, raw);
  const { adminDb } = ensureAdmin();
  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  const attRef = adminDb.collection("patients").doc(data.patientId).collection("attachments").doc(data.attachmentId);
  const attSnap = await attRef.get();
  if (!attSnap.exists) throw new RpcError("not-found", "Attachment not found.");
  const att = attSnap.data();
  assertCanModifyAttachment(caller, patientData, att, "replace");
  const pending = att.pendingReplace;
  if (!pending?.s3Key) throw new RpcError("failed-precondition", "No pending replacement found.");
  const head = await verifyS3ObjectExists(pending.s3Key);
  if (!head.exists) throw new RpcError("failed-precondition", "Replacement object not found in S3.");
  const previousEntry = {
    version: Number(att.version || 1),
    s3Key: att.s3Key,
    thumbKey: att.thumbKey || null,
    fileName: att.fileName,
    mimeType: att.mimeType,
    sizeBytes: att.sizeBytes,
    replacedAt: (/* @__PURE__ */ new Date()).toISOString(),
    replacedBy: { uid: caller.uid, name: caller.name }
  };
  await attRef.update({
    s3Key: pending.s3Key,
    thumbKey: pending.thumbKey || null,
    fileName: pending.fileName,
    mimeType: pending.mimeType,
    sizeBytes: pending.sizeBytes,
    version: pending.version,
    versionHistory: [...att.versionHistory || [], previousEntry],
    pendingReplace: FieldValue.delete(),
    updatedBy: { uid: caller.uid, name: caller.name },
    updatedAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: patientData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "ATTACHMENT_REPLACED",
    entity: `patients/${data.patientId}/attachments`,
    entityId: data.attachmentId,
    requestId: ctx.requestId,
    uhid: att.uhid,
    encounterId: att.encounterId,
    details: `Replaced attachment "${att.title}" with v${pending.version}`
  });
  return { attachmentId: data.attachmentId, version: pending.version };
}
async function handleDeleteAttachment(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(deleteAttachmentSchema, raw);
  const { adminDb } = ensureAdmin();
  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  const attRef = adminDb.collection("patients").doc(data.patientId).collection("attachments").doc(data.attachmentId);
  const attSnap = await attRef.get();
  if (!attSnap.exists) throw new RpcError("not-found", "Attachment not found.");
  const att = attSnap.data();
  if (att.status === "deleted") throw new RpcError("failed-precondition", "Attachment is already deleted.");
  assertCanModifyAttachment(caller, patientData, att, "delete");
  await attRef.update({
    status: "deleted",
    deletedBy: { uid: caller.uid, name: caller.name },
    deletedAt: FieldValue.serverTimestamp(),
    deleteReason: data.reason,
    updatedBy: { uid: caller.uid, name: caller.name },
    updatedAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: patientData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "ATTACHMENT_SOFT_DELETED",
    entity: `patients/${data.patientId}/attachments`,
    entityId: data.attachmentId,
    requestId: ctx.requestId,
    uhid: att.uhid,
    encounterId: att.encounterId,
    after: { status: "deleted", deleteReason: data.reason }
  });
  return { attachmentId: data.attachmentId, status: "deleted" };
}
async function handleRestoreAttachment(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod"] });
  const data = parseInput(restoreAttachmentSchema, raw);
  const { adminDb } = ensureAdmin();
  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  const attRef = adminDb.collection("patients").doc(data.patientId).collection("attachments").doc(data.attachmentId);
  const attSnap = await attRef.get();
  if (!attSnap.exists) throw new RpcError("not-found", "Attachment not found.");
  const att = attSnap.data();
  if (att.status !== "deleted") throw new RpcError("failed-precondition", "Only deleted attachments can be restored.");
  await attRef.update({
    status: "active",
    deletedBy: null,
    deletedAt: null,
    deleteReason: null,
    updatedBy: { uid: caller.uid, name: caller.name },
    updatedAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: patientData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "ATTACHMENT_RESTORED",
    entity: `patients/${data.patientId}/attachments`,
    entityId: data.attachmentId,
    requestId: ctx.requestId,
    uhid: att.uhid,
    encounterId: att.encounterId
  });
  return { attachmentId: data.attachmentId, status: "active" };
}
async function handlePermanentlyDelete(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin"] });
  await enforceRateLimit(caller.uid, "permanentlyDelete", 15, 60);
  const data = parseInput(permanentlyDeleteSchema, raw);
  const { adminDb } = ensureAdmin();
  const { patientData } = await loadAndAuthorizePatient(data.patientId, caller);
  const attRef = adminDb.collection("patients").doc(data.patientId).collection("attachments").doc(data.attachmentId);
  const attSnap = await attRef.get();
  if (!attSnap.exists) throw new RpcError("not-found", "Attachment not found.");
  const att = attSnap.data();
  if (data.confirmFileName !== att.fileName) {
    throw new RpcError("invalid-argument", `Type "${att.fileName}" exactly to permanently delete.`);
  }
  const keysToDelete = Array.from(
    new Set(
      [
        att.s3Key,
        att.thumbKey,
        ...(att.versionHistory || []).flatMap((h) => [h.s3Key, h.thumbKey])
      ].filter(Boolean)
    )
  );
  const { client, bucket } = createS3Client();
  const objects = [];
  for (const key of keysToDelete) {
    try {
      const listed = await client.send(new ListObjectVersionsCommand({ Bucket: bucket, Prefix: key }));
      for (const v of listed.Versions || []) if (v.Key === key) objects.push({ Key: key, VersionId: v.VersionId });
      for (const dm of listed.DeleteMarkers || []) if (dm.Key === key) objects.push({ Key: key, VersionId: dm.VersionId });
    } catch {
      objects.push({ Key: key });
    }
  }
  if (objects.length === 0) keysToDelete.forEach((Key) => objects.push({ Key }));
  for (let i = 0; i < objects.length; i += 1e3) {
    await client.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: objects.slice(i, i + 1e3), Quiet: true } }));
  }
  await attRef.delete();
  await writeAuditLog(adminDb, {
    departmentId: patientData.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "ATTACHMENT_PERMANENTLY_DELETED",
    entity: `patients/${data.patientId}/attachments`,
    entityId: data.attachmentId,
    requestId: ctx.requestId,
    uhid: att.uhid,
    encounterId: att.encounterId,
    details: `Permanently purged "${att.fileName}" (${objects.length} S3 object versions)`
  });
  return { attachmentId: data.attachmentId, deletedVersions: objects.length, permanentlyDeleted: true };
}

// api/_lib/clinicalCore/signature.ts
import { z as z2 } from "zod";

// api/_lib/clinicalCore/masters.ts
var DRUG_MASTER = [
  { id: "drug-para-500", generic: "Paracetamol", brand: "Crocin / Dolo", strength: "500 mg", form: "Tablet", route: "PO", drugClass: "Analgesic", maxSingleDoseMg: 1e3, maxDailyDoseMg: 4e3, unitPrice: 2.5, gstPct: 12, reorderLevel: 500 },
  { id: "drug-amox-625", generic: "Amoxicillin + Clavulanate", brand: "Augmentin", strength: "625 mg", form: "Tablet", route: "PO", drugClass: "Penicillin", maxSingleDoseMg: 1e3, maxDailyDoseMg: 3e3, scheduleH1: true, unitPrice: 22, gstPct: 12, reorderLevel: 200 },
  { id: "drug-ceftr-1g", generic: "Ceftriaxone", brand: "Monocef", strength: "1 g", form: "Injection", route: "IV", drugClass: "Cephalosporin", maxSingleDoseMg: 2e3, maxDailyDoseMg: 4e3, scheduleH1: true, unitPrice: 68, gstPct: 12, reorderLevel: 150 },
  { id: "drug-azith-500", generic: "Azithromycin", brand: "Azee", strength: "500 mg", form: "Tablet", route: "PO", drugClass: "Macrolide", maxSingleDoseMg: 500, maxDailyDoseMg: 500, scheduleH1: true, unitPrice: 25, gstPct: 12, reorderLevel: 150 },
  { id: "drug-panto-40", generic: "Pantoprazole", brand: "Pan 40", strength: "40 mg", form: "Tablet", route: "PO", drugClass: "PPI", maxSingleDoseMg: 80, maxDailyDoseMg: 160, unitPrice: 12, gstPct: 12, reorderLevel: 300 },
  { id: "drug-asp-150", generic: "Aspirin", brand: "Ecosprin", strength: "150 mg", form: "Tablet", route: "PO", drugClass: "Antiplatelet", maxSingleDoseMg: 325, maxDailyDoseMg: 600, unitPrice: 1.5, gstPct: 12, reorderLevel: 400 },
  { id: "drug-clopi-75", generic: "Clopidogrel", brand: "Plavix", strength: "75 mg", form: "Tablet", route: "PO", drugClass: "Antiplatelet", maxSingleDoseMg: 300, maxDailyDoseMg: 300, unitPrice: 14, gstPct: 12, reorderLevel: 200 },
  { id: "drug-warf-5", generic: "Warfarin", brand: "Warf", strength: "5 mg", form: "Tablet", route: "PO", drugClass: "Anticoagulant", maxSingleDoseMg: 10, maxDailyDoseMg: 15, unitPrice: 6, gstPct: 12, reorderLevel: 100 },
  { id: "drug-ibu-400", generic: "Ibuprofen", brand: "Brufen", strength: "400 mg", form: "Tablet", route: "PO", drugClass: "NSAID", maxSingleDoseMg: 800, maxDailyDoseMg: 2400, unitPrice: 3, gstPct: 12, reorderLevel: 300 },
  { id: "drug-diclo-75", generic: "Diclofenac", brand: "Voveran", strength: "75 mg", form: "Injection", route: "IM", drugClass: "NSAID", maxSingleDoseMg: 75, maxDailyDoseMg: 150, unitPrice: 18, gstPct: 12, reorderLevel: 120 },
  { id: "drug-morph-10", generic: "Morphine Sulfate", brand: "Vermor", strength: "10 mg", form: "Injection", route: "IV", drugClass: "Opioid", maxSingleDoseMg: 15, maxDailyDoseMg: 60, narcotic: true, unitPrice: 95, gstPct: 12, reorderLevel: 30 },
  { id: "drug-fent-50", generic: "Fentanyl", brand: "Fendrop", strength: "50 mcg/mL", form: "Injection", route: "IV", drugClass: "Opioid", narcotic: true, unitPrice: 110, gstPct: 12, reorderLevel: 40 },
  { id: "drug-metf-500", generic: "Metformin", brand: "Glycomet", strength: "500 mg", form: "Tablet", route: "PO", drugClass: "Biguanide", maxSingleDoseMg: 1e3, maxDailyDoseMg: 2550, unitPrice: 3.5, gstPct: 12, reorderLevel: 350 },
  { id: "drug-amlo-5", generic: "Amlodipine", brand: "Amlong", strength: "5 mg", form: "Tablet", route: "PO", drugClass: "CCB", maxSingleDoseMg: 10, maxDailyDoseMg: 10, unitPrice: 4, gstPct: 12, reorderLevel: 250 },
  { id: "drug-ins-reg", generic: "Insulin Regular", brand: "Human Actrapid", strength: "40 IU/mL", form: "Injection", route: "SC", drugClass: "Insulin", unitPrice: 165, gstPct: 5, reorderLevel: 40 },
  { id: "drug-salb-inh", generic: "Salbutamol", brand: "Asthalin", strength: "100 mcg", form: "Inhaler", route: "Inhaled", drugClass: "Beta2Agonist", unitPrice: 140, gstPct: 12, reorderLevel: 60 },
  { id: "drug-ns-500", generic: "Normal Saline 0.9%", brand: "NS", strength: "500 mL", form: "IV Fluid", route: "IV", drugClass: "Crystalloid", unitPrice: 38, gstPct: 5, reorderLevel: 200 },
  { id: "drug-onda-4", generic: "Ondansetron", brand: "Emeset", strength: "4 mg", form: "Injection", route: "IV", drugClass: "Antiemetic", maxSingleDoseMg: 8, maxDailyDoseMg: 24, unitPrice: 24, gstPct: 12, reorderLevel: 150 }
];
var DRUG_INTERACTION_RULES = [
  {
    id: "ddi-1",
    classOrDrugA: "Anticoagulant",
    classOrDrugB: "NSAID",
    severity: "HIGH",
    message: "Concurrent Anticoagulant + NSAID significantly increases major GI/systemic bleeding risk."
  },
  {
    id: "ddi-2",
    classOrDrugA: "Anticoagulant",
    classOrDrugB: "Antiplatelet",
    severity: "HIGH",
    message: "Warfarin/Anticoagulant + Antiplatelet increases bleeding risk; monitor INR closely."
  },
  {
    id: "ddi-3",
    classOrDrugA: "Aspirin",
    classOrDrugB: "Ibuprofen",
    severity: "MODERATE",
    message: "Ibuprofen may reduce antiplatelet cardioprotection of Aspirin and raise GI bleed risk."
  },
  {
    id: "ddi-4",
    classOrDrugA: "Penicillin",
    classOrDrugB: "Methotrexate",
    severity: "HIGH",
    message: "Penicillins may reduce Methotrexate clearance leading to toxicity."
  },
  {
    id: "ddi-5",
    classOrDrugA: "Opioid",
    classOrDrugB: "Benzodiazepine",
    severity: "HIGH",
    message: "Concurrent Opioid + Benzodiazepine risks severe respiratory depression."
  },
  {
    id: "ddi-6",
    classOrDrugA: "NSAID",
    classOrDrugB: "NSAID",
    severity: "HIGH",
    message: "Duplicate NSAID therapy increases renal and GI toxicity."
  }
];
var LAB_TEST_MASTER = [
  {
    code: "LOINC-718-7",
    name: "Haemoglobin (Hb)",
    department: "Haematology",
    sampleType: "Whole Blood (EDTA)",
    container: "Lavender Top",
    price: 150,
    tatMinutes: 45,
    unit: "g/dL",
    refRanges: [
      { sex: "Male", minAge: 18, maxAge: 130, low: 13, high: 17.5, criticalLow: 7, criticalHigh: 20 },
      { sex: "Female", minAge: 18, maxAge: 130, low: 12, high: 15.5, criticalLow: 7, criticalHigh: 19 },
      { sex: "Any", minAge: 0, maxAge: 17, low: 11, high: 14.5, criticalLow: 7, criticalHigh: 19 }
    ]
  },
  {
    code: "LOINC-6690-2",
    name: "Total Leucocyte Count (TLC)",
    department: "Haematology",
    sampleType: "Whole Blood (EDTA)",
    container: "Lavender Top",
    price: 200,
    tatMinutes: 45,
    unit: "x10^3/uL",
    refRanges: [{ sex: "Any", low: 4, high: 11, criticalLow: 1.5, criticalHigh: 30 }]
  },
  {
    code: "LOINC-777-3",
    name: "Platelet Count",
    department: "Haematology",
    sampleType: "Whole Blood (EDTA)",
    container: "Lavender Top",
    price: 200,
    tatMinutes: 45,
    unit: "x10^3/uL",
    refRanges: [{ sex: "Any", low: 150, high: 450, criticalLow: 20, criticalHigh: 1e3 }]
  },
  {
    code: "LOINC-2345-7",
    name: "Random Blood Sugar (RBS)",
    department: "Biochemistry",
    sampleType: "Plasma (Fluoride)",
    container: "Grey Top",
    price: 120,
    tatMinutes: 30,
    unit: "mg/dL",
    refRanges: [{ sex: "Any", low: 70, high: 140, criticalLow: 50, criticalHigh: 450 }]
  },
  {
    code: "LOINC-2160-0",
    name: "Serum Creatinine",
    department: "Biochemistry",
    sampleType: "Serum",
    container: "Red/SST Top",
    price: 250,
    tatMinutes: 60,
    unit: "mg/dL",
    refRanges: [
      { sex: "Male", low: 0.7, high: 1.3, criticalHigh: 5 },
      { sex: "Female", low: 0.6, high: 1.1, criticalHigh: 5 }
    ]
  },
  {
    code: "LOINC-2823-3",
    name: "Serum Potassium (K+)",
    department: "Biochemistry",
    sampleType: "Serum",
    container: "Red/SST Top",
    price: 280,
    tatMinutes: 45,
    unit: "mEq/L",
    refRanges: [{ sex: "Any", low: 3.5, high: 5.1, criticalLow: 2.5, criticalHigh: 6.2 }]
  },
  {
    code: "LOINC-2951-2",
    name: "Serum Sodium (Na+)",
    department: "Biochemistry",
    sampleType: "Serum",
    container: "Red/SST Top",
    price: 280,
    tatMinutes: 45,
    unit: "mEq/L",
    refRanges: [{ sex: "Any", low: 135, high: 145, criticalLow: 120, criticalHigh: 160 }]
  },
  {
    code: "LOINC-6598-7",
    name: "Troponin-I (High Sensitivity)",
    department: "Biochemistry",
    sampleType: "Serum / Plasma",
    container: "SST / Heparin",
    price: 950,
    tatMinutes: 40,
    unit: "ng/L",
    refRanges: [{ sex: "Any", low: 0, high: 19, criticalHigh: 100 }]
  },
  {
    code: "LOINC-630-4",
    name: "Urine Culture & Sensitivity",
    department: "Microbiology",
    sampleType: "Midstream Urine",
    container: "Sterile Container",
    price: 650,
    tatMinutes: 2880,
    unit: "Qualitative",
    refRanges: [{ sex: "Any", low: 0, high: 0 }]
  },
  {
    code: "LOINC-600-7",
    name: "Blood Culture & Sensitivity",
    department: "Microbiology",
    sampleType: "Whole Blood",
    container: "BacT/ALERT Bottle",
    price: 1100,
    tatMinutes: 4320,
    unit: "Qualitative",
    refRanges: [{ sex: "Any", low: 0, high: 0 }]
  }
];

// api/_lib/clinicalCore/cds.ts
function findDrugMeta(name, drugId) {
  const n = name.toLowerCase();
  return DRUG_MASTER.find(
    (d) => drugId && d.id === drugId || n.includes(d.generic.toLowerCase()) || n.includes(d.brand.toLowerCase())
  );
}
function checkOrderSafety(input) {
  const alerts = [];
  const normAllergies = (input.allergies || []).map((a) => a.toLowerCase().trim()).filter((a) => a && !a.includes("no known") && a !== "none");
  const rules = [...DRUG_INTERACTION_RULES, ...input.customInteractions || []];
  const existingDrugs = (input.activeDrugNames || []).map((n) => ({
    name: n,
    meta: findDrugMeta(n)
  }));
  const seenNewDrugs = [];
  for (const nd of input.newDrugs || []) {
    const meta = findDrugMeta(nd.name, nd.drugId);
    const nLower = nd.name.toLowerCase();
    for (const al of normAllergies) {
      if (nLower.includes(al) || meta && (meta.generic.toLowerCase().includes(al) || meta.drugClass.toLowerCase().includes(al))) {
        alerts.push({
          type: "ALLERGY",
          severity: "HIGH",
          item: nd.name,
          message: `Allergy Alert: Patient has documented allergy "${al}" matching "${nd.name}"${meta ? ` (${meta.drugClass})` : ""}.`
        });
      }
    }
    const dupExisting = existingDrugs.find(
      (ed) => ed.name.toLowerCase() === nLower || meta && ed.meta && ed.meta.id === meta.id
    );
    if (dupExisting) {
      alerts.push({
        type: "DUPLICATE_ORDER",
        severity: "MODERATE",
        item: nd.name,
        message: `Duplicate Drug Alert: "${nd.name}" is already active on the patient chart.`
      });
    }
    if (meta && typeof nd.doseMg === "number" && nd.doseMg > 0) {
      if (meta.maxSingleDoseMg && nd.doseMg > meta.maxSingleDoseMg) {
        alerts.push({
          type: "DOSE_RANGE",
          severity: "HIGH",
          item: nd.name,
          message: `Single Dose Warning: ${nd.name} ${nd.doseMg} mg exceeds max single dose (${meta.maxSingleDoseMg} mg).`
        });
      }
      if (meta.maxDailyDoseMg && nd.frequencyPerDay && nd.doseMg * nd.frequencyPerDay > meta.maxDailyDoseMg) {
        alerts.push({
          type: "DOSE_RANGE",
          severity: "HIGH",
          item: nd.name,
          message: `Daily Dose Warning: ${nd.name} total ${nd.doseMg * nd.frequencyPerDay} mg/day exceeds max (${meta.maxDailyDoseMg} mg/day).`
        });
      }
    }
    const compareList = [...existingDrugs, ...seenNewDrugs];
    for (const other of compareList) {
      for (const rule of rules) {
        const aMatchesNew = nLower.includes(rule.classOrDrugA.toLowerCase()) || meta?.drugClass.toLowerCase() === rule.classOrDrugA.toLowerCase() || meta?.generic.toLowerCase().includes(rule.classOrDrugA.toLowerCase());
        const bMatchesOther = other.name.toLowerCase().includes(rule.classOrDrugB.toLowerCase()) || other.meta?.drugClass.toLowerCase() === rule.classOrDrugB.toLowerCase() || other.meta?.generic.toLowerCase().includes(rule.classOrDrugB.toLowerCase());
        const bMatchesNew = nLower.includes(rule.classOrDrugB.toLowerCase()) || meta?.drugClass.toLowerCase() === rule.classOrDrugB.toLowerCase() || meta?.generic.toLowerCase().includes(rule.classOrDrugB.toLowerCase());
        const aMatchesOther = other.name.toLowerCase().includes(rule.classOrDrugA.toLowerCase()) || other.meta?.drugClass.toLowerCase() === rule.classOrDrugA.toLowerCase() || other.meta?.generic.toLowerCase().includes(rule.classOrDrugA.toLowerCase());
        if (aMatchesNew && bMatchesOther || bMatchesNew && aMatchesOther) {
          alerts.push({
            type: "DRUG_INTERACTION",
            severity: rule.severity,
            item: `${nd.name} + ${other.name}`,
            message: `Interaction (${rule.severity}): ${nd.name} + ${other.name} \u2014 ${rule.message}`
          });
        }
      }
    }
    seenNewDrugs.push({ name: nd.name, meta });
  }
  const existingOrdersLower = new Set((input.activeOrderNames || []).map((o) => o.toLowerCase().trim()));
  for (const ord of input.newOrders || []) {
    if (existingOrdersLower.has(ord.toLowerCase().trim())) {
      alerts.push({
        type: "DUPLICATE_ORDER",
        severity: "MODERATE",
        item: ord,
        message: `Duplicate Order Alert: "${ord}" is already pending/active today.`
      });
    }
  }
  return alerts;
}
function evaluateLabValue(params) {
  const test = LAB_TEST_MASTER.find((t) => t.code === params.testCode);
  if (!test || test.refRanges.length === 0) return { flag: "NORMAL" };
  const match = test.refRanges.find(
    (r) => (!r.sex || r.sex === "Any" || r.sex === params.sex) && (r.minAge === void 0 || (params.age ?? 30) >= r.minAge) && (r.maxAge === void 0 || (params.age ?? 30) <= r.maxAge)
  ) || test.refRanges[0];
  const v = params.numericValue;
  if (match.criticalLow !== void 0 && v <= match.criticalLow) {
    return { flag: "CRITICAL_LOW", refLow: match.low, refHigh: match.high, unit: test.unit };
  }
  if (match.criticalHigh !== void 0 && v >= match.criticalHigh) {
    return { flag: "CRITICAL_HIGH", refLow: match.low, refHigh: match.high, unit: test.unit };
  }
  if (v < match.low) return { flag: "LOW", refLow: match.low, refHigh: match.high, unit: test.unit };
  if (v > match.high) return { flag: "HIGH", refLow: match.low, refHigh: match.high, unit: test.unit };
  return { flag: "NORMAL", refLow: match.low, refHigh: match.high, unit: test.unit };
}

// api/_lib/clinicalCore/signature.ts
async function buildAuthorSignature(caller) {
  const { adminDb } = ensureAdmin();
  const snap = await adminDb.collection("users").doc(caller.uid).get();
  const ud = snap.exists ? snap.data() : {};
  return {
    uid: caller.uid,
    name: caller.name,
    designation: ud.designation || caller.designation || caller.role,
    nmcRegNo: ud.nmcRegNo || "Pending",
    role: caller.role,
    signedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
}
var addAddendumSchema = z2.object({
  collectionPath: z2.string().trim().min(3).max(200),
  originalId: z2.string().trim().min(1).max(120),
  text: z2.string().trim().min(3).max(3e3),
  reason: z2.string().trim().min(3).max(400),
  departmentId: z2.string().trim().optional(),
  uhid: z2.string().trim().optional(),
  encounterId: z2.string().trim().optional()
});
var ALLOWED_ADDENDUM_ROOTS = ["clinicalNotes", "opdConsults", "ipdRounds", "operationNotes", "dischargeSummaries", "labResults", "radiologyReports"];
async function handleAddClinicalAddendum(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(addAddendumSchema, raw);
  const { adminDb } = ensureAdmin();
  const root = data.collectionPath.split("/")[0];
  if (!ALLOWED_ADDENDUM_ROOTS.includes(root)) {
    throw new RpcError("invalid-argument", `Addenda are not permitted on collection "${root}".`);
  }
  const origRef = adminDb.collection(data.collectionPath).doc(data.originalId);
  const origSnap = await origRef.get();
  if (!origSnap.exists) throw new RpcError("not-found", "Original clinical record not found.");
  const orig = origSnap.data();
  if (caller.role !== "superAdmin" && orig.departmentId && orig.departmentId !== caller.departmentId) {
    throw new RpcError("permission-denied", "Cannot add addendum outside your department.");
  }
  const signature = await buildAuthorSignature(caller);
  const addendumRef = origRef.collection("addenda").doc();
  await addendumRef.set({
    id: addendumRef.id,
    originalId: data.originalId,
    text: data.text,
    reason: data.reason,
    signature,
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: orig.departmentId || data.departmentId || caller.departmentId || "ALL",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "CLINICAL_ADDENDUM_ADDED",
    entity: `${data.collectionPath}/${data.originalId}/addenda`,
    entityId: addendumRef.id,
    requestId: ctx.requestId,
    uhid: orig.uhid || data.uhid || null,
    encounterId: orig.encounterId || data.encounterId || null,
    details: `Addendum appended (reason: ${data.reason})`
  });
  return { addendumId: addendumRef.id, originalId: data.originalId, signature };
}
var safetyCheckSchema = z2.object({
  allergies: z2.array(z2.string()).default([]),
  activeDrugNames: z2.array(z2.string()).default([]),
  activeOrderNames: z2.array(z2.string()).default([]),
  newDrugs: z2.array(
    z2.object({
      name: z2.string(),
      doseMg: z2.number().optional(),
      frequencyPerDay: z2.number().optional(),
      drugId: z2.string().optional()
    })
  ).default([]),
  newOrders: z2.array(z2.string()).optional()
});
async function handleCheckOrderSafety(raw, ctx) {
  await requireActiveUser(ctx);
  const data = parseInput(safetyCheckSchema, raw);
  return { alerts: checkOrderSafety(data) };
}

// api/_lib/modules/opd.ts
import { z as z3 } from "zod";
function formatOpdToken(doctorCode, seq) {
  const prefix = (doctorCode || "OPD").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4);
  return `${prefix}-${String(seq).padStart(3, "0")}`;
}
function isDoctorOnLeave(leaves = [], dateIso) {
  return leaves.some((l) => dateIso >= l.from && dateIso <= l.to);
}
var doctorScheduleSchema = z3.object({
  doctorUid: z3.string().trim().min(1),
  doctorName: z3.string().trim().min(2),
  departmentId: z3.string().trim().min(1),
  code: z3.string().trim().min(2).max(6).default("DOC"),
  roomNo: z3.string().trim().max(20).default("OPD-1"),
  slotMinutes: z3.number().int().min(5).max(60).default(15),
  weeklySlots: z3.array(z3.object({ day: z3.number().int().min(0).max(6), start: z3.string(), end: z3.string() })).default([]),
  leaves: z3.array(z3.object({ from: z3.string(), to: z3.string(), reason: z3.string().optional() })).default([]),
  holidays: z3.array(z3.string()).default([])
});
var bookApptSchema = z3.object({
  uhid: z3.string().trim().min(1),
  patientName: z3.string().trim().min(1),
  doctorUid: z3.string().trim().min(1),
  doctorName: z3.string().trim().min(1),
  departmentId: z3.string().trim().min(1),
  date: z3.string().trim().min(8),
  slotTime: z3.string().trim().min(3),
  source: z3.enum(["reception", "phone", "patient_link"]).default("reception"),
  chiefComplaint: z3.string().trim().max(300).optional().default("")
});
var apptStatusSchema = z3.object({
  appointmentId: z3.string().trim().min(1),
  status: z3.enum(["booked", "rescheduled", "cancelled", "no_show", "checked_in", "in_consult", "completed"]),
  newDate: z3.string().trim().optional(),
  newSlotTime: z3.string().trim().optional(),
  doctorCode: z3.string().trim().optional(),
  reason: z3.string().trim().max(200).optional()
});
var preVitalsSchema = z3.object({
  appointmentId: z3.string().trim().min(1),
  bp: z3.string().trim().default("120/80"),
  pulse: z3.number().min(20).max(260),
  spo2: z3.number().min(30).max(100),
  temp: z3.number().min(85).max(115),
  rr: z3.number().min(4).max(80).optional(),
  weightKg: z3.number().min(0.3).max(400).optional()
});
var consultSchema = z3.object({
  appointmentId: z3.string().trim().min(1),
  uhid: z3.string().trim().min(1),
  encounterId: z3.string().trim().optional(),
  departmentId: z3.string().trim().min(1),
  allergies: z3.array(z3.string()).default([]),
  complaints: z3.string().trim().min(1),
  history: z3.string().trim().optional().default(""),
  examination: z3.string().trim().optional().default(""),
  diagnoses: z3.array(z3.object({ code: z3.string(), title: z3.string() })).min(1),
  labOrders: z3.array(z3.object({ code: z3.string(), name: z3.string() })).default([]),
  radiologyOrders: z3.array(z3.object({ modality: z3.string(), name: z3.string() })).default([]),
  rxItems: z3.array(
    z3.object({
      drugId: z3.string().optional(),
      name: z3.string().min(1),
      dose: z3.string().min(1),
      doseMg: z3.number().optional(),
      route: z3.string().default("PO"),
      frequency: z3.string().min(1),
      frequencyPerDay: z3.number().optional(),
      duration: z3.string().min(1),
      instructions: z3.string().optional().default("")
    })
  ).default([]),
  advice: z3.string().trim().optional().default(""),
  followUpDate: z3.string().trim().optional().default(""),
  referralDepartmentId: z3.string().trim().optional().default(""),
  referralReason: z3.string().trim().optional().default(""),
  overrideSafetyReason: z3.string().trim().optional()
});
var templateSchema = z3.object({
  name: z3.string().trim().min(2).max(100),
  rxItems: z3.array(z3.any()).min(1),
  advice: z3.string().trim().optional().default("")
});
async function refreshPublicTvQueue(departmentId, dateKey) {
  const { adminDb } = ensureAdmin();
  const snap = await adminDb.collection("opdAppointments").where("departmentId", "==", departmentId).where("date", "==", dateKey).limit(150).get();
  const tokens = [];
  snap.forEach((d) => {
    const a = d.data();
    if (!a.token || !["checked_in", "in_consult"].includes(a.status)) return;
    tokens.push({
      token: a.token,
      status: a.status,
      room: a.roomNo || "OPD",
      doctorLabel: a.doctorCode || "DOC"
    });
  });
  await adminDb.collection("publicOpdQueue").doc(departmentId).set({
    departmentId,
    date: dateKey,
    nowServing: tokens.filter((t) => t.status === "in_consult").slice(0, 12),
    waiting: tokens.filter((t) => t.status === "checked_in").slice(0, 24),
    updatedAt: FieldValue.serverTimestamp()
  });
}
async function handleOpdUpsertDoctorSchedule(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant"] });
  const data = parseInput(doctorScheduleSchema, raw);
  const { adminDb } = ensureAdmin();
  if (caller.role !== "superAdmin" && caller.departmentId !== data.departmentId) {
    throw new RpcError("permission-denied", "Cannot modify OPD schedule outside your department.");
  }
  await adminDb.collection("opdSchedules").doc(data.doctorUid).set({
    ...data,
    updatedBy: caller.uid,
    updatedAt: FieldValue.serverTimestamp()
  }, { merge: true });
  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "OPD_SCHEDULE_UPDATED",
    entity: "opdSchedules",
    entityId: data.doctorUid,
    requestId: ctx.requestId,
    details: `Updated OPD schedule for ${data.doctorName} (${data.slotMinutes}m slots)`
  });
  return { doctorUid: data.doctorUid, saved: true };
}
async function handleOpdBookAppointment(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant", "pg", "staff"] });
  const data = parseInput(bookApptSchema, raw);
  const { adminDb } = ensureAdmin();
  const schedSnap = await adminDb.collection("opdSchedules").doc(data.doctorUid).get();
  const sched = schedSnap.exists ? schedSnap.data() : {};
  if (isDoctorOnLeave(sched.leaves || [], data.date) || (sched.holidays || []).includes(data.date)) {
    throw new RpcError("failed-precondition", `Doctor is on leave or holiday on ${data.date}.`);
  }
  const ref = adminDb.collection("opdAppointments").doc();
  const docData = {
    id: ref.id,
    uhid: data.uhid,
    patientName: data.patientName,
    doctorUid: data.doctorUid,
    doctorName: data.doctorName,
    doctorCode: sched.code || "DOC",
    roomNo: sched.roomNo || "OPD-1",
    departmentId: data.departmentId,
    date: data.date,
    slotTime: data.slotTime,
    source: data.source,
    chiefComplaint: data.chiefComplaint,
    status: "booked",
    token: null,
    preVitals: null,
    consultId: null,
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  };
  await ref.set(docData);
  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "OPD_APPOINTMENT_BOOKED",
    entity: "opdAppointments",
    entityId: ref.id,
    requestId: ctx.requestId,
    uhid: data.uhid,
    details: `Booked OPD slot ${data.date} ${data.slotTime} (${data.source})`
  });
  return { appointmentId: ref.id, status: "booked" };
}
async function handleOpdUpdateAppointmentStatus(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(apptStatusSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("opdAppointments").doc(data.appointmentId);
  const snap = await ref.get();
  if (!snap.exists) throw new RpcError("not-found", "Appointment not found.");
  const appt = snap.data();
  const updates = { status: data.status, updatedAt: FieldValue.serverTimestamp() };
  if (data.status === "rescheduled" && data.newDate) {
    updates.date = data.newDate;
    if (data.newSlotTime) updates.slotTime = data.newSlotTime;
  }
  if (data.reason) updates.statusReason = data.reason;
  let token = appt.token;
  if (data.status === "checked_in" && !token) {
    const counterRef = adminDb.collection("counters").doc(`opd_tok_${appt.doctorUid}_${appt.date}`);
    const seq = await adminDb.runTransaction(async (tx) => {
      const cSnap = await tx.get(counterRef);
      const next = cSnap.exists ? Number(cSnap.data()?.seq || 0) + 1 : 1;
      tx.set(counterRef, { seq: next, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      return next;
    });
    token = formatOpdToken(data.doctorCode || appt.doctorCode, seq);
    updates.token = token;
    updates.checkedInAt = (/* @__PURE__ */ new Date()).toISOString();
  }
  await ref.update(updates);
  await refreshPublicTvQueue(appt.departmentId, updates.date || appt.date);
  return { appointmentId: data.appointmentId, status: data.status, token };
}
async function handleOpdRecordPreVitals(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(preVitalsSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("opdAppointments").doc(data.appointmentId);
  const snap = await ref.get();
  if (!snap.exists) throw new RpcError("not-found", "Appointment not found.");
  await ref.update({
    preVitals: {
      bp: data.bp,
      pulse: data.pulse,
      spo2: data.spo2,
      temp: data.temp,
      rr: data.rr ?? null,
      weightKg: data.weightKg ?? null,
      recordedBy: caller.uid,
      recordedByName: caller.name,
      recordedAt: (/* @__PURE__ */ new Date()).toISOString()
    },
    updatedAt: FieldValue.serverTimestamp()
  });
  return { appointmentId: data.appointmentId, saved: true };
}
async function handleOpdSaveConsult(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant", "pg"] });
  const data = parseInput(consultSchema, raw);
  const { adminDb } = ensureAdmin();
  const safetyAlerts = checkOrderSafety({
    allergies: data.allergies,
    activeDrugNames: [],
    activeOrderNames: [],
    newDrugs: data.rxItems.map((r) => ({
      name: r.name,
      drugId: r.drugId,
      doseMg: r.doseMg,
      frequencyPerDay: r.frequencyPerDay
    })),
    newOrders: [...data.labOrders.map((l) => l.name), ...data.radiologyOrders.map((r) => r.name)]
  });
  const highAlerts = safetyAlerts.filter((a) => a.severity === "HIGH");
  if (highAlerts.length > 0 && !data.overrideSafetyReason) {
    return { blockedBySafety: true, alerts: safetyAlerts };
  }
  const signature = await buildAuthorSignature(caller);
  const consultRef = adminDb.collection("opdConsults").doc();
  const batch = adminDb.batch();
  batch.set(consultRef, {
    id: consultRef.id,
    appointmentId: data.appointmentId,
    uhid: data.uhid,
    encounterId: data.encounterId || null,
    departmentId: data.departmentId,
    complaints: data.complaints,
    history: data.history,
    examination: data.examination,
    diagnoses: data.diagnoses,
    labOrders: data.labOrders,
    radiologyOrders: data.radiologyOrders,
    rxItems: data.rxItems,
    advice: data.advice,
    followUpDate: data.followUpDate,
    referralDepartmentId: data.referralDepartmentId || null,
    referralReason: data.referralReason || null,
    safetyAlerts,
    overrideSafetyReason: data.overrideSafetyReason || null,
    signature,
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp()
  });
  for (const l of data.labOrders) {
    const lRef = adminDb.collection("labOrders").doc();
    batch.set(lRef, {
      id: lRef.id,
      source: "OPD",
      sourceRefId: consultRef.id,
      uhid: data.uhid,
      encounterId: data.encounterId || null,
      departmentId: data.departmentId,
      orderingDoctorUid: caller.uid,
      orderingDoctorName: caller.name,
      testCode: l.code,
      testName: l.name,
      status: "ordered",
      createdAt: FieldValue.serverTimestamp()
    });
  }
  for (const r of data.radiologyOrders) {
    const rRef = adminDb.collection("risOrders").doc();
    batch.set(rRef, {
      id: rRef.id,
      source: "OPD",
      sourceRefId: consultRef.id,
      uhid: data.uhid,
      encounterId: data.encounterId || null,
      departmentId: data.departmentId,
      orderingDoctorUid: caller.uid,
      orderingDoctorName: caller.name,
      modality: r.modality,
      studyName: r.name,
      status: "ordered",
      createdAt: FieldValue.serverTimestamp()
    });
  }
  const apptRef = adminDb.collection("opdAppointments").doc(data.appointmentId);
  batch.update(apptRef, {
    status: "completed",
    consultId: consultRef.id,
    completedAt: (/* @__PURE__ */ new Date()).toISOString(),
    updatedAt: FieldValue.serverTimestamp()
  });
  const { dateKey } = getIstDateParts();
  batch.set(
    adminDb.collection("dailyStats").doc(`${data.departmentId}_${dateKey}`),
    {
      departmentId: data.departmentId,
      dateKey,
      opdCompleted: FieldValue.increment(1),
      [`doctorConsults_${caller.uid}`]: FieldValue.increment(1),
      updatedAt: FieldValue.serverTimestamp()
    },
    { merge: true }
  );
  await batch.commit();
  await refreshPublicTvQueue(data.departmentId, dateKey);
  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "OPD_CONSULT_SIGNED",
    entity: "opdConsults",
    entityId: consultRef.id,
    requestId: ctx.requestId,
    uhid: data.uhid,
    encounterId: data.encounterId || null,
    details: `Signed OPD consult (${data.diagnoses.map((d) => d.code).join(", ")}, ${data.rxItems.length} Rx)`
  });
  return { blockedBySafety: false, consultId: consultRef.id, signature, safetyAlerts };
}
async function handleOpdSaveRxTemplate(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant", "pg"] });
  const data = parseInput(templateSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("users").doc(caller.uid).collection("rxTemplates").doc();
  await ref.set({
    id: ref.id,
    name: data.name,
    rxItems: data.rxItems,
    advice: data.advice,
    createdAt: FieldValue.serverTimestamp()
  });
  return { templateId: ref.id, name: data.name };
}

// api/_lib/modules/ipd.ts
import { z as z4 } from "zod";
function canCompleteDischarge(clearances) {
  return Boolean(clearances.nursing && clearances.pharmacy && clearances.billing);
}
var admitSchema = z4.object({
  uhid: z4.string().trim().min(1),
  patientName: z4.string().trim().min(1),
  source: z4.enum(["OPD", "ER", "DIRECT"]).default("OPD"),
  departmentId: z4.string().trim().min(1),
  wardId: z4.string().trim().optional(),
  bedId: z4.string().trim().optional(),
  consultantUid: z4.string().trim().optional(),
  pgUid: z4.string().trim().optional(),
  payerType: z4.string().default("Self"),
  estimateAmount: z4.number().min(0).default(0),
  attendantName: z4.string().default(""),
  attendantMobile: z4.string().default(""),
  consentDataUrl: z4.string().optional(),
  diagnosis: z4.string().default("")
});
var soapRoundSchema = z4.object({
  admissionId: z4.string().trim().min(1),
  uhid: z4.string().trim().min(1),
  departmentId: z4.string().trim().min(1),
  subjective: z4.string().min(1),
  objective: z4.string().min(1),
  assessment: z4.string().min(1),
  plan: z4.string().min(1)
});
var nursingLogSchema = z4.object({
  admissionId: z4.string().trim().min(1),
  departmentId: z4.string().trim().min(1),
  kind: z4.enum(["vitals", "io", "mar", "careplan", "scores", "sbar", "wound_line"]),
  payload: z4.record(z4.string(), z4.any())
});
var consultRequestSchema = z4.object({
  admissionId: z4.string().trim().min(1),
  uhid: z4.string().trim().min(1),
  fromDeptId: z4.string().trim().min(1),
  toDeptId: z4.string().trim().min(1),
  reason: z4.string().min(3),
  priority: z4.enum(["routine", "urgent", "stat"]).default("routine")
});
var clearanceSchema = z4.object({
  admissionId: z4.string().trim().min(1),
  step: z4.enum(["nursing", "pharmacy", "billing"]),
  cleared: z4.boolean().default(true),
  note: z4.string().optional().default("")
});
var dischargeSchema = z4.object({
  admissionId: z4.string().trim().min(1),
  type: z4.enum(["Discharge", "LAMA", "DAMA", "Referral", "Death"]).default("Discharge"),
  diagnosis: z4.string().min(2),
  hospitalCourse: z4.string().min(2),
  procedures: z4.string().optional().default(""),
  dischargeMeds: z4.array(z4.string()).default([]),
  followUp: z4.string().optional().default("")
});
async function handleIpdAdmit(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant", "pg", "staff"] });
  const data = parseInput(admitSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("ipdAdmissions").doc();
  const encRef = adminDb.collection("encounters").doc();
  const signature = await buildAuthorSignature(caller);
  await ref.set({
    id: ref.id,
    encounterId: encRef.id,
    uhid: data.uhid,
    patientName: data.patientName,
    source: data.source,
    departmentId: data.departmentId,
    wardId: data.wardId || null,
    bedId: data.bedId || null,
    bedLabel: null,
    consultantUid: data.consultantUid || caller.uid,
    pgUid: data.pgUid || null,
    payerType: data.payerType,
    estimateAmount: data.estimateAmount,
    attendantName: data.attendantName,
    attendantMobile: data.attendantMobile,
    consentSigned: Boolean(data.consentDataUrl),
    consentSignedAt: data.consentDataUrl ? (/* @__PURE__ */ new Date()).toISOString() : null,
    diagnosis: data.diagnosis,
    status: "admitted",
    clearances: { nursing: false, pharmacy: false, billing: false },
    grantedDepts: [data.departmentId],
    admittedBy: signature,
    admittedAt: (/* @__PURE__ */ new Date()).toISOString(),
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });
  await encRef.set({
    id: encRef.id,
    uhid: data.uhid,
    type: "IPD",
    departmentId: data.departmentId,
    wardId: data.wardId || null,
    bedId: data.bedId || null,
    doctorUid: data.consultantUid || caller.uid,
    patientName: data.patientName,
    status: "Admitted",
    isClosed: false,
    startAt: (/* @__PURE__ */ new Date()).toISOString(),
    endAt: null,
    admissionId: ref.id,
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });
  if (data.bedId) {
    try {
      const assigned = await handleAssignBed(
        {
          bedId: data.bedId,
          encounterId: encRef.id,
          uhid: data.uhid,
          patientName: data.patientName,
          departmentId: data.departmentId
        },
        ctx
      );
      await ref.update({ bedLabel: assigned.bedLabel, wardId: assigned.wardId });
    } catch {
    }
  }
  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "IPD_ADMITTED",
    entity: "ipdAdmissions",
    entityId: ref.id,
    requestId: ctx.requestId,
    uhid: data.uhid,
    encounterId: encRef.id,
    details: `Admitted ${data.patientName} from ${data.source}`
  });
  return { admissionId: ref.id, encounterId: encRef.id };
}
async function handleIpdAddSoapRound(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant", "pg"] });
  const data = parseInput(soapRoundSchema, raw);
  const { adminDb } = ensureAdmin();
  const signature = await buildAuthorSignature(caller);
  const ref = adminDb.collection("ipdRounds").doc();
  await ref.set({
    id: ref.id,
    ...data,
    signature,
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "IPD_SOAP_ROUND_SIGNED",
    entity: "ipdRounds",
    entityId: ref.id,
    requestId: ctx.requestId,
    uhid: data.uhid,
    details: `Signed SOAP round note for admission ${data.admissionId}`
  });
  return { roundId: ref.id, signature };
}
async function handleIpdAddNursingLog(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(nursingLogSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("ipdAdmissions").doc(data.admissionId).collection("nursingLogs").doc();
  await ref.set({
    id: ref.id,
    kind: data.kind,
    payload: data.payload,
    recordedBy: caller.uid,
    recordedByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });
  return { logId: ref.id, kind: data.kind };
}
async function handleIpdRequestConsult(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(consultRequestSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("ipdConsults").doc();
  await ref.set({
    id: ref.id,
    ...data,
    status: "pending",
    response: null,
    requestedBy: caller.uid,
    requestedByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });
  await adminDb.collection("ipdAdmissions").doc(data.admissionId).update({
    grantedDepts: FieldValue.arrayUnion(data.toDeptId),
    updatedAt: FieldValue.serverTimestamp()
  });
  return { consultRequestId: ref.id };
}
async function handleIpdUpdateClearance(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(clearanceSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("ipdAdmissions").doc(data.admissionId);
  const snap = await ref.get();
  if (!snap.exists) throw new RpcError("not-found", "Admission not found.");
  await ref.update({
    [`clearances.${data.step}`]: data.cleared,
    [`clearanceNotes.${data.step}`]: data.note,
    updatedAt: FieldValue.serverTimestamp()
  });
  return { admissionId: data.admissionId, step: data.step, cleared: data.cleared };
}
async function handleIpdFinalizeDischarge(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant", "pg"] });
  const data = parseInput(dischargeSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("ipdAdmissions").doc(data.admissionId);
  const snap = await ref.get();
  if (!snap.exists) throw new RpcError("not-found", "Admission not found.");
  const adm = snap.data();
  if (data.type === "Discharge" && !canCompleteDischarge(adm.clearances || {})) {
    throw new RpcError("failed-precondition", "Nursing, Pharmacy, and Billing clearances are all required before discharge.");
  }
  const signature = await buildAuthorSignature(caller);
  const summaryRef = adminDb.collection("dischargeSummaries").doc();
  await summaryRef.set({
    id: summaryRef.id,
    admissionId: data.admissionId,
    uhid: adm.uhid,
    encounterId: adm.encounterId || null,
    departmentId: adm.departmentId,
    type: data.type,
    diagnosis: data.diagnosis,
    hospitalCourse: data.hospitalCourse,
    procedures: data.procedures,
    dischargeMeds: data.dischargeMeds,
    followUp: data.followUp,
    signature,
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp()
  });
  await ref.update({
    status: data.type === "Death" ? "deceased" : "discharged",
    dischargeSummaryId: summaryRef.id,
    dischargedAt: (/* @__PURE__ */ new Date()).toISOString(),
    updatedAt: FieldValue.serverTimestamp()
  });
  if (adm.encounterId) {
    await adminDb.collection("encounters").doc(adm.encounterId).set(
      { status: data.type === "Death" ? "Deceased" : "Discharged", isClosed: true, endAt: (/* @__PURE__ */ new Date()).toISOString() },
      { merge: true }
    );
  }
  if (adm.bedId) {
    try {
      await handleReleaseBed({ bedId: adm.bedId, nextStatus: "cleaning", reason: `IPD ${data.type}` }, ctx);
    } catch {
    }
    const hkRef = adminDb.collection("housekeepingTasks").doc();
    await hkRef.set({
      id: hkRef.id,
      department: "housekeeping",
      departmentId: "dept-hk",
      title: `Discharge clean \u2014 Bed ${adm.bedId}`,
      bedId: adm.bedId,
      wardId: adm.wardId || null,
      triggerEvent: `IPD_${data.type.toUpperCase()}`,
      status: "pending",
      checklistCompleted: false,
      bedFreed: false,
      createdBy: caller.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp()
    });
  }
  await writeAuditLog(adminDb, {
    departmentId: adm.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "IPD_DISCHARGE_FINALIZED",
    entity: "dischargeSummaries",
    entityId: summaryRef.id,
    requestId: ctx.requestId,
    uhid: adm.uhid,
    encounterId: adm.encounterId || null,
    details: `Finalized ${data.type} for ${adm.patientName}`
  });
  return { summaryId: summaryRef.id, signature };
}

// api/_lib/modules/icu.ts
import { z as z5 } from "zod";
var icuEntrySchema = z5.object({
  uhid: z5.string().trim().min(1),
  unit: z5.enum(["ICU", "NICU", "PICU", "CCU", "HDU"]).default("ICU"),
  departmentId: z5.string().trim().default("dept-icu"),
  entryType: z5.enum(["flowsheet", "ventilator", "infusion", "lines_tubes", "scores", "bundle", "family_update"]),
  data: z5.record(z5.string(), z5.any())
});
async function handleIcuAddEntry(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const input = parseInput(icuEntrySchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("icuEntries").doc();
  await ref.set({
    id: ref.id,
    ...input,
    recordedBy: caller.uid,
    recordedByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });
  return { entryId: ref.id, entryType: input.entryType };
}

// api/_lib/modules/ot.ts
import { z as z6 } from "zod";
function hasOtConflict(existing, candidate) {
  return existing.some(
    (e) => e.status !== "cancelled" && e.theatre === candidate.theatre && e.date === candidate.date && candidate.startTime < e.endTime && candidate.endTime > e.startTime
  );
}
function isWhoChecklistComplete(who) {
  return Boolean(who.signIn && who.timeOut && who.signOut);
}
var scheduleOtSchema = z6.object({
  uhid: z6.string().trim().min(1),
  patientName: z6.string().trim().min(1),
  departmentId: z6.string().trim().default("dept-surg"),
  theatre: z6.string().trim().min(1),
  date: z6.string().trim().min(8),
  startTime: z6.string().trim().min(4),
  endTime: z6.string().trim().min(4),
  procedure: z6.string().trim().min(2),
  priority: z6.enum(["elective", "urgent", "emergency"]).default("elective"),
  surgeonName: z6.string().min(2),
  anaesthetistName: z6.string().min(2),
  scrubNurse: z6.string().default(""),
  circulatingNurse: z6.string().default("")
});
var updateOtSchema = z6.object({
  otCaseId: z6.string().trim().min(1),
  status: z6.enum(["scheduled", "in_ot", "recovery", "completed", "cancelled"]).optional(),
  preOpChecklist: z6.boolean().optional(),
  who: z6.object({ signIn: z6.boolean(), timeOut: z6.boolean(), signOut: z6.boolean() }).optional(),
  anaesthesiaRecord: z6.string().optional(),
  operationNote: z6.string().optional(),
  postOpOrders: z6.string().optional(),
  pacuNote: z6.string().optional(),
  implants: z6.array(z6.object({ item: z6.string(), batchNo: z6.string(), qty: z6.number().positive(), unitPrice: z6.number().min(0).default(0) })).optional()
});
async function handleOtSchedule(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(scheduleOtSchema, raw);
  const { adminDb } = ensureAdmin();
  if (data.endTime <= data.startTime) {
    throw new RpcError("invalid-argument", "OT endTime must be after startTime.");
  }
  const snap = await adminDb.collection("otCases").where("theatre", "==", data.theatre).where("date", "==", data.date).limit(30).get();
  const existing = snap.docs.map((d) => d.data());
  if (hasOtConflict(existing, data)) {
    throw new RpcError("already-exists", `Booking conflict in ${data.theatre} on ${data.date} (${data.startTime}-${data.endTime}).`);
  }
  const ref = adminDb.collection("otCases").doc();
  await ref.set({
    id: ref.id,
    ...data,
    status: "scheduled",
    preOpChecklist: false,
    who: { signIn: false, timeOut: false, signOut: false },
    implants: [],
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "OT_SCHEDULED",
    entity: "otCases",
    entityId: ref.id,
    requestId: ctx.requestId,
    uhid: data.uhid,
    details: `Booked ${data.theatre} ${data.date} ${data.startTime}-${data.endTime}: ${data.procedure}`
  });
  return { otCaseId: ref.id };
}
async function handleOtUpdateCase(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(updateOtSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("otCases").doc(data.otCaseId);
  const snap = await ref.get();
  if (!snap.exists) throw new RpcError("not-found", "OT case not found.");
  const current = snap.data();
  const nextWho = data.who || current.who || {};
  if (data.status === "completed" && !isWhoChecklistComplete(nextWho)) {
    throw new RpcError("failed-precondition", "Complete WHO Surgical Safety Checklist (Sign In, Time Out, Sign Out) before marking completed.");
  }
  const updates = { updatedAt: FieldValue.serverTimestamp() };
  if (data.status) updates.status = data.status;
  if (data.preOpChecklist !== void 0) updates.preOpChecklist = data.preOpChecklist;
  if (data.who) updates.who = data.who;
  if (data.anaesthesiaRecord !== void 0) updates.anaesthesiaRecord = data.anaesthesiaRecord;
  if (data.postOpOrders !== void 0) updates.postOpOrders = data.postOpOrders;
  if (data.pacuNote !== void 0) updates.pacuNote = data.pacuNote;
  if (data.implants) {
    updates.implants = data.implants;
    for (const imp of data.implants) {
      await adminDb.collection("billingCharges").add({
        uhid: current.uhid,
        source: "OT_IMPLANT",
        sourceId: data.otCaseId,
        item: imp.item,
        batchNo: imp.batchNo,
        qty: imp.qty,
        amount: imp.qty * imp.unitPrice,
        createdBy: caller.uid,
        createdAt: FieldValue.serverTimestamp()
      });
    }
  }
  if (data.operationNote) {
    const signature = await buildAuthorSignature(caller);
    const noteRef = adminDb.collection("operationNotes").doc();
    await noteRef.set({
      id: noteRef.id,
      otCaseId: data.otCaseId,
      uhid: current.uhid,
      departmentId: current.departmentId,
      note: data.operationNote,
      signature,
      createdBy: caller.uid,
      createdAt: FieldValue.serverTimestamp()
    });
    updates.operationNoteId = noteRef.id;
  }
  await ref.update(updates);
  return { otCaseId: data.otCaseId, updated: true };
}

// api/_lib/modules/obg.ts
import { z as z7 } from "zod";
function evaluatePartographProgress(hoursInActiveLabor, dilationCm) {
  const h = Math.max(0, hoursInActiveLabor);
  const alertLineCm = Math.min(10, 4 + h);
  const actionLineCm = Math.max(0, Math.min(10, 4 + (h - 4)));
  if (dilationCm < actionLineCm) {
    return {
      alertLineCm,
      actionLineCm,
      zone: "ACTION",
      recommendation: "Crossed ACTION line \u2014 urgent obstetrician review for augmentation or operative delivery (LSCS)."
    };
  }
  if (dilationCm < alertLineCm) {
    return {
      alertLineCm,
      actionLineCm,
      zone: "ALERT",
      recommendation: "Crossed ALERT line \u2014 reassess contractions, hydration, membrane status, and repeat PV within 2h."
    };
  }
  return {
    alertLineCm,
    actionLineCm,
    zone: "NORMAL",
    recommendation: "Active labour progressing on or left of alert line."
  };
}
function calculateEddFromLmp(lmpIso) {
  const d = /* @__PURE__ */ new Date(`${lmpIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  d.setUTCDate(d.getUTCDate() + 280);
  return d.toISOString().slice(0, 10);
}
var ancSchema = z7.object({
  motherUhid: z7.string().trim().min(1),
  patientName: z7.string().trim().min(1),
  gravida: z7.number().int().min(1).max(20),
  para: z7.number().int().min(0).max(20),
  living: z7.number().int().min(0).max(20).default(0),
  abortions: z7.number().int().min(0).max(20).default(0),
  lmpDate: z7.string().trim().min(8),
  highRiskFactors: z7.array(z7.string()).default([]),
  bloodGroup: z7.string().trim().max(10).default("Unknown"),
  notes: z7.string().trim().max(1e3).optional().default("")
});
var partographSchema = z7.object({
  ancId: z7.string().trim().min(1),
  motherUhid: z7.string().trim().min(1),
  hoursInActiveLabor: z7.number().min(0).max(24),
  dilationCm: z7.number().min(0).max(10),
  fhrBpm: z7.number().min(60).max(220),
  contractionsPer10m: z7.number().int().min(0).max(10),
  descentFifths: z7.number().int().min(0).max(5).default(3),
  liquor: z7.enum(["I", "C", "M", "B"]).default("C"),
  bp: z7.string().trim().default("120/80"),
  pulse: z7.number().min(30).max(220).default(84),
  note: z7.string().trim().max(400).optional().default("")
});
var deliverySchema = z7.object({
  ancId: z7.string().trim().optional().default(""),
  motherUhid: z7.string().trim().min(1),
  motherName: z7.string().trim().min(1),
  fatherName: z7.string().trim().max(120).optional().default(""),
  mode: z7.enum(["normal_vaginal", "assisted_vacuum", "assisted_forceps", "lscs_emergency", "lscs_elective"]),
  deliveryDateTime: z7.string().trim().min(8),
  gestationWeeks: z7.number().min(20).max(45),
  estimatedBloodLossMl: z7.number().min(0).max(5e3).default(250),
  complications: z7.string().trim().max(500).optional().default("None"),
  babyUhid: z7.string().trim().min(1),
  babySex: z7.enum(["Male", "Female", "Ambiguous"]),
  birthWeightGrams: z7.number().min(250).max(6500),
  apgar1Min: z7.number().int().min(0).max(10),
  apgar5Min: z7.number().int().min(0).max(10),
  resuscitationNeeded: z7.boolean().default(false),
  birthPlace: z7.string().trim().default("Index Superspeciality Hospital, Indore"),
  remarks: z7.string().trim().max(600).optional().default("")
});
async function handleObgRegisterAnc(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(ancSchema, raw);
  const { adminDb } = ensureAdmin();
  const eddDate = calculateEddFromLmp(data.lmpDate);
  if (!eddDate) throw new RpcError("invalid-argument", "Invalid LMP date.");
  const ref = adminDb.collection("obgAntenatal").doc();
  const record = {
    id: ref.id,
    ...data,
    eddDate,
    departmentId: caller.departmentId || "dept-obg",
    obstetricFormula: `G${data.gravida}P${data.para}L${data.living}A${data.abortions}`,
    status: "active",
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  };
  await ref.set(record);
  await writeAuditLog(adminDb, {
    departmentId: record.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "OBG_ANC_REGISTERED",
    entity: "obgAntenatal",
    entityId: ref.id,
    uhid: data.motherUhid,
    requestId: ctx.requestId,
    details: `ANC registered ${record.obstetricFormula} EDD ${eddDate}`
  });
  return { ancId: ref.id, eddDate, obstetricFormula: record.obstetricFormula };
}
async function handleObgAddPartograph(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(partographSchema, raw);
  const { adminDb } = ensureAdmin();
  const evaluation = evaluatePartographProgress(data.hoursInActiveLabor, data.dilationCm);
  const ref = adminDb.collection("obgAntenatal").doc(data.ancId).collection("partograph").doc();
  const entry = {
    id: ref.id,
    ...data,
    evaluation,
    recordedBy: caller.uid,
    recordedByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  };
  await ref.set(entry);
  await adminDb.collection("obgAntenatal").doc(data.ancId).set(
    {
      latestPartograph: {
        hoursInActiveLabor: data.hoursInActiveLabor,
        dilationCm: data.dilationCm,
        fhrBpm: data.fhrBpm,
        zone: evaluation.zone,
        at: (/* @__PURE__ */ new Date()).toISOString()
      },
      updatedAt: FieldValue.serverTimestamp()
    },
    { merge: true }
  );
  if (evaluation.zone !== "NORMAL" || data.fhrBpm < 110 || data.fhrBpm > 160) {
    await adminDb.collection("notifications").add({
      departmentId: caller.departmentId || "dept-obg",
      type: "OBG_LABOUR_ALERT",
      severity: evaluation.zone === "ACTION" || data.fhrBpm < 110 ? "CRITICAL" : "HIGH",
      uhid: data.motherUhid,
      message: `Partograph ${evaluation.zone} (Dilation ${data.dilationCm}cm @ ${data.hoursInActiveLabor}h, FHR ${data.fhrBpm})`,
      read: false,
      createdAt: FieldValue.serverTimestamp()
    });
  }
  return { entryId: ref.id, evaluation };
}
async function handleObgRecordDelivery(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant", "pg", "staff"] });
  const data = parseInput(deliverySchema, raw);
  const { adminDb } = ensureAdmin();
  const signature = await buildAuthorSignature(caller);
  const deliveryRef = adminDb.collection("obgDeliveries").doc();
  const newbornRef = adminDb.collection("obgNewborns").doc(data.babyUhid);
  const birthRegNo = `BR-${(/* @__PURE__ */ new Date()).getFullYear()}-${deliveryRef.id.slice(0, 6).toUpperCase()}`;
  const deptId = caller.departmentId || "dept-obg";
  const batch = adminDb.batch();
  batch.set(deliveryRef, {
    id: deliveryRef.id,
    departmentId: deptId,
    ancId: data.ancId || null,
    motherUhid: data.motherUhid,
    motherName: data.motherName,
    fatherName: data.fatherName,
    mode: data.mode,
    deliveryDateTime: data.deliveryDateTime,
    gestationWeeks: data.gestationWeeks,
    estimatedBloodLossMl: data.estimatedBloodLossMl,
    complications: data.complications,
    babyUhid: data.babyUhid,
    birthRegNo,
    remarks: data.remarks,
    signature,
    createdAt: FieldValue.serverTimestamp()
  });
  batch.set(newbornRef, {
    babyUhid: data.babyUhid,
    motherUhid: data.motherUhid,
    motherName: data.motherName,
    fatherName: data.fatherName,
    deliveryId: deliveryRef.id,
    birthRegNo,
    sex: data.babySex,
    birthDateTime: data.deliveryDateTime,
    birthWeightGrams: data.birthWeightGrams,
    apgar1Min: data.apgar1Min,
    apgar5Min: data.apgar5Min,
    resuscitationNeeded: data.resuscitationNeeded,
    gestationWeeks: data.gestationWeeks,
    birthPlace: data.birthPlace,
    certificateStatus: "ready_for_municipal_filing",
    departmentId: deptId,
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp()
  });
  batch.set(adminDb.collection("patientsMaster").doc(data.motherUhid), { linkedChildUhids: FieldValue.arrayUnion(data.babyUhid) }, { merge: true });
  batch.set(adminDb.collection("patientsMaster").doc(data.babyUhid), { linkedMotherUhid: data.motherUhid }, { merge: true });
  if (data.ancId) {
    batch.set(adminDb.collection("obgAntenatal").doc(data.ancId), { status: "delivered", deliveryId: deliveryRef.id, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  }
  await batch.commit();
  await writeAuditLog(adminDb, {
    departmentId: deptId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "OBG_DELIVERY_RECORDED",
    entity: "obgDeliveries",
    entityId: deliveryRef.id,
    uhid: data.motherUhid,
    requestId: ctx.requestId,
    details: `Delivery (${data.mode}) linked mother ${data.motherUhid} <-> baby ${data.babyUhid} (${birthRegNo})`
  });
  return { deliveryId: deliveryRef.id, babyUhid: data.babyUhid, birthRegNo, signature };
}

// api/_lib/modules/lis.ts
import { z as z8 } from "zod";
function generateSampleBarcode(orderId, testCode) {
  const cleanCode = testCode.replace(/[^A-Z0-9]/gi, "").slice(-4).toUpperCase();
  const suffix = orderId.replace(/[^A-Z0-9]/gi, "").slice(0, 6).toUpperCase();
  return `LAB-${cleanCode}-${suffix}`;
}
function canTransitionLabOrder(from, to) {
  const allowed = {
    ordered: ["collected", "rejected"],
    collected: ["received", "rejected"],
    received: ["result_entered", "rejected"],
    result_entered: ["verified", "rejected"],
    rejected: ["collected"],
    verified: []
    // Immutable after pathologist verification — use addenda!
  };
  return Boolean(allowed[from]?.includes(to));
}
var createOrderSchema = z8.object({
  uhid: z8.string().trim().min(1),
  patientName: z8.string().trim().min(1),
  patientSex: z8.enum(["Male", "Female", "Other"]).default("Male"),
  patientAge: z8.number().min(0).max(130).default(35),
  encounterId: z8.string().trim().optional().default(""),
  sourceModule: z8.enum(["OPD", "IPD", "ER"]).default("OPD"),
  departmentId: z8.string().trim().min(1),
  testCode: z8.string().trim().min(2),
  priority: z8.enum(["routine", "urgent", "stat"]).default("routine")
});
var updateSampleSchema = z8.object({
  orderId: z8.string().trim().min(1),
  action: z8.enum(["collected", "received", "rejected"]),
  rejectionReason: z8.string().trim().max(300).optional()
});
var enterResultSchema = z8.object({
  orderId: z8.string().trim().min(1),
  numericValue: z8.number().optional(),
  textResult: z8.string().trim().max(1500).optional(),
  source: z8.enum(["manual", "analyser_hl7"]).default("manual"),
  analyserId: z8.string().trim().max(80).optional(),
  microbiology: z8.object({
    specimen: z8.string(),
    organism: z8.string(),
    colonyCount: z8.string().optional(),
    sensitivity: z8.array(
      z8.object({
        antibiotic: z8.string(),
        interpretation: z8.enum(["S", "I", "R"]),
        mic: z8.string().optional()
      })
    )
  }).optional()
});
var verifyResultSchema = z8.object({
  orderId: z8.string().trim().min(1),
  resultId: z8.string().trim().min(1),
  pathologistNote: z8.string().trim().max(600).optional().default("")
});
async function handleLisCreateOrder(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(createOrderSchema, raw);
  const { adminDb } = ensureAdmin();
  const meta = LAB_TEST_MASTER.find((t) => t.code === data.testCode);
  if (!meta) throw new RpcError("invalid-argument", `Unknown lab test code: ${data.testCode}`);
  const ref = adminDb.collection("labOrders").doc();
  const barcode = generateSampleBarcode(ref.id, meta.code);
  await ref.set({
    id: ref.id,
    ...data,
    testName: meta.name,
    labDepartment: meta.department,
    sampleType: meta.sampleType,
    container: meta.container,
    price: meta.price,
    targetTatMinutes: meta.tatMinutes,
    unit: meta.unit,
    barcode,
    status: "ordered",
    orderedAtMs: Date.now(),
    orderedBy: caller.uid,
    orderedByName: caller.name,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });
  await adminDb.collection("billingCharges").add({
    uhid: data.uhid,
    source: "LIS",
    refId: ref.id,
    item: `Lab: ${meta.name}`,
    category: "lab",
    qty: 1,
    unitPrice: meta.price,
    gstPct: 0,
    billed: false,
    departmentId: "dept-bill",
    createdAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "LIS_ORDER_CREATED",
    entity: "labOrders",
    entityId: ref.id,
    uhid: data.uhid,
    requestId: ctx.requestId,
    details: `Ordered ${meta.name} (${meta.code}) \u2022 ${data.priority}`
  });
  return { orderId: ref.id, barcode, status: "ordered" };
}
async function handleLisUpdateSample(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(updateSampleSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("labOrders").doc(data.orderId);
  const snap = await ref.get();
  if (!snap.exists) throw new RpcError("not-found", "Lab order not found.");
  const order = snap.data();
  if (!canTransitionLabOrder(order.status, data.action)) {
    throw new RpcError("failed-precondition", `Invalid sample transition: ${order.status} -> ${data.action}`);
  }
  if (data.action === "rejected" && !data.rejectionReason) {
    throw new RpcError("invalid-argument", "Rejection reason is required.");
  }
  const updates = {
    status: data.action,
    updatedAt: FieldValue.serverTimestamp()
  };
  if (data.action === "collected") {
    updates.collectedAt = (/* @__PURE__ */ new Date()).toISOString();
    updates.collectedBy = caller.uid;
    updates.barcode = order.barcode || generateSampleBarcode(order.id || ref.id, order.testCode || order.code || "LAB");
  } else if (data.action === "received") {
    updates.receivedAt = (/* @__PURE__ */ new Date()).toISOString();
    updates.receivedBy = caller.uid;
  } else {
    updates.rejectedAt = (/* @__PURE__ */ new Date()).toISOString();
    updates.rejectedBy = caller.uid;
    updates.rejectionReason = data.rejectionReason;
  }
  await ref.update(updates);
  return { orderId: data.orderId, status: data.action, barcode: updates.barcode || order.barcode };
}
async function handleLisEnterResult(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(enterResultSchema, raw);
  const { adminDb } = ensureAdmin();
  const orderRef = adminDb.collection("labOrders").doc(data.orderId);
  const snap = await orderRef.get();
  if (!snap.exists) throw new RpcError("not-found", "Lab order not found.");
  const order = snap.data();
  if (!canTransitionLabOrder(order.status, "result_entered")) {
    throw new RpcError("failed-precondition", `Sample must be received before entering results (current: ${order.status}).`);
  }
  const testCode = order.testCode || order.code;
  const evalRes = typeof data.numericValue === "number" ? evaluateLabValue({
    testCode,
    numericValue: data.numericValue,
    sex: order.patientSex || "Male",
    age: order.patientAge ?? 35
  }) : { flag: "NORMAL" };
  const resultRef = adminDb.collection("labResults").doc();
  const isCritical = evalRes.flag === "CRITICAL_LOW" || evalRes.flag === "CRITICAL_HIGH";
  await resultRef.set({
    id: resultRef.id,
    orderId: data.orderId,
    uhid: order.uhid,
    patientName: order.patientName || "",
    departmentId: order.departmentId || "dept-lab",
    encounterId: order.encounterId || null,
    testCode,
    testName: order.testName || order.name,
    numericValue: data.numericValue ?? null,
    textResult: data.textResult || "",
    unit: evalRes.unit || order.unit || "",
    refLow: evalRes.refLow ?? null,
    refHigh: evalRes.refHigh ?? null,
    flag: evalRes.flag,
    isCritical,
    source: data.source,
    analyserId: data.analyserId || null,
    microbiology: data.microbiology || null,
    status: "result_entered",
    enteredBy: caller.uid,
    enteredByName: caller.name,
    enteredAt: (/* @__PURE__ */ new Date()).toISOString(),
    createdAt: FieldValue.serverTimestamp()
  });
  await orderRef.update({
    status: "result_entered",
    resultId: resultRef.id,
    flag: evalRes.flag,
    isCritical,
    updatedAt: FieldValue.serverTimestamp()
  });
  if (isCritical) {
    await adminDb.collection("notifications").add({
      departmentId: order.departmentId || "dept-lab",
      type: "CRITICAL_LAB_VALUE",
      severity: "CRITICAL",
      uhid: order.uhid,
      toUid: order.orderedBy || null,
      message: `CRITICAL ${order.testName || testCode}: ${data.numericValue} ${evalRes.unit || ""} (${evalRes.flag}) for ${order.uhid}`,
      read: false,
      createdAt: FieldValue.serverTimestamp()
    });
  }
  return { resultId: resultRef.id, flag: evalRes.flag, isCritical };
}
async function handleLisVerifyResult(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant"] });
  const data = parseInput(verifyResultSchema, raw);
  const { adminDb } = ensureAdmin();
  const orderRef = adminDb.collection("labOrders").doc(data.orderId);
  const resultRef = adminDb.collection("labResults").doc(data.resultId);
  const [oSnap, rSnap] = await Promise.all([orderRef.get(), resultRef.get()]);
  if (!oSnap.exists || !rSnap.exists) throw new RpcError("not-found", "Lab order or result not found.");
  const order = oSnap.data();
  if (order.status === "verified") {
    throw new RpcError("failed-precondition", "Result is already verified & locked. Use addClinicalAddendum.");
  }
  const signature = await buildAuthorSignature(caller);
  const verifiedAtMs = Date.now();
  const tatMinutes = Math.max(1, Math.round((verifiedAtMs - (order.orderedAtMs || verifiedAtMs)) / 6e4));
  await resultRef.update({
    status: "verified",
    pathologistNote: data.pathologistNote,
    signature,
    verifiedAtMs,
    tatMinutes
  });
  await orderRef.update({
    status: "verified",
    verifiedAtMs,
    tatMinutes,
    updatedAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: order.departmentId || "dept-lab",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "LIS_RESULT_VERIFIED",
    entity: "labResults",
    entityId: data.resultId,
    uhid: order.uhid,
    requestId: ctx.requestId,
    details: `Verified ${order.testName || order.testCode} (TAT ${tatMinutes}m)`
  });
  return { resultId: data.resultId, status: "verified", tatMinutes, signature };
}

// api/_lib/modules/ris.ts
import { z as z9 } from "zod";
var MODALITY_PREP_INSTRUCTIONS = {
  "X-Ray": "Remove metallic jewellery/buttons from scan region. Confirm pregnancy status for females.",
  CT: "4-hour fasting if contrast-enhanced; verify latest Serum Creatinine & eGFR; check contrast allergy.",
  MRI: "Complete MRI metal safety checklist (pacemaker, aneurysm clips, cochlear implants). Remove all metal.",
  USG: "Abdomen: 6h fasting. Pelvis/KUB: full urinary bladder (drink 500-750 mL water 1h prior).",
  ECG: "Supine rest for 5 min; clean electrode sites; remove watches/metallic bracelets.",
  Echo: "No fasting required; wear loose front-open clothing.",
  TMT: "Light meal 2h prior; comfortable walking shoes; withhold beta-blockers only if instructed by physician."
};
function hasRisSlotConflict(existing, candidate) {
  return existing.some(
    (s) => s.status !== "cancelled" && s.modality === candidate.modality && s.date === candidate.date && s.slotTime === candidate.slotTime
  );
}
var createRisOrderSchema = z9.object({
  uhid: z9.string().trim().min(1),
  patientName: z9.string().trim().min(1),
  encounterId: z9.string().trim().optional().default(""),
  modality: z9.enum(["X-Ray", "CT", "MRI", "USG", "ECG", "Echo", "TMT"]),
  studyName: z9.string().trim().min(2).max(160),
  clinicalIndication: z9.string().trim().max(400).optional().default(""),
  priority: z9.enum(["routine", "urgent", "stat"]).default("routine"),
  departmentId: z9.string().trim().default("dept-radio")
});
var scheduleRisSchema = z9.object({
  orderId: z9.string().trim().min(1),
  date: z9.string().trim().min(8),
  slotTime: z9.string().trim().min(3),
  machineRoom: z9.string().trim().max(40).default("Room-1")
});
var reportRisSchema = z9.object({
  orderId: z9.string().trim().min(1),
  findings: z9.string().trim().min(5).max(5e3),
  impression: z9.string().trim().min(2).max(1e3),
  pacsUrl: z9.string().trim().max(500).optional().default(""),
  s3AttachmentId: z9.string().trim().max(120).optional().default(""),
  criticalFinding: z9.boolean().default(false)
});
async function handleRisCreateOrder(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(createRisOrderSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("risOrders").doc();
  const prepInstructions = MODALITY_PREP_INSTRUCTIONS[data.modality];
  await ref.set({
    id: ref.id,
    ...data,
    name: data.studyName,
    prepInstructions,
    status: "ordered",
    orderedBy: caller.uid,
    orderedByName: caller.name,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: data.departmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "RIS_ORDER_CREATED",
    entity: "risOrders",
    entityId: ref.id,
    uhid: data.uhid,
    requestId: ctx.requestId,
    details: `${data.modality}: ${data.studyName} (${data.priority})`
  });
  return { orderId: ref.id, prepInstructions, status: "ordered" };
}
async function handleRisScheduleOrder(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(scheduleRisSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("risOrders").doc(data.orderId);
  const snap = await ref.get();
  if (!snap.exists) throw new RpcError("not-found", "Diagnostic order not found.");
  const order = snap.data();
  const existingSnap = await adminDb.collection("risOrders").where("modality", "==", order.modality).where("date", "==", data.date).limit(60).get();
  const existing = existingSnap.docs.filter((d) => d.id !== data.orderId).map((d) => d.data());
  if (hasRisSlotConflict(existing, { modality: order.modality, date: data.date, slotTime: data.slotTime })) {
    throw new RpcError("already-exists", `${order.modality} slot ${data.date} ${data.slotTime} is already booked.`);
  }
  await ref.update({
    date: data.date,
    slotTime: data.slotTime,
    machineRoom: data.machineRoom,
    status: "scheduled",
    scheduledBy: caller.uid,
    updatedAt: FieldValue.serverTimestamp()
  });
  return { orderId: data.orderId, status: "scheduled", date: data.date, slotTime: data.slotTime };
}
async function handleRisSignReport(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant"] });
  const data = parseInput(reportRisSchema, raw);
  const { adminDb } = ensureAdmin();
  const orderRef = adminDb.collection("risOrders").doc(data.orderId);
  const snap = await orderRef.get();
  if (!snap.exists) throw new RpcError("not-found", "Diagnostic order not found.");
  const order = snap.data();
  if (order.status === "reported") {
    throw new RpcError("failed-precondition", "Report already signed & immutable. Use addClinicalAddendum.");
  }
  const signature = await buildAuthorSignature(caller);
  const reportRef = adminDb.collection("radiologyReports").doc();
  await reportRef.set({
    id: reportRef.id,
    orderId: data.orderId,
    uhid: order.uhid,
    patientName: order.patientName || "",
    departmentId: order.departmentId || "dept-radio",
    encounterId: order.encounterId || null,
    modality: order.modality,
    studyName: order.studyName || order.name,
    findings: data.findings,
    impression: data.impression,
    pacsUrl: data.pacsUrl,
    s3AttachmentId: data.s3AttachmentId,
    criticalFinding: data.criticalFinding,
    signature,
    createdAt: FieldValue.serverTimestamp()
  });
  await orderRef.update({
    status: "reported",
    reportId: reportRef.id,
    pacsUrl: data.pacsUrl,
    criticalFinding: data.criticalFinding,
    updatedAt: FieldValue.serverTimestamp()
  });
  if (data.criticalFinding) {
    await adminDb.collection("notifications").add({
      departmentId: order.departmentId || "dept-radio",
      type: "CRITICAL_RADIOLOGY_FINDING",
      severity: "CRITICAL",
      uhid: order.uhid,
      toUid: order.orderedBy || null,
      message: `CRITICAL ${order.modality} (${order.studyName}): ${data.impression}`,
      read: false,
      createdAt: FieldValue.serverTimestamp()
    });
  }
  await writeAuditLog(adminDb, {
    departmentId: order.departmentId || "dept-radio",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "RIS_REPORT_SIGNED",
    entity: "radiologyReports",
    entityId: reportRef.id,
    uhid: order.uhid,
    requestId: ctx.requestId,
    details: `Signed ${order.modality} report (${order.studyName})`
  });
  return { reportId: reportRef.id, status: "reported", signature };
}

// api/_lib/modules/bloodbank.ts
import { z as z10 } from "zod";
var SHELF_LIFE_DAYS = {
  PRBC: 42,
  FFP: 365,
  Platelets: 5,
  Cryo: 365
};
function computeComponentExpiry(donationDateIso, component) {
  const d = /* @__PURE__ */ new Date(`${donationDateIso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "";
  d.setUTCDate(d.getUTCDate() + SHELF_LIFE_DAYS[component]);
  return d.toISOString().slice(0, 10);
}
function isBloodGroupCompatible(donor, recipient) {
  const rbcCompat = {
    "O-": ["O-"],
    "O+": ["O-", "O+"],
    "A-": ["O-", "A-"],
    "A+": ["O-", "O+", "A-", "A+"],
    "B-": ["O-", "B-"],
    "B+": ["O-", "O+", "B-", "B+"],
    "AB-": ["O-", "A-", "B-", "AB-"],
    "AB+": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"]
  };
  return Boolean(rbcCompat[recipient]?.includes(donor));
}
function isScreeningClear(screening) {
  return Object.values(screening).every((v) => v === "non_reactive");
}
var bloodGroupEnum = z10.enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]);
var registerDonationSchema = z10.object({
  donorName: z10.string().trim().min(2),
  age: z10.number().int().min(18).max(65),
  mobile: z10.string().trim().min(8).max(15),
  bloodGroup: bloodGroupEnum,
  donationDate: z10.string().trim().min(8),
  bagNo: z10.string().trim().min(3),
  volumeMl: z10.number().min(250).max(500).default(350),
  screening: z10.object({
    hiv: z10.enum(["non_reactive", "reactive"]),
    hbv: z10.enum(["non_reactive", "reactive"]),
    hcv: z10.enum(["non_reactive", "reactive"]),
    syphilis: z10.enum(["non_reactive", "reactive"]),
    malaria: z10.enum(["non_reactive", "reactive"])
  }),
  separateComponents: z10.array(z10.enum(["PRBC", "FFP", "Platelets", "Cryo"])).default(["PRBC", "FFP"])
});
var issueUnitSchema = z10.object({
  unitId: z10.string().trim().min(1),
  patientUhid: z10.string().trim().min(1),
  patientName: z10.string().trim().min(1),
  recipientGroup: bloodGroupEnum,
  crossMatchStatus: z10.enum(["compatible", "incompatible"]),
  indication: z10.string().trim().min(2).max(200)
});
var returnUnitSchema = z10.object({
  unitId: z10.string().trim().min(1),
  reason: z10.string().trim().min(3).max(200),
  quarantine: z10.boolean().default(true)
});
var reactionSchema = z10.object({
  unitId: z10.string().trim().min(1),
  patientUhid: z10.string().trim().min(1),
  reactionType: z10.enum(["febrile", "allergic", "haemolytic", "taco", "trali", "other"]),
  severity: z10.enum(["mild", "moderate", "severe"]),
  symptoms: z10.string().trim().min(3).max(600),
  actionTaken: z10.string().trim().min(3).max(600)
});
async function handleBloodRegisterDonation(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(registerDonationSchema, raw);
  const { adminDb } = ensureAdmin();
  const clear = isScreeningClear(data.screening);
  const donorRef = adminDb.collection("bloodDonors").doc();
  const batch = adminDb.batch();
  batch.set(donorRef, {
    id: donorRef.id,
    donorName: data.donorName,
    age: data.age,
    mobile: data.mobile,
    bloodGroup: data.bloodGroup,
    donationDate: data.donationDate,
    bagNo: data.bagNo,
    volumeMl: data.volumeMl,
    screening: data.screening,
    screeningClear: clear,
    departmentId: "dept-bloodbank",
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp()
  });
  const createdUnits = [];
  if (clear) {
    for (const comp of data.separateComponents) {
      const unitRef = adminDb.collection("bloodUnits").doc();
      const expiryDate = computeComponentExpiry(data.donationDate, comp);
      createdUnits.push(unitRef.id);
      batch.set(unitRef, {
        id: unitRef.id,
        donorId: donorRef.id,
        bagNo: `${data.bagNo}-${comp}`,
        bloodGroup: data.bloodGroup,
        component: comp,
        collectionDate: data.donationDate,
        expiryDate,
        status: "available",
        departmentId: "dept-bloodbank",
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp()
      });
    }
  }
  await batch.commit();
  await writeAuditLog(adminDb, {
    departmentId: "dept-bloodbank",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: clear ? "BLOOD_DONATION_SEPARATED" : "BLOOD_DONATION_DISCARDED_TTI",
    entity: "bloodDonors",
    entityId: donorRef.id,
    requestId: ctx.requestId,
    details: `Bag ${data.bagNo} (${data.bloodGroup}) \u2022 ${clear ? `${createdUnits.length} components released` : "TTI reactive \u2014 quarantined"}`
  });
  return { donorId: donorRef.id, screeningClear: clear, unitIds: createdUnits };
}
async function handleBloodIssueUnit(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(issueUnitSchema, raw);
  const { adminDb } = ensureAdmin();
  if (data.crossMatchStatus !== "compatible") {
    throw new RpcError("failed-precondition", "Cannot issue unit with incompatible cross-match.");
  }
  const unitRef = adminDb.collection("bloodUnits").doc(data.unitId);
  const issuedUnit = await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(unitRef);
    if (!snap.exists) throw new RpcError("not-found", "Blood unit not found.");
    const unit = snap.data();
    if (unit.status !== "available") {
      throw new RpcError("failed-precondition", `Unit is not available (current: ${unit.status}).`);
    }
    const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    if (unit.expiryDate && unit.expiryDate < today) {
      throw new RpcError("failed-precondition", `Unit expired on ${unit.expiryDate}.`);
    }
    if (!isBloodGroupCompatible(unit.bloodGroup, data.recipientGroup)) {
      throw new RpcError("failed-precondition", `ABO/Rh mismatch: donor ${unit.bloodGroup} -> recipient ${data.recipientGroup}.`);
    }
    tx.update(unitRef, {
      status: "issued",
      issuedToUhid: data.patientUhid,
      issuedToName: data.patientName,
      recipientGroup: data.recipientGroup,
      indication: data.indication,
      issuedBy: caller.uid,
      issuedAt: (/* @__PURE__ */ new Date()).toISOString(),
      updatedAt: FieldValue.serverTimestamp()
    });
    return unit;
  });
  await writeAuditLog(adminDb, {
    departmentId: "dept-bloodbank",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "BLOOD_UNIT_ISSUED",
    entity: "bloodUnits",
    entityId: data.unitId,
    uhid: data.patientUhid,
    requestId: ctx.requestId,
    details: `Issued ${issuedUnit.bagNo} (${issuedUnit.bloodGroup}) to ${data.patientUhid} (${data.recipientGroup})`
  });
  return { unitId: data.unitId, status: "issued", bagNo: issuedUnit.bagNo };
}
async function handleBloodReturnUnit(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(returnUnitSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("bloodUnits").doc(data.unitId);
  await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new RpcError("not-found", "Blood unit not found.");
    if (snap.data().status !== "issued") {
      throw new RpcError("failed-precondition", "Only issued units can be returned.");
    }
    tx.update(ref, {
      status: data.quarantine ? "quarantined" : "available",
      returnReason: data.reason,
      returnedBy: caller.uid,
      returnedAt: (/* @__PURE__ */ new Date()).toISOString(),
      updatedAt: FieldValue.serverTimestamp()
    });
  });
  return { unitId: data.unitId, status: data.quarantine ? "quarantined" : "available" };
}
async function handleBloodLogReaction(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(reactionSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("bloodReactions").doc();
  await ref.set({
    id: ref.id,
    ...data,
    reportedBy: caller.uid,
    reportedByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });
  await adminDb.collection("notifications").add({
    departmentId: "dept-bloodbank",
    type: "TRANSFUSION_REACTION",
    severity: data.severity === "severe" ? "CRITICAL" : "HIGH",
    uhid: data.patientUhid,
    message: `Transfusion reaction (${data.reactionType}/${data.severity}) for unit ${data.unitId}`,
    read: false,
    createdAt: FieldValue.serverTimestamp()
  });
  return { reactionId: ref.id };
}

// api/_lib/modules/pharmacy.ts
import { z as z11 } from "zod";
function selectBatchesFefo(batches, qtyNeeded, todayIso = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)) {
  const valid = batches.filter((b) => b.qtyAvailable > 0 && b.expiryDate >= todayIso).sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  const allocations = [];
  let remaining = qtyNeeded;
  for (const b of valid) {
    if (remaining <= 0) break;
    const take = Math.min(b.qtyAvailable, remaining);
    allocations.push({ batch: b, take });
    remaining -= take;
  }
  return { allocations, shortfall: Math.max(0, remaining) };
}
function computeGstInvoice(lines) {
  let subtotal = 0;
  let gstAmount = 0;
  for (const l of lines) {
    const base = l.qty * l.unitPrice;
    subtotal += base;
    gstAmount += base * (l.gstPct / 100);
  }
  subtotal = Number(subtotal.toFixed(2));
  gstAmount = Number(gstAmount.toFixed(2));
  const total = Number((subtotal + gstAmount).toFixed(2));
  return { subtotal, gstAmount, total };
}
var grnSchema = z11.object({
  supplierName: z11.string().trim().min(2),
  invoiceNo: z11.string().trim().min(1),
  drugId: z11.string().trim().min(1),
  batchNo: z11.string().trim().min(2),
  expiryDate: z11.string().trim().min(8),
  qty: z11.number().int().min(1).max(1e5),
  unitCost: z11.number().min(0.01),
  mrp: z11.number().min(0.01).optional()
});
var dispenseSchema = z11.object({
  channel: z11.enum(["ip_indent", "op_sale"]),
  uhid: z11.string().trim().min(1),
  patientName: z11.string().trim().min(1),
  orderId: z11.string().trim().min(2, "Dispensing must tie back to a patient order/prescription ID."),
  drugId: z11.string().trim().min(1),
  qty: z11.number().int().min(1).max(1e3),
  prescribedByName: z11.string().trim().optional().default(""),
  substitutedFrom: z11.string().trim().optional().default("")
});
var returnSchema = z11.object({
  stockId: z11.string().trim().min(1),
  qty: z11.number().int().min(1).max(1e3),
  uhid: z11.string().trim().optional().default(""),
  reason: z11.string().trim().min(3).max(200)
});
async function handlePharmacyReceiveGrn(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(grnSchema, raw);
  const { adminDb } = ensureAdmin();
  const drug = DRUG_MASTER.find((d) => d.id === data.drugId);
  if (!drug) throw new RpcError("invalid-argument", `Unknown drugId: ${data.drugId}`);
  const stockRef = adminDb.collection("pharmacyStock").doc();
  const ledgerRef = adminDb.collection("pharmacyLedger").doc();
  const grnNo = `GRN-${Date.now().toString().slice(-6)}`;
  const batch = adminDb.batch();
  batch.set(stockRef, {
    id: stockRef.id,
    grnNo,
    supplierName: data.supplierName,
    invoiceNo: data.invoiceNo,
    drugId: drug.id,
    generic: drug.generic,
    brand: drug.brand,
    strength: drug.strength,
    form: drug.form,
    scheduleH1: Boolean(drug.scheduleH1),
    narcotic: Boolean(drug.narcotic),
    batchNo: data.batchNo,
    expiryDate: data.expiryDate,
    qtyAvailable: data.qty,
    unitCost: data.unitCost,
    unitPrice: data.mrp ?? drug.unitPrice,
    gstPct: drug.gstPct,
    reorderLevel: drug.reorderLevel,
    departmentId: "dept-pharmacy",
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });
  batch.set(ledgerRef, {
    id: ledgerRef.id,
    type: "GRN_IN",
    drugId: drug.id,
    generic: drug.generic,
    batchNo: data.batchNo,
    qtyDelta: data.qty,
    refNo: grnNo,
    departmentId: "dept-pharmacy",
    actorUid: caller.uid,
    actorName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });
  await batch.commit();
  await writeAuditLog(adminDb, {
    departmentId: "dept-pharmacy",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "PHARMACY_GRN_RECEIVED",
    entity: "pharmacyStock",
    entityId: stockRef.id,
    requestId: ctx.requestId,
    details: `${grnNo}: ${drug.generic} x${data.qty} (Batch ${data.batchNo}, Exp ${data.expiryDate})`
  });
  return { stockId: stockRef.id, grnNo };
}
async function handlePharmacyDispense(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(dispenseSchema, raw);
  const { adminDb } = ensureAdmin();
  const drug = DRUG_MASTER.find((d) => d.id === data.drugId);
  if (!drug) throw new RpcError("invalid-argument", `Unknown drugId: ${data.drugId}`);
  const stockSnap = await adminDb.collection("pharmacyStock").where("drugId", "==", data.drugId).limit(50).get();
  const candidates = stockSnap.docs.map((d) => {
    const s = d.data();
    return {
      id: d.id,
      batchNo: s.batchNo,
      expiryDate: s.expiryDate,
      qtyAvailable: Number(s.qtyAvailable || 0),
      unitPrice: Number(s.unitPrice ?? drug.unitPrice),
      gstPct: Number(s.gstPct ?? drug.gstPct)
    };
  });
  const fefo = selectBatchesFefo(candidates, data.qty);
  if (fefo.shortfall > 0) {
    throw new RpcError("failed-precondition", `Insufficient non-expired stock for ${drug.generic}. Short by ${fefo.shortfall} units.`);
  }
  const invoiceLines = fefo.allocations.map((a) => ({
    qty: a.take,
    unitPrice: a.batch.unitPrice,
    gstPct: a.batch.gstPct
  }));
  const totals = computeGstInvoice(invoiceLines);
  const invoiceNo = `INV-${Date.now().toString().slice(-6)}`;
  const dispenseRef = adminDb.collection("pharmacyDispenses").doc();
  await adminDb.runTransaction(async (tx) => {
    for (const alloc of fefo.allocations) {
      const sRef = adminDb.collection("pharmacyStock").doc(alloc.batch.id);
      const live = await tx.get(sRef);
      const avail = Number(live.data()?.qtyAvailable || 0);
      if (avail < alloc.take) {
        throw new RpcError("failed-precondition", `Concurrent stock update on batch ${alloc.batch.batchNo}; retry dispense.`);
      }
      tx.update(sRef, {
        qtyAvailable: avail - alloc.take,
        updatedAt: FieldValue.serverTimestamp()
      });
      const ledgerRef = adminDb.collection("pharmacyLedger").doc();
      tx.set(ledgerRef, {
        id: ledgerRef.id,
        type: data.channel === "ip_indent" ? "IP_INDENT_OUT" : "OP_SALE_OUT",
        drugId: drug.id,
        generic: drug.generic,
        batchNo: alloc.batch.batchNo,
        qtyDelta: -alloc.take,
        orderId: data.orderId,
        uhid: data.uhid,
        refNo: invoiceNo,
        departmentId: "dept-pharmacy",
        actorUid: caller.uid,
        actorName: caller.name,
        createdAt: FieldValue.serverTimestamp()
      });
    }
    tx.set(dispenseRef, {
      id: dispenseRef.id,
      invoiceNo,
      channel: data.channel,
      uhid: data.uhid,
      patientName: data.patientName,
      orderId: data.orderId,
      drugId: drug.id,
      drugName: `${drug.generic} ${drug.strength}`,
      substitutedFrom: data.substitutedFrom || null,
      qty: data.qty,
      allocations: fefo.allocations.map((a) => ({ batchNo: a.batch.batchNo, expiryDate: a.batch.expiryDate, qty: a.take, unitPrice: a.batch.unitPrice, gstPct: a.batch.gstPct })),
      totals,
      prescribedByName: data.prescribedByName,
      scheduleH1: Boolean(drug.scheduleH1),
      narcotic: Boolean(drug.narcotic),
      departmentId: "dept-pharmacy",
      dispensedBy: caller.uid,
      dispensedByName: caller.name,
      dispensedAt: (/* @__PURE__ */ new Date()).toISOString(),
      createdAt: FieldValue.serverTimestamp()
    });
    if (drug.scheduleH1 || drug.narcotic) {
      const ctrlRef = adminDb.collection("pharmacyControlledLog").doc();
      tx.set(ctrlRef, {
        id: ctrlRef.id,
        category: drug.narcotic ? "NARCOTIC" : "SCHEDULE_H1",
        invoiceNo,
        orderId: data.orderId,
        uhid: data.uhid,
        patientName: data.patientName,
        drugName: `${drug.generic} ${drug.strength}`,
        qty: data.qty,
        prescribedByName: data.prescribedByName || "Verified Order",
        dispensedByName: caller.name,
        createdAt: FieldValue.serverTimestamp()
      });
    }
    if (data.channel === "ip_indent") {
      const bcRef = adminDb.collection("billingCharges").doc();
      tx.set(bcRef, {
        id: bcRef.id,
        uhid: data.uhid,
        source: "PHARMACY",
        refId: invoiceNo,
        item: `Rx: ${drug.generic} ${drug.strength}`,
        category: "pharmacy",
        qty: data.qty,
        unitPrice: totals.total / data.qty,
        gstPct: 0,
        billed: false,
        departmentId: "dept-bill",
        createdAt: FieldValue.serverTimestamp()
      });
    }
  });
  await writeAuditLog(adminDb, {
    departmentId: "dept-pharmacy",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "PHARMACY_DISPENSED",
    entity: "pharmacyDispenses",
    entityId: dispenseRef.id,
    uhid: data.uhid,
    requestId: ctx.requestId,
    details: `${invoiceNo} (${data.channel}) ${drug.generic} x${data.qty} tied to order ${data.orderId}`
  });
  return { dispenseId: dispenseRef.id, invoiceNo, totals, allocations: fefo.allocations.map((a) => ({ batchNo: a.batch.batchNo, qty: a.take })) };
}
async function handlePharmacyReturn(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(returnSchema, raw);
  const { adminDb } = ensureAdmin();
  const stockRef = adminDb.collection("pharmacyStock").doc(data.stockId);
  await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(stockRef);
    if (!snap.exists) throw new RpcError("not-found", "Stock batch not found.");
    const s = snap.data();
    tx.update(stockRef, {
      qtyAvailable: Number(s.qtyAvailable || 0) + data.qty,
      updatedAt: FieldValue.serverTimestamp()
    });
    const ledgerRef = adminDb.collection("pharmacyLedger").doc();
    tx.set(ledgerRef, {
      id: ledgerRef.id,
      type: "PATIENT_RETURN_IN",
      drugId: s.drugId,
      generic: s.generic,
      batchNo: s.batchNo,
      qtyDelta: data.qty,
      uhid: data.uhid || null,
      reason: data.reason,
      departmentId: "dept-pharmacy",
      actorUid: caller.uid,
      actorName: caller.name,
      createdAt: FieldValue.serverTimestamp()
    });
  });
  return { stockId: data.stockId, returnedQty: data.qty };
}

// api/_lib/modules/support.ts
import { z as z12 } from "zod";
function canReleaseCssdCycle(chemicalIndicator, biologicalIndicator) {
  return chemicalIndicator === "pass" && biologicalIndicator === "pass";
}
function canReleaseMortuaryBody(isMlc, policeNocReceived) {
  if (isMlc && !policeNocReceived) return false;
  return true;
}
var supportEntrySchema = z12.object({
  category: z12.enum(["dietary", "cssd", "mortuary", "ambulance", "physio_dialysis", "infection_control"]),
  uhid: z12.string().trim().optional().default(""),
  title: z12.string().trim().min(2).max(160),
  payload: z12.record(z12.string(), z12.any()).default({})
});
var SUPPORT_COLLECTION = {
  dietary: "dietOrders",
  cssd: "cssdCycles",
  mortuary: "mortuaryRegister",
  ambulance: "ambulanceTrips",
  physio_dialysis: "therapySessions",
  infection_control: "haiSurveillance"
};
async function handleSupportCreateEntry(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(supportEntrySchema, raw);
  const { adminDb } = ensureAdmin();
  if (data.category === "cssd") {
    const chem = data.payload.chemicalIndicator || "pass";
    const bio = data.payload.biologicalIndicator || "pending";
    data.payload.released = canReleaseCssdCycle(chem, bio);
  }
  if (data.category === "mortuary" && data.payload.handoverRequested) {
    if (!canReleaseMortuaryBody(Boolean(data.payload.isMlc), Boolean(data.payload.policeNocReceived))) {
      throw new RpcError("failed-precondition", "MLC mortuary handover blocked until Police NOC / Postmortem clearance is recorded.");
    }
  }
  if (data.category === "ambulance" && data.payload.odometerStart !== void 0 && data.payload.odometerEnd !== void 0) {
    data.payload.distanceKm = Math.max(0, Number(data.payload.odometerEnd) - Number(data.payload.odometerStart));
  }
  const col = SUPPORT_COLLECTION[data.category];
  const ref = adminDb.collection(col).doc();
  await ref.set({
    id: ref.id,
    category: data.category,
    uhid: data.uhid || null,
    title: data.title,
    ...data.payload,
    active: data.payload.active ?? true,
    departmentId: caller.departmentId || `dept-${data.category}`,
    createdBy: caller.uid,
    createdByName: caller.name,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });
  if (data.category === "infection_control" && data.payload.isolationType) {
    await adminDb.collection("notifications").add({
      departmentId: caller.departmentId || "dept-infection",
      type: "ISOLATION_FLAG",
      severity: data.payload.isolationType === "Airborne" ? "CRITICAL" : "HIGH",
      uhid: data.uhid || null,
      message: `${data.payload.isolationType} isolation flagged: ${data.title}`,
      read: false,
      createdAt: FieldValue.serverTimestamp()
    });
  }
  await writeAuditLog(adminDb, {
    departmentId: caller.departmentId || `dept-${data.category}`,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: `SUPPORT_${data.category.toUpperCase()}_CREATED`,
    entity: col,
    entityId: ref.id,
    uhid: data.uhid || null,
    requestId: ctx.requestId,
    details: `${data.category}: ${data.title}`
  });
  return { entryId: ref.id, collection: col, released: data.payload.released };
}

// api/_lib/modules/frontoffice.ts
import { z as z13 } from "zod";
function formatPassCode(seq, type) {
  return `${type === "ATTENDANT" ? "ATT" : "VIS"}-${(/* @__PURE__ */ new Date()).getFullYear()}-${String(seq).padStart(5, "0")}`;
}
var createVisitSchema = z13.object({
  uhid: z13.string().trim().min(1),
  patientName: z13.string().trim().min(1),
  visitType: z13.enum(["OPD", "IPD", "DAYCARE"]),
  departmentId: z13.string().trim().min(1),
  doctorName: z13.string().trim().default("Duty Doctor"),
  payerType: z13.enum(["Cash", "Corporate", "TPA", "PM-JAY", "CGHS/ECHS"]).default("Cash"),
  idType: z13.enum(["None", "Aadhaar", "PAN", "DrivingLicence", "Passport"]).default("None"),
  aadhaarLast4: z13.string().regex(/^[0-9]{4}$/, "Store last 4 digits of Aadhaar only").optional().or(z13.literal("")),
  idS3Ref: z13.string().trim().max(200).optional().default("")
});
var issuePassSchema = z13.object({
  passType: z13.enum(["VISITOR", "ATTENDANT"]),
  holderName: z13.string().trim().min(2),
  mobile: z13.string().trim().min(8).max(15),
  patientUhid: z13.string().trim().min(1),
  wardOrRoom: z13.string().trim().min(1),
  validHours: z13.number().int().min(1).max(168).default(24)
});
var enquiryCallSchema = z13.object({
  kind: z13.enum(["enquiry", "call_log"]),
  callerName: z13.string().trim().min(2),
  mobile: z13.string().trim().min(8).max(15),
  topic: z13.string().trim().min(2).max(200),
  department: z13.string().trim().default("General"),
  callbackDueAt: z13.string().trim().optional().default(""),
  status: z13.enum(["open", "callback_scheduled", "resolved"]).default("open")
});
async function handleFoCreateVisit(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(createVisitSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("frontOfficeVisits").doc();
  await ref.set({
    id: ref.id,
    ...data,
    status: "registered",
    departmentId: data.departmentId,
    createdBy: caller.uid,
    createdByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: "dept-front",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "FO_VISIT_CREATED",
    entity: "frontOfficeVisits",
    entityId: ref.id,
    uhid: data.uhid,
    requestId: ctx.requestId,
    details: `${data.visitType} visit (${data.payerType}) for ${data.uhid}`
  });
  return { visitId: ref.id, status: "registered" };
}
async function handleFoIssuePass(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(issuePassSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("visitorPasses").doc();
  const seq = Date.now() % 1e5;
  const passCode = formatPassCode(seq, data.passType);
  const validUntil = new Date(Date.now() + data.validHours * 36e5).toISOString();
  await ref.set({
    id: ref.id,
    passCode,
    ...data,
    validUntil,
    active: true,
    departmentId: "dept-front",
    issuedBy: caller.uid,
    issuedByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });
  return { passId: ref.id, passCode, validUntil };
}
async function handleFoLogEnquiryOrCall(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(enquiryCallSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("frontOfficeEnquiries").doc();
  await ref.set({
    id: ref.id,
    ...data,
    departmentId: "dept-front",
    loggedBy: caller.uid,
    loggedByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });
  return { entryId: ref.id, status: data.status };
}

// api/_lib/modules/billing.ts
import { z as z14 } from "zod";
function getDiscountLimitPct(role, permissions = []) {
  if (role === "superAdmin") return 100;
  if (role === "hod" || permissions.includes("billing.discount")) return 25;
  return 5;
}
function computeBillTotals(params) {
  let grossSubtotal = 0;
  let gstAmount = 0;
  const discPct = Math.max(0, Math.min(100, params.discountPct || 0));
  for (const l of params.lines) {
    const base = l.qty * l.unitPrice;
    grossSubtotal += base;
    const discountedBase = base * (1 - discPct / 100);
    gstAmount += discountedBase * ((l.gstPct || 0) / 100);
  }
  grossSubtotal = Number(grossSubtotal.toFixed(2));
  const discountAmount = Number((grossSubtotal * discPct / 100).toFixed(2));
  gstAmount = Number(gstAmount.toFixed(2));
  const netTotal = Number((grossSubtotal - discountAmount + gstAmount).toFixed(2));
  const advancePaid = Number((params.advancePaid || 0).toFixed(2));
  const balanceDue = Number((netTotal - advancePaid).toFixed(2));
  return { grossSubtotal, discountAmount, gstAmount, netTotal, advancePaid, balanceDue };
}
var createBillSchema = z14.object({
  uhid: z14.string().trim().min(1),
  patientName: z14.string().trim().min(1),
  encounterType: z14.enum(["OPD", "IPD", "ER"]),
  billType: z14.enum(["estimate", "interim", "final", "package", "opd_receipt"]).default("final"),
  priceList: z14.enum(["Cash", "Corporate", "TPA", "PM-JAY", "CGHS/ECHS"]).default("Cash"),
  packageExclusions: z14.array(z14.string()).default([]),
  lines: z14.array(
    z14.object({
      item: z14.string().min(1),
      qty: z14.number().min(0.1),
      unitPrice: z14.number().min(0),
      gstPct: z14.number().min(0).max(28).default(0),
      category: z14.string().default("service")
    })
  ).min(1),
  discountPct: z14.number().min(0).max(100).default(0),
  discountReason: z14.string().optional().default(""),
  advancePaid: z14.number().min(0).default(0),
  paymentMode: z14.enum(["Cash", "Card", "UPI", "Cheque", "Credit_TPA"]).default("Cash"),
  counterId: z14.string().default("COUNTER-1"),
  pullAccruedChargeIds: z14.array(z14.string()).default([])
});
var reversalSchema = z14.object({
  billId: z14.string().trim().min(1),
  kind: z14.enum(["cancellation_reversal", "credit_note", "refund"]),
  amount: z14.number().min(0.01),
  reason: z14.string().trim().min(4).max(300)
});
var closeCounterSchema = z14.object({
  counterId: z14.string().trim().min(1),
  date: z14.string().trim().min(8),
  expectedCash: z14.number().min(0),
  countedCash: z14.number().min(0),
  cardTotal: z14.number().min(0).default(0),
  upiTotal: z14.number().min(0).default(0),
  chequeTotal: z14.number().min(0).default(0)
});
async function handleBillingCreateBill(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(createBillSchema, raw);
  const { adminDb } = ensureAdmin();
  const maxDisc = getDiscountLimitPct(caller.role, caller.permissions);
  if (data.discountPct > maxDisc) {
    throw new RpcError("permission-denied", `Discount ${data.discountPct}% exceeds your role approval limit (${maxDisc}%).`);
  }
  const totals = computeBillTotals({
    lines: data.lines,
    discountPct: data.discountPct,
    advancePaid: data.advancePaid
  });
  const billRef = adminDb.collection("bills").doc();
  const billNo = `BILL-${(/* @__PURE__ */ new Date()).getFullYear()}-${billRef.id.slice(0, 6).toUpperCase()}`;
  const batch = adminDb.batch();
  batch.set(billRef, {
    id: billRef.id,
    billNo,
    ...data,
    totals,
    status: data.billType === "estimate" ? "estimate" : totals.balanceDue <= 0 ? "paid" : "open",
    departmentId: "dept-bill",
    createdBy: caller.uid,
    createdByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });
  if (data.billType !== "estimate" && data.paymentMode !== "Credit_TPA") {
    const receiptAmount = data.advancePaid > 0 ? data.advancePaid : totals.netTotal;
    const rcptRef = adminDb.collection("billingReceipts").doc();
    batch.set(rcptRef, {
      id: rcptRef.id,
      receiptNo: `RCPT-${rcptRef.id.slice(0, 6).toUpperCase()}`,
      billId: billRef.id,
      billNo,
      uhid: data.uhid,
      patientName: data.patientName,
      amount: receiptAmount,
      paymentMode: data.paymentMode,
      counterId: data.counterId,
      departmentId: "dept-bill",
      receivedBy: caller.uid,
      receivedByName: caller.name,
      createdAt: FieldValue.serverTimestamp()
    });
  }
  for (const cid of data.pullAccruedChargeIds) {
    batch.set(adminDb.collection("billingCharges").doc(cid), { billed: true, billNo, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  }
  await batch.commit();
  await writeAuditLog(adminDb, {
    departmentId: "dept-bill",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "BILL_CREATED",
    entity: "bills",
    entityId: billRef.id,
    uhid: data.uhid,
    requestId: ctx.requestId,
    details: `${billNo} (${data.encounterType}/${data.priceList}) Net \u20B9${totals.netTotal}`
  });
  return { billId: billRef.id, billNo, totals };
}
async function handleBillingCreateReversal(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(reversalSchema, raw);
  const { adminDb } = ensureAdmin();
  const billSnap = await adminDb.collection("bills").doc(data.billId).get();
  if (!billSnap.exists) throw new RpcError("not-found", "Original bill not found.");
  const bill = billSnap.data();
  const revRef = adminDb.collection("billReversals").doc();
  await revRef.set({
    id: revRef.id,
    billId: data.billId,
    billNo: bill.billNo,
    uhid: bill.uhid,
    kind: data.kind,
    amount: -Math.abs(data.amount),
    reason: data.reason,
    approverUid: caller.uid,
    approverName: caller.name,
    departmentId: "dept-bill",
    createdAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: "dept-bill",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: `BILL_${data.kind.toUpperCase()}`,
    entity: "billReversals",
    entityId: revRef.id,
    uhid: bill.uhid,
    requestId: ctx.requestId,
    details: `Reversal \u20B9${data.amount} against ${bill.billNo} (reason: ${data.reason})`
  });
  return { reversalId: revRef.id, billNo: bill.billNo };
}
async function handleBillingCloseCounter(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(closeCounterSchema, raw);
  const { adminDb } = ensureAdmin();
  const variance = Number((data.countedCash - data.expectedCash).toFixed(2));
  const ref = adminDb.collection("counterClosings").doc();
  await ref.set({
    id: ref.id,
    ...data,
    variance,
    departmentId: "dept-bill",
    closedBy: caller.uid,
    closedByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });
  return { closingId: ref.id, variance };
}

// api/_lib/modules/tpa.ts
import { z as z15 } from "zod";
function computeSettlementReconciliation(params) {
  const tds = params.tdsDeducted || 0;
  const disallowed = params.disallowedAmount || 0;
  const shortPayment = Number((params.claimedAmount - params.settledAmount - tds - disallowed).toFixed(2));
  return { claimedAmount: params.claimedAmount, settledAmount: params.settledAmount, tds, disallowed, shortPayment };
}
var createClaimSchema = z15.object({
  uhid: z15.string().trim().min(1),
  patientName: z15.string().trim().min(1),
  payerName: z15.string().trim().min(2),
  scheme: z15.enum(["TPA", "Corporate", "PM-JAY", "CGHS/ECHS"]).default("TPA"),
  policyNo: z15.string().trim().min(2),
  packageCode: z15.string().trim().optional().default(""),
  estimatedAmount: z15.number().min(1),
  docsS3Keys: z15.array(z15.string()).default([])
});
var updateClaimSchema = z15.object({
  claimId: z15.string().trim().min(1),
  status: z15.enum(["preauth_requested", "preauth_approved", "enhancement_requested", "claim_submitted", "query_raised", "settled", "rejected"]),
  approvedAmount: z15.number().min(0).optional(),
  claimedAmount: z15.number().min(0).optional(),
  settledAmount: z15.number().min(0).optional(),
  tdsDeducted: z15.number().min(0).optional(),
  disallowedAmount: z15.number().min(0).optional(),
  note: z15.string().trim().max(400).optional().default("")
});
async function handleTpaCreateClaim(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(createClaimSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("tpaClaims").doc();
  const claimNo = `CLM-${(/* @__PURE__ */ new Date()).getFullYear()}-${ref.id.slice(0, 6).toUpperCase()}`;
  await ref.set({
    id: ref.id,
    claimNo,
    ...data,
    status: "preauth_requested",
    approvedAmount: 0,
    claimedAmount: data.estimatedAmount,
    settledAmount: 0,
    submittedAtIso: (/* @__PURE__ */ new Date()).toISOString(),
    departmentId: "dept-tpa",
    createdBy: caller.uid,
    createdByName: caller.name,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: "dept-tpa",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "TPA_PREAUTH_CREATED",
    entity: "tpaClaims",
    entityId: ref.id,
    uhid: data.uhid,
    requestId: ctx.requestId,
    details: `${claimNo} \u2022 ${data.payerName} (${data.scheme}) \u20B9${data.estimatedAmount}`
  });
  return { claimId: ref.id, claimNo, status: "preauth_requested" };
}
async function handleTpaUpdateClaim(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(updateClaimSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("tpaClaims").doc(data.claimId);
  const snap = await ref.get();
  if (!snap.exists) throw new RpcError("not-found", "TPA claim not found.");
  const existing = snap.data();
  const updates = {
    status: data.status,
    lastNote: data.note,
    updatedBy: caller.uid,
    updatedAt: FieldValue.serverTimestamp()
  };
  if (data.approvedAmount !== void 0) updates.approvedAmount = data.approvedAmount;
  if (data.claimedAmount !== void 0) updates.claimedAmount = data.claimedAmount;
  if (data.status === "claim_submitted") updates.submittedAtIso = (/* @__PURE__ */ new Date()).toISOString();
  if (data.status === "settled" && data.settledAmount !== void 0) {
    const recon = computeSettlementReconciliation({
      claimedAmount: data.claimedAmount ?? existing.claimedAmount ?? 0,
      settledAmount: data.settledAmount,
      tdsDeducted: data.tdsDeducted,
      disallowedAmount: data.disallowedAmount
    });
    updates.settledAmount = recon.settledAmount;
    updates.reconciliation = recon;
  }
  await ref.update(updates);
  return { claimId: data.claimId, status: data.status, reconciliation: updates.reconciliation || null };
}

// api/_lib/modules/accounts.ts
import { z as z16 } from "zod";
function isJournalBalanced(lines) {
  const dr = lines.reduce((s, l) => s + Number(l.debit || 0), 0);
  const cr = lines.reduce((s, l) => s + Number(l.credit || 0), 0);
  return dr > 0 && Math.abs(dr - cr) < 0.01;
}
function computeDoctorPayout(params) {
  const grossShare = Number((params.grossBilled * params.sharePct / 100).toFixed(2));
  const tds = Number((grossShare * (params.tdsPct ?? 10) / 100).toFixed(2));
  const netPayable = Number((grossShare - tds).toFixed(2));
  return { grossShare, tds, netPayable };
}
var journalSchema = z16.object({
  date: z16.string().trim().min(8),
  costCentre: z16.string().trim().default("CC-ADMIN-01"),
  narration: z16.string().trim().min(3).max(300),
  lines: z16.array(
    z16.object({
      accountCode: z16.string().min(1),
      accountName: z16.string().min(1),
      debit: z16.number().min(0),
      credit: z16.number().min(0)
    })
  ).min(2)
});
var bankReconSchema = z16.object({
  bankRef: z16.string().trim().min(2),
  statementDate: z16.string().trim().min(8),
  amount: z16.number().min(0.01),
  status: z16.enum(["matched", "unmatched"]).default("matched")
});
var payoutSchema = z16.object({
  doctorName: z16.string().trim().min(2),
  department: z16.string().trim().min(2),
  month: z16.string().trim().min(7),
  grossBilled: z16.number().min(0),
  sharePct: z16.number().min(1).max(100),
  tdsPct: z16.number().min(0).max(30).default(10)
});
async function handleAccountsPostJournal(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(journalSchema, raw);
  const { adminDb } = ensureAdmin();
  if (!isJournalBalanced(data.lines)) {
    throw new RpcError("invalid-argument", "Journal entry is unbalanced: total Debit must equal total Credit.");
  }
  const ref = adminDb.collection("journalEntries").doc();
  const voucherNo = `JV-${ref.id.slice(0, 6).toUpperCase()}`;
  const totalAmount = data.lines.reduce((s, l) => s + l.debit, 0);
  await ref.set({
    id: ref.id,
    voucherNo,
    ...data,
    totalAmount: Number(totalAmount.toFixed(2)),
    departmentId: "dept-accounts",
    postedBy: caller.uid,
    postedByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: "dept-accounts",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "JOURNAL_POSTED",
    entity: "journalEntries",
    entityId: ref.id,
    requestId: ctx.requestId,
    details: `${voucherNo} (${data.costCentre}) \u20B9${totalAmount.toFixed(2)}`
  });
  return { journalId: ref.id, voucherNo, totalAmount };
}
async function handleAccountsBankRecon(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(bankReconSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("bankReconciliations").doc();
  await ref.set({ id: ref.id, ...data, departmentId: "dept-accounts", createdBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  return { reconId: ref.id };
}
async function handleAccountsDoctorPayout(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(payoutSchema, raw);
  const { adminDb } = ensureAdmin();
  const payout = computeDoctorPayout({ grossBilled: data.grossBilled, sharePct: data.sharePct, tdsPct: data.tdsPct });
  const ref = adminDb.collection("doctorPayouts").doc();
  await ref.set({ id: ref.id, ...data, ...payout, departmentId: "dept-accounts", createdBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  return { payoutId: ref.id, ...payout };
}

// api/_lib/modules/crm.ts
import { z as z17 } from "zod";
function canSendCrmMessage(consentGiven, optedOut) {
  return Boolean(consentGiven && !optedOut);
}
var crmLeadSchema = z17.object({
  name: z17.string().trim().min(2),
  mobile: z17.string().trim().min(8).max(15),
  source: z17.string().trim().default("Walk-in"),
  campaignId: z17.string().trim().optional().default(""),
  utmSource: z17.string().trim().optional().default(""),
  stage: z17.enum(["new", "contacted", "qualified", "booked", "converted", "lost"]).default("new"),
  followUpDate: z17.string().trim().optional().default(""),
  isVip: z17.boolean().default(false),
  isInternational: z17.boolean().default(false),
  consentGiven: z17.boolean().default(true),
  optedOut: z17.boolean().default(false),
  estimatedRevenue: z17.number().min(0).default(0)
});
var crmFeedbackSchema = z17.object({
  uhid: z17.string().trim().min(1),
  touchpoint: z17.enum(["OPD", "DISCHARGE"]),
  rating: z17.number().int().min(0).max(10),
  comment: z17.string().trim().max(400).optional().default("")
});
var crmGrievanceSchema = z17.object({
  uhid: z17.string().trim().optional().default(""),
  complainantName: z17.string().trim().min(2),
  category: z17.enum(["Waiting Time", "Billing", "Staff Behaviour", "Facility", "Other"]).default("Waiting Time"),
  description: z17.string().trim().min(5).max(600),
  slaHours: z17.number().int().min(1).max(168).default(24),
  escalated: z17.boolean().default(false)
});
async function handleCrmSaveLead(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(crmLeadSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("crmLeads").doc();
  await ref.set({
    id: ref.id,
    ...data,
    ownerUid: caller.uid,
    ownerName: caller.name,
    departmentId: "dept-crm",
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: "dept-crm",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "CRM_LEAD_CREATED",
    entity: "crmLeads",
    entityId: ref.id,
    requestId: ctx.requestId,
    details: `${data.name} (${data.source}/${data.stage})${data.isVip ? " [VIP]" : ""}`
  });
  return { leadId: ref.id, canMessage: canSendCrmMessage(data.consentGiven, data.optedOut) };
}
async function handleCrmLogFeedback(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(crmFeedbackSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("crmFeedback").doc();
  await ref.set({ id: ref.id, ...data, departmentId: "dept-crm", loggedBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  return { feedbackId: ref.id };
}
async function handleCrmLogGrievance(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(crmGrievanceSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("crmGrievances").doc();
  const slaDueAt = new Date(Date.now() + data.slaHours * 36e5).toISOString();
  await ref.set({ id: ref.id, ...data, status: "open", slaDueAt, departmentId: "dept-crm", loggedBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  return { grievanceId: ref.id, slaDueAt };
}

// api/_lib/modules/marketing.ts
import { z as z18 } from "zod";
function computeCampaignMetrics(params) {
  const costPerLead = params.leadsCount > 0 ? Number((params.budget / params.leadsCount).toFixed(2)) : 0;
  const conversionRatePct = params.leadsCount > 0 ? Number((params.convertedCount / params.leadsCount * 100).toFixed(1)) : 0;
  const roiPct = params.budget > 0 ? Number(((params.revenueGenerated - params.budget) / params.budget * 100).toFixed(1)) : 0;
  return { costPerLead, conversionRatePct, roiPct };
}
var campaignSchema = z18.object({
  name: z18.string().trim().min(2),
  channel: z18.enum(["Google Ads", "Meta / Instagram", "Health Camp", "Referral", "Outdoor / Print", "WhatsApp"]),
  utmSource: z18.string().trim().default("direct"),
  targetDepartment: z18.string().trim().default("Cardiology"),
  budget: z18.number().min(0),
  leadsCount: z18.number().int().min(0).default(0),
  convertedCount: z18.number().int().min(0).default(0),
  revenueGenerated: z18.number().min(0).default(0),
  startDate: z18.string().trim().min(8),
  endDate: z18.string().trim().min(8)
});
var campSchema = z18.object({
  title: z18.string().trim().min(2),
  location: z18.string().trim().min(2),
  date: z18.string().trim().min(8),
  attendees: z18.number().int().min(0).default(0),
  convertedToOpd: z18.number().int().min(0).default(0)
});
var referralPartnerSchema = z18.object({
  name: z18.string().trim().min(2),
  type: z18.enum(["Doctor", "Hospital", "Corporate"]),
  referralCount: z18.number().int().min(0).default(0),
  revenueAttributed: z18.number().min(0).default(0),
  payoutRulePct: z18.number().min(0).max(30).default(5)
});
var packageSchema = z18.object({
  name: z18.string().trim().min(2),
  price: z18.number().min(100),
  inclusions: z18.string().trim().min(2),
  approved: z18.boolean().default(false)
});
async function handleMktCreateCampaign(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(campaignSchema, raw);
  const { adminDb } = ensureAdmin();
  const metrics = computeCampaignMetrics(data);
  const ref = adminDb.collection("marketingCampaigns").doc();
  await ref.set({ id: ref.id, ...data, metrics, departmentId: "dept-mkt", createdBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  return { campaignId: ref.id, metrics };
}
async function handleMktSaveCamp(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(campSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("healthCamps").doc();
  await ref.set({ id: ref.id, ...data, departmentId: "dept-mkt", createdBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  return { campId: ref.id };
}
async function handleMktSaveReferral(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(referralPartnerSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("referralPartners").doc();
  await ref.set({ id: ref.id, ...data, departmentId: "dept-mkt", createdBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  return { partnerId: ref.id };
}
async function handleMktSavePackage(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(packageSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("marketingPackages").doc();
  await ref.set({ id: ref.id, ...data, departmentId: "dept-mkt", createdBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  return { packageId: ref.id };
}

// api/_lib/modules/hr.ts
import { z as z19 } from "zod";
function computeMonthlyPayroll(input) {
  const dim = input.daysInMonth || 30;
  const paidDays = Math.max(0, dim - (input.lopDays || 0));
  const factor = paidDays / dim;
  const proratedBasic = input.basic * factor;
  const proratedHra = input.hra * factor;
  const proratedAllow = input.allowances * factor;
  const grossSalary = Number((proratedBasic + proratedHra + proratedAllow + (input.overtimePay || 0)).toFixed(2));
  const pfWage = Math.min(proratedBasic, 15e3);
  const pfEmployee = Number((pfWage * 0.12).toFixed(2));
  const esiEmployee = grossSalary <= 21e3 ? Number((grossSalary * 75e-4).toFixed(2)) : 0;
  const professionalTax = grossSalary > 25e3 ? 208 : grossSalary > 18750 ? 166 : 0;
  const tds = Number((grossSalary * ((input.tdsPct || 0) / 100)).toFixed(2));
  const totalDeductions = Number((pfEmployee + esiEmployee + professionalTax + tds).toFixed(2));
  const netSalary = Number((grossSalary - totalDeductions).toFixed(2));
  return { grossSalary, pfEmployee, esiEmployee, professionalTax, tds, totalDeductions, netSalary };
}
var employeeSchema = z19.object({
  employeeId: z19.string().trim().min(2),
  name: z19.string().trim().min(2),
  department: z19.string().trim().min(2),
  designation: z19.string().trim().min(2),
  licenceType: z19.string().trim().optional().default("None"),
  licenceNo: z19.string().trim().optional().default(""),
  licenceExpiry: z19.string().trim().optional().default(""),
  basic: z19.number().min(0),
  hra: z19.number().min(0).default(0),
  allowances: z19.number().min(0).default(0),
  tdsPct: z19.number().min(0).max(30).default(0),
  docsS3Ref: z19.string().trim().optional().default("")
});
var rosterSchema = z19.object({
  employeeId: z19.string().trim().min(1),
  employeeName: z19.string().trim().min(1),
  department: z19.string().trim().min(1),
  date: z19.string().trim().min(8),
  shift: z19.enum(["Morning", "Evening", "Night", "Off"]),
  swapRequested: z19.boolean().default(false),
  overtimeHours: z19.number().min(0).max(16).default(0)
});
var leaveSchema = z19.object({
  employeeId: z19.string().trim().min(1),
  employeeName: z19.string().trim().min(1),
  type: z19.enum(["CL", "SL", "EL", "LOP"]),
  fromDate: z19.string().trim().min(8),
  toDate: z19.string().trim().min(8),
  reason: z19.string().trim().min(2).max(200)
});
var payrollRunSchema = z19.object({
  employeeId: z19.string().trim().min(1),
  employeeName: z19.string().trim().min(1),
  month: z19.string().trim().min(7),
  basic: z19.number().min(0),
  hra: z19.number().min(0),
  allowances: z19.number().min(0),
  overtimePay: z19.number().min(0).default(0),
  lopDays: z19.number().min(0).max(31).default(0),
  tdsPct: z19.number().min(0).max(30).default(0)
});
async function handleHrSaveEmployee(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(employeeSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("hrEmployees").doc(data.employeeId);
  await ref.set({ ...data, status: "active", departmentId: "dept-hr", updatedBy: caller.uid, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return { employeeId: data.employeeId };
}
async function handleHrSaveRoster(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(rosterSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("hrRosters").doc();
  await ref.set({ id: ref.id, ...data, departmentId: "dept-hr", createdBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  return { rosterId: ref.id };
}
async function handleHrApplyLeave(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(leaveSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("hrLeaves").doc();
  await ref.set({ id: ref.id, ...data, status: "pending", departmentId: "dept-hr", createdBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  return { leaveId: ref.id };
}
async function handleHrRunPayroll(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(payrollRunSchema, raw);
  const { adminDb } = ensureAdmin();
  const slip = computeMonthlyPayroll(data);
  const ref = adminDb.collection("hrPayslips").doc();
  await ref.set({ id: ref.id, ...data, ...slip, departmentId: "dept-hr", generatedBy: caller.uid, createdAt: FieldValue.serverTimestamp() });
  await writeAuditLog(adminDb, {
    departmentId: "dept-hr",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "HR_PAYSLIP_GENERATED",
    entity: "hrPayslips",
    entityId: ref.id,
    requestId: ctx.requestId,
    details: `${data.employeeId} (${data.month}) Net \u20B9${slip.netSalary}`
  });
  return { payslipId: ref.id, ...slip };
}

// api/_lib/modules/stores.ts
import { z as z20 } from "zod";
var P2P_SEQUENCE = ["indent", "rfq", "po", "grn", "invoice_matched", "paid"];
function canTransitionP2P(from, to) {
  const fi = P2P_SEQUENCE.indexOf(from);
  const ti = P2P_SEQUENCE.indexOf(to);
  return fi !== -1 && ti === fi + 1;
}
function computeStraightLineDepreciation(params) {
  const annual = (params.purchaseCost - params.salvageValue) / Math.max(1, params.usefulLifeYears);
  const accumulated = Math.min(params.purchaseCost - params.salvageValue, Math.max(0, annual * params.yearsElapsed));
  const bookValue = Number((params.purchaseCost - accumulated).toFixed(2));
  return { annualDepreciation: Number(annual.toFixed(2)), accumulatedDepreciation: Number(accumulated.toFixed(2)), bookValue };
}
var p2pSchema = z20.object({
  docId: z20.string().trim().optional(),
  itemName: z20.string().trim().min(2),
  category: z20.enum(["medical_consumable", "surgical", "implant", "general", "housekeeping"]).default("medical_consumable"),
  vendorName: z20.string().trim().optional().default(""),
  storeLocation: z20.enum(["Main Store", "OT Store", "Ward Sub-Store"]).default("Main Store"),
  qty: z20.number().int().min(1),
  unitCost: z20.number().min(0).default(0),
  batchNo: z20.string().trim().optional().default(""),
  expiryDate: z20.string().trim().optional().default(""),
  stage: z20.enum(["indent", "rfq", "po", "grn", "invoice_matched", "paid"]).default("indent")
});
var issueStockSchema = z20.object({
  stockId: z20.string().trim().min(1),
  qty: z20.number().int().min(1),
  issuedToDepartment: z20.string().trim().min(2),
  patientUhid: z20.string().trim().optional().default("")
  // Mandatory for implants traceability
});
var assetSchema = z20.object({
  assetCode: z20.string().trim().min(2),
  name: z20.string().trim().min(2),
  department: z20.string().trim().default("Radiology"),
  purchaseCost: z20.number().min(1),
  salvageValue: z20.number().min(0).default(0),
  usefulLifeYears: z20.number().min(1).max(30).default(7),
  yearsElapsed: z20.number().min(0).default(0)
});
async function handleStoresUpsertP2P(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(p2pSchema, raw);
  const { adminDb } = ensureAdmin();
  if (data.docId) {
    const ref2 = adminDb.collection("storesProcurement").doc(data.docId);
    const snap = await ref2.get();
    if (!snap.exists) throw new RpcError("not-found", "Procurement record not found.");
    const cur = snap.data();
    if (!canTransitionP2P(cur.stage, data.stage)) {
      throw new RpcError("failed-precondition", `Invalid P2P transition: ${cur.stage} -> ${data.stage}`);
    }
    await ref2.update({ stage: data.stage, vendorName: data.vendorName || cur.vendorName, updatedAt: FieldValue.serverTimestamp() });
    if (data.stage === "grn") {
      const stkRef = adminDb.collection("storesInventory").doc();
      await stkRef.set({
        id: stkRef.id,
        itemName: cur.itemName,
        category: cur.category,
        storeLocation: cur.storeLocation,
        qtyAvailable: cur.qty,
        minLevel: 10,
        batchNo: data.batchNo || cur.batchNo || `B-${Date.now().toString().slice(-4)}`,
        expiryDate: data.expiryDate || cur.expiryDate || "2028-12-31",
        unitCost: cur.unitCost,
        departmentId: "dept-stores",
        createdAt: FieldValue.serverTimestamp()
      });
    }
    return { docId: data.docId, stage: data.stage };
  }
  const ref = adminDb.collection("storesProcurement").doc();
  await ref.set({ id: ref.id, ...data, departmentId: "dept-stores", createdBy: caller.uid, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
  return { docId: ref.id, stage: data.stage };
}
async function handleStoresIssueItem(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(issueStockSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("storesInventory").doc(data.stockId);
  await adminDb.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new RpcError("not-found", "Stock item not found.");
    const s = snap.data();
    if (s.category === "implant" && !data.patientUhid) {
      throw new RpcError("invalid-argument", "Patient UHID is required for implant batch traceability.");
    }
    if (Number(s.qtyAvailable || 0) < data.qty) {
      throw new RpcError("failed-precondition", "Insufficient stock quantity.");
    }
    tx.update(ref, { qtyAvailable: Number(s.qtyAvailable) - data.qty });
    const issueRef = adminDb.collection("storesIssues").doc();
    tx.set(issueRef, {
      id: issueRef.id,
      stockId: data.stockId,
      itemName: s.itemName,
      category: s.category,
      batchNo: s.batchNo,
      qty: data.qty,
      issuedToDepartment: data.issuedToDepartment,
      patientUhid: data.patientUhid || null,
      departmentId: "dept-stores",
      issuedBy: caller.uid,
      createdAt: FieldValue.serverTimestamp()
    });
  });
  await writeAuditLog(adminDb, {
    departmentId: "dept-stores",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "STORES_ITEM_ISSUED",
    entity: "storesInventory",
    entityId: data.stockId,
    uhid: data.patientUhid || null,
    requestId: ctx.requestId,
    details: `Issued x${data.qty} to ${data.issuedToDepartment}`
  });
  return { stockId: data.stockId, issued: true };
}
async function handleStoresSaveAsset(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(assetSchema, raw);
  const { adminDb } = ensureAdmin();
  const dep = computeStraightLineDepreciation(data);
  const ref = adminDb.collection("hospitalAssets").doc(data.assetCode);
  await ref.set({ ...data, ...dep, departmentId: "dept-stores", createdBy: caller.uid, createdAt: FieldValue.serverTimestamp() }, { merge: true });
  return { assetCode: data.assetCode, ...dep };
}

// api/_lib/modules/facility.ts
import { z as z21 } from "zod";
function computeDowntimeMinutes(reportedAtIso, resolvedAtIso) {
  const diff = new Date(resolvedAtIso).getTime() - new Date(reportedAtIso).getTime();
  return Math.max(0, Math.round(diff / 6e4));
}
function canFreeBedAfterCleaning(currentBedStatus, checklistCompleted) {
  return currentBedStatus === "cleaning" && checklistCompleted;
}
var facilityEntrySchema = z21.object({
  department: z21.enum(["biomed", "maint", "housekeeping", "security", "laundry", "transport"]),
  title: z21.string().trim().min(2).max(160),
  payload: z21.record(z21.string(), z21.any()).default({})
});
var closeHkTaskSchema = z21.object({
  taskId: z21.string().trim().min(1),
  checklistCompleted: z21.boolean().default(true),
  verifiedNote: z21.string().trim().max(300).optional().default("Deep cleaned & disinfected")
});
var DEPT_COLLECTION = {
  biomed: "biomedRecords",
  maint: "maintWorkOrders",
  housekeeping: "housekeepingTasks",
  security: "securityLogs",
  laundry: "laundryLinenLogs",
  transport: "transportFuelLogs"
};
async function handleFacilityLogEntry(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(facilityEntrySchema, raw);
  const { adminDb } = ensureAdmin();
  if (data.department === "biomed" && data.payload.reportedAtIso && data.payload.resolvedAtIso) {
    data.payload.downtimeMinutes = computeDowntimeMinutes(data.payload.reportedAtIso, data.payload.resolvedAtIso);
  }
  if (data.department === "laundry") {
    const issued = Number(data.payload.issuedCount || 0);
    const returned = Number(data.payload.returnedCount || 0);
    data.payload.pendingCount = Math.max(0, issued - returned);
  }
  const col = DEPT_COLLECTION[data.department];
  const ref = adminDb.collection(col).doc();
  await ref.set({
    id: ref.id,
    department: data.department,
    departmentId: data.department === "housekeeping" ? "dept-hk" : `dept-${data.department}`,
    title: data.title,
    ...data.payload,
    status: data.payload.status || "open",
    createdBy: caller.uid,
    createdByName: caller.name,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });
  return { entryId: ref.id, collection: col };
}
async function handleHkCloseTask(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(closeHkTaskSchema, raw);
  const { adminDb } = ensureAdmin();
  if (!data.checklistCompleted) {
    throw new RpcError("failed-precondition", "Complete the disinfection checklist before freeing the bed.");
  }
  const taskRef = adminDb.collection("housekeepingTasks").doc(data.taskId);
  const snap = await taskRef.get();
  if (!snap.exists) throw new RpcError("not-found", "Housekeeping task not found.");
  const task = snap.data();
  let bedFreed = false;
  if (task.bedId) {
    const bedSnap = await adminDb.collection("beds").doc(task.bedId).get();
    const curStatus = bedSnap.exists ? String(bedSnap.data()?.status || "") : "cleaning";
    if (canFreeBedAfterCleaning(curStatus, data.checklistCompleted)) {
      await handleSetBedStatus(
        { bedId: task.bedId, status: "available", reason: `Housekeeping task ${data.taskId} completed` },
        ctx
      );
      bedFreed = true;
    }
  }
  await taskRef.update({
    status: "completed",
    checklistCompleted: true,
    verifiedNote: data.verifiedNote,
    closedBy: caller.uid,
    closedByName: caller.name,
    closedAt: (/* @__PURE__ */ new Date()).toISOString(),
    bedFreed,
    updatedAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: "dept-hk",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "HK_TASK_CLOSED_BED_FREED",
    entity: "housekeepingTasks",
    entityId: data.taskId,
    requestId: ctx.requestId,
    details: `Closed cleaning task${task.bedId ? ` for bed ${task.bedId} (freed=${bedFreed})` : ""}`
  });
  return { taskId: data.taskId, status: "completed", bedFreed, nextBedStatus: bedFreed ? "available" : null };
}

// api/_lib/modules/quality.ts
import { z as z22 } from "zod";
function auditMrdCompleteness(rec) {
  const checks = [
    ["Consent Form", rec.hasConsent],
    ["Discharge Summary", rec.hasDischargeSummary],
    ["ICD-10 Code", rec.hasIcd10Code],
    ["Doctor Sign-Off", rec.hasDoctorSignature]
  ];
  const missing = checks.filter(([, ok]) => !ok).map(([name]) => name);
  const scorePct = Math.round((checks.length - missing.length) / checks.length * 100);
  return { complete: missing.length === 0, missing, scorePct };
}
var qualityEntrySchema = z22.object({
  section: z22.enum(["mrd_audit", "mrd_roi", "nabh_indicator", "incident_capa", "sop_doc", "compliance_dpdp"]),
  title: z22.string().trim().min(2).max(160),
  uhid: z22.string().trim().optional().default(""),
  payload: z22.record(z22.string(), z22.any()).default({})
});
var SECTION_COL = {
  mrd_audit: "mrdRecords",
  mrd_roi: "mrdRoiRequests",
  nabh_indicator: "nabhIndicators",
  incident_capa: "qualityIncidents",
  sop_doc: "qualitySops",
  compliance_dpdp: "complianceRegister"
};
async function handleQualitySaveEntry(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(qualityEntrySchema, raw);
  const { adminDb } = ensureAdmin();
  if (data.section === "mrd_audit") {
    data.payload.audit = auditMrdCompleteness({
      hasConsent: Boolean(data.payload.hasConsent),
      hasDischargeSummary: Boolean(data.payload.hasDischargeSummary),
      hasIcd10Code: Boolean(data.payload.hasIcd10Code),
      hasDoctorSignature: Boolean(data.payload.hasDoctorSignature)
    });
  }
  const col = SECTION_COL[data.section];
  const ref = adminDb.collection(col).doc();
  await ref.set({
    id: ref.id,
    section: data.section,
    uhid: data.uhid || null,
    title: data.title,
    ...data.payload,
    status: data.payload.status || "open",
    departmentId: data.section.startsWith("mrd") ? "dept-mrd" : "dept-quality",
    createdBy: caller.uid,
    createdByName: caller.name,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  });
  return { entryId: ref.id, collection: col, audit: data.payload.audit || null };
}

// api/_lib/modules/adminOffice.ts
import { z as z24 } from "zod";

// api/_lib/modules/notifications.ts
import { z as z23 } from "zod";
var NOTIFICATION_TEMPLATES = {
  CRITICAL_ALERT: "URGENT [IndexHMS]: {{message}} \u2014 Ref: {{ref}}",
  APPOINTMENT_REMINDER: "Namaste {{name}}, your appointment at Index Hospital is confirmed for {{slot}}.",
  DISCHARGE_READY: "Index Hospital: Clearance complete for UHID {{uhid}}. Final bill: \u20B9{{amount}}.",
  MD_DAILY_DIGEST: "IndexHMS Daily MD Digest ({{date}}): Occupancy {{occupancy}}%, Revenue \u20B9{{revenue}}, Pending Bills {{pendingBills}}, Open Claims \u20B9{{openClaims}}."
};
function renderTemplate(templateKeyOrText, vars) {
  const base = NOTIFICATION_TEMPLATES[templateKeyOrText] || templateKeyOrText;
  return base.replace(/\{\{(\w+)\}\}/g, (_, k) => String(vars[k] ?? ""));
}
function isWithinQuietHours(currentHhMm, quietStart, quietEnd, isCritical = false, bypassIfCritical = true) {
  if (isCritical && bypassIfCritical) return false;
  if (!quietStart || !quietEnd || quietStart === quietEnd) return false;
  if (quietStart < quietEnd) {
    return currentHhMm >= quietStart && currentHhMm < quietEnd;
  }
  return currentHhMm >= quietStart || currentHhMm < quietEnd;
}
async function retryWithBackoff(fn, maxAttempts = 3, baseDelayMs = 150) {
  let lastErr = "";
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await fn(attempt);
      return { ok: true, attempts: attempt, result };
    } catch (err) {
      lastErr = err?.message || String(err);
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, baseDelayMs * Math.pow(2, attempt - 1)));
      }
    }
  }
  return { ok: false, attempts: maxAttempts, error: lastErr };
}
async function dispatchNotification(input) {
  const { adminDb } = ensureAdmin();
  const body = renderTemplate(input.template, input.vars || {});
  const isCritical = input.severity === "critical";
  const nowHhMm = input.nowHhMm || (/* @__PURE__ */ new Date()).toISOString().slice(11, 16);
  if (isWithinQuietHours(nowHhMm, input.quietStart || "22:00", input.quietEnd || "07:00", isCritical, true)) {
    const deferredRef = adminDb.collection("notificationDeliveries").doc();
    await deferredRef.set({
      id: deferredRef.id,
      channel: input.channel,
      to: input.to,
      body,
      status: "deferred_quiet_hours",
      attempts: 0,
      createdAt: FieldValue.serverTimestamp()
    });
    return { deliveryId: deferredRef.id, status: "deferred_quiet_hours", attempts: 0, body };
  }
  const outcome = await retryWithBackoff(async () => {
    if (input.channel === "inapp") {
      await adminDb.collection("notifications").add({
        toUid: input.uid || input.to,
        type: input.template,
        severity: isCritical ? "CRITICAL" : "NORMAL",
        message: body,
        read: false,
        createdAt: FieldValue.serverTimestamp()
      });
      return "sent_inapp";
    }
    if (input.channel === "whatsapp" && process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID) {
      const resp = await fetch(`https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_ID}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: input.to.replace(/[^0-9]/g, ""),
          type: "text",
          text: { body }
        })
      });
      if (!resp.ok) throw new Error(`WhatsApp API HTTP ${resp.status}`);
      return "sent_whatsapp_live";
    }
    return `adapter_queued_${input.channel}`;
  }, 3, 25);
  const recRef = adminDb.collection("notificationDeliveries").doc();
  await recRef.set({
    id: recRef.id,
    channel: input.channel,
    to: input.to,
    body,
    severity: input.severity || "normal",
    status: outcome.ok ? outcome.result : "failed",
    attempts: outcome.attempts,
    error: outcome.error || null,
    createdAt: FieldValue.serverTimestamp()
  });
  return { deliveryId: recRef.id, status: outcome.ok ? outcome.result : "failed", attempts: outcome.attempts, body };
}
var sendSchema = z23.object({
  channel: z23.enum(["inapp", "fcm", "whatsapp", "sms", "email"]),
  to: z23.string().trim().min(2),
  template: z23.string().trim().min(2),
  vars: z23.record(z23.string(), z23.union([z23.string(), z23.number()])).default({}),
  severity: z23.enum(["normal", "critical"]).default("normal"),
  quietStart: z23.string().optional(),
  quietEnd: z23.string().optional()
});
async function handleNotifSend(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(sendSchema, raw);
  return dispatchNotification({ ...data, uid: caller.uid });
}

// api/_lib/modules/adminOffice.ts
var ticketSchema = z24.object({
  title: z24.string().trim().min(3),
  category: z24.enum(["Hardware", "Network", "HMS Software", "Printer / Barcode", "Access / Role"]).default("HMS Software"),
  priority: z24.enum(["low", "medium", "high", "critical"]).default("medium"),
  assigneeName: z24.string().trim().default("IT Helpdesk"),
  slaHours: z24.number().int().min(1).max(72).default(4)
});
var mdDigestSchema = z24.object({
  mdEmail: z24.string().trim().email().default("md@indexhospital.in"),
  mdWhatsapp: z24.string().trim().default("+919826000000"),
  occupancyPct: z24.number().min(0).max(100).default(78),
  revenueToday: z24.number().min(0).default(185e4),
  pendingBills: z24.number().int().min(0).default(14),
  openClaimsAmount: z24.number().min(0).default(42e5)
});
async function handleItCreateTicket(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(ticketSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("itTickets").doc();
  const slaDueAt = new Date(Date.now() + data.slaHours * 36e5).toISOString();
  await ref.set({
    id: ref.id,
    ticketNo: `IT-${ref.id.slice(0, 6).toUpperCase()}`,
    ...data,
    status: "open",
    slaDueAt,
    departmentId: "dept-it",
    createdBy: caller.uid,
    createdByName: caller.name,
    createdAt: FieldValue.serverTimestamp()
  });
  return { ticketId: ref.id, slaDueAt };
}
async function handleMdSendDailyDigest(raw, ctx) {
  await requireActiveUser(ctx);
  const data = parseInput(mdDigestSchema, raw);
  const vars = {
    date: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
    occupancy: data.occupancyPct,
    revenue: data.revenueToday.toLocaleString("en-IN"),
    pendingBills: data.pendingBills,
    openClaims: data.openClaimsAmount.toLocaleString("en-IN")
  };
  const [emailRes, waRes] = await Promise.all([
    dispatchNotification({ channel: "email", to: data.mdEmail, template: "MD_DAILY_DIGEST", vars, severity: "normal", nowHhMm: "09:00" }),
    dispatchNotification({ channel: "whatsapp", to: data.mdWhatsapp, template: "MD_DAILY_DIGEST", vars, severity: "normal", nowHhMm: "09:00" })
  ]);
  return { email: emailRes, whatsapp: waRes };
}

// api/_lib/security/authControls.ts
import { z as z25 } from "zod";
import { getApps as getApps2 } from "firebase-admin/app";
import { getAppCheck } from "firebase-admin/app-check";
async function verifyAppCheckIfEnforced(appCheckHeader) {
  if (process.env.ENFORCE_APP_CHECK !== "true") return;
  if (!appCheckHeader) {
    throw new RpcError("unauthenticated", "Missing X-Firebase-AppCheck token.", 401);
  }
  ensureAdmin();
  try {
    await getAppCheck(getApps2()[0]).verifyToken(appCheckHeader);
  } catch {
    throw new RpcError("unauthenticated", "Invalid or expired App Check token.", 401);
  }
}
var breakGlassSchema = z25.object({
  patientUhid: z25.string().trim().min(1),
  targetDepartmentId: z25.string().trim().min(1),
  reason: z25.string().trim().min(10, "Provide a clear clinical reason (min 10 characters).").max(400)
});
async function handleBreakGlassAccess(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin", "hod", "consultant", "pg"] });
  const data = parseInput(breakGlassSchema, raw);
  const { adminDb } = ensureAdmin();
  const expiresAt = new Date(Date.now() + 2 * 3600 * 1e3).toISOString();
  const ref = adminDb.collection("breakGlassReviews").doc();
  await ref.set({
    id: ref.id,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    actorDepartmentId: caller.departmentId,
    targetDepartmentId: data.targetDepartmentId,
    patientUhid: data.patientUhid,
    reason: data.reason,
    reviewStatus: "pending_review",
    expiresAt,
    createdAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: data.targetDepartmentId,
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "BREAK_GLASS_ACCESS_GRANTED",
    entity: "breakGlassReviews",
    entityId: ref.id,
    uhid: data.patientUhid,
    requestId: ctx.requestId,
    details: `Break-glass override (${caller.departmentId} -> ${data.targetDepartmentId}): ${data.reason}`
  });
  await adminDb.collection("notifications").add({
    departmentId: data.targetDepartmentId,
    type: "BREAK_GLASS_ALERT",
    severity: "CRITICAL",
    message: `Break-glass access by ${caller.name} (${caller.role}) on ${data.patientUhid}`,
    read: false,
    createdAt: FieldValue.serverTimestamp()
  });
  return { reviewId: ref.id, expiresAt, reviewStatus: "pending_review" };
}
var forceLogoutSchema = z25.object({
  uid: z25.string().trim().min(1)
});
async function handleForceLogoutUser(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin"] });
  const data = parseInput(forceLogoutSchema, raw);
  const { adminAuth, adminDb } = ensureAdmin();
  await adminAuth.revokeRefreshTokens(data.uid);
  await writeAuditLog(adminDb, {
    departmentId: "ALL",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "FORCE_LOGOUT_USER",
    entity: "users",
    entityId: data.uid,
    requestId: ctx.requestId,
    details: `Revoked refresh tokens for ${data.uid}`
  });
  return { uid: data.uid, revoked: true };
}
async function handleForceLogoutAllUsers(_raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin"] });
  const { adminDb } = ensureAdmin();
  const minTokenValidAfter = (/* @__PURE__ */ new Date()).toISOString();
  await adminDb.collection("systemConfig").doc("security").set(
    {
      minTokenValidAfter,
      updatedBy: caller.uid,
      updatedAt: FieldValue.serverTimestamp()
    },
    { merge: true }
  );
  await writeAuditLog(adminDb, {
    departmentId: "ALL",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "FORCE_LOGOUT_ALL_USERS",
    entity: "systemConfig",
    entityId: "security",
    requestId: ctx.requestId,
    details: `Global session invalidation set at ${minTokenValidAfter}`
  });
  return { minTokenValidAfter };
}

// api/_lib/modules/dpdp.ts
import { z as z26 } from "zod";
var RETENTION_POLICY_YEARS = {
  opd: 3,
  clinical_ipd: 3,
  clinical_mlc: 10,
  paediatric: 21,
  billing_gst: 8,
  audit_log: 7,
  marketing_lead: 1
};
var SENSITIVE_FIELDS = ["hivStatus", "psychiatricNotes", "mlc", "abha"];
function canDeleteOrAnonymise(recordType, recordDateIso, nowIso = (/* @__PURE__ */ new Date()).toISOString()) {
  const start = new Date(recordDateIso);
  const retainUntil = new Date(start);
  retainUntil.setUTCFullYear(retainUntil.getUTCFullYear() + RETENTION_POLICY_YEARS[recordType]);
  const retainUntilIso = retainUntil.toISOString().slice(0, 10);
  const allowed = nowIso.slice(0, 10) >= retainUntilIso;
  return {
    allowed,
    retainUntilIso,
    reason: allowed ? `Retention period (${RETENTION_POLICY_YEARS[recordType]}y) elapsed; safe to anonymise.` : `Protected under retention law until ${retainUntilIso} (${RETENTION_POLICY_YEARS[recordType]} years).`
  };
}
function canReadSensitiveField(caller) {
  return caller.role === "superAdmin" || caller.permissions.includes("sensitive.view");
}
var consentSchema = z26.object({
  uhid: z26.string().trim().min(1),
  purpose: z26.enum(["treatment", "marketing", "research"]),
  granted: z26.boolean(),
  channel: z26.enum(["digital_tablet", "paper_scan", "portal"]).default("digital_tablet"),
  capturedByName: z26.string().trim().default("")
});
var dataRequestSchema = z26.object({
  uhid: z26.string().trim().min(1),
  requestType: z26.enum(["access", "correction", "erasure", "withdraw_consent"]),
  recordType: z26.enum(["opd", "clinical_ipd", "clinical_mlc", "paediatric", "billing_gst", "audit_log", "marketing_lead"]).default("clinical_ipd"),
  recordDateIso: z26.string().trim().min(8),
  details: z26.string().trim().min(4).max(500)
});
async function handleDpdpRecordConsent(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(consentSchema, raw);
  const { adminDb } = ensureAdmin();
  const ref = adminDb.collection("dpdpConsents").doc();
  await ref.set({
    id: ref.id,
    ...data,
    action: data.granted ? "GRANTED" : "WITHDRAWN",
    recordedBy: caller.uid,
    recordedAt: FieldValue.serverTimestamp()
  });
  await writeAuditLog(adminDb, {
    departmentId: caller.departmentId || "dept-quality",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: data.granted ? "DPDP_CONSENT_GRANTED" : "DPDP_CONSENT_WITHDRAWN",
    entity: "dpdpConsents",
    entityId: ref.id,
    uhid: data.uhid,
    requestId: ctx.requestId,
    details: `Purpose: ${data.purpose} (${data.granted ? "granted" : "withdrawn"})`
  });
  return { consentId: ref.id, purpose: data.purpose, granted: data.granted };
}
async function handleDpdpDataRequest(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(dataRequestSchema, raw);
  const { adminDb } = ensureAdmin();
  const retentionCheck = data.requestType === "erasure" ? canDeleteOrAnonymise(data.recordType, data.recordDateIso) : { allowed: true, retainUntilIso: "", reason: "Non-erasure request logged." };
  const ref = adminDb.collection("dpdpDataRequests").doc();
  const status = data.requestType === "erasure" && !retentionCheck.allowed ? "blocked_statutory_retention" : "logged";
  await ref.set({
    id: ref.id,
    ...data,
    status,
    retentionCheck,
    createdBy: caller.uid,
    createdAt: FieldValue.serverTimestamp()
  });
  return { requestId: ref.id, status, retentionCheck };
}
var sensitiveReadSchema = z26.object({
  uhid: z26.string().trim().min(1),
  field: z26.enum(SENSITIVE_FIELDS),
  reason: z26.string().trim().min(5).max(300)
});
async function handleSensitiveFieldAccessLog(raw, ctx) {
  const caller = await requireActiveUser(ctx);
  if (!canReadSensitiveField(caller)) {
    throw new RpcError("permission-denied", "Explicit sensitive.view permission required for HIV/psychiatric/MLC/ABHA access.", 403);
  }
  const data = parseInput(sensitiveReadSchema, raw);
  const { adminDb } = ensureAdmin();
  await writeAuditLog(adminDb, {
    departmentId: caller.departmentId || "ALL",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: `SENSITIVE_FIELD_VIEW_${data.field.toUpperCase()}`,
    entity: "patientsMaster",
    entityId: data.uhid,
    uhid: data.uhid,
    requestId: ctx.requestId,
    details: `Reason: ${data.reason}`
  });
  return { allowed: true, audited: true };
}

// api/_lib/modules/systemFlags.ts
import { z as z27 } from "zod";
var flagsSchema = z27.object({
  maintenanceBanner: z27.string().trim().max(300).default(""),
  readOnlyHospitalMode: z27.boolean().default(false),
  trainingModeEnabled: z27.boolean().default(true),
  featureFlags: z27.record(z27.string(), z27.boolean()).default({})
});
async function handleUpdateSystemFlags(raw, ctx) {
  const caller = await requireActiveUser(ctx, { allowedRoles: ["superAdmin"] });
  const data = parseInput(flagsSchema, raw);
  const { adminDb } = ensureAdmin();
  await adminDb.collection("systemConfig").doc("flags").set(
    {
      ...data,
      trainingDepartmentId: "dept-training",
      updatedBy: caller.uid,
      updatedAt: FieldValue.serverTimestamp()
    },
    { merge: true }
  );
  await writeAuditLog(adminDb, {
    departmentId: "ALL",
    actorUid: caller.uid,
    actorName: caller.name,
    actorRole: caller.role,
    action: "SYSTEM_FLAGS_UPDATED",
    entity: "systemConfig",
    entityId: "flags",
    requestId: ctx.requestId,
    details: `readOnly=${data.readOnlyHospitalMode}, training=${data.trainingModeEnabled}`
  });
  return { saved: true, ...data };
}

// api/_lib/router.ts
var ROUTES = {
  // Users & Auth
  bootstrapFirstAdmin: handleBootstrapFirstAdmin,
  createUser: handleCreateUser,
  bulkImportUsers: handleBulkImportUsers,
  setUserActive: handleSetUserActive,
  resetUserPassword: handleResetUserPassword,
  updateUserRole: handleUpdateUserRole,
  updateUserPermissions: handleUpdateUserPermissions,
  changeDepartment: handleChangeDepartment,
  updateUserProfile: handleUpdateUserProfile,
  clearMustChangePassword: handleClearMustChangePassword,
  recordSession: handleRecordSession,
  revokeSession: handleRevokeSession,
  // Departments
  createDepartment: handleCreateDepartment,
  updateDepartment: handleUpdateDepartment,
  assignHod: handleAssignHod,
  // Patients, UHID, Encounters & Reports
  registerPatient: handleRegisterPatient,
  updatePatientMaster: handleUpdatePatientMaster,
  detectDuplicates: handleDetectDuplicates,
  mergePatients: handleMergePatients,
  createEncounter: handleCreateEncounter,
  updateEncounter: handleUpdateEncounter,
  searchPatients: handleSearchPatients,
  updateOrderStatus: handleUpdateOrderStatus,
  logPatientView: handleLogPatientView,
  getReport: handleGetReport,
  exportAuditLogs: handleExportAuditLogs,
  // Beds / ADT
  assignBed: handleAssignBed,
  transferBed: handleTransferBed,
  releaseBed: handleReleaseBed,
  setBedStatus: handleSetBedStatus,
  // S3 Attachments
  getUploadUrl: handleGetUploadUrl,
  relayUpload: handleRelayUpload,
  initMultipartUpload: handleInitMultipartUpload,
  completeMultipartUpload: handleCompleteMultipartUpload,
  abortMultipartUpload: handleAbortMultipartUpload,
  confirmUpload: handleConfirmUpload,
  getViewUrl: handleGetViewUrl,
  updateAttachmentMeta: handleUpdateAttachmentMeta,
  getReplaceUrl: handleGetReplaceUrl,
  confirmReplace: handleConfirmReplace,
  deleteAttachment: handleDeleteAttachment,
  restoreAttachment: handleRestoreAttachment,
  permanentlyDelete: handlePermanentlyDelete,
  // Shared Clinical Core
  addClinicalAddendum: handleAddClinicalAddendum,
  checkOrderSafety: handleCheckOrderSafety,
  // Phase 1: OPD
  opdUpsertDoctorSchedule: handleOpdUpsertDoctorSchedule,
  opdBookAppointment: handleOpdBookAppointment,
  opdUpdateAppointmentStatus: handleOpdUpdateAppointmentStatus,
  opdRecordPreVitals: handleOpdRecordPreVitals,
  opdSaveConsult: handleOpdSaveConsult,
  opdSaveRxTemplate: handleOpdSaveRxTemplate,
  // Phase 2: IPD
  ipdAdmit: handleIpdAdmit,
  ipdAddSoapRound: handleIpdAddSoapRound,
  ipdAddNursingLog: handleIpdAddNursingLog,
  ipdRequestConsult: handleIpdRequestConsult,
  ipdUpdateClearance: handleIpdUpdateClearance,
  ipdFinalizeDischarge: handleIpdFinalizeDischarge,
  // Phase 3: Critical Care
  icuAddEntry: handleIcuAddEntry,
  // Phase 4: Operation Theatre
  otSchedule: handleOtSchedule,
  otUpdateCase: handleOtUpdateCase,
  // Phase 5: Labour Room & Obstetrics
  obgRegisterAnc: handleObgRegisterAnc,
  obgAddPartograph: handleObgAddPartograph,
  obgRecordDelivery: handleObgRecordDelivery,
  // Phase 6: Laboratory LIS & Microbiology
  lisCreateOrder: handleLisCreateOrder,
  lisUpdateSample: handleLisUpdateSample,
  lisEnterResult: handleLisEnterResult,
  lisVerifyResult: handleLisVerifyResult,
  // Phase 7: Radiology RIS & Cardiac Diagnostics
  risCreateOrder: handleRisCreateOrder,
  risScheduleOrder: handleRisScheduleOrder,
  risSignReport: handleRisSignReport,
  // Phase 8: Blood Bank
  bloodRegisterDonation: handleBloodRegisterDonation,
  bloodIssueUnit: handleBloodIssueUnit,
  bloodReturnUnit: handleBloodReturnUnit,
  bloodLogReaction: handleBloodLogReaction,
  // Phase 9: Pharmacy
  pharmacyReceiveGrn: handlePharmacyReceiveGrn,
  pharmacyDispense: handlePharmacyDispense,
  pharmacyReturn: handlePharmacyReturn,
  // Phase 10: Clinical Support Suite
  supportCreateEntry: handleSupportCreateEntry,
  // Business Phase 1: Front Office
  foCreateVisit: handleFoCreateVisit,
  foIssuePass: handleFoIssuePass,
  foLogEnquiryOrCall: handleFoLogEnquiryOrCall,
  // Business Phase 2: Billing
  billingCreateBill: handleBillingCreateBill,
  billingCreateReversal: handleBillingCreateReversal,
  billingCloseCounter: handleBillingCloseCounter,
  // Business Phase 3: Insurance, TPA & Schemes
  tpaCreateClaim: handleTpaCreateClaim,
  tpaUpdateClaim: handleTpaUpdateClaim,
  // Business Phase 4: Accounts & Finance
  accountsPostJournal: handleAccountsPostJournal,
  accountsBankRecon: handleAccountsBankRecon,
  accountsDoctorPayout: handleAccountsDoctorPayout,
  // Business Phase 5: CRM & Patient Relations
  crmSaveLead: handleCrmSaveLead,
  crmLogFeedback: handleCrmLogFeedback,
  crmLogGrievance: handleCrmLogGrievance,
  // Business Phase 6: Marketing & BD
  mktCreateCampaign: handleMktCreateCampaign,
  mktSaveCamp: handleMktSaveCamp,
  mktSaveReferral: handleMktSaveReferral,
  mktSavePackage: handleMktSavePackage,
  // Business Phase 7: HR, Payroll & Roster
  hrSaveEmployee: handleHrSaveEmployee,
  hrSaveRoster: handleHrSaveRoster,
  hrApplyLeave: handleHrApplyLeave,
  hrRunPayroll: handleHrRunPayroll,
  // Business Phase 8: Purchase, Stores & Inventory
  storesUpsertP2P: handleStoresUpsertP2P,
  storesIssueItem: handleStoresIssueItem,
  storesSaveAsset: handleStoresSaveAsset,
  // Business Phase 9: Facility & Housekeeping
  facilityLogEntry: handleFacilityLogEntry,
  hkCloseTask: handleHkCloseTask,
  // Business Phase 10: Quality, MRD & Compliance
  qualitySaveEntry: handleQualitySaveEntry,
  // Business Phase 11: IT, MD Executive Office & Notifications
  itCreateTicket: handleItCreateTicket,
  mdSendDailyDigest: handleMdSendDailyDigest,
  notifSend: handleNotifSend,
  // Production Security: Break-Glass & Session Controls
  breakGlassAccess: handleBreakGlassAccess,
  forceLogoutUser: handleForceLogoutUser,
  forceLogoutAllUsers: handleForceLogoutAllUsers,
  // DPDP Act 2023 & Sensitive-Field Protection
  dpdpRecordConsent: handleDpdpRecordConsent,
  dpdpDataRequest: handleDpdpDataRequest,
  sensitiveFieldAccessLog: handleSensitiveFieldAccessLog,
  // System Flags / Maintenance / Read-Only / Training Mode
  updateSystemFlags: handleUpdateSystemFlags
};
async function dispatchRpc(action, data, ctx) {
  const logger = createRequestLogger(ctx.requestId);
  const startMs = Date.now();
  const handler2 = ROUTES[action];
  if (!handler2) {
    logger.warn("rpc_unknown_action", { action });
    throw new RpcError("not-found", `Unknown RPC action: ${action}`, 404);
  }
  logger.info("rpc_start", { action });
  try {
    const result = await handler2(data, ctx);
    logger.info("rpc_ok", { action, durationMs: Date.now() - startMs });
    return result;
  } catch (err) {
    logger.error("rpc_error", {
      action,
      durationMs: Date.now() - startMs,
      code: err?.code || "internal",
      message: err?.message
    });
    throw err;
  }
}
var REGISTERED_ACTIONS = Object.keys(ROUTES);

// api/_lib/idempotency.ts
import crypto4 from "node:crypto";
function buildIdempotencyDocId(actorKey, action, idempotencyKey) {
  const hash = crypto4.createHash("sha256").update(`${actorKey}:${action}:${idempotencyKey}`).digest("hex");
  return hash.slice(0, 40);
}
async function executeWithIdempotency(params) {
  const key = params.idempotencyKey?.trim();
  if (!key) {
    return { data: await params.fn(), replayed: false };
  }
  const { adminDb } = ensureAdmin();
  const docId = buildIdempotencyDocId(params.actorKey, params.action, key);
  const ref = adminDb.collection("idempotencyKeys").doc(docId);
  const existing = await ref.get();
  if (existing.exists && existing.data()?.status === "completed") {
    return { data: existing.data().response, replayed: true };
  }
  const data = await params.fn();
  await ref.set({
    action: params.action,
    status: "completed",
    response: data ?? null,
    expiresAt: new Date(Date.now() + 24 * 3600 * 1e3).toISOString(),
    createdAt: FieldValue.serverTimestamp()
  });
  return { data, replayed: false };
}

// api/_handler.ts
async function readJsonBody(req) {
  const existing = req.body;
  if (existing !== void 0) {
    if (typeof existing === "string") return existing ? JSON.parse(existing) : {};
    return existing || {};
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  return raw ? JSON.parse(raw) : {};
}
function getAllowedOrigin(reqOrigin) {
  const configured = String(process.env.ALLOWED_ORIGIN || "").trim();
  if (!configured) return reqOrigin || "*";
  const list = configured.split(",").map((s) => s.trim()).filter(Boolean);
  if (reqOrigin && list.includes(reqOrigin)) return reqOrigin;
  return list[0] || "*";
}
async function handler(req, res) {
  const requestId = String(req.headers["x-request-id"] || generateRequestId());
  const origin = typeof req.headers.origin === "string" ? req.headers.origin : void 0;
  res.setHeader("Access-Control-Allow-Origin", getAllowedOrigin(origin));
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-Request-Id, X-Firebase-AppCheck, X-Idempotency-Key"
  );
  res.setHeader("X-Request-Id", requestId);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }
  if (req.method === "GET") {
    res.statusCode = 200;
    res.end(
      JSON.stringify({
        ok: true,
        service: "indexhms-rpc",
        region: process.env.CLOUD_REGION || "asia-south1",
        ts: (/* @__PURE__ */ new Date()).toISOString()
      })
    );
    return;
  }
  if (req.method !== "POST") {
    res.statusCode = 405;
    res.end(
      JSON.stringify({
        ok: false,
        requestId,
        error: { code: "method-not-allowed", message: "Use POST /api/rpc." }
      })
    );
    return;
  }
  try {
    const appCheckToken = typeof req.headers["x-firebase-appcheck"] === "string" ? req.headers["x-firebase-appcheck"] : void 0;
    await verifyAppCheckIfEnforced(appCheckToken);
    const body = await readJsonBody(req);
    const action = String(body?.fn || "").trim();
    if (!action) {
      throw new RpcError("invalid-argument", 'Missing RPC action name ("fn").', 400);
    }
    const fwd = req.headers["x-forwarded-for"];
    const clientIp = Array.isArray(fwd) ? fwd[0] : String(fwd || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
    const idempotencyKey = typeof req.headers["x-idempotency-key"] === "string" ? req.headers["x-idempotency-key"] : void 0;
    const authHeader = typeof req.headers.authorization === "string" ? req.headers.authorization : void 0;
    const actorKey = authHeader ? authHeader.slice(-24) : clientIp;
    const { data: result, replayed } = await executeWithIdempotency({
      actorKey,
      action,
      idempotencyKey,
      fn: () => dispatchRpc(action, body?.data ?? {}, {
        requestId,
        authHeader,
        clientIp,
        userAgent: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"] : void 0
      })
    });
    if (replayed) res.setHeader("X-Idempotent-Replay", "true");
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: true, requestId, replayed, data: result }));
  } catch (err) {
    const norm = normalizeError(err);
    res.statusCode = norm.status;
    res.end(
      JSON.stringify({
        ok: false,
        requestId,
        error: {
          code: norm.code,
          message: norm.message,
          ...norm.details !== void 0 ? { details: norm.details } : {}
        }
      })
    );
  }
}
export {
  handler as default
};
