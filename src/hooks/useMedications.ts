import { useState, useEffect } from 'react';
import { subscribePatientMedications } from '../services/medicationService';
import { PatientMedication } from '../types/hms';

export const useMedications = (patientId?: string) => {
  const [medications, setMedications] = useState<PatientMedication[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!patientId) {
      setMedications([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsub = subscribePatientMedications(
      patientId,
      (data) => {
        setMedications(data);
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

  return { medications, loading, error };
};
