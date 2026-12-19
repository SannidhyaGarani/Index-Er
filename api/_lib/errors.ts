export type RpcErrorCode =
  | 'unauthenticated'
  | 'permission-denied'
  | 'invalid-argument'
  | 'not-found'
  | 'already-exists'
  | 'failed-precondition'
  | 'resource-exhausted'
  | 'method-not-allowed'
  | 'internal';

const CODE_TO_STATUS: Record<RpcErrorCode, number> = {
  unauthenticated: 401,
  'permission-denied': 403,
  'invalid-argument': 400,
  'not-found': 404,
  'already-exists': 409,
  'failed-precondition': 412,
  'resource-exhausted': 429,
  'method-not-allowed': 405,
  internal: 500
};

export class RpcError extends Error {
  readonly code: RpcErrorCode;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: RpcErrorCode, message: string, status?: number, details?: unknown) {
    super(message);
    this.name = 'RpcError';
    this.code = code;
    this.status = status ?? CODE_TO_STATUS[code] ?? 500;
    this.details = details;
  }
}

export function normalizeError(err: unknown): {
  status: number;
  code: RpcErrorCode;
  message: string;
  details?: unknown;
} {
  if (err instanceof RpcError) {
    return {
      status: err.status,
      code: err.code,
      message: err.message,
      ...(err.details !== undefined ? { details: err.details } : {})
    };
  }
  const maybe = err as { code?: string; message?: string };
  if (maybe?.code === 'auth/email-already-exists') {
    return { status: 409, code: 'already-exists', message: 'An account with this email already exists.' };
  }
  if (maybe?.code === 'auth/user-not-found') {
    return { status: 404, code: 'not-found', message: 'User account not found.' };
  }
  return {
    status: 500,
    code: 'internal',
    message: maybe?.message || 'Unexpected server error.'
  };
}
