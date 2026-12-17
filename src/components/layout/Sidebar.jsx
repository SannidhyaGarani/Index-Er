import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../hooks/useAuth';
import {
  LayoutDashboard,
  Users,
  PlusCircle,
  Grid,
  UserCheck,
  Send,
  FileText,
  BellRing,
  FileCheck,
  Settings,
  LogOut,
  User
} from 'lucide-react';

export const Sidebar = () => {
  const { t } = useLanguage();
  const { currentUser, can, logout, roles } = useAuth();
  const navigate = useNavigate();

  const isSuperAdmin = currentUser?.role === roles.SUPER_ADMIN;

  const linkClass = ({ isActive }) =>
    `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-150 min-h-[44px] ${
      isActive
        ? 'bg-medical-600 text-white shadow-md shadow-medical-600/20'
        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
    }`;

  return (
    <aside className="hidden lg:flex flex-col w-64 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 h-screen sticky top-0 shrink-0 select-none">
      {/* Brand Header */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-white p-1 border border-slate-200 dark:border-slate-700 shadow-md flex items-center justify-center shrink-0 overflow-hidden">
            <img src="/hospital-logo.jpg" alt="Index Superspeciality Hospital Logo" className="w-full h-full object-contain" />
          </div>
          <div>
            <h1 className="font-extrabold text-base tracking-tight text-slate-900 dark:text-white leading-none">
              Index<span className="text-red-600 dark:text-red-400">ER</span>
            </h1>
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mt-1">
              Index Hospital, Indore
            </p>
          </div>
        </div>
      </div>

      {/* Authenticated User Card */}
      <div className="p-3 mx-3 my-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-medical-600/15 text-medical-700 dark:text-medical-300 flex items-center justify-center font-bold shrink-0">
            <User className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
              {currentUser?.name}
            </p>
            <p className="text-[11px] font-medium text-medical-600 dark:text-medical-400 truncate">
              {currentUser?.roleTitle}
            </p>
            <p className="text-[10px] text-slate-400 truncate">
              Dept: {currentUser?.departmentId} • {currentUser?.shift || 'Shift'}
            </p>
          </div>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 px-3 py-2 space-y-1 overflow-y-auto">
        <NavLink to="/" end className={linkClass}>
          <LayoutDashboard className="w-5 h-5" />
          <span>{isSuperAdmin ? 'Admin Overview' : t('dashboard')}</span>
        </NavLink>

        <NavLink to="/patients" className={linkClass}>
          <Users className="w-5 h-5" />
          <span>{t('patients')}</span>
        </NavLink>

        <NavLink to="/add-patient" className={linkClass}>
          <PlusCircle className="w-5 h-5" />
          <span>{t('addPatient')}</span>
        </NavLink>

        <NavLink to="/beds" className={linkClass}>
          <Grid className="w-5 h-5" />
          <span>{t('beds')}</span>
        </NavLink>

        {can('SHIFT_HANDOVER') && (
          <NavLink to="/handover" className={linkClass}>
            <Send className="w-5 h-5" />
            <span>{t('handover')}</span>
          </NavLink>
        )}

        {can('MANAGE_STAFF') && (
          <NavLink to="/staff" className={linkClass}>
            <UserCheck className="w-5 h-5" />
            <span>{t('staff')}</span>
          </NavLink>
        )}

        {can('ER_REPORTS') && (
          <NavLink to="/reports" className={linkClass}>
            <FileText className="w-5 h-5" />
            <span>{t('reports')}</span>
          </NavLink>
        )}

        {can('WHATSAPP_SETTINGS') && (
          <NavLink to="/alerts" className={linkClass}>
            <BellRing className="w-5 h-5" />
            <span>{t('alerts')}</span>
          </NavLink>
        )}

        {can('VIEW_AUDIT_LOGS') && (
          <NavLink to="/audit" className={linkClass}>
            <FileCheck className="w-5 h-5" />
            <span>{t('auditLog')}</span>
          </NavLink>
        )}

        <NavLink to="/settings" className={linkClass}>
          <Settings className="w-5 h-5" />
          <span>{t('settings')}</span>
        </NavLink>
      </nav>

      {/* Bottom Logout */}
      <div className="p-3 border-t border-slate-200 dark:border-slate-800">
        <button
          onClick={async () => {
            const loginPath = await logout();
            navigate(loginPath);
          }}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors min-h-[44px]"
        >
          <LogOut className="w-5 h-5" />
          <span>{t('logout')}</span>
        </button>
      </div>
    </aside>
  );
};
