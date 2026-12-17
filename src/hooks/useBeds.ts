import { useState, useEffect } from 'react';
import { subscribeDepartmentBeds } from '../services/bedService';
import { BedDoc } from '../types/hms';

export const useBeds = (departmentId?: string | null) => {
  const [beds, setBeds] = useState<BedDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const effectiveDept = departmentId === 'ALL' ? 'dept-er' : departmentId;

  useEffect(() => {
    if (!effectiveDept) {
      setBeds([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsub = subscribeDepartmentBeds(
      effectiveDept,
      (data) => {
        setBeds(data);
        setError(null);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [effectiveDept]);

  return { beds, loading, error };
};
