# IndexHMS Data Dictionary (Core Collections)

| Collection | Primary Key | Owner / Scope | Retention | Description |
| --- | --- | --- | --- | --- |
| `users` | `uid` | Admin / Self | Active + 7y audit | Staff directory, role, dept, designation, permissions[], MFA status |
| `departments` | `deptId` | Super Admin | Permanent | Hospital dept master, building, cost centre, enabledModules[] |
| `patientsMaster` | `uhid` | Clinical / MRD | 3–21y | Single UHID (`IDX-YYMM-NNNNNN`), Aadhaar last-4 only, linked mother/baby |
| `encounters` | `encounterId` | Clinical Dept | 3–21y | `ER`, `OPD`, `IPD`, `DAYCARE` encounters |
| `patients` / `vitals` / `notes` / `medications` / `orders` | `id` | Clinical Dept | 3–21y | Append-only clinical records (`addenda` subcollection for corrections) |
| `opdAppointments` / `opdConsults` / `publicOpdQueue` | `id` | OPD | 3y | Schedules, tokens, public zero-PHI TV queue, signed consults |
| `ipdAdmissions` / `ipdRounds` / `dischargeSummaries` | `id` | Ward (`grantedDepts`) | 3–21y | IPD admissions, SOAP rounds, clearances, signed discharge PDFs |
| `icuEntries` / `otCases` / `obgAntenatal` / `obgDeliveries` / `obgNewborns` | `id` | Speciality | 3–21y | ICU flowsheets/scores, OT WHO checklist, OBG partograph & birth link |
| `labOrders` / `labResults` / `risOrders` / `radiologyReports` | `id` | LIS / RIS | 3y | Barcodes, LOINC results, pathologist verify, PACS/S3 links |
| `bloodDonors` / `bloodUnits` / `bloodReactions` | `id` | Blood Bank | 5y | TTI screening, components, atomic cross-match issue, reactions |
| `pharmacyStock` / `pharmacyDispenses` / `pharmacyControlledLog` / `pharmacyLedger` | `id` | Pharmacy | 5–8y | FEFO batches, order-linked GST invoices, Sch H1/narcotic log |
| `bills` / `billingCharges` / `billingReceipts` / `billReversals` / `counterClosings` | `id` | Billing | 8y (GST) | Append-only invoices, reversal entries, day-end counter closings |
| `tpaClaims` / `journalEntries` / `doctorPayouts` / `bankReconciliations` | `id` | TPA / Accounts | 8y | Pre-auth, settlements, balanced double-entry journals, Tally export |
| `crmLeads` / `crmFeedback` / `crmGrievances` / `marketingCampaigns` | `id` | CRM / Mkt | 1–3y | Leads (consent/opt-out), NPS, SLA grievances, campaign CPL/ROI |
| `hrEmployees` / `hrRosters` / `hrLeaves` / `hrPayslips` | `id` | HR | 8y | Employee master, licences, rosters, PF/ESI/PT/TDS payslips |
| `storesProcurement` / `storesInventory` / `storesIssues` / `hospitalAssets` | `id` | Stores | 7y | P2P workflow, multi-store stock, implant UHID traceability, assets |
| `housekeepingTasks` / `biomedRecords` / `maintWorkOrders` / `securityLogs` / `laundryLinenLogs` / `transportFuelLogs` | `id` | Facility | 3–5y | Discharge bed-cleaning gate, PM/downtime, BMW, MLC gate logs, linen/fuel |
| `mrdRecords` / `nabhIndicators` / `qualityIncidents` / `qualitySops` / `complianceRegister` | `id` | MRD / Quality | 7–21y | Record completeness, KPIs, CAPA, SOP control, licences |
| `dpdpConsents` / `dpdpDataRequests` / `breakGlassReviews` | `id` | Compliance | 7y | Purpose-based consents, erasure retention checks, break-glass audit |
| `auditLogs` / `idempotencyKeys` / `systemConfig` / `itTickets` / `notificationDeliveries` | `id` | Platform | 7y | SHA-256 hash-chained immutable audit, dedup keys, feature flags |
