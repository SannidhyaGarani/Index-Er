import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../hooks/useAuth';
import {
  LayoutDashboard,
  Users,
  PlusCircle,
  Grid,
  Menu,
  FileText,
  UserCheck,
  Send,
  BellRing,
  FileCheck,
  Settings,
  LogOut
} from 'lucide-react';
import { BottomSheet } from '../common/BottomSheet';

export const BottomNav = () => {
  const { t } = useLanguage();
  const { can, logout, currentUser } = useAuth();
  const navigate = useNavigate();
  const [isMoreOpen, setIsMoreOpen] = useState(false);

  const navItemClass = ({ isActive }) =>
    `flex flex-col items-center justify-center min-h-[44px] min-w-[48px] px-2 py-1 text-[11px] font-semibold transition-colors ${
      isActive
        ? 'text-medical-600 dark:text-medical-400'
        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
    }`;

  const moreItems = [
    { label: t('staff'), path: '/staff', icon: UserCheck, show: can('MANAGE_STAFF') },
    { label: t('handover'), path: '/handover', icon: Send, show: can('SHIFT_HANDOVER') },
    { label: t('reports'), path: '/reports', icon: FileText, show: can('ER_REPORTS') },
    { label: t('alerts'), path: '/alerts', icon: BellRing, show: can('WHATSAPP_SETTINGS') },
    { label: t('auditLog'), path: '/audit', icon: FileCheck, show: can('VIEW_AUDIT_LOGS') },
    { label: t('settings'), path: '/settings', icon: Settings, show: true }
  ];

  return (
    <>
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-lg border-t border-slate-200 dark:border-slate-800 lg:hidden px-3 py-1.5 shadow-lg safe-bottom"
        aria-label="Mobile Navigation"
      >
        <div className="flex items-center justify-around max-w-md mx-auto relative">
          <NavLink to="/" end className={navItemClass}>
            <LayoutDashboard className="w-5 h-5 mb-0.5" />
            <span>{t('dashboard')}</span>
          </NavLink>

          <NavLink to="/patients" className={navItemClass}>
            <Users className="w-5 h-5 mb-0.5" />
            <span>{t('patients')}</span>
          </NavLink>

          <div className="relative -top-5 flex flex-col items-center">
            <button
              onClick={() => navigate('/add-patient')}
              className="w-14 h-14 rounded-full bg-gradient-to-tr from-medical-600 to-teal-400 text-white flex items-center justify-center shadow-lg shadow-medical-500/40 active:scale-95 transition-transform border-4 border-white dark:border-slate-900"
              aria-label="Add Patient"
            >
              <PlusCircle className="w-7 h-7" />
            </button>
            <span className="text-[10px] font-bold text-medical-700 dark:text-medical-400 mt-1">
              + {t('addPatient')}
            </span>
          </div>

          <NavLink to="/beds" className={navItemClass}>
            <Grid className="w-5 h-5 mb-0.5" />
            <span>{t('beds')}</span>
          </NavLink>

          <button
            onClick={() => setIsMoreOpen(true)}
            className="flex flex-col items-center justify-center min-h-[44px] min-w-[48px] px-2 py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <Menu className="w-5 h-5 mb-0.5" />
            <span>{t('more')}</span>
          </button>
        </div>
      </nav>

      <BottomSheet
        isOpen={isMoreOpen}
        onClose={() => setIsMoreOpen(false)}
        title={t('more')}
        subtitle={`Signed in as ${currentUser?.name} (${currentUser?.roleTitle})`}
      >
        <div className="grid grid-cols-2 gap-3">
          {moreItems
            .filter((item) => item.show)
            .map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.path}
                  onClick={() => {
                    setIsMoreOpen(false);
                    navigate(item.path);
                  }}
                  className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/60 text-slate-800 dark:text-slate-100 hover:bg-medical-50 dark:hover:bg-medical-950/40 hover:border-medical-300 dark:hover:border-medical-800 transition-all text-left min-h-[52px]"
                >
                  <div className="p-2 rounded-xl bg-white dark:bg-slate-800 text-medical-600 dark:text-medical-400 shadow-sm shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-sm font-semibold leading-snug">{item.label}</span>
                </button>
              );
            })}
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            onClick={async () => {
              setIsMoreOpen(false);
              const loginPath = await logout();
              navigate(loginPath);
            }}
            className="w-full flex items-center justify-center gap-2 p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 font-bold text-sm min-h-[48px] hover:bg-red-100 dark:hover:bg-red-900/50 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>{t('logout')}</span>
          </button>
        </div>
      </BottomSheet>
    </>
  );
};
