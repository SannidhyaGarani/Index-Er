import { z } from 'zod';
import { ensureAdmin, FieldValue } from '../firebaseAdmin';
import { requireActiveUser, type RpcContext } from '../auth';
import { parseInput } from '../schemas';

export const NOTIFICATION_TEMPLATES: Record<string, string> = {
  CRITICAL_ALERT: 'URGENT [IndexHMS]: {{message}} — Ref: {{ref}}',
  APPOINTMENT_REMINDER: 'Namaste {{name}}, your appointment at Index Hospital is confirmed for {{slot}}.',
  DISCHARGE_READY: 'Index Hospital: Clearance complete for UHID {{uhid}}. Final bill: ₹{{amount}}.',
  MD_DAILY_DIGEST: 'IndexHMS Daily MD Digest ({{date}}): Occupancy {{occupancy}}%, Revenue ₹{{revenue}}, Pending Bills {{pendingBills}}, Open Claims ₹{{openClaims}}.'
};

export function renderTemplate(templateKeyOrText: string, vars: Record<string, string | number>): string {
  const base = NOTIFICATION_TEMPLATES[templateKeyOrText] || templateKeyOrText;
  return base.replace(/\{\{(\w+)\}\}/g, (_, k) => String(vars[k] ?? ''));
}

/**
 * Evaluates IST quiet hours (handles overnight windows like 22:00 -> 07:00).
 * Critical/Red alerts bypass quiet hours when bypassIfCritical = true.
 */
export function isWithinQuietHours(
  currentHhMm: string,
  quietStart: string,
  quietEnd: string,
  isCritical = false,
  bypassIfCritical = true
): boolean {
  if (isCritical && bypassIfCritical) return false;
  if (!quietStart || !quietEnd || quietStart === quietEnd) return false;
  if (quietStart < quietEnd) {
    return currentHhMm >= quietStart && currentHhMm < quietEnd;
  }
  // Overnight span (e.g. 22:00 -> 07:00)
  return currentHhMm >= quietStart || currentHhMm < quietEnd;
}

export async function retryWithBackoff<T>(
  fn: (attempt: number) => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 150
): Promise<{ ok: boolean; attempts: number; result?: T; error?: string }> {
  let lastErr = '';
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const result = await fn(attempt);
      return { ok: true, attempts: attempt, result };
    } catch (err: any) {
      lastErr = err?.message || String(err);
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, baseDelayMs * Math.pow(2, attempt - 1)));
      }
    }
  }
  return { ok: false, attempts: maxAttempts, error: lastErr };
}

export type NotificationChannel = 'inapp' | 'fcm' | 'whatsapp' | 'sms' | 'email';

export interface SendDispatchInput {
  channel: NotificationChannel;
  to: string;
  template: string;
  vars?: Record<string, string | number>;
  severity?: 'normal' | 'critical';
  quietStart?: string;
  quietEnd?: string;
  nowHhMm?: string;
  uid?: string;
}

/**
 * Multi-channel adapter dispatcher: executes real WhatsApp Graph API call when secrets
 * are configured in env, otherwise returns structured delivery metadata (simulated_ready).
 */
export async function dispatchNotification(input: SendDispatchInput) {
  const { adminDb } = ensureAdmin();
  const body = renderTemplate(input.template, input.vars || {});
  const isCritical = input.severity === 'critical';
  const nowHhMm = input.nowHhMm || new Date().toISOString().slice(11, 16);

  if (isWithinQuietHours(nowHhMm, input.quietStart || '22:00', input.quietEnd || '07:00', isCritical, true)) {
    const deferredRef = adminDb.collection('notificationDeliveries').doc();
    await deferredRef.set({
      id: deferredRef.id,
      channel: input.channel,
      to: input.to,
      body,
      status: 'deferred_quiet_hours',
      attempts: 0,
      createdAt: FieldValue.serverTimestamp()
    });
    return { deliveryId: deferredRef.id, status: 'deferred_quiet_hours', attempts: 0, body };
  }

  const outcome = await retryWithBackoff(async () => {
    if (input.channel === 'inapp') {
      await adminDb.collection('notifications').add({
        toUid: input.uid || input.to,
        type: input.template,
        severity: isCritical ? 'CRITICAL' : 'NORMAL',
        message: body,
        read: false,
        createdAt: FieldValue.serverTimestamp()
      });
      return 'sent_inapp';
    }
    if (input.channel === 'whatsapp' && process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID) {
      const resp = await fetch(`https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_ID}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: input.to.replace(/[^0-9]/g, ''),
          type: 'text',
          text: { body }
        })
      });
      if (!resp.ok) throw new Error(`WhatsApp API HTTP ${resp.status}`);
      return 'sent_whatsapp_live';
    }
    // FCM / SMS / Email / unconfigured WhatsApp adapter path (ready to bind provider credentials)
    return `adapter_queued_${input.channel}`;
  }, 3, 25);

  const recRef = adminDb.collection('notificationDeliveries').doc();
  await recRef.set({
    id: recRef.id,
    channel: input.channel,
    to: input.to,
    body,
    severity: input.severity || 'normal',
    status: outcome.ok ? outcome.result : 'failed',
    attempts: outcome.attempts,
    error: outcome.error || null,
    createdAt: FieldValue.serverTimestamp()
  });

  return { deliveryId: recRef.id, status: outcome.ok ? outcome.result : 'failed', attempts: outcome.attempts, body };
}

const sendSchema = z.object({
  channel: z.enum(['inapp', 'fcm', 'whatsapp', 'sms', 'email']),
  to: z.string().trim().min(2),
  template: z.string().trim().min(2),
  vars: z.record(z.string(), z.union([z.string(), z.number()])).default({}),
  severity: z.enum(['normal', 'critical']).default('normal'),
  quietStart: z.string().optional(),
  quietEnd: z.string().optional()
});

export async function handleNotifSend(raw: unknown, ctx: RpcContext) {
  const caller = await requireActiveUser(ctx);
  const data = parseInput(sendSchema, raw);
  return dispatchNotification({ ...data, uid: caller.uid });
}
