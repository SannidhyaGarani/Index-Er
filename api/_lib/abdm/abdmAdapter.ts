/**
 * ABDM (Ayushman Bharat Digital Mission) Integration Adapter Stubs.
 *
 * DISCLAIMER: Interface spec and FHIR R4 helper ONLY.
 * IndexHMS does NOT claim ABDM Milestone 1/2/3 certification.
 */

export interface AbhaVerifyRequest {
  abhaAddressOrNumber: string;
  authMode: 'AADHAAR_OTP' | 'MOBILE_OTP' | 'DEMOGRAPHICS';
}

export interface AbhaVerifyResult {
  verified: boolean;
  stub: true;
  message: string;
}

export async function verifyAbhaStub(_req: AbhaVerifyRequest): Promise<AbhaVerifyResult> {
  return {
    verified: false,
    stub: true,
    message: 'ABDM Sandbox credentials not bound. Replace verifyAbhaStub with NHA Gateway v3 client.'
  };
}

export async function linkHealthRecordStub(_params: { abhaAddress: string; careContextRef: string; uhid: string }) {
  return {
    linked: false,
    stub: true,
    message: 'ABDM HIP linking endpoint stubbed pending sandbox onboarding.'
  };
}

/**
 * Generates a minimal NRCeS-aligned FHIR R4 Bundle (Patient + Encounter + Composition stub).
 */
export function buildFhirR4Bundle(params: {
  uhid: string;
  name: string;
  gender: 'male' | 'female' | 'other' | 'unknown';
  birthDate?: string;
  encounterId: string;
  encounterType: 'EMER' | 'AMB' | 'IMP';
}) {
  return {
    resourceType: 'Bundle',
    id: `idx-bundle-${params.encounterId}`,
    type: 'document',
    timestamp: new Date().toISOString(),
    entry: [
      {
        resource: {
          resourceType: 'Patient',
          id: params.uhid,
          identifier: [{ system: 'https://indexhospital.in/uhid', value: params.uhid }],
          name: [{ text: params.name }],
          gender: params.gender,
          ...(params.birthDate ? { birthDate: params.birthDate } : {})
        }
      },
      {
        resource: {
          resourceType: 'Encounter',
          id: params.encounterId,
          status: 'finished',
          class: { system: 'http://terminology.hl7.org/CodeSystem/v3-ActCode', code: params.encounterType },
          subject: { reference: `Patient/${params.uhid}` }
        }
      }
    ]
  };
}
