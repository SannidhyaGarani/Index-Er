import { useState, useEffect } from 'react';
import { collection, query, where, getCountFromServer } from '../firebase/firestore';
import { subscribeDepartments } from '../services/departmentService';
import { db } from '../firebase/config';
import { Department } from '../types/hms';

export const useDepartments = () => {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeDepartments(
      async (depts) => {
        try {
          const enriched = await Promise.all(
            depts.map(async (dept) => {
              const [activeSnap, critSnap, staffSnap] = await Promise.all([
                getCountFromServer(
                  query(
                    collection(db, 'patients'),
                    where('departmentId', '==', dept.id),
                    where('isDeleted', '==', false),
                    where('isClosed', '==', false)
                  )
                ),
                getCountFromServer(
                  query(
                    collection(db, 'patients'),
                    where('departmentId', '==', dept.id),
                    where('isDeleted', '==', false),
                    where('isClosed', '==', false),
                    where('triage', '==', 'Red')
                  )
                ),
                getCountFromServer(
                  query(
                    collection(db, 'users'),
                    where('departmentId', '==', dept.id),
                    where('active', '==', true)
                  )
                )
              ]);

              const activePatients = activeSnap.data().count;
              const criticalAlerts = critSnap.data().count;
              const staffCount = staffSnap.data().count;
              const totalBeds = dept.totalBeds || 30;
              const occupancyRate = totalBeds > 0 ? Math.min(100, Math.round((activePatients / totalBeds) * 100)) : 0;

              return {
                ...dept,
                activePatients,
                criticalAlerts,
                staffCount,
                occupancyRate
              };
            })
          );
          setDepartments(enriched);
          setError(null);
        } catch (err: any) {
          console.warn('Department aggregation fallback:', err);
          setDepartments(depts);
        } finally {
          setLoading(false);
        }
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  return { departments, loading, error };
};
