import { useState, useEffect } from 'react';
import { subscribePatientOrders } from '../services/orderService';
import { PatientOrder } from '../types/hms';

export const useOrders = (patientId?: string) => {
  const [orders, setOrders] = useState<PatientOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!patientId) {
      setOrders([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsub = subscribePatientOrders(
      patientId,
      (data) => {
        setOrders(data);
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

  return { orders, loading, error };
};
