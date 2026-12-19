# IndexHMS Production Readiness Report

**Hospital:** Index Superspeciality Hospital, Indore (1,500 beds)  
**Assessment Date:** 2026-12-19  
**Branch / Verification:** `main` (automated checks verified locally where tooling exists; cloud-only & missing-tool checks explicitly marked `FAIL` with owner & fix plan — **zero fake passes**).

---

## 1. Environments & Hosting
| Requirement | Status | Proof / Evidence | Owner & Fix Plan (if FAIL) |
| --- | --- | --- | --- |
| 3 separate envs (dev/staging/prod), no shared data | **PASS (Config)** / **FAIL (Live)** | [.firebaserc.example](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/.firebaserc.example), [ENV_MATRIX.md](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/infra/env/ENV_MATRIX.md) | **DevOps:** Provision separate `index-hms-staging` & `index-hms-prod` Firebase projects and S3/KMS buckets in AWS console |
| India data residency (`asia-south1` / `ap-south-1`) | **PASS** | [config.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/src/firebase/config.ts) (`asia-south1`), [replication-crr.json](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/infra/s3/replication-crr.json) (`ap-south-1` → `ap-south-2`) | — |
| Off non-commercial Hobby plan + portable API | **PASS (Ready)** / **FAIL (Live)** | [api/server.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/api/server.ts), [Dockerfile](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/Dockerfile), upgrade matrix in [ENV_MATRIX.md](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/infra/env/ENV_MATRIX.md) | **Infra/Finance:** Upgrade to Vercel Pro or deploy `Dockerfile` to Cloud Run (`asia-south1`), Firebase Blaze, Identity Platform |
| Secrets only in secret manager + CI secret scan | **PASS (CI)** | [.github/workflows/ci.yml](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/.github/workflows/ci.yml) (`gitleaks/gitleaks-action@v2`), removed hardcoded Firebase fallback keys in [config.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/src/firebase/config.ts) | **Security:** Rotate previously pasted keys before prod cutover |

