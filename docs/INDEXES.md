# IndexHMS Firestore Composite Indexes Rationale

Each index in `firestore.indexes.json` exists to support bounded, cursor-paginated queries for ~3,000 OPD visits/day and 1,500 inpatient beds without full-collection scans.

| Collection | Fields | Why It Exists |
| --- | --- | --- |
| `patients` | `departmentId`, `isDeleted`, `isClosed`, `arrival.dateTime DESC` | Live ER/IPD active patient board (`subscribeActivePatients` bounded query). |
| `patients` | `departmentId`, `isDeleted`, `triage`, `arrival.dateTime DESC` | Cursor-paginated triage filters (`Red/Orange/Yellow/Green/Black`). |
| `patients` | `departmentId`, `isDeleted`, `mlc.isMlc`, `arrival.dateTime DESC` | MLC register & filtered patient list. |
| `patients` | `departmentId`, `isDeleted`, `status`, `arrival.dateTime DESC` | Observation / Mortality / status filters & report aggregations. |
| `patients` | `departmentId`, `isDeleted`, `arrival.dateTime DESC` | Default paginated `All` patient list & IST range reports. |
| `encounters` | `departmentId`, `type`, `isClosed`, `startAt DESC` | Department OPD/ER/IPD/Daycare live worklists. |
| `encounters` | `departmentId`, `startAt DESC` | Chronological department encounter history. |
| `encounters` | `uhid`, `startAt DESC` | Unified patient longitudinal timeline across all departments. |
| `users` | `departmentId`, `name ASC` | Paginated department staff directory. |
| `users` | `departmentId`, `role`, `active` | Counting active role-holders per department & chain checks. |
| `beds` | `wardId`, `label ASC` | Paginated single-ward bed inspector (40 beds/page; never loads all 1,500). |
| `beds` | `departmentId`, `area`, `label ASC` | Existing ER Bed Map ordered by zone/label. |
| `bedHistory` | `wardId`, `createdAt DESC` | Append-only ward ADT transfer/release audit timeline. |
| `auditLogs` | `departmentId`, `createdAt DESC` | Department HOD audit log explorer (cursor-paginated). |
| `auditLogs` | `departmentId`, `action`, `createdAt DESC` | Filtered audit exports by action code. |
| `activity` | `departmentId`, `createdAt DESC` | Live dashboard feed (`limit(15)`). |
| `notifications` | `toUid`, `createdAt DESC` | User notification bell dropdown (`limit(20)`). |
| `attachments` | `status`, `uploadedAt DESC` | Patient reports gallery (active vs deleted for HOD). |
| `orders` (group) | `status`, `createdAt ASC` | Pending lab/radiology SLA alert sweep. |
| `medications` (group) | `status`, `createdAt ASC` | Due/overdue medication alert sweep. |
| `opdAppointments` | `departmentId`, `date ASC` | Daily OPD queue & waiting-room TV board refresh. |
| `ipdAdmissions` | `departmentId`, `status ASC` | Active inpatient census per ward/department. |
| `ipdRounds` | `admissionId`, `createdAt DESC` | Reverse-chronological SOAP progress rounds per admission. |
| `otCases` | `theatre`, `date ASC` | OT booking conflict checks per theatre and day. |
| `labOrders` | `departmentId`, `status ASC` | LIS sample collection/verification worklist & TAT board. |
| `risOrders` | `modality`, `date ASC` | Modality scheduling conflict checks (CT/MRI/USG/Echo/TMT). |
