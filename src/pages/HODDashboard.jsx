import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../context/LanguageContext';
import { useActivePatients } from '../hooks/usePatients';
import { useDashboardStats } from '../hooks/useDashboardStats';
import { useActivityFeed } from '../hooks/useActivityFeed';
import { useBeds } from '../hooks/useBeds';
import { StatCard } from '../components/common/StatCard';
import { CriticalPatientsStrip } from '../components/patient/CriticalPatientsStrip';
import { SuperAdminDashboard } from './SuperAdminDashboard';
import {
  Users,
  AlertTriangle,
  UserPlus,
  HeartPulse,
  UserCheck,
  Clock,
  ShieldAlert,
  Radio,
  Pill,
  BarChart3,
  PieChart as PieIcon,
  ChevronRight,
  Send,
  BedDouble,
  Microscope
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip
} from 'recharts';

export const HODDashboard = () => {
  const { currentUser, roles } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  const [mobileChartTab, setMobileChartTab] = useState('triage');

  const isSuperAdmin = currentUser?.role === roles.SUPER_ADMIN;
  const deptId = currentUser?.departmentId;

  const { patients: currentInER, loading: patientsLoading, error: patientsError } = useActivePatients(
    isSuperAdmin ? null : deptId
  );
  const stats = useDashboardStats(isSuperAdmin ? null : deptId, currentInER);
  const { activityFeed, loading: activityLoading } = useActivityFeed(isSuperAdmin ? null : deptId, 15);
  const { beds } = useBeds(isSuperAdmin ? null : deptId);

  if (isSuperAdmin) {
    return <SuperAdminDashboard />;
  }

  const criticalCount = stats.criticalRed;
  const orangeCount = stats.orangeCount;
  const yellowCount = stats.yellowCount;
  const greenCount = stats.greenCount;
  const mlcCount = stats.mlcCount;

  const totalBeds = beds.length || 28;
  const occupancyPercentage = Math.min(100, Math.round((currentInER.length / totalBeds) * 100));

  const triageData = [
    {
      name: 'Red (Critical)',
      value: criticalCount,
      color: '#dc2626',
      percent: Math.round((criticalCount / (currentInER.length || 1)) * 100)
    },
    {
      name: 'Orange (Very Urgent)',
      value: orangeCount,
      color: '#ea580c',
      percent: Math.round((orangeCount / (currentInER.length || 1)) * 100)
    },
    {
      name: 'Yellow (Urgent)',
      value: yellowCount,
      color: '#ca8a04',
      percent: Math.round((yellowCount / (currentInER.length || 1)) * 100)
    },
    {
      name: 'Green (Non-Urgent)',
      value: greenCount,
      color: '#16a34a',
      percent: Math.round((greenCount / (currentInER.length || 1)) * 100)
    }
  ];

  const peakSlot = stats.hourlyArrivals.reduce(
    (best, cur) => (cur.count > best.count ? cur : best),
    { time: '00:00', count: 0 }
  );

  if (patientsLoading && stats.loading) {
    return (
      <div className="space-y-3 animate-pulse">
        <div className="h-24 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-20 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
        <div className="h-52 rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  return (
    <div className="space-y-3 sm:space-y-5">
      {patientsError && (
        <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 font-semibold">
          Unable to sync active ER census: {patientsError}
        </div>
      )}

      {/* 1. Quick Emergency Filter Pills (Mobile Optimized Jump Bar) */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 -mx-1 px-1 sm:hidden">
        <button
          onClick={() => navigate('/patients?filter=Red')}
          className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-red-500/10 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-500/30 text-[11px] font-bold min-h-[36px]"
        >
          <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
          <span>{criticalCount} Critical P1</span>
        </button>

        <button
          onClick={() => navigate('/patients?filter=MLC')}
          className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[11px] font-bold min-h-[36px]"
        >
          <ShieldAlert className="w-3.5 h-3.5 text-red-500" />
          <span>{mlcCount} MLC Cases</span>
        </button>

        <button
          onClick={() => navigate('/beds')}
          className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-medical-50 dark:bg-medical-950/60 text-medical-700 dark:text-medical-300 border border-medical-200 dark:border-medical-800 text-[11px] font-bold min-h-[36px]"
        >
          <BedDouble className="w-3.5 h-3.5 text-medical-600" />
          <span>
            {currentInER.length}/{totalBeds} Beds
          </span>
        </button>

        <button
          onClick={() => navigate('/handover')}
          className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[11px] font-bold min-h-[36px]"
        >
          <Send className="w-3 h-3 text-slate-500" />
          <span>Handover</span>
        </button>
      </div>

      {/* 2. Critical Patients Horizontal Snap Strip */}
      <CriticalPatientsStrip patients={currentInER} />

      {/* 3. Live ER Capacity & Triage Meter */}
      <div className="p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800/90 shadow-xs">
        <div className="flex items-center justify-between text-xs mb-2">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-slate-900 dark:text-white text-xs sm:text-sm">
              Live ER Occupancy:{' '}
              <span className="text-medical-600 dark:text-medical-400">{currentInER.length}</span> / {totalBeds}{' '}
              Beds
            </span>
            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              {occupancyPercentage}%
            </span>
          </div>

          <button
            onClick={() => navigate('/beds')}
            className="text-[11px] font-bold text-medical-600 dark:text-medical-400 hover:underline flex items-center"
          >
            <span>Bed Map</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="w-full h-2 sm:h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden flex">
          <div
            style={{ width: `${(criticalCount / (currentInER.length || 1)) * 100}%` }}
            className="bg-red-600 transition-all duration-300"
            title="Red P1"
          />
          <div
            style={{ width: `${(orangeCount / (currentInER.length || 1)) * 100}%` }}
            className="bg-orange-500 transition-all duration-300"
            title="Orange P2"
          />
          <div
            style={{ width: `${(yellowCount / (currentInER.length || 1)) * 100}%` }}
            className="bg-amber-500 transition-all duration-300"
            title="Yellow P3"
          />
          <div
            style={{ width: `${(greenCount / (currentInER.length || 1)) * 100}%` }}
            className="bg-emerald-600 transition-all duration-300"
            title="Green P4"
          />
        </div>

        <div className="flex items-center justify-between text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-2 flex-wrap gap-1">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-red-600" />
            <strong className="text-red-700 dark:text-red-400">{criticalCount}</strong> Red (P1)
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-orange-500" />
            <strong className="text-orange-700 dark:text-orange-400">{orangeCount}</strong> Orange (P2)
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-amber-500" />
            <strong className="text-amber-700 dark:text-amber-400">{yellowCount}</strong> Yellow (P3)
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-600" />
            <strong className="text-emerald-700 dark:text-emerald-400">{greenCount}</strong> Green (P4)
          </span>
        </div>
      </div>

      {/* 4. Compact Metrics Grid (Live Firestore Data + DailyStats) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3">
        <StatCard
          title={t('erNow')}
          value={stats.patientsInERNow}
          subtext={`Capacity: ${totalBeds} beds`}
          icon={Users}
          variant="teal"
          onClick={() => navigate('/patients')}
        />
        <StatCard
          title={t('criticalPatients')}
          value={criticalCount}
          subtext="Requires 1:1 Resus"
          icon={AlertTriangle}
          variant="critical"
          highlight={criticalCount > 0}
          onClick={() => navigate('/patients?filter=Red')}
        />
        <StatCard
          title={t('arrivalsToday')}
          value={stats.arrivalsToday}
          subtext="IST Midnight Reset"
          icon={UserPlus}
          variant="blue"
        />
        <StatCard
          title={t('avgStayTime')}
          value={stats.avgStayTime}
          subtext="Target: < 4h"
          icon={Clock}
          variant="default"
        />
        <StatCard
          title={t('dischargedToday')}
          value={stats.dischargedToday}
          subtext="Stable outcomes"
          icon={UserCheck}
          variant="green"
        />
        <StatCard
          title={t('admittedToday')}
          value={stats.admittedToday}
          subtext="ICU & Inpatient"
          icon={HeartPulse}
          variant="teal"
        />
        <StatCard
          title={t('deathsToday')}
          value={stats.deathsToday}
          subtext="DOA / Resus arrests"
          icon={ShieldAlert}
          variant="default"
        />
        <StatCard
          title="Active MLC Cases"
          value={mlcCount}
          subtext="Police Intimations"
          icon={Radio}
          variant="critical"
          onClick={() => navigate('/patients?filter=MLC')}
        />
      </div>

      {/* 5. Visual Charts */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800/90 p-3 sm:p-4 shadow-xs">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="hidden sm:flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-medical-600" />
            <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
              Emergency Analytics &amp; Hourly Inflow
            </h3>
          </div>

          <div className="flex sm:hidden w-full bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl text-xs font-bold">
            <button
              onClick={() => setMobileChartTab('triage')}
              className={`flex-1 py-1.5 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                mobileChartTab === 'triage'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <PieIcon className="w-3.5 h-3.5" />
              <span>Triage Breakdown</span>
            </button>
            <button
              onClick={() => setMobileChartTab('arrivals')}
              className={`flex-1 py-1.5 rounded-lg flex items-center justify-center gap-1.5 transition-all ${
                mobileChartTab === 'arrivals'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>24h Inflow</span>
            </button>
          </div>

          <span className="hidden sm:inline text-[11px] font-semibold text-slate-400">
            Peak: {peakSlot.time} ({peakSlot.count} arrivals)
          </span>
        </div>

        <div className="mt-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className={`${mobileChartTab === 'triage' ? 'block' : 'hidden sm:block'}`}>
              <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-400 mb-2">
                <span>Triage Distribution</span>
                <span className="text-[10px] text-slate-400 font-mono">Live Census</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="h-32 w-32 sm:h-36 sm:w-36 shrink-0 mx-auto sm:mx-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={triageData}
                        cx="50%"
                        cy="50%"
                        innerRadius={36}
                        outerRadius={56}
                        paddingAngle={3}
                        dataKey="value"
                      >
                        {triageData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderColor: '#334155',
                          borderRadius: '8px',
                          color: '#fff',
                          fontSize: '11px',
                          padding: '4px 8px'
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="flex-1 space-y-1.5 text-xs">
                  {triageData.map((item) => (
                    <div key={item.name} className="flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                        <span className="text-slate-700 dark:text-slate-300 font-medium truncate">
                          {item.name.split(' ')[0]}
                        </span>
                      </div>
                      <span className="font-bold text-slate-900 dark:text-white font-mono">
                        {item.value} <span className="text-slate-400 font-normal">({item.percent}%)</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className={`${mobileChartTab === 'arrivals' ? 'block' : 'hidden sm:block'}`}>
              <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-400 mb-2">
                <span>Arrivals by Hour (IST)</span>
                <span className="text-[10px] text-medical-600 dark:text-medical-400 font-bold">Today</span>
              </div>
              <div className="h-32 sm:h-36 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.hourlyArrivals} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
                    <XAxis dataKey="time" stroke="#64748b" fontSize={9} tickLine={false} />
                    <YAxis stroke="#64748b" fontSize={9} tickLine={false} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        borderRadius: '8px',
                        color: '#fff',
                        fontSize: '11px',
                        padding: '4px 8px'
                      }}
                    />
                    <Bar dataKey="count" fill="#1b8ea8" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 6. Live Activity Feed & PG Patient Load */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-4">
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 p-3 sm:p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800/90 shadow-xs">
          <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-1.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                {t('liveActivity')}
              </h3>
            </div>
            <span className="text-[10px] font-semibold text-slate-400">Live updates</span>
          </div>

          {activityLoading ? (
            <div className="space-y-2 animate-pulse">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-12 rounded-xl bg-slate-100 dark:bg-slate-800" />
              ))}
            </div>
          ) : activityFeed.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No recent clinical activity recorded.</p>
          ) : (
            <div className="space-y-2 max-h-64 sm:max-h-80 overflow-y-auto pr-1">
              {activityFeed.slice(0, 8).map((act) => (
                <div
                  key={act.id}
                  onClick={() => {
                    if (act.patientId) navigate(`/patients/${act.patientId}`);
                  }}
                  className="p-2 sm:p-2.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/60 dark:border-slate-700/60 flex items-start justify-between gap-2 text-xs hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900 dark:text-white text-[11px] sm:text-xs leading-snug">
                      <span className="text-medical-600 dark:text-medical-400 font-bold">{act.author}:</span>{' '}
                      {act.action}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 text-[10px] mt-0.5 truncate">
                      Patient: <strong className="text-slate-700 dark:text-slate-200">{act.patientName}</strong> (
                      {act.patientER})
                    </p>
                  </div>
                  <span className="text-[9px] sm:text-[10px] font-mono text-slate-400 shrink-0 whitespace-nowrap pt-0.5">
                    {act.timestamp}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3">
          {/* PG Load */}
          <div className="bg-white dark:bg-slate-900 p-3 sm:p-4 rounded-2xl border border-slate-200/90 dark:border-slate-800/90 shadow-xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 mb-2.5">
              {t('pgPatientLoad')}
            </h3>
            {stats.pgLoad.length === 0 ? (
              <p className="text-[11px] text-slate-400">No active ER patients assigned yet.</p>
            ) : (
              <div className="space-y-2">
                {stats.pgLoad.slice(0, 5).map((pg) => (
                  <div key={pg.uid} className="text-xs">
                    <div className="flex items-center justify-between font-semibold mb-1 text-[11px]">
                      <span className="text-slate-900 dark:text-white truncate">{pg.name}</span>
                      <span className="text-medical-600 dark:text-medical-400 font-bold font-mono">
                        {pg.count} pts
                      </span>
                    </div>
                    <div className="w-full h-1 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-medical-500 rounded-full"
                        style={{ width: `${Math.min((pg.count / 8) * 100, 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pending Medication & Investigations Alerts */}
          <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/60 p-3 rounded-2xl space-y-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
              <Pill className="w-3.5 h-3.5 text-amber-600" />
              Medications Due ({stats.pendingAlerts.dueMeds.length})
            </h4>
            {stats.pendingAlerts.dueMeds.length === 0 ? (
              <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
                No overdue medications across active ER bays.
              </p>
            ) : (
              stats.pendingAlerts.dueMeds.slice(0, 3).map((m, idx) => (
                <button
                  key={idx}
                  onClick={() => navigate(`/patients/${m.patientId}`)}
                  className="block w-full text-left text-[11px] text-amber-900 dark:text-amber-200 font-medium hover:underline"
                >
                  • {m.drug} — <strong>{m.patientName}</strong> ({m.bed || 'ER'})
                </button>
              ))
            )}

            <div className="pt-2 border-t border-amber-200/60 dark:border-amber-800/50">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-amber-900 dark:text-amber-200 flex items-center gap-1.5 mb-1">
                <Microscope className="w-3.5 h-3.5 text-amber-600" />
                Pending Investigations ({stats.pendingAlerts.pendingOrders.length})
              </h4>
              {stats.pendingAlerts.pendingOrders.length === 0 ? (
                <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">All active orders reported.</p>
              ) : (
                stats.pendingAlerts.pendingOrders.slice(0, 3).map((o, idx) => (
                  <button
                    key={idx}
                    onClick={() => navigate(`/patients/${o.patientId}`)}
                    className="block w-full text-left text-[11px] text-amber-900 dark:text-amber-200 font-medium hover:underline"
                  >
                    • {o.orderName} ({o.status}) — <strong>{o.patientName}</strong>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
