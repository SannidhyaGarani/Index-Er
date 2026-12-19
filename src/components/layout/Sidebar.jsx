import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../hooks/useAuth';
import { ROLE_LABELS } from '../../data/hmsCatalogue';
import {
  LayoutDashboard,
  LayoutGrid,
  Users,
  PlusCircle,
  Grid,
  BedDouble,
  Building2,
  UserCheck,
  Send,
  FileText,
  BellRing,
  FileCheck,
  Settings,
  LogOut,
  User,
  Stethoscope,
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

export const Sidebar = () => {
  const { t } = useLanguage();
  const { currentUser, can, logout, roles } = useAuth();
  const navigate = useNavigate();

  const isSuperAdmin = currentUser?.role === roles.SUPER_ADMIN;

  const linkClass = ({ isActive }) =>
    `flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold transition-all duration-150 min-h-[40px] ${
      isActive
        ? 'bg-medical-600 text-white shadow-sm shadow-medical-600/20'
        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white'
    }`;

  const sections = [
    {
      label: 'Platform',
      items: [
        { to: '/', label: isSuperAdmin ? 'Control Centre' : t('dashboard'), icon: LayoutDashboard, show: true, end: true },
        { to: '/modules', label: 'Module Launcher', icon: LayoutGrid, show: true },
        { to: '/patient-master', label: 'Patient Master (UHID)', icon: Users, show: true }
      ]
    },
    {
      label: 'Emergency (ER)',
      items: [
        { to: '/patients', label: t('patients'), icon: Stethoscope, show: true },
        { to: '/add-patient', label: t('addPatient'), icon: PlusCircle, show: true },
        { to: '/beds', label: 'ER Bed Map', icon: Grid, show: true },
        { to: '/handover', label: t('handover'), icon: Send, show: true }
      ]
    },
    {
      label: 'Clinical Modules',
      items: [
        { to: '/opd', label: 'OPD & Token Queue', icon: CalendarClock, show: true },
        { to: '/ipd', label: 'IPD Wards & MAR', icon: ClipboardList, show: true },
        { to: '/icu', label: 'Critical Care (ICU)', icon: HeartPulse, show: true },
        { to: '/ot', label: 'Operation Theatre', icon: Scissors, show: true },
        { to: '/obg', label: 'Labour Room / OBG', icon: Baby, show: true }
      ]
    },
    {
      label: 'Diagnostics & Support',
      items: [
        { to: '/lis', label: 'Laboratory (LIS)', icon: FlaskConical, show: true },
        { to: '/ris', label: 'Radiology & Cardiac', icon: ScanLine, show: true },
        { to: '/bloodbank', label: 'Blood Bank', icon: Droplets, show: true },
        { to: '/pharmacy', label: 'Pharmacy', icon: Pill, show: true },
        { to: '/support', label: 'Support Suite', icon: Wrench, show: true }
      ]
    },
    {
      label: 'Operations & ADT',
      items: [
        { to: '/census', label: '1,500-Bed Census', icon: BedDouble, show: true },
        { to: '/reports', label: t('reports'), icon: FileText, show: can('ER_REPORTS') }
      ]
    },
    {
      label: 'Administration',
      items: [
        { to: '/departments', label: 'Departments & Modules', icon: Building2, show: can('MANAGE_DEPARTMENTS') },
        { to: '/staff', label: t('staff'), icon: UserCheck, show: can('MANAGE_STAFF') },
        { to: '/alerts', label: t('alerts'), icon: BellRing, show: can('WHATSAPP_SETTINGS') },
        { to: '/audit', label: t('auditLog'), icon: FileCheck, show: can('VIEW_AUDIT_LOGS') },
        { to: '/settings', label: t('settings'), icon: Settings, show: true }
      ]
    }
  ];

  return (
    <aside className="hidden lg:flex flex-col w-64 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 h-screen sticky top-0 shrink-0 select-none">
      <div className="p-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-white p-1 border border-slate-200 dark:border-slate-700 shadow-sm flex items-center justify-center shrink-0 overflow-hidden">
            <img src="/hospital-logo.jpg" alt="Index Superspeciality Hospital Logo" className="w-full h-full object-contain" />
          </div>
          <div>
            <h1 className="font-extrabold text-base tracking-tight text-slate-900 dark:text-white leading-none">
              Index<span className="text-medical-600 dark:text-medical-400">HMS</span>
            </h1>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold mt-0.5">
              1,500-Bed Multi-Speciality
            </p>
          </div>
        </div>
      </div>

      <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-800/30 flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-full bg-medical-100 dark:bg-medical-900/50 text-medical-700 dark:text-medical-300 flex items-center justify-center shrink-0">
          <User className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{currentUser?.name}</p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
            {ROLE_LABELS[currentUser?.role] || currentUser?.role} • {currentUser?.departmentId}
          </p>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
        {sections.map((section) => {
          const visible = section.items.filter((i) => i.show);
          if (visible.length === 0) return null;
          return (
            <div key={section.label} className="space-y-1">
              <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400">{section.label}</p>
              {visible.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink key={item.to} to={item.to} end={item.end} className={linkClass}>
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={async () => {
            const target = await logout();
            navigate(target || '/login');
          }}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 min-h-[42px]"
        >
          <LogOut className="w-4 h-4" />
          <span>Log Out</span>
        </button>
      </div>
    </aside>
  );
};
