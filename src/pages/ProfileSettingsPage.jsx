import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useHospital } from '../context/HospitalContext';
import { useNotifications } from '../hooks/useNotifications';
import { updateOwnPreferences } from '../services/userService';
import { Settings, KeyRound, Globe, Moon, Sun, LogOut, User, Bell, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export const ProfileSettingsPage = () => {
  const { currentUser, logout, updateOwnPassword, inactivityMinutes } = useAuth();
  const { isDarkMode, toggleTheme } = useTheme();
  const { lang, toggleLanguage, t } = useLanguage();
  const { showToast } = useHospital();
  const { fcmEnabled, enablePushNotifications } = useNotifications(currentUser?.uid);
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      showToast('Password must be at least 8 characters long', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('New password and confirmation do not match', 'error');
      return;
    }
    try {
      setSavingPwd(true);
      await updateOwnPassword(currentPassword, newPassword);
      showToast('Password changed successfully', 'success');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      showToast(err?.message || 'Unable to update password', 'error');
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <div className="space-y-4 max-w-2xl mx-auto pb-14">
      <div>
        <h1 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
          <Settings className="w-6 h-6 text-medical-600 dark:text-medical-400" />
          {t('settings')} &amp; Profile
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Account credentials, push notifications, language &amp; shift theme
        </p>
      </div>

      {/* User Card */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-4">
        <div className="w-16 h-16 rounded-2xl bg-medical-600/15 text-medical-700 dark:text-medical-300 flex items-center justify-center shrink-0">
          <User className="w-8 h-8" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">{currentUser?.name}</h2>
          <p className="text-xs font-semibold text-medical-600 dark:text-medical-400">{currentUser?.roleTitle}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {currentUser?.email} • Dept: {currentUser?.departmentId}
          </p>
        </div>
      </div>

      {/* System Preferences */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
          Interface &amp; Notification Preferences
        </h3>

        <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 min-h-[50px]">
          <div className="flex items-center gap-3">
            <Globe className="w-5 h-5 text-slate-500" />
            <div>
              <span className="text-xs font-bold text-slate-900 dark:text-white block">Language (UI Labels)</span>
              <span className="text-[11px] text-slate-400">
                Current: {lang === 'en' ? 'English' : 'हिंदी (Hindi)'}
              </span>
            </div>
          </div>
          <button
            onClick={() => {
              const nextLang = lang === 'en' ? 'hi' : 'en';
              toggleLanguage();
              if (currentUser?.uid) updateOwnPreferences(currentUser.uid, { language: nextLang }).catch(() => {});
            }}
            className="px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold min-h-[38px]"
          >
            Switch to {lang === 'en' ? 'हिंदी' : 'English'}
          </button>
        </div>

        <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 min-h-[50px]">
          <div className="flex items-center gap-3">
            {isDarkMode ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5 text-slate-600" />}
            <div>
              <span className="text-xs font-bold text-slate-900 dark:text-white block">
                Night Shift Mode (Dark Theme)
              </span>
              <span className="text-[11px] text-slate-400">Reduces eye fatigue during night casualty shifts</span>
            </div>
          </div>
          <button
            onClick={() => {
              const nextTheme = isDarkMode ? 'light' : 'dark';
              toggleTheme();
              if (currentUser?.uid) updateOwnPreferences(currentUser.uid, { theme: nextTheme }).catch(() => {});
            }}
            className="px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold min-h-[38px]"
          >
            {isDarkMode ? 'Disable Dark Mode' : 'Enable Dark Mode'}
          </button>
        </div>

        <div className="flex items-center justify-between p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 min-h-[50px]">
          <div className="flex items-center gap-3">
            <Bell className="w-5 h-5 text-medical-600" />
            <div>
              <span className="text-xs font-bold text-slate-900 dark:text-white block">
                Browser Push Notifications (FCM)
              </span>
              <span className="text-[11px] text-slate-400">
                {fcmEnabled ? 'Active on this device' : 'Receive P1 Red & escalation alerts in background'}
              </span>
            </div>
          </div>
          <button
            onClick={async () => {
              try {
                const tok = await enablePushNotifications();
                if (tok) showToast('FCM Push notifications registered', 'success');
                else showToast('Push permission denied or VAPID key not configured', 'info');
              } catch (err) {
                showToast(err?.message || 'Push setup error', 'error');
              }
            }}
            className="px-3.5 py-1.5 rounded-xl bg-medical-600 text-white text-xs font-bold min-h-[38px]"
          >
            {fcmEnabled ? 'Re-Sync Push' : 'Enable Push'}
          </button>
        </div>
      </div>

      {/* Security & Session Policy */}
      <div className="p-4 rounded-3xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/50 text-xs flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
        <div className="space-y-1 text-slate-700 dark:text-slate-300">
          <p className="font-bold text-slate-900 dark:text-white">Clinical Session &amp; 2FA Policy</p>
          <p>
            Auto-logout after <strong>{inactivityMinutes} minutes</strong> of inactivity. HOD &amp; Super Admin accounts
            are recommended to enable TOTP/SMS Multi-Factor Authentication in Firebase Console (Identity Platform).
          </p>
        </div>
      </div>

      {/* Change Password Form */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-medical-600" />
          Update Security Password
        </h3>

        <form onSubmit={handlePasswordChange} className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
              Current Password
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Confirm Password
              </label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 min-h-[44px]"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingPwd}
              className="px-5 py-2.5 rounded-xl bg-medical-600 hover:bg-medical-700 text-white font-bold text-xs shadow-sm min-h-[44px] disabled:opacity-60"
            >
              {savingPwd ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>

      <div className="pt-2">
        <button
          onClick={async () => {
            const loginPath = await logout();
            navigate(loginPath);
          }}
          className="w-full py-3 rounded-2xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 font-bold text-xs border border-red-200 dark:border-red-900 hover:bg-red-100 transition-colors flex items-center justify-center gap-2 min-h-[48px]"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out from Hospital System</span>
        </button>
      </div>
    </div>
  );
};
