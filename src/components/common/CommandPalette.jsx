import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { searchPatientsGlobal } from '../../services/encounterService';
import { Search, X, User, ArrowRight, LayoutGrid } from 'lucide-react';

export const CommandPalette = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const { can } = useAuth();
  const inputRef = useRef(null);

  const [query, setQuery] = useState('');
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setPatients([]);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const q = query.trim();
    if (q.length < 2) {
      setPatients([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        const res = await searchPatientsGlobal(q, 8);
        setPatients(res.results || []);
      } catch {
        setPatients([]);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query, isOpen]);

  if (!isOpen) return null;

  const quickLinks = [
    { label: 'Module Launcher', path: '/modules', show: true },
    { label: 'Hospital Patient Master (UHID)', path: '/patient-master', show: true },
    { label: 'Emergency Patients List', path: '/patients', show: true },
    { label: 'Add ER Patient', path: '/add-patient', show: true },
    { label: '1,500-Bed Census & ADT', path: '/census', show: true },
    { label: 'ER Bed Map', path: '/beds', show: true },
    { label: 'Department Master & Modules', path: '/departments', show: can('MANAGE_DEPARTMENTS') },
    { label: 'Staff Directory & Roles', path: '/staff', show: can('MANAGE_STAFF') },
    { label: 'Audit Explorer & CSV Export', path: '/audit', show: can('VIEW_AUDIT_LOGS') },
    { label: 'Reports & Census', path: '/reports', show: can('ER_REPORTS') }
  ].filter((l) => l.show && (!query.trim() || l.label.toLowerCase().includes(query.toLowerCase())));

  const go = (path) => {
    onClose();
    navigate(path);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-start justify-center pt-16 sm:pt-24 p-3" onClick={onClose}>
      <div
        className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-5 h-5 text-medical-600 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search UHID, patient name, phone, or jump to module..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none min-h-[38px]"
          />
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-3 text-xs">
          {loading && <p className="text-slate-400 px-2">Searching patients...</p>}

          {patients.length > 0 && (
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase text-slate-400 px-2">Matching Patients</p>
              {patients.map((p) => (
                <button
                  key={p.id}
                  onClick={() => go(p.isLegacyEr ? `/patients/${p.id}` : `/patient-master`)}
                  className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-medical-50 dark:hover:bg-medical-950/50 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <User className="w-4 h-4 text-medical-600 shrink-0" />
                    <div className="min-w-0">
                      <p className="font-bold truncate text-slate-900 dark:text-white">{p.name}</p>
                      <p className="text-[10px] text-slate-500 font-mono">
                        {p.uhid || p.erNumber} • {p.age ?? '—'}y/{p.gender} • {p.mobile || '—'}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          )}

          {quickLinks.length > 0 && (
            <div className="space-y-1">
              <p className="text-[10px] font-bold uppercase text-slate-400 px-2">Quick Navigation</p>
              {quickLinks.map((l) => (
                <button
                  key={l.path}
                  onClick={() => go(l.path)}
                  className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between"
                >
                  <span className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
                    <LayoutGrid className="w-3.5 h-3.5 text-slate-400" />
                    {l.label}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">{l.path}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
