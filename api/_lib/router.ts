import { RpcError } from './errors';
import { createRequestLogger } from './logger';
import type { RpcContext } from './auth';
import {
  handleBootstrapFirstAdmin,
  handleBulkImportUsers,
  handleChangeDepartment,
  handleClearMustChangePassword,
  handleCreateUser,
  handleRecordSession,
  handleResetUserPassword,
  handleRevokeSession,
  handleSetUserActive,
  handleUpdateUserPermissions,
  handleUpdateUserProfile,
  handleUpdateUserRole
} from './users';
import { handleAssignHod, handleCreateDepartment, handleUpdateDepartment } from './departments';
import {
  handleCreateEncounter,
  handleDetectDuplicates,
  handleExportAuditLogs,
  handleGetReport,
  handleLogPatientView,
  handleMergePatients,
  handleRegisterPatient,
  handleSearchPatients,
  handleUpdateEncounter,
  handleUpdateOrderStatus,
  handleUpdatePatientMaster
} from './patients';
import { handleAssignBed, handleReleaseBed, handleSetBedStatus, handleTransferBed } from './beds';
import {
  handleAbortMultipartUpload,
  handleCompleteMultipartUpload,
  handleConfirmReplace,
  handleConfirmUpload,
  handleDeleteAttachment,
  handleGetReplaceUrl,
  handleGetUploadUrl,
  handleGetViewUrl,
  handleInitMultipartUpload,
  handlePermanentlyDelete,
  handleRelayUpload,
  handleRestoreAttachment,
  handleUpdateAttachmentMeta
} from './attachments';
import { handleAddClinicalAddendum, handleCheckOrderSafety } from './clinicalCore/signature';
import {
  handleOpdBookAppointment,
  handleOpdRecordPreVitals,
  handleOpdSaveConsult,
  handleOpdSaveRxTemplate,
  handleOpdUpdateAppointmentStatus,
  handleOpdUpsertDoctorSchedule
} from './modules/opd';
import {
  handleIpdAddNursingLog,
  handleIpdAddSoapRound,
  handleIpdAdmit,
  handleIpdFinalizeDischarge,
  handleIpdRequestConsult,
  handleIpdUpdateClearance
} from './modules/ipd';
import { handleIcuAddEntry } from './modules/icu';
import { handleOtSchedule, handleOtUpdateCase } from './modules/ot';
import { handleObgAddPartograph, handleObgRecordDelivery, handleObgRegisterAnc } from './modules/obg';
import { handleLisCreateOrder, handleLisEnterResult, handleLisUpdateSample, handleLisVerifyResult } from './modules/lis';
import { handleRisCreateOrder, handleRisScheduleOrder, handleRisSignReport } from './modules/ris';
import { handleBloodIssueUnit, handleBloodLogReaction, handleBloodRegisterDonation, handleBloodReturnUnit } from './modules/bloodbank';
import { handlePharmacyDispense, handlePharmacyReceiveGrn, handlePharmacyReturn } from './modules/pharmacy';
import { handleSupportCreateEntry } from './modules/support';
import { handleFoCreateVisit, handleFoIssuePass, handleFoLogEnquiryOrCall } from './modules/frontoffice';
import { handleBillingCloseCounter, handleBillingCreateBill, handleBillingCreateReversal } from './modules/billing';
import { handleTpaCreateClaim, handleTpaUpdateClaim } from './modules/tpa';
import { handleAccountsBankRecon, handleAccountsDoctorPayout, handleAccountsPostJournal } from './modules/accounts';
import { handleCrmLogFeedback, handleCrmLogGrievance, handleCrmSaveLead } from './modules/crm';
import { handleMktCreateCampaign, handleMktSaveCamp, handleMktSavePackage, handleMktSaveReferral } from './modules/marketing';
import { handleHrApplyLeave, handleHrRunPayroll, handleHrSaveEmployee, handleHrSaveRoster } from './modules/hr';
import { handleStoresIssueItem, handleStoresSaveAsset, handleStoresUpsertP2P } from './modules/stores';
import { handleFacilityLogEntry, handleHkCloseTask } from './modules/facility';
import { handleQualitySaveEntry } from './modules/quality';
import { handleItCreateTicket, handleMdSendDailyDigest } from './modules/adminOffice';
import { handleNotifSend } from './modules/notifications';
import {
  handleBreakGlassAccess,
  handleForceLogoutAllUsers,
  handleForceLogoutUser
} from './security/authControls';
import {
  handleDpdpDataRequest,
  handleDpdpRecordConsent,
  handleSensitiveFieldAccessLog
} from './modules/dpdp';
import { handleUpdateSystemFlags } from './modules/systemFlags';

