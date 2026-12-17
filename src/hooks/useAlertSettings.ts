import { useState, useEffect } from 'react';
import {
  subscribeAlertSettings,
  saveAlertSettings,
  DEFAULT_ALERT_SETTINGS
} from '../services/alertSettingsService';
import { AlertSettingsDoc } from '../types/hms';

export const useAlertSettings = (uid?: string | null) => {
  const [settings, setSettings] = useState<AlertSettingsDoc>(DEFAULT_ALERT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsub = subscribeAlertSettings(
      uid,
      (data) => {
        setSettings(data);
        setError(null);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [uid]);

  const updateSettings = async (next: AlertSettingsDoc) => {
    if (!uid) throw new Error('No authenticated user');
    await saveAlertSettings(uid, next);
  };

  return { settings, loading, error, updateSettings };
};
