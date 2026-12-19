import type { IncomingMessage, ServerResponse } from 'node:http';
import { dispatchRpc } from './_lib/router';
import { generateRequestId } from './_lib/logger';
import { normalizeError, RpcError } from './_lib/errors';

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const existing = (req as { body?: unknown }).body;
  if (existing !== undefined) {
    if (typeof existing === 'string') return existing ? JSON.parse(existing) : {};
    return (existing as Record<string, unknown>) || {};
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

function getAllowedOrigin(reqOrigin?: string): string {
  const configured = String(process.env.ALLOWED_ORIGIN || '').trim();
  if (!configured) return reqOrigin || '*';
  const list = configured.split(',').map((s) => s.trim()).filter(Boolean);
  if (reqOrigin && list.includes(reqOrigin)) return reqOrigin;
  return list[0] || '*';
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const requestId = String(req.headers['x-request-id'] || generateRequestId());
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;

  res.setHeader('Access-Control-Allow-Origin', getAllowedOrigin(origin));
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Request-Id');
  res.setHeader('X-Request-Id', requestId);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(
      JSON.stringify({
        ok: false,
        requestId,
        error: { code: 'method-not-allowed', message: 'Use POST /api/rpc.' }
      })
    );
    return;
  }

  try {
    const body = await readJsonBody(req);
    const action = String(body?.fn || '').trim();
    if (!action) {
      throw new RpcError('invalid-argument', 'Missing RPC action name ("fn").', 400);
    }

    const fwd = req.headers['x-forwarded-for'];
    const clientIp = Array.isArray(fwd)
      ? fwd[0]
      : String(fwd || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();

    const result = await dispatchRpc(action, body?.data ?? {}, {
      requestId,
      authHeader: typeof req.headers.authorization === 'string' ? req.headers.authorization : undefined,
      clientIp,
      userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined
    });

    res.statusCode = 200;
    res.end(JSON.stringify({ ok: true, requestId, data: result }));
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
          ...(norm.details !== undefined ? { details: norm.details } : {})
        }
      })
    );
  }
}
