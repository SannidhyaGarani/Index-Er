import { useState, useEffect } from 'react';
import { subscribeAuditLogs } from '../services/auditService';
import { AuditLogDoc } from '../types/hms';

export const useAuditLogs = (departmentId?: string | null, isSuperAdmin = false) => {
  const effectiveDept = !departmentId || departmentId === 'ALL' ? 'dept-er' : departmentId;
  const [auditLogs, setAuditLogs] = useState<AuditLogDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeAuditLogs(
      effectiveDept,
      isSuperAdmin,
      (data) => {
        setAuditLogs(data);
        setError(null);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [effectiveDept, isSuperAdmin]);

  return { auditLogs, loading, error };
};
