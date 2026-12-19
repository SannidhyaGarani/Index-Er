import { redactPhi, scrubPhiString } from '../logger';

export interface ScrubbedErrorEvent {
  service: string;
  env: string;
  requestId?: string;
  message: string;
  extra: Record<string, unknown>;
  ts: string;
}

/**
 * Formats error payloads for Sentry with mandatory PHI & secret scrubbing before transmit.
 */
export function buildScrubbedSentryEvent(params: {
  err: unknown;
  requestId?: string;
  extra?: Record<string, unknown>;
}): ScrubbedErrorEvent {
  const rawMessage = params.err instanceof Error ? params.err.message : String(params.err);
  return {
    service: 'indexhms-api',
    env: process.env.NODE_ENV || 'production',
    requestId: params.requestId,
    message: scrubPhiString(rawMessage),
    extra: (redactPhi(params.extra || {}) as Record<string, unknown>) || {},
    ts: new Date().toISOString()
  };
}

export async function reportExceptionToSentry(params: {
  err: unknown;
  requestId?: string;
  extra?: Record<string, unknown>;
}): Promise<void> {
  const event = buildScrubbedSentryEvent(params);
  if (!process.env.SENTRY_DSN) {
    // Log scrubbed structured event locally when SENTRY_DSN is not configured
    console.error(JSON.stringify({ event: 'sentry_unconfigured_capture', ...event }));
    return;
  }
  // Real Sentry DSN hook: bind @sentry/node SDK or HTTP ingest endpoint in production container
  console.error(JSON.stringify({ event: 'sentry_ready_capture', ...event }));
}
