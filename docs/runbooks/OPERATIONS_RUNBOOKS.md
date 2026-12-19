# IndexHMS Operations Runbooks

## 1. Deploy Runbook
1. Open PR to `main`; wait for `.github/workflows/ci.yml` (lint, `tsc`, unit tests, Firestore Emulator rules tests, Gitleaks, `npm audit`, build) to pass green.
2. `staging` deploys automatically via `.github/workflows/deploy.yml`. Run smoke check: `GET /api/rpc?health=1`.
3. Approve the `production` GitHub Environment gate to deploy Cloud Run (`asia-south1`) + Hosting + Firestore rules/indexes.

## 2. Rollback Runbook
- **Frontend/API:** Roll back Cloud Run revision (`gcloud run services update-traffic indexhms-api --to-revisions=<PREV>=100 --region=asia-south1`) or redeploy previous Vercel release.
- **Rules/Indexes:** Revert commit and run `firebase deploy --only firestore:rules,firestore:indexes`.
- **Legacy CSV Migration:** Run `npx tsx scripts/importLegacyCsv.ts --rollback <batchId>`.

## 3. Disaster Recovery & Restore Runbook (RPO ≤ 15 min | RTO ≤ 2 hr)
- **Firestore:** Enable PITR (7-day window) + daily export to GCS bucket in `asia-south1`. Restore single docs or full DB via `gcloud firestore databases clone --source-database=projects/index-hms-prod/databases/(default) --snapshot-time=<ISO>`.
- **S3:** Versioning + CRR to `ap-south-2` (Hyderabad) with 15-min replication SLA. Recover deleted files by removing the delete marker or copying the prior `versionId`.
- **Monthly Drill:** Execute `npx tsx scripts/restoreDrill.ts --commit` in **staging** and record measured RTO in `docs/PRODUCTION_READINESS.md`.

## 4. Key & Secret Rotation Runbook
- **Rotate quarterly (or immediately on exposure):**
  1. Generate new Firebase Service Account JSON / AWS IAM access key in `ap-south-1`.
  2. Update **Google Secret Manager / Vercel Encrypted Env** (staging first, then prod).
  3. Trigger rolling deploy; verify `/healthz` and S3 presigned upload/view.
  4. Revoke the old key immediately and log rotation in `auditLogs`.

## 5. Incident Response Runbook (SEV-1 / Breach)
1. **Contain:** Enable `readOnlyHospitalMode` or `forceLogoutAllUsers` via Super Admin RPC if active compromise is suspected.
2. **Preserve:** Do NOT modify `auditLogs`; export SHA-256 hash chain and verify via `verifyAuditChain()`.
3. **Assess:** Check `breakGlassReviews`, Sentry scrubbed logs, and S3 access logs for affected UHIDs.
4. **Notify:** Escalate to MD, Legal & Compliance (DPDP breach timeline) and CERT-In if applicable.
5. **Post-mortem:** Document root cause, timeline, and CAPA in `qualityIncidents`.
