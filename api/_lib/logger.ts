import crypto from 'node:crypto';

export type LogLevel = 'info' | 'warn' | 'error';

export interface RequestLogger {
  requestId: string;
  info: (event: string, meta?: Record<string, unknown>) => void;
  warn: (event: string, meta?: Record<string, unknown>) => void;
  error: (event: string, meta?: Record<string, unknown>) => void;
}

const REDACTED_KEYS = new Set([
  'password',
  'temporaryPassword',
  'privateKey',
  'private_key',
  'authorization',
  'token',
  'secret',
  'uploadUrl',
  'viewUrl',
  'aadhaar',
  'aadhaarLast4',
  'abha',
  'fileBase64',
  'thumbBase64',
  // PHI fields (strict scrubbing)
  'patientName',
  'motherName',
  'fatherName',
  'name',
  'mobile',
  'phone',
  'email',
  'address',
  'diagnosis',
  'provisionalDiagnosis',
  'chiefComplaint',
  'complaints',
  'hpi',
  'notes',
  'hivStatus',
  'psychiatricNotes',
  'textResult',
  'findings'
]);

export function scrubPhiString(input: string): string {
  let out = input
    // Redact S3 presigned URL query signatures
    .replace(/https?:\/\/[^\s"']*[?&]X-Amz-Signature=[^\s"']*/gi, '[REDACTED_PRESIGNED_URL]')
    // Redact emails
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
    // Redact Aadhaar-like 12-digit identifiers
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[REDACTED_ID12]')
    // Redact Indian 10-digit mobile numbers
    .replace(/\b(?:\+91[\s-]?)?[6-9]\d{9}\b/g, '[REDACTED_MOBILE]');
  if (out.length > 300) out = `${out.slice(0, 300)}...[truncated]`;
  return out;
}

export function redactPhi(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || value === undefined) return value;
  if (typeof value === 'string') return scrubPhiString(value);
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redactPhi(v, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = REDACTED_KEYS.has(k) ? '[REDACTED]' : redactPhi(v, depth + 1);
    }
    return out;
  }
  return value;
}

export function generateRequestId(): string {
  return `req_${crypto.randomBytes(8).toString('hex')}`;
}

export function createRequestLogger(requestId: string): RequestLogger {
  const emit = (level: LogLevel, event: string, meta?: Record<string, unknown>) => {
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      level,
      requestId,
      event,
      ...(meta ? (redactPhi(meta) as Record<string, unknown>) : {})
    });
    if (level === 'error') console.error(line);
    else if (level === 'warn') console.warn(line);
    else console.info(line);
  };

  return {
    requestId,
    info: (event, meta) => emit('info', event, meta),
    warn: (event, meta) => emit('warn', event, meta),
    error: (event, meta) => emit('error', event, meta)
  };
}
