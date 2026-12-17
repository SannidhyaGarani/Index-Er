import { collection, onSnapshot, orderBy, query, where, limit } from '../firebase/firestore';
import { db } from '../firebase/config';
import { AuditLogDoc } from '../types/hms';

export const subscribeAuditLogs = (
  departmentId: string,
  isSuperAdmin: boolean,
  callback: (logs: AuditLogDoc[]) => void,
  onError?: (err: Error) => void,
  maxItems = 100
) => {
  const ref = collection(db, 'auditLogs');
  const q = isSuperAdmin
    ? query(ref, orderBy('createdAt', 'desc'), limit(maxItems))
    : query(ref, where('departmentId', '==', departmentId), limit(maxItems));

  return onSnapshot(
    q,
    (snap) => {
      const logs = snap.docs
        .map((d) => {
          const data = d.data();
          const dt = data.createdAt?.toDate ? data.createdAt.toDate() : new Date();
          return {
            id: d.id,
            ...data,
            _tsMs: dt.getTime(),
            user: data.actorName || 'System',
            role: data.actorRole || '',
            timestamp: dt.toISOString().replace('T', ' ').substring(0, 19)
          } as AuditLogDoc & { user: string; role: string; timestamp: string; _tsMs: number };
        })
        .sort((a, b) => b._tsMs - a._tsMs);
      callback(logs);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
};
