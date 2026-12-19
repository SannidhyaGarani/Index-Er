# IndexHMS — Environment Isolation & Hosting Matrix

Three completely isolated environments. **No shared Firebase project, S3 bucket, KMS key, or secrets.**

| Setting | Dev | Staging | Production |
| --- | --- | --- | --- |
| Firebase Project | `index-hms-dev` | `index-hms-staging` | `index-hms-prod` |
| Firestore Location | `asia-south1` (Mumbai) | `asia-south1` (Mumbai) | `asia-south1` (Mumbai) |
| Firestore PITR | Off (cost) | On (7-day window) | On (7-day window) + daily export |
| S3 Bucket (Private) | `indexhms-dev-ap-south-1` | `indexhms-stg-ap-south-1` | `indexhms-prod-ap-south-1` |
| S3 Region / CRR | `ap-south-1` (no CRR) | `ap-south-1` → `ap-south-2` | `ap-south-1` → `ap-south-2` (Hyderabad) |
| AWS KMS Key Alias | `alias/indexhms-dev-s3` | `alias/indexhms-stg-s3` | `alias/indexhms-prod-s3` |
| API Host | Vite dev middleware | Cloud Run (`asia-south1`) / Vercel Pro | Cloud Run (`asia-south1`) / Vercel Pro |
| App Check Enforce | Optional (debug token) | `ENFORCE_APP_CHECK=true` | `ENFORCE_APP_CHECK=true` |
| Temp Admin Signup | Allowed only if 0 admins | Locked (`HTTP 404`) | Locked (`HTTP 404`) |
| Deploy Gate | Manual / local | Auto on `main` CI green | Manual GitHub Environment approval |

## Required Commercial Plan Upgrades
| Service | Current / Hobby Risk | Required Upgrade | Reason |
| --- | --- | --- | --- |
| API Hosting | Vercel Hobby forbids commercial use | **Vercel Pro** OR **Google Cloud Run (`asia-south1`)** | Commercial licensing, SLA, Mumbai data residency (`api/server.ts` + `Dockerfile` ready) |
| Firebase | Spark free tier lacks scheduled backups/exports | **Firebase Blaze (Pay-as-you-go)** | Daily Firestore exports, PITR, Cloud Functions/Scheduler, budget alerts |
| Auth / MFA | Standard Firebase Auth | **Identity Platform (GCIP)** | Required for TOTP/SMS MFA enforcement on `superAdmin`, `hod`, `consultant` |
| AWS S3 | Single-region bucket | **S3 Versioning + KMS + CRR (`ap-south-2`)** | Keeps DR replica inside India; supports RPO 15m / RTO 2h |

## Secret Storage Rule
- **NEVER commit `.env`, `.env.*` secrets, Firebase private keys, or AWS keys to git.**
- Store secrets exclusively in **Google Secret Manager** (Cloud Run), **Vercel Encrypted Environment Variables** (Pro), or **GitHub Actions Environment Secrets** (`staging` / `production`).
