# IndexHMS Short User Guides (All 13 Roles)

1. **Super Admin:** Manage departments, module switches, staff directory, permissions, global audit explorer, break-glass reviews, feature flags, maintenance banner, and force-logout controls. *(MFA required.)*
2. **HOD:** Oversee department dashboard, ER/ward census, reopen closed cases (with reason), approve staff accounts within own dept, review break-glass logs, manage WhatsApp alert preferences, and view dept audit logs. *(MFA required.)*
3. **Consultant:** Conduct OPD consults (ICD-10 + CDS e-Rx), IPD SOAP rounds, sign discharge summaries/op notes/lab/radiology reports, approve OT WHO checklist, and invoke break-glass access with mandatory reason when needed. *(MFA required.)*
4. **PG Resident:** Register ER patients, record vitals/notes/orders, draft SOAP rounds & progress notes, add append-only addenda, and track handover tasks.
5. **Nurse:** Record pre-consult/ward vitals, administer meds on MAR (due/overdue colours), log I&O/SBAR handover, use Offline Downtime Mode during network drops, and complete nursing discharge clearance.
6. **Receptionist:** Operate Front Office (`/front-office`): create UHID/OPD/IPD visits, capture Aadhaar last-4 only, issue QR visitor/attendant passes, log call-centre callbacks, and check multi-payer tariffs. *(No clinical notes.)*
7. **Billing Clerk:** Operate Billing (`/billing`): pull auto-accrued lab/pharmacy/OT charges, generate OPD/IPD GST invoices, collect Cash/Card/UPI/Cheque receipts, post append-only reversals (with reason), and close counter cash daily. *(No clinical notes.)*
8. **Pharmacist:** Operate Pharmacy (`/pharmacy`): receive supplier GRN, dispense order-linked IP indents/OP sales via FEFO batches, maintain narcotic/Schedule H1 register, and print GST invoices. *(No clinical notes.)*
9. **Lab Technician / Pathologist:** Operate LIS (`/lis`): scan barcodes, collect/receive/reject samples, enter results (auto-flagging critical values), record microbiology C&S, and verify/sign reports (pathologist).
10. **Radiology Technician / Radiologist:** Operate RIS & Cardiac (`/ris`): schedule X-Ray/CT/MRI/USG/ECG/Echo/TMT slots (conflict-checked), share prep instructions, link PACS/S3 DICOM PDFs, and sign reports.
11. **HR Executive:** Operate HR (`/hr`): maintain employee master & licence expiries (NMC/BLS/ACLS), build rosters, import biometric CSV, manage leaves, and run PF/ESI/PT/TDS payroll + payslip PDFs. *(No clinical notes.)*
12. **Marketing Executive:** Operate Marketing (`/marketing`) & CRM leads: launch campaigns, track CPL/ROI, plan health camps, manage referral partners and package approvals. *(Aggregate/lead data only; no clinical notes.)*
13. **IT Support:** Operate IT & Notifications (`/admin-office`): triage SLA helpdesk tickets, monitor `/api/rpc?health=1` uptime, review notification delivery logs, and manage IT assets. *(No clinical notes.)*
