import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { ROLES } from '../context/AuthContext';
import {
  Lock,
  Mail,
  ArrowRight,
  ShieldAlert,
  Loader2,
  UserCog,
  Stethoscope,
  ArrowLeft
} from 'lucide-react';

const PORTAL_META = {
  [ROLES.SUPER_ADMIN]: {
    title: 'Admin Panel Login',
    subtitle: 'Super Administrator • Hospital-Wide Control',
    badge: 'Admin Portal',
    icon: ShieldAlert,
    accent: 'from-purple-600 to-indigo-600',
    badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
    defaultEmail: 'admin@indexhospital.in',
    helper: 'Sign in with the fixed Hospital Super Admin credentials.'
  },
  [ROLES.HOD]: {
    title: 'HOD Panel Login',
    subtitle: 'Head of Department • Emergency & Trauma Control',
    badge: 'HOD Portal',
    icon: UserCog,
    accent: 'from-medical-600 to-teal-500',
    badgeClass: 'bg-medical-500/20 text-medical-300 border-medical-500/40',
    defaultEmail: '',
    helper: 'Credentials are created by the Hospital Super Admin.'
  },
  [ROLES.STAFF]: {
    title: 'Clinical & Staff Login',
    subtitle: 'Consultants, PG Residents, Nurses & Support Staff',
    badge: 'Staff Portal',
    icon: Stethoscope,
    accent: 'from-emerald-600 to-teal-500',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    defaultEmail: '',
    helper: 'Credentials are created by your HOD, Consultant, or Super Admin.'
  }
};

