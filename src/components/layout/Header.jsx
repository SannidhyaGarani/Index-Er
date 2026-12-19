import React, { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';
import { useHospital } from '../../context/HospitalContext';
import { useNotifications } from '../../hooks/useNotifications';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { updateOwnPreferences } from '../../services/userService';
import { Bell, Moon, Sun, Globe, Shield, WifiOff, RefreshCw, Check, Search } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { CommandPalette } from '../common/CommandPalette';
import { ROLE_LABELS } from '../../data/hmsCatalogue';

export const Header = () => {
  const { currentUser } = useAuth();
  const { isDarkMode, toggleTheme } = useTheme();
  const { lang, toggleLanguage, t } = useLanguage();
  const { showToast } = useHospital();
  const { isOnline, isSyncing } = useOnlineStatus();
  const { notifications, unreadCount, fcmEnabled, enablePushNotifications, markRead } = useNotifications(
    currentUser?.uid,
    showToast
  );
  const navigate = useNavigate();

  const [currentTime, setCurrentTime] = useState(new Date());
  const [showNotifications, setShowNotifications] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const formatTime = (date) =>
    date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

  const formatDate = (date) =>
    date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });

  const hour = currentTime.getHours();
  const shiftName =
    hour >= 8 && hour < 14
      ? t('morningShift')
      : hour >= 14 && hour < 20
      ? t('eveningShift')
      : t('nightShift');

  const handleToggleLanguage = async () => {
    const nextLang = lang === 'en' ? 'hi' : 'en';
    toggleLanguage();
    if (currentUser?.uid) {
      updateOwnPreferences(currentUser.uid, { language: nextLang }).catch(() => {});
    }
  };

  const handleToggleTheme = async () => {
    const nextTheme = isDarkMode ? 'light' : 'dark';
    toggleTheme();
    if (currentUser?.uid) {
      updateOwnPreferences(currentUser.uid, { theme: nextTheme }).catch(() => {});
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 transition-colors">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2 sm:py-2.5 flex items-center justify-between gap-2">
        {/* Left: Department & Live Clock */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <Link to="/" className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white p-0.5 border border-slate-200 dark:border-slate-700 shadow-sm shrink-0 flex items-center justify-center overflow-hidden">
              <img src="/hospital-logo.jpg" alt="Index Superspeciality Hospital Logo" className="w-full h-full object-contain" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-sm sm:text-base tracking-tight text-slate-900 dark:text-white truncate">
                  Index<span className="text-medical-600 dark:text-medical-400">HMS</span>
                </span>
                {!isOnline ? (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full text-[9px] sm:text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                    <WifiOff className="w-2.5 h-2.5" />
                    OFFLINE
                  </span>
                ) : isSyncing ? (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full text-[9px] sm:text-[10px] font-bold bg-blue-500/15 text-blue-600 dark:text-blue-300 border border-blue-500/30">
                    <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                    SYNC
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full text-[9px] sm:text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping-slow" />
                    {t('live')}
                  </span>
                )}
              </div>
              <p className="text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 hidden xs:block truncate">
                Index Superspeciality Hospital • Indore
              </p>
            </div>
          </Link>

          {/* Time & Shift indicator (desktop) */}
          <div className="hidden md:flex items-center gap-2 pl-4 border-l border-slate-200 dark:border-slate-800 text-xs">
            <div className="font-mono font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded-md">
              {formatTime(currentTime)}
            </div>
            <span className="text-slate-500 dark:text-slate-400">{formatDate(currentTime)}</span>
            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-medical-50 dark:bg-medical-950/50 text-medical-700 dark:text-medical-300 border border-medical-200 dark:border-medical-800">
              {shiftName}
            </span>
          </div>
        </div>

        {/* Right: Global Search, Role Pill, Language, Theme, Notifications */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsPaletteOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 text-xs font-semibold min-h-[36px] hover:border-medical-400"
            title="Global Patient Search (Ctrl+K)"
          >
            <Search className="w-3.5 h-3.5 text-medical-600" />
            <span className="hidden md:inline">Search UHID / Ctrl+K</span>
          </button>

          <Link
            to="/settings"
            className="flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold bg-medical-50 dark:bg-medical-950/60 text-medical-700 dark:text-medical-300 border border-medical-200 dark:border-medical-800 min-h-[36px]"
            title={`${currentUser?.name} (${currentUser?.role})`}
          >
            <Shield className="w-3.5 h-3.5 text-medical-600 dark:text-medical-400 shrink-0" />
            <span className="max-w-[85px] sm:max-w-none truncate font-bold">
              {ROLE_LABELS[currentUser?.role] || currentUser?.designation || 'Staff'}
            </span>
          </Link>

          {/* Language Toggle */}
          <button
            onClick={handleToggleLanguage}
            className="p-1.5 sm:p-2 min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center font-bold text-xs"
            title="Toggle English / Hindi"
            aria-label="Toggle language"
          >
            <span className="flex items-center gap-0.5">
              <Globe className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-[11px]">{lang === 'en' ? 'हिं' : 'EN'}</span>
            </span>
          </button>

          {/* Dark Mode Toggle */}
          <button
            onClick={handleToggleTheme}
            className="p-1.5 sm:p-2 min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors flex items-center justify-center"
            title={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode (Night Shift)'}
            aria-label="Toggle theme"
          >
            {isDarkMode ? (
              <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />
            ) : (
              <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-600" />
            )}
          </button>

          {/* Notifications Bell */}
          <div className="relative">
            <button
              onClick={() => setShowNotifications(!showNotifications)}
              className="p-1.5 sm:p-2 min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors relative flex items-center justify-center"
              aria-label="Notifications"
            >
              <Bell className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-slate-900">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-3.5 z-50 text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="font-bold text-slate-900 dark:text-white">Emergency Alerts</span>
                  {!fcmEnabled ? (
                    <button
                      onClick={() => enablePushNotifications().catch(() => {})}
                      className="text-[10px] font-bold bg-medical-600 text-white px-2 py-1 rounded-lg"
                    >
                      Enable Push
                    </button>
                  ) : (
                    <span className="text-[10px] font-semibold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-full">
                      {unreadCount} Unread
                    </span>
                  )}
                </div>

                <div className="mt-2.5 space-y-2 max-h-72 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="text-center text-slate-400 py-4 text-[11px]">
                      No live alerts yet.
                    </p>
                  ) : (
                    notifications.slice(0, 8).map((n) => (
                      <div
                        key={n.id}
                        onClick={() => {
                          if (!n.read) markRead(n.id);
                          if (n.patientId) {
                            setShowNotifications(false);
                            navigate(`/patients/${n.patientId}`);
                          }
                        }}
                        className={`p-2.5 rounded-xl border cursor-pointer transition-colors ${
                          n.read
                            ? 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/60 dark:border-slate-800'
                            : 'bg-red-50/70 dark:bg-red-950/40 border-red-200 dark:border-red-900/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-semibold text-slate-900 dark:text-white text-[11px]">
                            {n.title || n.type}
                          </p>
                          {!n.read && <Check className="w-3.5 h-3.5 text-medical-600 shrink-0" />}
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 mt-0.5 text-[10px]">
                          {n.body}
                        </p>
                        <span className="text-[9px] font-mono text-slate-400 mt-1 block">
                          Channel: {n.channel?.toUpperCase()} • {n.status}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      <CommandPalette isOpen={isPaletteOpen} onClose={() => setIsPaletteOpen(false)} />
    </header>
  );
};
