import { useState, useEffect } from 'react';
import { subscribePatientNotes } from '../services/noteService';
import { PatientNote } from '../types/hms';

export const useNotes = (patientId?: string) => {
  const [notes, setNotes] = useState<PatientNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!patientId) {
      setNotes([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsub = subscribePatientNotes(
      patientId,
      (data) => {
        setNotes(data);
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

  return { notes, loading, error };
};
