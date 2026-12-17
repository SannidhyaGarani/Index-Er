import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useHospital } from '../context/HospitalContext';
import { useLanguage } from '../context/LanguageContext';
import { getReportCallable } from '../services/reportService';
import { getIstDateKey } from '../hooks/useDashboardStats';
import { FileText, FileDown, Calendar, ShieldAlert, Clock, BarChart3 } from 'lucide-react';

function istDateIso(daysAgo = 0) {
  const key = getIstDateKey(new Date(Date.now() - daysAgo * 86400 * 1000));
  return `${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6, 8)}`;
}

export const ReportsPage = () => {
  const { currentUser } = useAuth();
  const { showToast } = useHospital();
  const { t } = useLanguage();

  const [dateRange, setDateRange] = useState('today');
  const [loading, setLoading] = useState(true);
  const [census, setCensus] = useState(null);
  const [mlcRows, setMlcRows] = useState([]);
  const [mortalityRows, setMortalityRows] = useState([]);
  const [hourlyRows, setHourlyRows] = useState([]);

  const departmentId = currentUser?.departmentId === 'ALL' ? 'dept-er' : currentUser?.departmentId;

  const getFromTo = useCallback(() => {
    const to = istDateIso(0);
    if (dateRange === 'yesterday') {
      const y = istDateIso(1);
      return { from: y, to: y };
    }
    if (dateRange === '7days') {
      return { from: istDateIso(6), to };
    }
    if (dateRange === 'month') {
      return { from: istDateIso(29), to };
    }
    return { from: to, to };
  }, [dateRange]);

  const loadReports = useCallback(async () => {
    const { from, to } = getFromTo();
    try {
      setLoading(true);
      const [cRes, mlcRes, mortRes, hrRes] = await Promise.all([
        getReportCallable({ type: 'census', from, to, departmentId }),
        getReportCallable({ type: 'mlc', from, to, departmentId }),
        getReportCallable({ type: 'mortality', from, to, departmentId }),
        getReportCallable({ type: 'hourly', from, to, departmentId })
      ]);
      setCensus(cRes.summary || null);
      setMlcRows(mlcRes.rows || []);
      setMortalityRows(mortRes.rows || []);
      setHourlyRows(hrRes.rows || []);
    } catch (err) {
      showToast(err?.message || 'Unable to fetch backend reports', 'error');
    } finally {
      setLoading(false);
    }
  }, [getFromTo, departmentId, showToast]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleExportPDF = () => {
    window.print();
    showToast('Print / Save PDF dialog opened', 'success');
  };

  const handleExportCSV = () => {
    const headers = ['Section', 'ER Number', 'Name', 'Age/Sex', 'Details', 'Extra'];
    const lines = [
      headers.join(','),
      ...mlcRows.map((r) =>
        ['MLC', r.erNumber, `"${r.name}"`, `${r.age}/${r.gender}`, `"${r.chiefComplaint || ''}"`, `"${r.policeStation}"`].join(',')
      ),
      ...mortalityRows.map((r) =>
        ['Mortality', r.erNumber, `"${r.name}"`, `${r.age}/${r.gender}`, `"${r.cause || ''}"`, `"${r.declaredBy}"`].join(',')
      )
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Index_ER_Report_${dateRange}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('Report exported as CSV/Excel file', 'success');
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto pb-14">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <FileText className="w-6 h-6 text-medical-600 dark:text-medical-400" />
            {t('reports')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Live Firestore aggregation census, statutory MLC register, mortality audit &amp; hourly inflows
          </p>
        </div>

        <div className="flex items-center gap-2 print:hidden">
          <button
            onClick={handleExportPDF}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 font-bold text-xs shadow-sm hover:bg-slate-50 min-h-[44px]"
          >
            <FileDown className="w-4 h-4 text-red-500" />
            <span>{t('exportPDF')}</span>
          </button>
          <button
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-medical-600 hover:bg-medical-700 text-white font-bold text-xs shadow-sm min-h-[44px]"
          >
            <FileDown className="w-4 h-4" />
            <span>{t('exportExcel')}</span>
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap print:hidden">
        <Calendar className="w-4 h-4 text-slate-400" />
        <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Period (IST):</span>
        <div className="flex gap-1.5">
          {['today', 'yesterday', '7days', 'month'].map((range) => (
            <button
              key={range}
              onClick={() => setDateRange(range)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize min-h-[36px] ${
                dateRange === range
                  ? 'bg-medical-50 dark:bg-medical-950/60 text-medical-700 dark:text-medical-300 border border-medical-200 dark:border-medical-800 font-bold'
                  : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {range === '7days' ? 'Last 7 Days' : range === 'month' ? 'Last 30 Days' : range}
            </button>
          ))}
        </div>
      </div>

      {/* Census Aggregation Summary */}
      {census && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <span className="text-[11px] text-slate-400 font-bold block">Total Arrivals</span>
            <span className="text-xl font-black text-slate-900 dark:text-white">{census.totalArrivals}</span>
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <span className="text-[11px] text-slate-400 font-bold block">Discharged</span>
            <span className="text-xl font-black text-emerald-600">{census.discharged}</span>
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <span className="text-[11px] text-slate-400 font-bold block">Admitted</span>
            <span className="text-xl font-black text-medical-600">{census.admitted}</span>
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <span className="text-[11px] text-slate-400 font-bold block">Deaths</span>
            <span className="text-xl font-black text-red-600">{census.deaths}</span>
          </div>
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 col-span-2 sm:col-span-1">
            <span className="text-[11px] text-slate-400 font-bold block">Avg Stay</span>
            <span className="text-xl font-black text-slate-900 dark:text-white">{census.avgStayMinutes}m</span>
          </div>
        </div>
      )}

      {/* Statutory MLC Register */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-600" />
            Statutory Medico-Legal Case (MLC) Register ({mlcRows.length} cases)
          </h2>
          <span className="text-[11px] text-slate-400 font-semibold">Mandatory Police Intimation</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 font-bold uppercase border-y border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-3">MLC No &amp; Date</th>
                <th className="p-3">Patient Details</th>
                <th className="p-3">Chief Complaint</th>
                <th className="p-3">Police Station</th>
                <th className="p-3">Attending Doctor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-400">Loading MLC register...</td>
                </tr>
              ) : mlcRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-400">No MLC cases in selected range.</td>
                </tr>
              ) : (
                mlcRows.map((r) => (
                  <tr key={r.id}>
                    <td className="p-3 font-mono font-bold text-red-600 dark:text-red-400">
                      {r.mlcNumber}
                      <span className="block text-[10px] text-slate-400 font-normal">
                        {String(r.arrivalDate || '').substring(0, 10)}
                      </span>
                    </td>
                    <td className="p-3">
                      <span className="font-bold text-slate-900 dark:text-white block">{r.name}</span>
                      <span className="text-slate-400">
                        {r.age}y / {r.gender} • {r.erNumber}
                      </span>
                    </td>
                    <td className="p-3 font-medium text-slate-700 dark:text-slate-300 max-w-xs truncate">
                      {r.chiefComplaint}
                    </td>
                    <td className="p-3">
                      <span className="font-semibold">{r.policeStation}</span>
                      <span className="block text-[10px] text-slate-400">{r.firNo}</span>
                    </td>
                    <td className="p-3 font-medium text-slate-600 dark:text-slate-300">{r.attendingDoctor}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Mortality Audit Register */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
          <Clock className="w-4 h-4 text-slate-600" />
          Emergency Mortality Register &amp; Cause of Death ({mortalityRows.length})
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 font-bold uppercase border-y border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-3">Patient &amp; ER No</th>
                <th className="p-3">Time of Death</th>
                <th className="p-3">Cause of Death</th>
                <th className="p-3">Declared By</th>
                <th className="p-3">Inquest / Autopsy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-400">Loading mortality register...</td>
                </tr>
              ) : mortalityRows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-400">No mortalities in selected period.</td>
                </tr>
              ) : (
                mortalityRows.map((r) => (
                  <tr key={r.id}>
                    <td className="p-3">
                      <span className="font-bold text-slate-900 dark:text-white block">{r.name}</span>
                      <span className="text-slate-400 font-mono">
                        {r.erNumber} ({r.age}y / {r.gender})
                      </span>
                    </td>
                    <td className="p-3 font-mono font-bold">{String(r.deathTime || '').substring(0, 16)}</td>
                    <td className="p-3 font-medium text-slate-800 dark:text-slate-200">{r.cause}</td>
                    <td className="p-3 text-slate-600 dark:text-slate-300">{r.declaredBy}</td>
                    <td className="p-3 text-red-600 dark:text-red-400 font-semibold">
                      {r.postmortem ? 'Police Post-mortem Required' : 'Natural / Certified'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Hourly Arrivals Summary */}
      {hourlyRows.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-medical-600" />
            Arrivals by Hour (IST)
          </h2>
          <div className="grid grid-cols-6 sm:grid-cols-12 gap-2 text-center text-[11px]">
            {hourlyRows.map((h) => (
              <div key={h.hour} className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <span className="text-slate-400 block font-mono">{h.hour.slice(0, 2)}h</span>
                <span className="font-black text-slate-900 dark:text-white">{h.count}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
