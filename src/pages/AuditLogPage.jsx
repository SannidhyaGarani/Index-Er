import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useLanguage } from '../context/LanguageContext';
import { useAuditLogs } from '../hooks/useAuditLogs';
import { FileCheck, Search } from 'lucide-react';

export const AuditLogPage = () => {
  const { currentUser, roles } = useAuth();
  const { t } = useLanguage();

  const isSuperAdmin = currentUser?.role === roles.SUPER_ADMIN;
  const { auditLogs, loading, error } = useAuditLogs(currentUser?.departmentId, isSuperAdmin);

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedAction, setSelectedAction] = useState('ALL');

  const filteredLogs = auditLogs.filter((log) => {
    const q = searchTerm.toLowerCase();
    const matchesSearch =
      !q ||
      (log.actorName || log.user || '').toLowerCase().includes(q) ||
      (log.details || '').toLowerCase().includes(q) ||
      (log.patientName || '').toLowerCase().includes(q) ||
      (log.patientER || '').toLowerCase().includes(q);

    const matchesAction = selectedAction === 'ALL' || (log.action || '').includes(selectedAction);
    return matchesSearch && matchesAction;
  });

  return (
    <div className="space-y-4 max-w-5xl mx-auto pb-14">
      <div>
        <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
          <FileCheck className="w-6 h-6 text-medical-600 dark:text-medical-400" />
          {t('auditLog')}
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Immutable Cloud-Function-written legal audit trail (no client writes permitted)
        </p>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by staff name, patient name, ER number, action..."
            className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-h-[44px]"
          />
        </div>

        <select
          value={selectedAction}
          onChange={(e) => setSelectedAction(e.target.value)}
          className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-h-[44px] w-full sm:w-auto"
        >
          <option value="ALL">All Actions</option>
          <option value="PATIENT">Patient Events</option>
          <option value="STATUS">Status Updates</option>
          <option value="TRIAGE">Triage Changes</option>
          <option value="MEDICATION">Medication Events</option>
          <option value="VITALS">Vitals Recorded</option>
          <option value="OUTCOME">Outcomes / Discharges</option>
          <option value="VIEWED">Record Views</option>
          <option value="USER">Staff Provisioning</option>
        </select>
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
                <th className="p-3.5">Staff / Role</th>
                <th className="p-3.5">Action Code</th>
                <th className="p-3.5">Patient / ER No</th>
                <th className="p-3.5">Audit Event Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-400">Loading audit logs...</td>
                </tr>
              ) : filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-400">No audit entries found.</td>
                </tr>
              ) : (
                filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                    <td className="p-3.5 font-mono text-slate-400 whitespace-nowrap">{log.timestamp}</td>
                    <td className="p-3.5 whitespace-nowrap">
                      <span className="font-bold text-slate-900 dark:text-white block">
                        {log.actorName || log.user}
                      </span>
                      <span className="text-[11px] text-slate-400">{log.actorRole || log.role}</span>
                    </td>
                    <td className="p-3.5 whitespace-nowrap">
                      <span className="font-mono font-bold text-medical-600 dark:text-medical-400 bg-medical-50 dark:bg-medical-950/60 px-2 py-0.5 rounded">
                        {log.action}
                      </span>
                    </td>
                    <td className="p-3.5 whitespace-nowrap">
                      <span className="font-bold text-slate-800 dark:text-slate-200 block">{log.patientName || '-'}</span>
                      <span className="font-mono text-slate-400">{log.patientER || '-'}</span>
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
