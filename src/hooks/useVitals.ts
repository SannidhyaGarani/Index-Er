import { useState, useEffect } from 'react';
import { subscribePatientVitals } from '../services/vitalsService';
import { PatientVitals } from '../types/hms';

export const useVitals = (patientId?: string) => {
  const [vitals, setVitals] = useState<PatientVitals[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!patientId) {
      setVitals([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsub = subscribePatientVitals(
      patientId,
      (data) => {
        setVitals(data);
        setError(null);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [patientId]);

  return { vitals, loading, error };
};