type RpcHandler = (data: unknown, ctx: RpcContext) => Promise<unknown>;

const ROUTES: Record<string, RpcHandler> = {
  // Users & Auth
  bootstrapFirstAdmin: handleBootstrapFirstAdmin,
  createUser: handleCreateUser,
  bulkImportUsers: handleBulkImportUsers,
  setUserActive: handleSetUserActive,
  resetUserPassword: handleResetUserPassword,
  updateUserRole: handleUpdateUserRole,
  updateUserPermissions: handleUpdateUserPermissions,
  changeDepartment: handleChangeDepartment,
  updateUserProfile: handleUpdateUserProfile,
  clearMustChangePassword: handleClearMustChangePassword,
  recordSession: handleRecordSession,
  revokeSession: handleRevokeSession,
  // Departments
  createDepartment: handleCreateDepartment,
  updateDepartment: handleUpdateDepartment,
  assignHod: handleAssignHod,
  // Patients, UHID, Encounters & Reports
  registerPatient: handleRegisterPatient,
  updatePatientMaster: handleUpdatePatientMaster,
  detectDuplicates: handleDetectDuplicates,
  mergePatients: handleMergePatients,
  createEncounter: handleCreateEncounter,
  updateEncounter: handleUpdateEncounter,
  searchPatients: handleSearchPatients,
  updateOrderStatus: handleUpdateOrderStatus,
  logPatientView: handleLogPatientView,
  getReport: handleGetReport,
  exportAuditLogs: handleExportAuditLogs,
  // Beds / ADT
  assignBed: handleAssignBed,
  transferBed: handleTransferBed,
  releaseBed: handleReleaseBed,
  setBedStatus: handleSetBedStatus,
  // S3 Attachments
  getUploadUrl: handleGetUploadUrl,
  relayUpload: handleRelayUpload,
  initMultipartUpload: handleInitMultipartUpload,
  completeMultipartUpload: handleCompleteMultipartUpload,
  abortMultipartUpload: handleAbortMultipartUpload,
  confirmUpload: handleConfirmUpload,
  getViewUrl: handleGetViewUrl,
  updateAttachmentMeta: handleUpdateAttachmentMeta,
  getReplaceUrl: handleGetReplaceUrl,
  confirmReplace: handleConfirmReplace,
  deleteAttachment: handleDeleteAttachment,
  restoreAttachment: handleRestoreAttachment,
  permanentlyDelete: handlePermanentlyDelete,
  // Shared Clinical Core
  addClinicalAddendum: handleAddClinicalAddendum,
  checkOrderSafety: handleCheckOrderSafety,
  // Phase 1: OPD
  opdUpsertDoctorSchedule: handleOpdUpsertDoctorSchedule,
  opdBookAppointment: handleOpdBookAppointment,
  opdUpdateAppointmentStatus: handleOpdUpdateAppointmentStatus,
  opdRecordPreVitals: handleOpdRecordPreVitals,
  opdSaveConsult: handleOpdSaveConsult,
  opdSaveRxTemplate: handleOpdSaveRxTemplate,
  // Phase 2: IPD
  ipdAdmit: handleIpdAdmit,
  ipdAddSoapRound: handleIpdAddSoapRound,
  ipdAddNursingLog: handleIpdAddNursingLog,
  ipdRequestConsult: handleIpdRequestConsult,
  ipdUpdateClearance: handleIpdUpdateClearance,
  ipdFinalizeDischarge: handleIpdFinalizeDischarge,
  // Phase 3: Critical Care
  icuAddEntry: handleIcuAddEntry,
  // Phase 4: Operation Theatre
  otSchedule: handleOtSchedule,
  otUpdateCase: handleOtUpdateCase,
  // Phase 5: Labour Room & Obstetrics
  obgRegisterAnc: handleObgRegisterAnc,
  obgAddPartograph: handleObgAddPartograph,
  obgRecordDelivery: handleObgRecordDelivery,
  // Phase 6: Laboratory LIS & Microbiology
  lisCreateOrder: handleLisCreateOrder,
  lisUpdateSample: handleLisUpdateSample,
  lisEnterResult: handleLisEnterResult,
  lisVerifyResult: handleLisVerifyResult,
  // Phase 7: Radiology RIS & Cardiac Diagnostics
  risCreateOrder: handleRisCreateOrder,
  risScheduleOrder: handleRisScheduleOrder,
  risSignReport: handleRisSignReport,
  // Phase 8: Blood Bank
  bloodRegisterDonation: handleBloodRegisterDonation,
  bloodIssueUnit: handleBloodIssueUnit,
  bloodReturnUnit: handleBloodReturnUnit,
  bloodLogReaction: handleBloodLogReaction,
  // Phase 9: Pharmacy
  pharmacyReceiveGrn: handlePharmacyReceiveGrn,
  pharmacyDispense: handlePharmacyDispense,
  pharmacyReturn: handlePharmacyReturn,
  // Phase 10: Clinical Support Suite
  supportCreateEntry: handleSupportCreateEntry,
  // Business Phase 1: Front Office
  foCreateVisit: handleFoCreateVisit,
  foIssuePass: handleFoIssuePass,
  foLogEnquiryOrCall: handleFoLogEnquiryOrCall,
  // Business Phase 2: Billing
  billingCreateBill: handleBillingCreateBill,
  billingCreateReversal: handleBillingCreateReversal,
  billingCloseCounter: handleBillingCloseCounter,
  // Business Phase 3: Insurance, TPA & Schemes
  tpaCreateClaim: handleTpaCreateClaim,
  tpaUpdateClaim: handleTpaUpdateClaim,
  // Business Phase 4: Accounts & Finance
  accountsPostJournal: handleAccountsPostJournal,
  accountsBankRecon: handleAccountsBankRecon,
  accountsDoctorPayout: handleAccountsDoctorPayout,
  // Business Phase 5: CRM & Patient Relations
  crmSaveLead: handleCrmSaveLead,
  crmLogFeedback: handleCrmLogFeedback,
  crmLogGrievance: handleCrmLogGrievance,
  // Business Phase 6: Marketing & BD
  mktCreateCampaign: handleMktCreateCampaign,
  mktSaveCamp: handleMktSaveCamp,
  mktSaveReferral: handleMktSaveReferral,
  mktSavePackage: handleMktSavePackage,
  // Business Phase 7: HR, Payroll & Roster
  hrSaveEmployee: handleHrSaveEmployee,
  hrSaveRoster: handleHrSaveRoster,
  hrApplyLeave: handleHrApplyLeave,
  hrRunPayroll: handleHrRunPayroll,
  // Business Phase 8: Purchase, Stores & Inventory
  storesUpsertP2P: handleStoresUpsertP2P,
  storesIssueItem: handleStoresIssueItem,
  storesSaveAsset: handleStoresSaveAsset,
  // Business Phase 9: Facility & Housekeeping
  facilityLogEntry: handleFacilityLogEntry,
  hkCloseTask: handleHkCloseTask,
  // Business Phase 10: Quality, MRD & Compliance
  qualitySaveEntry: handleQualitySaveEntry,
  // Business Phase 11: IT, MD Executive Office & Notifications
  itCreateTicket: handleItCreateTicket,
  mdSendDailyDigest: handleMdSendDailyDigest,
  notifSend: handleNotifSend,
  // Production Security: Break-Glass & Session Controls
  breakGlassAccess: handleBreakGlassAccess,
  forceLogoutUser: handleForceLogoutUser,
  forceLogoutAllUsers: handleForceLogoutAllUsers,
  // DPDP Act 2023 & Sensitive-Field Protection
  dpdpRecordConsent: handleDpdpRecordConsent,
  dpdpDataRequest: handleDpdpDataRequest,
  sensitiveFieldAccessLog: handleSensitiveFieldAccessLog,
  // System Flags / Maintenance / Read-Only / Training Mode
  updateSystemFlags: handleUpdateSystemFlags
};

/**
 * Framework-agnostic RPC dispatcher (reusable on Vercel, Express, Fastify, or Cloud Run).
 */
export async function dispatchRpc(action: string, data: unknown, ctx: RpcContext) {
  const logger = createRequestLogger(ctx.requestId);
  const startMs = Date.now();
  const handler = ROUTES[action];

  if (!handler) {
    logger.warn('rpc_unknown_action', { action });
    throw new RpcError('not-found', `Unknown RPC action: ${action}`, 404);
  }

  logger.info('rpc_start', { action });
  try {
    const result = await handler(data, ctx);
    logger.info('rpc_ok', { action, durationMs: Date.now() - startMs });
    return result;
  } catch (err: any) {
    logger.error('rpc_error', {
      action,
      durationMs: Date.now() - startMs,
      code: err?.code || 'internal',
      message: err?.message
    });
    throw err;
  }
}

export const REGISTERED_ACTIONS = Object.keys(ROUTES);
