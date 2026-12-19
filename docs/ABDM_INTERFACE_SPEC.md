# ABDM Interface Specification (Not Yet Certified)

> **Important:** IndexHMS provides interface specifications, typed adapter stubs ([abdmAdapter.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/api/_lib/abdm/abdmAdapter.ts)), and a minimal FHIR R4 Bundle builder. **IndexHMS does NOT claim ABDM Milestone 1/2/3 certification.**

## Planned Integration Milestones
1. **M1 (ABHA Creation & Verification):** Replace `verifyAbhaStub` with NHA Gateway v3 OTP/demographic verification API using client credentials from Secret Manager.
2. **M2 (HIP Linking & Care Contexts):** Replace `linkHealthRecordStub` to push care contexts (`OPD`, `ER`, `IPD` encounters) and handle `/discover` + `/link/init` callbacks.
3. **M3 (HIU Consent & FHIR R4 Exchange):** Extend `buildFhirR4Bundle` with NRCeS profiles (`OPConsultRecord`, `DischargeSummary`, `DiagnosticReport`) and encrypt data transfer using Fidelius ECDH keys.
