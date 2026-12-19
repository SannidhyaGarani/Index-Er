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
  'fileBase64',
  'thumbBase64'
]);

function redact(value: unknown, depth = 0): unknown {
  if (depth > 3 || value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return value.length > 300 ? `${value.slice(0, 300)}...[truncated]` : value;
  }
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = REDACTED_KEYS.has(k) ? '[REDACTED]' : redact(v, depth + 1);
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
      ...(meta ? (redact(meta) as Record<string, unknown>) : {})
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
