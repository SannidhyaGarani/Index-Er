import { useState, useEffect } from 'react';
import { subscribeDepartmentStaff } from '../services/userService';
import { UserProfile } from '../types/hms';

export const useStaff = (departmentId?: string | null, isSuperAdmin = false) => {
  const [staff, setStaff] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSuperAdmin && !departmentId) {
      setStaff([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsub = subscribeDepartmentStaff(
      departmentId || null,
      isSuperAdmin,
      (data) => {
        setStaff(data);
        setError(null);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [departmentId, isSuperAdmin]);

  return { staff, loading, error };
};