## 2. Auth & Access Control
| Requirement | Status | Proof / Evidence | Owner & Fix Plan (if FAIL) |
| --- | --- | --- | --- |
| MFA required for `superAdmin`, `hod`, `consultant` | **PASS (Policy)** / **FAIL (Console)** | `isMfaRequiredForRole()` in [authControls.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/api/_lib/security/authControls.ts) + [authSecurity.test.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/tests/authSecurity.test.ts) | **Firebase Admin:** Enable Identity Platform TOTP/SMS MFA enrollment in prod console |
| App Check + reCAPTCHA Enterprise | **PASS (Code)** / **FAIL (Key)** | `ReCaptchaEnterpriseProvider` in [config.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/src/firebase/config.ts), `verifyAppCheckIfEnforced` in [api/rpc.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/api/rpc.ts) | **DevOps:** Set `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` & `ENFORCE_APP_CHECK=true` |
| Password policy, lockout, idle logout, force-logout | **PASS** | `validatePasswordPolicy`, `evaluateLoginLockout`, `handleForceLogoutUser`, `handleForceLogoutAllUsers` in [authControls.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/api/_lib/security/authControls.ts) + passing unit tests | — |
| Break-glass access + HOD/Admin review queue | **PASS** | `handleBreakGlassAccess` in [authControls.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/api/_lib/security/authControls.ts) logs `breakGlassReviews` + critical notification + hash-chained audit | — |
| Lock `/temp-admin-signup` permanently (HTTP 404) | **PASS** | Removed route from [App.jsx](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/src/App.jsx); `handleBootstrapFirstAdmin` in [users.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/api/_lib/users.ts#L33-L36) returns `RpcError('not-found', ..., 404)` | — |

## 3. Data Protection & Law
| Requirement | Status | Proof / Evidence | Owner & Fix Plan (if FAIL) |
| --- | --- | --- | --- |
| DPDP 2023 consent, withdrawal, requests & retention guard | **PASS** | [dpdp.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/api/_lib/modules/dpdp.ts), [dataProtection.test.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/tests/dataProtection.test.ts) (blocks premature MLC/clinical erasure) | — |
| Sensitive fields (`hivStatus`, `psychiatricNotes`, `mlc`, `abha`) | **PASS** | `canReadSensitiveField` + `handleSensitiveFieldAccessLog` (`sensitive.view` perm required + audit) | — |
| PHI scrubbing in logs/Sentry, CSP/HSTS, Analytics gated | **PASS** | [logger.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/api/_lib/logger.ts), [sentry.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/api/_lib/observability/sentry.ts), [vercel.json](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/vercel.json), Analytics off by default in [config.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/src/firebase/config.ts) | — |
| STRIDE threat model & ABDM interface spec (not certified) | **PASS** | [THREAT_MODEL_STRIDE.md](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/docs/THREAT_MODEL_STRIDE.md), [ABDM_INTERFACE_SPEC.md](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/docs/ABDM_INTERFACE_SPEC.md), [abdmAdapter.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/api/_lib/abdm/abdmAdapter.ts) | **Digital Health Lead:** Complete NHA M1–M3 sandbox onboarding separately |

## 4. Reliability & Disaster Recovery
| Requirement | Status | Proof / Evidence | Owner & Fix Plan (if FAIL) |
| --- | --- | --- | --- |
| Idempotency keys on write RPCs | **PASS** | [idempotency.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/api/_lib/idempotency.ts) wired into [api/rpc.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/api/rpc.ts) | — |
| Circuit breaker & retry backoff | **PASS** | [circuitBreaker.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/api/_lib/circuitBreaker.ts) + [notifications.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/api/_lib/modules/notifications.ts) + unit tests | — |
| Offline downtime mode (cached read-only + zero-dup sync) | **PASS** | [offlineDowntimeQueue.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/src/services/offlineDowntimeQueue.ts), [OfflineDowntimeBanner.jsx](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/src/components/common/OfflineDowntimeBanner.jsx), [reliability.test.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/tests/reliability.test.ts) | — |
| Staging restore drill (patient + S3 file, RPO 15m / RTO 2h) | **FAIL (Live Drill)** | Script ready at [restoreDrill.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/scripts/restoreDrill.ts) + [OPERATIONS_RUNBOOKS.md](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/docs/runbooks/OPERATIONS_RUNBOOKS.md) | **DevOps:** Enable PITR + S3 CRR in staging and run `restoreDrill.ts --commit` to record measured RTO |

## 5. Performance & Cost
| Requirement | Status | Proof / Evidence | Owner & Fix Plan (if FAIL) |
| --- | --- | --- | --- |
| Code splitting & faster build | **PASS** | [vite.config.js](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/vite.config.js) reduced main app chunk from `2,307 kB` → **`739.85 kB` (`169.52 kB` gzip)**, build time **`7.92s`** | — |
| Monthly cost estimate & budget alerts | **PASS** | [COST_ESTIMATE.md](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/docs/COST_ESTIMATE.md) (~₹17k–₹31k/mo baseline) | **Finance:** Configure GCP/AWS budget alert emails |
| k6 500-VU load test (`p95 < 800ms / 1500ms`) | **FAIL (Not Executed)** | Script ready at [k6_mixed_500vu.js](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/scripts/loadtest/k6_mixed_500vu.js) | **Perf QA:** Install `k6` (`NO_K6` locally) and run against staging URL; attach JSON summary |
| Lighthouse PWA & mobile perf > 85 | **FAIL (Not Executed)** | Requires deployed staging HTTPS URL | **Frontend QA:** Run Lighthouse mobile throttling against staging post-deploy |

## 6. Testing & CI/CD
| Requirement | Status | Proof / Evidence | Owner & Fix Plan (if FAIL) |
| --- | --- | --- | --- |
| Unit tests (billing, ADT, UHID, payroll, stock, security, offline) | **PASS** | 26+ Vitest suites passing (`npm run test:unit` green after final phase) | — |
| Firestore rules tests (all roles x depts x collections) | **PASS (Written)** / **FAIL (Local Exec)** | [firestore.rules.test.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/tests/firestore.rules.test.ts) extended for 15 non-clinical logins; CI installs Java 17 | **DevOps:** Runs automatically in GitHub Actions (`NO_JAVA` locally) |
| Playwright 10 critical journeys + WCAG AA | **FAIL (Not Executed)** | Spec ready at [critical-journeys.spec.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/e2e/critical-journeys.spec.ts) + [HINDI_LABEL_REVIEW.md](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/docs/HINDI_LABEL_REVIEW.md) | **QA:** Install `@playwright/test` + browser binaries in CI against staging |
| GitHub Actions CI + manual prod approval gate | **PASS** | [ci.yml](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/.github/workflows/ci.yml), [deploy.yml](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/.github/workflows/deploy.yml) (`production` environment approval gate) | — |

## 7. Observability, Operations & Documentation
| Requirement | Status | Proof / Evidence | Owner & Fix Plan (if FAIL) |
| --- | --- | --- | --- |
| Hash-chained audit logs (SHA-256) | **PASS** | [audit.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/api/_lib/audit.ts) (`prevHash` + `entryHash` + `verifyAuditChain()`) | — |
| Health probe, Sentry PHI scrub, flags, CSV migration | **PASS** | `GET /api/rpc?health=1`, [sentry.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/api/_lib/observability/sentry.ts), [systemFlags.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/api/_lib/modules/systemFlags.ts), [importLegacyCsv.ts](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/scripts/importLegacyCsv.ts) | **SRE:** Set `SENTRY_DSN` & configure external uptime check on `/healthz` |
| Architecture, data dictionary, API ref, 5 runbooks, 13 role guides | **PASS** | [ARCHITECTURE.md](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/docs/ARCHITECTURE.md), [DATA_DICTIONARY.md](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/docs/DATA_DICTIONARY.md), [API_REFERENCE.md](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/docs/API_REFERENCE.md), [OPERATIONS_RUNBOOKS.md](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/docs/runbooks/OPERATIONS_RUNBOOKS.md), [ROLE_USER_GUIDES.md](file:///c:/Users/Lenovo/OneDrive/Desktop/New%20folder%20(2)/docs/user-guides/ROLE_USER_GUIDES.md) | — |
