# IndexHMS Architecture Diagram

```mermaid
flowchart TD
  User["Staff / Patient TV Browser (PWA)"] -->|HTTPS + CSP + App Check| CDN["Hosting (Vercel Pro / Firebase Hosting)"]
  CDN -->|POST /api/rpc + Idempotency-Key| API["Single RPC Server (api/rpc.ts / Cloud Run asia-south1)"]
  API -->|Admin SDK| Auth["Firebase Auth / Identity Platform (MFA)"]
  API -->|Transactions & Hash-Chained Audit| FS["Cloud Firestore (asia-south1, PITR + Backups)"]
  API -->|Presigned PUT/GET 5-10 min| S3["Private AWS S3 (ap-south-1, SSE-KMS, Versioning)"]
  S3 -->|CRR 15 min| S3DR["DR Replica S3 (ap-south-2 Hyderabad)"]
  API -->|Circuit Breaker + Retry| Ext["WhatsApp / SMS / Email / Sentry (PHI Scrubbed)"]
  User -->|Direct Presigned Upload/Download| S3
  User -->|Offline Downtime Queue| Local["Cached Read-Only Roster & Queued MAR/Vitals"]
```

## Key Design Decisions
- **Single RPC Entrypoint:** All privileged logic lives under `api/_lib/` and runs identically on Vercel Pro or Google Cloud Run (`api/server.ts` + `Dockerfile`).
- **India Data Residency:** Firestore in `asia-south1` (Mumbai), primary S3 in `ap-south-1` (Mumbai), DR replica in `ap-south-2` (Hyderabad).
- **Zero PHI Leakage:** Strict `redactPhi()` log scrubbing, private S3 URLs only, non-clinical role isolation in `firestore.rules`.
