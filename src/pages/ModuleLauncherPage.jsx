import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { getVisibleModulesForUser } from '../data/moduleRegistry';
import {
  LayoutDashboard, Users, Stethoscope, BedDouble, Building2, UserCheck, FileText, FileCheck,
  BellRing, Settings, ArrowRight, CalendarClock, ClipboardList, HeartPulse, Scissors, Baby,
  FlaskConical, ScanLine, Droplets, Pill, Wrench, UserPlus, Receipt, ShieldCheck, Landmark,
  HeartHandshake, Megaphone, Package, Activity, Award, BarChart3, LayoutGrid
} from 'lucide-react';

const ICON_MAP = {
  Stethoscope, CalendarClock, ClipboardList, HeartPulse, Scissors, Baby, FlaskConical, ScanLine,
  Droplets, Pill, Wrench, UserPlus, Receipt, ShieldCheck, Landmark, HeartHandshake, Megaphone,
  Users, Package, Activity, Award, BarChart3
};

export const ModuleLauncherPage = () => {
  const navigate = useNavigate();
  const { currentUser, can } = useAuth();

  const roleModules = getVisibleModulesForUser(currentUser).map((m) => ({
    area: m.area,
    label: m.label,
    desc: m.desc,
    path: m.to,
    icon: ICON_MAP[m.iconKey] || LayoutGrid,
    color: 'text-medical-600 bg-medical-50 dark:bg-medical-950/40'
  }));

  const adminExtras = [
    { area: 'System', label: 'Dashboard / Home', desc: 'Role control centre & live KPIs', path: '/', icon: LayoutDashboard, show: true, color: 'text-sky-600 bg-sky-50 dark:bg-sky-950/40' },
    { area: 'System', label: '1,500-Bed Census', desc: 'Aggregate ward occupancy board', path: '/census', icon: BedDouble, show: currentUser?.role === 'superAdmin' || currentUser?.permissions?.includes('beds.view'), color: 'text-blue-600 bg-blue-50 dark:bg-blue-950/40' },
    { area: 'System', label: 'Departments', desc: 'Create/disable depts & toggle modules', path: '/departments', icon: Building2, show: can('MANAGE_DEPARTMENTS'), color: 'text-purple-600 bg-purple-50 dark:bg-purple-950/40' },
    { area: 'System', label: 'Staff Directory', desc: '5-role chain, CSV import & sessions', path: '/staff', icon: UserCheck, show: can('MANAGE_STAFF'), color: 'text-violet-600 bg-violet-50 dark:bg-violet-950/40' },
    { area: 'System', label: 'Reports & Census', desc: 'Operational analytics & exports', path: '/reports', icon: FileText, show: can('ER_REPORTS'), color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/40' },
    { area: 'System', label: 'Audit Explorer', desc: 'Immutable logs with CSV export', path: '/audit', icon: FileCheck, show: can('VIEW_AUDIT_LOGS'), color: 'text-slate-700 bg-slate-100 dark:bg-slate-800' },
    { area: 'System', label: 'WhatsApp Alerts', desc: 'Event triggers & quiet hours', path: '/alerts', icon: BellRing, show: can('WHATSAPP_SETTINGS'), color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40' },
    { area: 'System', label: 'Profile & Settings', desc: 'Password, language & dark theme', path: '/settings', icon: Settings, show: true, color: 'text-slate-600 bg-slate-100 dark:bg-slate-800' }
  ].filter((m) => m.show);

  const modules = [...roleModules, ...adminExtras];
  const areas = Array.from(new Set(modules.map((m) => m.area)));

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-14">
      <div>
        <h1 className="text-xl font-black text-slate-900 dark:text-white">IndexHMS Module Launcher</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Authorized dashboard tiles for <strong>{currentUser?.name}</strong> ({currentUser?.role} • {currentUser?.departmentId})
        </p>
      </div>

      {areas.map((area) => (
        <div key={area} className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{area}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {modules
              .filter((m) => m.area === area)
              .map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.path}
                    onClick={() => navigate(m.path)}
                    className="p-4 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-medical-400 shadow-xs text-left flex items-center justify-between gap-3 transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`p-3 rounded-2xl shrink-0 ${m.color}`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-slate-900 dark:text-white truncate">{m.label}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{m.desc}</p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                );
              })}
          </div>
        </div>
      ))}
    </div>
  );
};
