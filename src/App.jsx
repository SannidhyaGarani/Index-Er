import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, ROLES } from './context/AuthContext';
import { useAuth } from './hooks/useAuth';
import { HospitalProvider } from './context/HospitalContext';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider } from './context/LanguageContext';

import { AppLayout } from './components/layout/AppLayout';
import { ForcePasswordChangeModal } from './components/auth/ForcePasswordChangeModal';
import { LoginPage } from './pages/LoginPage';
// TEMPORARY: Remove TempAdminSignupPage import & /temp-admin-signup route after creating your Admin & initial users
import TempAdminSignupPage from './pages/TempAdminSignupPage';
import { HODDashboard } from './pages/HODDashboard';
import { PatientListPage } from './pages/PatientListPage';
import { PatientDetailPage } from './pages/PatientDetailPage';
import { AddPatientPage } from './pages/AddPatientPage';
import { BedMapPage } from './pages/BedMapPage';
import { ShiftHandoverPage } from './pages/ShiftHandoverPage';
import { StaffManagementPage } from './pages/StaffManagementPage';
import { ReportsPage } from './pages/ReportsPage';
import { AlertSettingsPage } from './pages/AlertSettingsPage';
import { AuditLogPage } from './pages/AuditLogPage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';
import { ModuleLauncherPage } from './pages/ModuleLauncherPage';
import { PatientMasterPage } from './pages/PatientMasterPage';
import { CensusBoardPage } from './pages/CensusBoardPage';
import { DepartmentsPage } from './pages/DepartmentsPage';
import { OpdPage } from './modules/opd/OpdPage';
import { OpdTvQueuePage } from './modules/opd/OpdTvQueuePage';
import { IpdPage } from './modules/ipd/IpdPage';
import { IcuPage } from './modules/icu/IcuPage';
import { OtPage } from './modules/ot/OtPage';
import { ObgPage } from './modules/obg/ObgPage';
import { LisPage } from './modules/lis/LisPage';
import { RisPage } from './modules/ris/RisPage';
import { BloodBankPage } from './modules/bloodbank/BloodBankPage';
import { PharmacyPage } from './modules/pharmacy/PharmacyPage';
import { SupportSuitePage } from './modules/support/SupportSuitePage';
import { FrontOfficePage } from './modules/frontoffice/FrontOfficePage';
import { BillingPage } from './modules/billing/BillingPage';
import { TpaPage } from './modules/tpa/TpaPage';
import { AccountsPage } from './modules/accounts/AccountsPage';
import { CrmPage } from './modules/crm/CrmPage';
import { MarketingPage } from './modules/marketing/MarketingPage';
import { HrPage } from './modules/hr/HrPage';
import { StoresPage } from './modules/stores/StoresPage';
import { FacilityPage } from './modules/facility/FacilityPage';
import { QualityPage } from './modules/quality/QualityPage';
import { AdminOfficePage } from './modules/adminOffice/AdminOfficePage';

const ProtectedRoute = ({ children, requiredPermission = null }) => {
  const { isAuthenticated, loading, can } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6">
        <div className="w-12 h-12 rounded-2xl border-4 border-medical-600 border-t-transparent animate-spin mb-3" />
        <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
          Verifying clinical session...
        </p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (requiredPermission && !can(requiredPermission)) {
    return <Navigate to="/" replace />;
  }

  return (
    <>
      <ForcePasswordChangeModal />
      {children}
    </>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <HospitalProvider>
            <BrowserRouter>
              <Routes>
                {/* Portal Selector & Separate Role Login Routes */}
                <Route path="/login" element={<LoginPage />} />
                <Route path="/admin/login" element={<LoginPage portalRole={ROLES.SUPER_ADMIN} />} />
                {/* TEMPORARY: Delete this route after creating your first Super Admin */}
                <Route path="/temp-admin-signup" element={<TempAdminSignupPage />} />
                <Route path="/hod/login" element={<LoginPage portalRole={ROLES.HOD} />} />
                <Route path="/staff/login" element={<LoginPage portalRole={ROLES.STAFF} />} />
                {/* Public Privacy-Safe Waiting-Room TV Queue (Token Numbers Only, Zero PHI) */}
                <Route path="/tv/opd/:deptId" element={<OpdTvQueuePage />} />

                <Route
                  path="/"
                  element={
                    <ProtectedRoute>
                      <AppLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<HODDashboard />} />
                  <Route path="modules" element={<ModuleLauncherPage />} />
                  <Route path="patient-master" element={<PatientMasterPage />} />
                  <Route path="census" element={<CensusBoardPage />} />
                  <Route path="opd" element={<OpdPage />} />
                  <Route path="ipd" element={<IpdPage />} />
                  <Route path="icu" element={<IcuPage />} />
                  <Route path="ot" element={<OtPage />} />
                  <Route path="obg" element={<ObgPage />} />
                  <Route path="lis" element={<LisPage />} />
                  <Route path="ris" element={<RisPage />} />
                  <Route path="bloodbank" element={<BloodBankPage />} />
                  <Route path="pharmacy" element={<PharmacyPage />} />
                  <Route path="support" element={<SupportSuitePage />} />
                  <Route path="front-office" element={<FrontOfficePage />} />
                  <Route path="billing" element={<BillingPage />} />
                  <Route path="tpa" element={<TpaPage />} />
                  <Route path="accounts" element={<AccountsPage />} />
                  <Route path="crm" element={<CrmPage />} />
                  <Route path="marketing" element={<MarketingPage />} />
                  <Route path="hr" element={<HrPage />} />
                  <Route path="stores" element={<StoresPage />} />
                  <Route path="facility" element={<FacilityPage />} />
                  <Route path="quality" element={<QualityPage />} />
                  <Route path="admin-office" element={<AdminOfficePage />} />
                  <Route
                    path="departments"
                    element={
                      <ProtectedRoute requiredPermission="MANAGE_DEPARTMENTS">
                        <DepartmentsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="patients" element={<PatientListPage />} />
                  <Route path="patients/:id" element={<PatientDetailPage />} />
                  <Route path="add-patient" element={<AddPatientPage />} />
                  <Route path="beds" element={<BedMapPage />} />
                  <Route path="handover" element={<ShiftHandoverPage />} />
                  <Route
                    path="staff"
                    element={
                      <ProtectedRoute requiredPermission="MANAGE_STAFF">
                        <StaffManagementPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="reports"
                    element={
                      <ProtectedRoute requiredPermission="ER_REPORTS">
                        <ReportsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="alerts"
                    element={
                      <ProtectedRoute requiredPermission="WHATSAPP_SETTINGS">
                        <AlertSettingsPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="audit"
                    element={
                      <ProtectedRoute requiredPermission="VIEW_AUDIT_LOGS">
                        <AuditLogPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="settings" element={<ProfileSettingsPage />} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </HospitalProvider>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
