import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../hooks/useAuth';
import {
  LayoutDashboard,
  Users,
  Stethoscope,
  BedDouble,
  Menu,
  LayoutGrid,
  PlusCircle,
  Grid,
  Building2,
  FileText,
  UserCheck,
  Send,
  BellRing,
  FileCheck,
  Settings,
  LogOut,
  CalendarClock,
  ClipboardList,
  HeartPulse,
  Scissors,
  Baby,
  FlaskConical,
  ScanLine,
  Droplets,
  Pill,
  Wrench
} from 'lucide-react';
import { BottomSheet } from '../common/BottomSheet';

export const BottomNav = () => {
  const { t } = useLanguage();
  const { can, logout } = useAuth();
  const navigate = useNavigate();
  const [isMoreOpen, setIsMoreOpen] = useState(false);

  const navItemClass = ({ isActive }) =>
    `flex flex-col items-center justify-center min-h-[44px] min-w-[48px] px-2 py-1 text-[10px] font-semibold transition-colors ${
      isActive
        ? 'text-medical-600 dark:text-medical-400'
        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
    }`;

  const moreItems = [
    { label: 'Module Launcher', path: '/modules', icon: LayoutGrid, show: true },
    { label: 'OPD & Queue', path: '/opd', icon: CalendarClock, show: true },
    { label: 'IPD & MAR', path: '/ipd', icon: ClipboardList, show: true },
    { label: 'Critical Care', path: '/icu', icon: HeartPulse, show: true },
    { label: 'Operation Theatre', path: '/ot', icon: Scissors, show: true },
    { label: 'Labour / OBG', path: '/obg', icon: Baby, show: true },
    { label: 'Lab (LIS)', path: '/lis', icon: FlaskConical, show: true },
    { label: 'Radiology & Echo', path: '/ris', icon: ScanLine, show: true },
    { label: 'Blood Bank', path: '/bloodbank', icon: Droplets, show: true },
    { label: 'Pharmacy', path: '/pharmacy', icon: Pill, show: true },
    { label: 'Support Suite', path: '/support', icon: Wrench, show: true },
    { label: 'Register ER Patient', path: '/add-patient', icon: PlusCircle, show: true },
    { label: 'ER Bed Map', path: '/beds', icon: Grid, show: true },
    { label: t('handover'), path: '/handover', icon: Send, show: true },
    { label: 'Departments', path: '/departments', icon: Building2, show: can('MANAGE_DEPARTMENTS') },
    { label: t('staff'), path: '/staff', icon: UserCheck, show: can('MANAGE_STAFF') },
    { label: t('reports'), path: '/reports', icon: FileText, show: can('ER_REPORTS') },
    { label: t('alerts'), path: '/alerts', icon: BellRing, show: can('WHATSAPP_SETTINGS') },
    { label: t('auditLog'), path: '/audit', icon: FileCheck, show: can('VIEW_AUDIT_LOGS') },
    { label: t('settings'), path: '/settings', icon: Settings, show: true }
  ].filter((i) => i.show);

  return (
    <>
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 px-1 py-1">
        <div className="grid grid-cols-5 items-center max-w-md mx-auto">
          <NavLink to="/" end className={navItemClass}>
            <LayoutDashboard className="w-5 h-5 mb-0.5" />
            <span>Home</span>
          </NavLink>
          <NavLink to="/patient-master" className={navItemClass}>
            <Users className="w-5 h-5 mb-0.5" />
            <span>UHID</span>
          </NavLink>
          <NavLink to="/patients" className={navItemClass}>
            <Stethoscope className="w-5 h-5 mb-0.5" />
            <span>ER</span>
          </NavLink>
          <NavLink to="/census" className={navItemClass}>
            <BedDouble className="w-5 h-5 mb-0.5" />
            <span>Census</span>
          </NavLink>
          <button
            type="button"
            onClick={() => setIsMoreOpen(true)}
            className="flex flex-col items-center justify-center min-h-[44px] min-w-[48px] px-2 py-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400"
          >
            <Menu className="w-5 h-5 mb-0.5" />
            <span>More</span>
          </button>
        </div>
      </nav>

      <BottomSheet isOpen={isMoreOpen} onClose={() => setIsMoreOpen(false)} title="IndexHMS Modules">
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          {moreItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => {
                  setIsMoreOpen(false);
                  navigate(item.path);
                }}
                className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center gap-2.5 text-left font-bold min-h-[48px]"
              >
                <Icon className="w-4 h-4 text-medical-600 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={async () => {
              setIsMoreOpen(false);
              const target = await logout();
              navigate(target || '/login');
            }}
            className="p-3 rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 flex items-center gap-2.5 font-bold min-h-[48px] col-span-2 justify-center"
          >
            <LogOut className="w-4 h-4" />
            <span>Log Out</span>
          </button>
        </div>
      </BottomSheet>
    </>
  );
};
