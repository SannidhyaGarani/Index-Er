import { useState, useEffect, useRef } from 'react';
import { subscribePatientById, logPatientView } from '../services/patientService';
import { PatientRecord } from '../types/hms';

export const usePatient = (patientId?: string) => {
  const [patient, setPatient] = useState<PatientRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loggedViewRef = useRef<string | null>(null);

  useEffect(() => {
    if (!patientId) {
      setPatient(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsub = subscribePatientById(
      patientId,
      (data) => {
        setPatient(data);
        setError(null);
        setLoading(false);
        if (data && loggedViewRef.current !== patientId) {
          loggedViewRef.current = patientId;
          logPatientView(patientId);
        }
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [patientId]);

  return { patient, loading, error };
};
