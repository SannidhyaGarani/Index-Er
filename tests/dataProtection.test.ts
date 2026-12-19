import { describe, expect, it } from 'vitest';
import { redactPhi, scrubPhiString } from '../api/_lib/logger';
import { canDeleteOrAnonymise, canReadSensitiveField } from '../api/_lib/modules/dpdp';
import { buildFhirR4Bundle } from '../api/_lib/abdm/abdmAdapter';

describe('Data Protection, DPDP 2023 & ABDM helpers', () => {
  it('scrubs PHI keys and regex patterns (mobiles, Aadhaar, presigned URLs, emails)', () => {
    const clean = redactPhi({
      action: 'PATIENT_VIEW',
      patientName: 'Ravi Kumar',
      mobile: '9826012345',
      aadhaarLast4: '4321',
      notes: 'Confidential note',
      detail: 'Call 9826012345 or email ravi@example.com id 1234 5678 9012 https://s3.ap-south-1.amazonaws.com/b/k?X-Amz-Signature=secret'
    }) as Record<string, string>;

    expect(clean.patientName).toBe('[REDACTED]');
    expect(clean.mobile).toBe('[REDACTED]');
    expect(clean.aadhaarLast4).toBe('[REDACTED]');
    expect(clean.notes).toBe('[REDACTED]');
    expect(clean.detail).not.toContain('9826012345');
    expect(clean.detail).not.toContain('ravi@example.com');
    expect(clean.detail).not.toContain('1234 5678 9012');
    expect(clean.detail).toContain('[REDACTED_PRESIGNED_URL]');
    expect(scrubPhiString('ok')).toBe('ok');
  });

  it('blocks premature erasure under healthcare retention periods', () => {
    expect(canDeleteOrAnonymise('clinical_mlc', '2024-01-01', '2026-12-19').allowed).toBe(false);
    expect(canDeleteOrAnonymise('clinical_mlc', '2015-01-01', '2026-12-19').allowed).toBe(true);
    expect(canDeleteOrAnonymise('marketing_lead', '2024-01-01', '2026-12-19').allowed).toBe(true);
  });

  it('requires sensitive.view permission for HIV/psychiatric/MLC/ABHA and builds FHIR R4 Bundle', () => {
    expect(canReadSensitiveField({ role: 'staff', permissions: ['patient.chart.view'] })).toBe(false);
    expect(canReadSensitiveField({ role: 'consultant', permissions: ['sensitive.view'] })).toBe(true);
    const bundle = buildFhirR4Bundle({ uhid: 'IDX-2612-000001', name: 'Test', gender: 'male', encounterId: 'enc-1', encounterType: 'EMER' });
    expect(bundle.resourceType).toBe('Bundle');
    expect(bundle.entry.length).toBe(2);
  });
});
