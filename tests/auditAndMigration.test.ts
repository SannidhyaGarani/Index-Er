import { describe, expect, it } from 'vitest';
import { computeAuditHash, verifyAuditChain, type ChainedAuditRecord } from '../api/_lib/audit';
import { buildScrubbedSentryEvent } from '../api/_lib/observability/sentry';
import { parseAndValidateTariffCsv } from '../scripts/importLegacyCsv';

describe('Audit hash chain, Sentry PHI scrub & CSV migration', () => {
  it('validates intact SHA-256 audit chain and detects tampering', () => {
    const c1 = { action: 'LOGIN', actorUid: 'u1', entity: 'users', entityId: 'u1', departmentId: 'ALL', details: 'ok' };
    const h1 = computeAuditHash('GENESIS', c1);
    const c2 = { action: 'BILL_CREATED', actorUid: 'u2', entity: 'bills', entityId: 'b1', departmentId: 'dept-bill', details: '500' };
    const h2 = computeAuditHash(h1, c2);

    const chain: ChainedAuditRecord[] = [
      { ...c1, prevHash: 'GENESIS', entryHash: h1 },
      { ...c2, prevHash: h1, entryHash: h2 }
    ];
    expect(verifyAuditChain(chain)).toEqual({ valid: true, brokenAtIndex: null });

    const tampered = [chain[0], { ...chain[1], details: '50000' }];
    expect(verifyAuditChain(tampered)).toEqual({ valid: false, brokenAtIndex: 1 });
  });

  it('scrubs PHI from Sentry error payloads and validates legacy tariff CSV rows', () => {
    const evt = buildScrubbedSentryEvent({
      err: new Error('Failed for 9826012345 ravi@example.com'),
      requestId: 'req_1',
      extra: { patientName: 'Ravi', ok: true }
    });
    expect(evt.message).not.toContain('9826012345');
    expect(evt.message).not.toContain('ravi@example.com');
    expect(evt.extra.patientName).toBe('[REDACTED]');

    const parsed = parseAndValidateTariffCsv('code,service,cash,tpa,pmjay\nOPD-GEN,General,400,600,300\nBAD,,xyz,0,0');
    expect(parsed.validRows.length).toBe(1);
    expect(parsed.errors.length).toBe(1);
  });
});
