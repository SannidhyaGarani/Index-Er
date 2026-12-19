# IndexHMS STRIDE Threat Model (API & S3 Flows)

## Scope
1. Single RPC API (`/api/rpc` on Cloud Run / Vercel Pro)
2. Private AWS S3 (`ap-south-1`) presigned upload & download pipeline

| STRIDE | Threat | Affected Flow | Existing / Implemented Mitigation | Residual Risk / Action |
| --- | --- | --- | --- | --- |
| **S**poofing | Forged user JWT or bot replay | `/api/rpc` auth | Firebase Admin ID token verification, `active` check, MFA required for `superAdmin`/`hod`/`consultant`, `X-Firebase-AppCheck` hook | Enable `ENFORCE_APP_CHECK=true` + Identity Platform MFA in prod console |
| **T**ampering | Client modifies clinical notes, bills, or S3 key | Firestore + S3 + Billing | Append-only rules, addenda-only clinical notes, reversal-only billing, server-computed S3 keys, SHA-256 hash-chained `auditLogs` | Run `npm run test:rules` in CI with Java 17 |
| **R**epudiation | User denies break-glass access, discharge, or bill reversal | API + Audit | `writeAuditLog` with `actorUid`, `requestId`, `prevHash`/`entryHash`, `breakGlassReviews` queue | Export monthly audit hash chain to immutable WORM bucket |
| **I**nformation Disclosure | PHI leakage in logs, presigned URLs, or non-clinical reads | Logs, S3, Firestore | Strict `redactPhi()` in `logger.ts`, non-clinical dept blocks in `firestore.rules`, private S3 + SSE-KMS + 10-min GET URLs, no PHI in push/WhatsApp | Configure Sentry `beforeSend` DSN in prod |
| **D**enial of Service | Retry storm, flood, or large file abuse | `/api/rpc` + S3 | Per-`uid` rate limiting, `X-Idempotency-Key` dedup, file size limits per category, circuit breaker on external APIs | Add Cloud Armor / WAF rate rules on Cloud Run |
| **E**levation of Privilege | Staff tries to create HOD or access another dept | IAM + API + Rules | Chain-of-control enforced in `api/_lib/users.ts` AND `firestore.rules`; temp signup returns **HTTP 404** once `superAdmin` exists | Periodic quarterly access review by HOD/Super Admin |
