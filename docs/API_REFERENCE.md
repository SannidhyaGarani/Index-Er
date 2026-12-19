# IndexHMS RPC API Reference (`POST /api/rpc`)

- **Health Probe:** `GET /api/rpc?health=1` or `GET /healthz` (Cloud Run)
- **Auth Header:** `Authorization: Bearer <Firebase ID Token>`
- **App Check Header:** `X-Firebase-AppCheck: <Token>` (enforced when `ENFORCE_APP_CHECK=true`)
- **Idempotency Header:** `X-Idempotency-Key: <UUID>` (prevents duplicate billing/MAR/dispense)
- **Request Body:** `{ "fn": "<actionName>", "data": { ... } }`

## Key Registered Route Groups
- **Auth & Users:** `bootstrapFirstAdmin` (returns **HTTP 404** once a `superAdmin` exists), `createUser`, `bulkImportUsers`, `setUserActive`, `resetUserPassword`, `updateUserRole`, `updateUserPermissions`, `changeDepartment`, `recordSession`, `revokeSession`
- **Security Controls:** `breakGlassAccess`, `forceLogoutUser`, `forceLogoutAllUsers`, `updateSystemFlags`
- **DPDP & Compliance:** `dpdpRecordConsent`, `dpdpDataRequest`, `sensitiveFieldAccessLog`
- **Patients & Beds (ADT):** `registerPatient`, `updatePatientMaster`, `detectDuplicates`, `mergePatients`, `createEncounter`, `updateEncounter`, `assignBed`, `transferBed`, `releaseBed`, `setBedStatus`
- **S3 Attachments:** `getUploadUrl`, `relayUpload`, `initMultipartUpload`, `completeMultipartUpload`, `abortMultipartUpload`, `confirmUpload`, `getViewUrl`, `updateAttachmentMeta`, `getReplaceUrl`, `confirmReplace`, `deleteAttachment`, `restoreAttachment`, `permanentlyDelete`
- **Clinical Modules:** `addClinicalAddendum`, `checkOrderSafety`, `opd*`, `ipd*`, `icuAddEntry`, `ot*`, `obg*`, `lis*`, `ris*`, `blood*`, `pharmacy*`, `supportCreateEntry`
- **Business, Admin & Facility:** `fo*`, `billing*`, `tpa*`, `accounts*`, `crm*`, `mkt*`, `hr*`, `stores*`, `facilityLogEntry`, `hkCloseTask`, `qualitySaveEntry`, `itCreateTicket`, `mdSendDailyDigest`, `notifSend`
