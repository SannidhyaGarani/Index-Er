import { useState, useEffect, useCallback } from 'react';
import { DocumentSnapshot } from 'firebase/firestore';
import { subscribeActivePatients, getPatientsPage } from '../services/patientService';
import { PatientRecord } from '../types/hms';

export const useActivePatients = (departmentId?: string | null) => {
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!departmentId || departmentId === 'ALL') {
      const targetDept = departmentId === 'ALL' ? 'dept-er' : null;
      if (!targetDept) {
        setPatients([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      const unsub = subscribeActivePatients(
        targetDept,
        (data) => {
          setPatients(data);
          setError(null);
          setLoading(false);
        },
        (err) => {
          setError(err.message);
          setLoading(false);
        }
      );
      return () => unsub();
    }

    setLoading(true);
    const unsub = subscribeActivePatients(
      departmentId,
      (data) => {
        setPatients(data);
        setError(null);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [departmentId]);

  return { patients, loading, error };
};

export const usePaginatedPatients = (departmentId?: string | null, filter = 'All', pageSize = 20) => {
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [cursor, setCursor] = useState<DocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveDept = departmentId === 'ALL' ? 'dept-er' : departmentId;

  const loadFirstPage = useCallback(async () => {
    if (!effectiveDept) {
      setPatients([]);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const res = await getPatientsPage({
        departmentId: effectiveDept,
        filter,
        pageSize,
        cursor: null
      });
      setPatients(res.patients);
      setCursor(res.lastDoc);
      setHasMore(res.hasMore);
    } catch (err: any) {
      setError(err?.message || 'Failed to load patients');
    } finally {
      setLoading(false);
    }
  }, [effectiveDept, filter, pageSize]);

  useEffect(() => {
    loadFirstPage();
  }, [loadFirstPage]);

  const loadMore = async () => {
    if (!effectiveDept || !hasMore || loadingMore || !cursor) return;
    try {
      setLoadingMore(true);
      const res = await getPatientsPage({
        departmentId: effectiveDept,
        filter,
        pageSize,
        cursor
      });
      setPatients((prev) => [...prev, ...res.patients]);
      setCursor(res.lastDoc);
      setHasMore(res.hasMore);
    } catch (err: any) {
      setError(err?.message || 'Failed to load more patients');
    } finally {
      setLoadingMore(false);
    }
  };

  return { patients, loading, loadingMore, hasMore, error, refresh: loadFirstPage, loadMore };
};
