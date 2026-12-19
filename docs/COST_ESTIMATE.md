# IndexHMS Monthly Cost Estimate (1,500 Beds • 3,000 OPD/Day)

Estimated operating cost in India (`asia-south1` Mumbai / `ap-south-1` Mumbai + `ap-south-2` Hyderabad DR).

| Service | Sizing Assumption | Est. Monthly (USD) | Est. Monthly (INR) |
| --- | --- | --- | --- |
| Cloud Firestore (`asia-south1`) | ~15M reads, ~4M writes, ~120 GB storage + PITR + daily backups | $65 – $120 | ₹5,500 – ₹10,200 |
| Cloud Run (`asia-south1`) | Min 1 / max 10 instances (1 vCPU, 1 GiB RAM) for `/api/rpc` | $35 – $80 | ₹3,000 – ₹6,800 |
| AWS S3 (`ap-south-1`) + KMS + CRR (`ap-south-2`) | ~1 TB clinical PDFs/images/DICOM exports + versioning + replication | $55 – $95 | ₹4,600 – ₹8,000 |
| Firebase Identity Platform (MFA) | ~2,500 active staff MAUs (under 50k free MAU tier) + SMS MFA OTPs | $15 – $40 | ₹1,300 – ₹3,400 |
| Sentry (Errors + Performance) | Team plan w/ PHI scrubbing | $29 | ₹2,450 |
| **Total Baseline** | Excluding WhatsApp/SMS template volumes | **~$200 – $365 / mo** | **~₹17,000 – ₹31,000 / mo** |

## Budget Alerts to Configure
- **GCP Billing Budget (`index-hms-prod`):** alerts at 50%, 80%, 100%, and forecasted 120% of ₹25,000/mo.
- **AWS Budgets:** alerts at $80 and $120/mo for S3 + KMS + CRR.
- **Query/Cost Guardrails:** Bounded cursor pagination everywhere, `wardStats`/`hospitalStats` aggregate docs (never scanning 1,500 beds per load), no unbounded `onSnapshot` listeners.
