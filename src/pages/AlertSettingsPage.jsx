import React, { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useHospital } from '../context/HospitalContext';
import { useAlertSettings } from '../hooks/useAlertSettings';
import { MessageSquare, Save, Clock } from 'lucide-react';

export const AlertSettingsPage = () => {
  const { currentUser } = useAuth();
  const { showToast } = useHospital();
  const { settings, loading, updateSettings } = useAlertSettings(currentUser?.uid);

  const [formData, setFormData] = useState(settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFormData(settings);
  }, [settings]);

  const handleEventChange = (key, value) => {
    setFormData((prev) => ({
      ...prev,
      events: {
        ...prev.events,
        [key]: value
      }
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await updateSettings(formData);
      showToast('WhatsApp & Alert preferences saved to Firestore', 'whatsapp');
    } catch (err) {
      showToast(err?.message || 'Failed to save alert settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 max-w-2xl mx-auto pb-14">
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6">
        <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="p-3 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <MessageSquare className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-black text-slate-900 dark:text-white">
              WhatsApp Clinical Notification Gateway
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Real-time alerts dispatched via Meta WhatsApp Cloud API (secrets protected in Firebase Secret Manager)
            </p>
          </div>
        </div>

        {loading ? (
          <div className="h-48 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
        ) : (
          <form onSubmit={handleSave} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  HOD WhatsApp Mobile Number
                </label>
                <input
                  type="tel"
                  required
                  value={formData.whatsappNumber || ''}
                  onChange={(e) => setFormData((p) => ({ ...p, whatsappNumber: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  On-Call Consultant Channel Label
                </label>
                <input
                  type="text"
                  value={formData.groupChat || ''}
                  onChange={(e) => setFormData((p) => ({ ...p, groupChat: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
                />
              </div>
            </div>

            {/* Event Toggles */}
            <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Automatic Clinical Triggers
              </h3>

              {[
                { id: 'newPatient', label: 'New Patient Registration', desc: 'Alert when any new patient arrives in ER' },
                { id: 'critical', label: 'Critical / Red Triage Patient', desc: 'Instant priority alert for P1 Red cases' },
                { id: 'deterioration', label: 'Patient Deterioration Alarm', desc: 'Triggered when patient status becomes Deteriorating' },
                { id: 'discharge', label: 'Discharge Summary Generated', desc: 'Notify upon discharge completion' },
                { id: 'death', label: 'Death / BID Declaration', desc: 'Urgent notification to HOD and Mortuary team' },
                { id: 'referral', label: 'Inter-Hospital Transfer / Referral', desc: 'Notice dispatched on transfer outcome' },
                { id: 'mlc', label: 'Medico-Legal Case (MLC) Intimation', desc: 'Alert for MLC registrations' }
              ].map((item) => (
                <label
                  key={item.id}
                  className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 cursor-pointer hover:bg-slate-100/60 transition-colors min-h-[52px]"
                >
                  <div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white block">{item.label}</span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">{item.desc}</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(formData.events?.[item.id])}
                    onChange={(e) => handleEventChange(item.id, e.target.checked)}
                    className="w-5 h-5 text-emerald-600 rounded focus:ring-emerald-500"
                  />
                </label>
              ))}
            </div>

            {/* Quiet Hours */}
            <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-slate-500" />
                  <div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white block">
                      Quiet Hours (IST)
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Red Triage &amp; Death alerts bypass quiet hours automatically
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(formData.quietHours?.enabled)}
                  onChange={(e) =>
                    setFormData((p) => ({
                      ...p,
                      quietHours: { ...p.quietHours, enabled: e.target.checked }
                    }))
                  }
                  className="w-5 h-5 text-medical-600 rounded"
                />
              </div>

              {formData.quietHours?.enabled && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Start (IST)</label>
                    <input
                      type="time"
                      value={formData.quietHours?.start || '23:00'}
                      onChange={(e) =>
                        setFormData((p) => ({
                          ...p,
                          quietHours: { ...p.quietHours, start: e.target.value }
                        }))
                      }
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">End (IST)</label>
                    <input
                      type="time"
                      value={formData.quietHours?.end || '06:00'}
                      onChange={(e) =>
                        setFormData((p) => ({
                          ...p,
                          quietHours: { ...p.quietHours, end: e.target.value }
                        }))
                      }
                      className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md min-h-[44px] disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save Alert Preferences'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