export const LoginPage = ({ portalRole = null }) => {
  const { login, sendPasswordReset, isAuthenticated, authError, setAuthError } = useAuth();
  const navigate = useNavigate();

  const meta = portalRole ? PORTAL_META[portalRole] : null;

  const [email, setEmail] = useState(meta?.defaultEmail || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [forgotSent, setForgotSent] = useState(false);

  useEffect(() => {
    setEmail(meta?.defaultEmail || '');
    setPassword('');
    setError('');
    setForgotSent(false);
  }, [portalRole]);

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const displayError = error || authError;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (setAuthError) setAuthError(null);

    if (!email.trim() || !password) {
      setError('Please enter your hospital email ID and password.');
      return;
    }

    try {
      setSubmitting(true);
      await login(email.trim(), password, portalRole);
      navigate('/', { replace: true });
    } catch (err) {
      const code = err?.code || '';
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setError('Invalid email or password.');
      } else if (code === 'auth/user-disabled') {
        setError('This account has been disabled. Contact your HOD or Super Admin.');
      } else if (code === 'auth/too-many-requests') {
        setError('Too many failed attempts. Please wait a moment and try again.');
      } else {
        setError(err?.message || 'Unable to sign in. Please verify your credentials.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    setError('');
    setForgotSent(false);
    if (!email.trim()) {
      setError('Enter your registered email first, then click Forgot Password.');
      return;
    }
    try {
      await sendPasswordReset(email.trim());
      setForgotSent(true);
    } catch (err) {
      setError(err?.message || 'Could not dispatch password reset email.');
    }
  };

  // Hub view at /login allowing direct navigation to the 3 dedicated login routes
  if (!portalRole || !meta) {
    const portals = [
      {
        to: '/admin/login',
        title: 'Admin Panel Login',
        desc: 'Manage departments, HOD accounts, staff & institutional audit logs',
        icon: ShieldAlert,
        cardClass: 'border-purple-500/40 bg-purple-500/10 hover:bg-purple-500/20 text-purple-200',
        iconClass: 'text-purple-400'
      },
      {
        to: '/hod/login',
        title: 'HOD Panel Login',
        desc: 'Emergency Department command, ER staff creation, bed map & reports',
        icon: UserCog,
        cardClass: 'border-medical-500/40 bg-medical-500/10 hover:bg-medical-500/20 text-medical-200',
        iconClass: 'text-medical-400'
      },
      {
        to: '/staff/login',
        title: 'Staff Panel Login',
        desc: 'PG Residents & Nurses: triage, vitals, medications, reports & handover',
        icon: Stethoscope,
        cardClass: 'border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-200',
        iconClass: 'text-emerald-400'
      }
    ];

    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-950 to-medical-950 text-white flex flex-col justify-center items-center p-4">
        <div className="w-full max-w-md bg-slate-900/90 backdrop-blur-xl border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
          <div className="text-center">
            <div className="w-20 h-20 mx-auto mb-3.5 rounded-3xl bg-white p-2 border-2 border-slate-700 shadow-xl flex items-center justify-center overflow-hidden">
              <img
                src="/hospital-logo.jpg"
                alt="Index Superspeciality Hospital Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white leading-tight">
              Index Superspeciality Hospital
            </h1>
            <p className="text-xs font-semibold text-red-400 mt-1">
              Emergency &amp; Trauma Department • Indore (M.P.)
            </p>
            <p className="text-xs text-slate-400 mt-3">Select your clinical portal to sign in:</p>
          </div>

          <div className="space-y-3">
            {portals.map((p) => {
              const Icon = p.icon;
              return (
                <Link
                  key={p.to}
                  to={p.to}
                  className={`flex items-center justify-between gap-3 p-4 rounded-2xl border transition-all min-h-[72px] ${p.cardClass}`}
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-slate-950/40 shrink-0">
                      <Icon className={`w-6 h-6 ${p.iconClass}`} />
                    </div>
                    <div>
                      <h2 className="text-sm font-black text-white">{p.title}</h2>
                      <p className="text-[11px] text-slate-300 mt-0.5">{p.desc}</p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </Link>
              );
            })}
          </div>

          <p className="text-[11px] text-center text-slate-500">
            Authorized personnel only. No public registration.
          </p>
        </div>
      </div>
    );
  }

  const PortalIcon = meta.icon;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-950 to-medical-950 text-white flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md bg-slate-900/90 backdrop-blur-xl border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-48 h-48 bg-medical-500/20 rounded-full blur-3xl pointer-events-none" />

        <div className="flex items-center justify-between mb-4">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white min-h-[36px]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>All Portals</span>
          </Link>
          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${meta.badgeClass}`}>
            <PortalIcon className="w-3.5 h-3.5" />
            <span>{meta.badge}</span>
          </span>
        </div>

        <div className="text-center mb-6">
          <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-white p-1.5 border-2 border-slate-700 shadow-xl flex items-center justify-center overflow-hidden">
            <img
              src="/hospital-logo.jpg"
              alt="Index Superspeciality Hospital Logo"
              className="w-full h-full object-contain"
            />
          </div>
          <h1 className="text-xl font-black tracking-tight text-white leading-tight">{meta.title}</h1>
          <p className="text-xs font-semibold text-slate-400 mt-1">{meta.subtitle}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {displayError && (
            <div className="p-3 rounded-xl bg-red-500/20 border border-red-500/40 text-red-200 text-xs font-medium flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{displayError}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1.5">Email Address</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={meta.defaultEmail || 'name@indexhospital.org'}
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-800/80 border border-slate-700 text-white placeholder-slate-500 text-sm focus:ring-2 focus:ring-medical-500 min-h-[46px]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-300">Password</label>
              <button
                type="button"
                onClick={handleForgotPassword}
                className="text-[11px] text-medical-400 hover:text-medical-300 font-semibold min-h-[32px] px-1"
              >
                Forgot Password?
              </button>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-800/80 border border-slate-700 text-white text-sm focus:ring-2 focus:ring-medical-500 min-h-[46px]"
              />
            </div>
          </div>

          {forgotSent && (
            <p className="text-xs text-amber-300 bg-amber-500/10 p-2.5 rounded-xl border border-amber-500/30">
              Password reset link dispatched to {email}.
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className={`w-full mt-2 py-3 px-4 rounded-xl bg-gradient-to-r ${meta.accent} text-white font-bold text-sm shadow-lg hover:opacity-95 active:scale-[0.99] transition-all min-h-[48px] flex items-center justify-center gap-2 disabled:opacity-60`}
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Signing In...</span>
              </>
            ) : (
              <>
                <span>Sign In to {meta.badge}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-slate-800 text-center space-y-2">
          <p className="text-[11px] text-slate-400">{meta.helper}</p>
          {/* TEMPORARY: Remove this link after creating your first Super Admin */}
          {portalRole === ROLES.SUPER_ADMIN && (
            <div>
              <Link
                to="/temp-admin-signup"
                className="text-[11px] font-semibold text-amber-400 hover:underline"
              >
                First-time setup? Open Temporary Admin Signup
              </Link>
            </div>
          )}
          <div className="flex items-center justify-center gap-3 text-[11px] font-bold">
            {portalRole !== ROLES.SUPER_ADMIN && (
              <Link to="/admin/login" className="text-purple-400 hover:underline">
                Admin Login
              </Link>
            )}
            {portalRole !== ROLES.HOD && (
              <Link to="/hod/login" className="text-medical-400 hover:underline">
                HOD Login
              </Link>
            )}
            {portalRole !== ROLES.STAFF && (
              <Link to="/staff/login" className="text-emerald-400 hover:underline">
                Staff Login
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
