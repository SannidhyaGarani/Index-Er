import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import {
  LayoutDashboard,
  Users,
  Stethoscope,
  BedDouble,
  Grid,
  PlusCircle,
  Send,
  FileText,
  Building2,
  UserCheck,
  FileCheck,
  BellRing,
  Settings,
  ArrowRight,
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

export const ModuleLauncherPage = () => {
  const navigate = useNavigate();
  const { currentUser, can, hasPermission } = useAuth();

  const modules = [
    { area: 'Clinical Care', label: 'ER Dashboard', desc: 'Live emergency census, triage & alerts', path: '/', icon: LayoutDashboard, show: true, color: 'text-red-600 bg-red-50 dark:bg-red-950/40' },
    { area: 'Clinical Care', label: 'ER Patients', desc: 'Active trauma & triage queue', path: '/patients', icon: Stethoscope, show: true, color: 'text-medical-600 bg-medical-50 dark:bg-medical-950/40' },
    { area: 'Clinical Care', label: 'Register ER Patient', desc: '4-step emergency intake & MLC', path: '/add-patient', icon: PlusCircle, show: true, color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40' },
    { area: 'Clinical Care', label: 'Shift Handover', desc: 'ER shift summary & WhatsApp roster', path: '/handover', icon: Send, show: true, color: 'text-teal-600 bg-teal-50 dark:bg-teal-950/40' },
    { area: 'Clinical Care', label: 'OPD & Token Queue', desc: 'Doctor schedules, TV board, e-Rx & CDS', path: '/opd', icon: CalendarClock, show: true, color: 'text-sky-600 bg-sky-50 dark:bg-sky-950/40' },
    { area: 'Clinical Care', label: 'IPD Wards & MAR', desc: 'Admissions, SOAP, MAR, I&O, SBAR & discharge', path: '/ipd', icon: ClipboardList, show: true, color: 'text-blue-600 bg-blue-50 dark:bg-blue-950/40' },
    { area: 'Clinical Care', label: 'Critical Care (ICU)', desc: 'Ventilator, pumps, SOFA/APACHE/GCS & bundles', path: '/icu', icon: HeartPulse, show: true, color: 'text-rose-600 bg-rose-50 dark:bg-rose-950/40' },
    { area: 'Clinical Care', label: 'Operation Theatre', desc: 'Booking conflicts, WHO checklist & implants', path: '/ot', icon: Scissors, show: true, color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40' },
    { area: 'Clinical Care', label: 'Labour Room / OBG', desc: 'ANC, WHO partograph, delivery & birth data', path: '/obg', icon: Baby, show: true, color: 'text-pink-600 bg-pink-50 dark:bg-pink-950/40' },
    { area: 'Diagnostics & Support', label: 'Laboratory (LIS)', desc: 'Barcodes, LOINC, pathologist verify & micro', path: '/lis', icon: FlaskConical, show: true, color: 'text-teal-600 bg-teal-50 dark:bg-teal-950/40' },
    { area: 'Diagnostics & Support', label: 'Radiology & Cardiac', desc: 'CT/MRI/USG/X-Ray/Echo/TMT, PACS & reports', path: '/ris', icon: ScanLine, show: true, color: 'text-cyan-600 bg-cyan-50 dark:bg-cyan-950/40' },
    { area: 'Diagnostics & Support', label: 'Blood Bank', desc: 'Donors, TTI screen, cross-match & reactions', path: '/bloodbank', icon: Droplets, show: true, color: 'text-red-600 bg-red-50 dark:bg-red-950/40' },
    { area: 'Diagnostics & Support', label: 'Hospital Pharmacy', desc: 'GRN, FEFO batches, Sch H1/narcotic & GST PDF', path: '/pharmacy', icon: Pill, show: true, color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40' },
    { area: 'Diagnostics & Support', label: 'Clinical Support Suite', desc: 'Dietary, CSSD, mortuary, fleet, dialysis & HAI', path: '/support', icon: Wrench, show: true, color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/40' },
    { area: 'Hospital Core', label: 'Patient Master (UHID)', desc: 'Single IDX-YYMM-NNNNNN ID & merge tool', path: '/patient-master', icon: Users, show: hasPermission('patient.chart.view') || true, color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40' },
    { area: 'Hospital Core', label: '1,500-Bed Census & ADT', desc: 'Ward occupancy, transfers & history', path: '/census', icon: BedDouble, show: true, color: 'text-blue-600 bg-blue-50 dark:bg-blue-950/40' },
    { area: 'Hospital Core', label: 'ER Bed Map', desc: 'Resus, Red, Yellow & Observation grid', path: '/beds', icon: Grid, show: true, color: 'text-cyan-600 bg-cyan-50 dark:bg-cyan-950/40' },
    { area: 'Admin & Governance', label: 'Department Master', desc: 'Create/disable depts & toggle modules', path: '/departments', icon: Building2, show: can('MANAGE_DEPARTMENTS'), color: 'text-purple-600 bg-purple-50 dark:bg-purple-950/40' },
    { area: 'Admin & Governance', label: 'Staff Directory & Roles', desc: '5-role chain, CSV import & sessions', path: '/staff', icon: UserCheck, show: can('MANAGE_STAFF'), color: 'text-violet-600 bg-violet-50 dark:bg-violet-950/40' },
    { area: 'Admin & Governance', label: 'Reports & Census', desc: 'Census, MLC, mortality & hourly charts', path: '/reports', icon: FileText, show: can('ER_REPORTS'), color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/40' },
    { area: 'Admin & Governance', label: 'Audit Explorer', desc: 'Immutable logs with filters & CSV export', path: '/audit', icon: FileCheck, show: can('VIEW_AUDIT_LOGS'), color: 'text-slate-700 bg-slate-100 dark:bg-slate-800' },
    { area: 'Admin & Governance', label: 'WhatsApp Alerts', desc: 'Event triggers & quiet hours', path: '/alerts', icon: BellRing, show: can('WHATSAPP_SETTINGS'), color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40' },
    { area: 'Admin & Governance', label: 'Profile & Settings', desc: 'Password, language, dark shift theme', path: '/settings', icon: Settings, show: true, color: 'text-slate-600 bg-slate-100 dark:bg-slate-800' }
  ].filter((m) => m.show);

  const areas = Array.from(new Set(modules.map((m) => m.area)));

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-14">
      <div>
        <h1 className="text-xl font-black text-slate-900 dark:text-white">IndexHMS Module Launcher</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Showing modules enabled for <strong>{currentUser?.name}</strong> ({currentUser?.role} • {currentUser?.departmentId})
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
