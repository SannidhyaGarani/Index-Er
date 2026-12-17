import { useState, useEffect } from 'react';
import { collection, query, where, getDocs } from '../firebase/firestore';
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
              const [patientsSnap, staffSnap] = await Promise.all([
                getDocs(query(collection(db, 'patients'), where('departmentId', '==', dept.id))),
                getDocs(query(collection(db, 'users'), where('departmentId', '==', dept.id)))
              ]);

              let activePatients = 0;
              let criticalAlerts = 0;
              patientsSnap.forEach((docSnap) => {
                const p = docSnap.data();
                if (!p.isDeleted && !p.isClosed) {
                  activePatients++;
                  if (p.triage === 'Red') criticalAlerts++;
                }
              });

              let staffCount = 0;
              staffSnap.forEach((docSnap) => {
                if (docSnap.data().active === true) staffCount++;
              });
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
