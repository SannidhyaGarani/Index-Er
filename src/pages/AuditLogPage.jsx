import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../context/LanguageContext';
import { useAuditLogs } from '../hooks/useAuditLogs';
import { useDepartments } from '../hooks/useDepartments';
import { useHospital } from '../context/HospitalContext';
import { callFunction } from '../firebase/functions';
import { FileCheck, Search, Download } from 'lucide-react';

export const AuditLogPage = () => {
  const { currentUser, roles } = useAuth();
  const { t } = useLanguage();
  const { showToast } = useHospital();

  const isSuperAdmin = currentUser?.role === roles.SUPER_ADMIN;
  const { auditLogs, loading, error } = useAuditLogs(currentUser?.departmentId, isSuperAdmin);
  const { departments } = useDepartments();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedAction, setSelectedAction] = useState('ALL');
  const [selectedDept, setSelectedDept] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [exporting, setExporting] = useState(false);

  const filteredLogs = auditLogs.filter((log) => {
    if (isSuperAdmin && selectedDept !== 'ALL' && log.departmentId !== selectedDept) return false;
    if (fromDate && log.timestamp && log.timestamp.slice(0, 10) < fromDate) return false;
    if (toDate && log.timestamp && log.timestamp.slice(0, 10) > toDate) return false;

    const q = searchTerm.toLowerCase();
    const matchesSearch =
      !q ||
      (log.actorName || log.user || '').toLowerCase().includes(q) ||
      (log.details || '').toLowerCase().includes(q) ||
      (log.uhid || '').toLowerCase().includes(q) ||
      (log.patientName || '').toLowerCase().includes(q) ||
      (log.patientER || '').toLowerCase().includes(q) ||
      (log.requestId || '').toLowerCase().includes(q);

    const matchesAction = selectedAction === 'ALL' || (log.action || '').includes(selectedAction);
    return matchesSearch && matchesAction;
  });

  const handleExportCsv = async () => {
    try {
      setExporting(true);
      const res = await callFunction('exportAuditLogs', {
        departmentId: isSuperAdmin ? selectedDept : currentUser?.departmentId,
        actionPrefix: selectedAction === 'ALL' ? undefined : selectedAction,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        limit: 500
      });
      const rows = res.rows || [];
      const header = ['timestamp', 'departmentId', 'actorName', 'actorRole', 'action', 'entity', 'entityId', 'uhid', 'encounterId', 'patientER', 'requestId', 'details'];
      const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csv = [header.join(','), ...rows.map((r) => header.map((k) => esc(r[k])).join(','))].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `indexhms-audit-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Exported ${rows.length} audit entries to CSV`, 'success');
    } catch (err) {
      showToast(err?.message || 'Audit export failed', 'error');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4 max-w-6xl mx-auto pb-14">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <FileCheck className="w-6 h-6 text-medical-600 dark:text-medical-400" />
            {t('auditLog')} Explorer
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Immutable server-written legal audit trail (zero client writes permitted)
          </p>
        </div>

        <button
          onClick={handleExportCsv}
          disabled={exporting}
          className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-medical-600 text-white font-bold text-xs min-h-[44px]"
        >
          <Download className="w-4 h-4" />
          <span>{exporting ? 'Exporting...' : 'Export CSV'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search staff, UHID, ER no, requestId..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-h-[42px]"
          />
        </div>
        <select
          value={selectedAction}
          onChange={(e) => setSelectedAction(e.target.value)}
          className="px-3 py-2 font-semibold rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-h-[42px]"
        >
          <option value="ALL">All Actions</option>
          <option value="USER">Users &amp; Sessions</option>
          <option value="DEPARTMENT">Departments</option>
          <option value="PATIENT">Patients &amp; UHID</option>
          <option value="ENCOUNTER">Encounters</option>
          <option value="BED">Bed / ADT</option>
          <option value="ATTACHMENT">S3 Attachments</option>
        </select>
        {isSuperAdmin ? (
          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            className="px-3 py-2 font-semibold rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-h-[42px]"
          >
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.code}</option>
            ))}
          </select>
        ) : (
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-h-[42px]" />
        )}
        <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-h-[42px]" />
      </div>

      {error && (
        <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 text-xs font-semibold">
          {error}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 font-bold uppercase border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="p-3.5">Timestamp</th>
                <th className="p-3.5">Actor / Role</th>
                <th className="p-3.5">Action</th>
                <th className="p-3.5">Dept / UHID / ER</th>
                <th className="p-3.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr><td colSpan={5} className="p-6 text-center text-slate-400">Loading audit logs...</td></tr>
              ) : filteredLogs.length === 0 ? (
                <tr><td colSpan={5} className="p-6 text-center text-slate-400">No audit entries found.</td></tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                    <td className="p-3.5 font-mono text-slate-400 whitespace-nowrap">{log.timestamp}</td>
                    <td className="p-3.5 whitespace-nowrap">
                      <span className="font-bold text-slate-900 dark:text-white block">{log.actorName || log.user}</span>
                      <span className="text-[10px] text-slate-400">{log.actorRole || log.role}</span>
                    </td>
                    <td className="p-3.5 whitespace-nowrap">
                      <span className="font-mono font-bold text-medical-600 dark:text-medical-400 bg-medical-50 dark:bg-medical-950/60 px-2 py-0.5 rounded">
                        {log.action}
                      </span>
                    </td>
                    <td className="p-3.5 whitespace-nowrap font-mono text-[11px]">
                      <span className="block text-slate-700 dark:text-slate-200">{log.departmentId || '-'}</span>
                      <span className="text-slate-400">{log.uhid || log.patientER || '-'}</span>
                    </td>
                    <td className="p-3.5 text-slate-600 dark:text-slate-300 font-medium">{log.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
