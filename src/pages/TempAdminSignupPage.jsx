// TEMPORARY FILE: Delete this file and remove /temp-admin-signup from src/App.jsx after creating your Admin & initial users.
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldAlert,
  UserPlus,
  Mail,
  Lock,
  User,
  Phone,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Trash2,
} from 'lucide-react';
import { callFunction } from '../firebase/functions';
import { useAuth } from '../hooks/useAuth';
import { ROLES } from '../context/AuthContext';

export default function TempAdminSignupPage() {
  const navigate = useNavigate();
  const { login, isAuthenticated } = useAuth();

  const [name, setName] = useState('Hospital Super Admin');
  const [email, setEmail] = useState('admin@indexhospital.in');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [createdInfo, setCreatedInfo] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedName.length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await callFunction('bootstrapFirstAdmin', {
        name: trimmedName,
        email: trimmedEmail,
        mobile: mobile.trim(),
        password,
      });

      setCreatedInfo({ email: res.email, uid: res.uid });

      // Automatically sign into the Super Admin dashboard
      await login(trimmedEmail, password, ROLES.SUPER_ADMIN);
      navigate('/', { replace: true });
    } catch (err) {
      const code = err?.code || '';
      const rawMsg = err?.message || '';
      if (
        code === 'functions/unavailable' ||
        rawMsg.includes('/api/rpc')
      ) {
        setError(
          'Backend API (/api/rpc) is not running locally. Deploy to Vercel (or run `npx vercel dev` locally) with FIREBASE_SERVICE_ACCOUNT_JSON set in Environment Variables.'
        );
      } else {
        setError(
          (rawMsg || 'Could not create Super Admin.').replace(/^FirebaseError:\s*/i, '')
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4">
        {/* Prominent Temporary Warning Banner */}
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 shadow-lg">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-bold text-rose-300 uppercase tracking-wider">
                Temporary First-Time Setup Page
              </p>
              <p className="text-rose-200/90 leading-relaxed">
                Use this page once to create your Super Admin account, sign in to add HOD &amp; Staff users, and then{' '}
                <span className="font-semibold underline">delete this temporary page</span>. It locks automatically once an Admin exists.
              </p>
            </div>
          </div>
        </div>

        {/* Main Card */}
        <div className="rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl p-6">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-11 h-11 rounded-xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center">
              <ShieldAlert className="w-6 h-6 text-purple-400" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white leading-tight">
                Create Super Admin
              </h1>
              <p className="text-xs text-slate-400">
                Index Superspeciality Hospital, Indore • Bootstrap
              </p>
            </div>
          </div>

          {isAuthenticated && (
            <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-center justify-between gap-2">
              <span>You are already signed in.</span>
              <Link
                to="/"
                className="font-semibold text-amber-300 hover:underline flex items-center gap-1 shrink-0"
              >
                Open Dashboard <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}

          {error && (
            <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200 leading-relaxed">
              {error}
            </div>
          )}

          {createdInfo && (
            <div className="mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Super Admin created ({createdInfo.email})</p>
                <p className="text-emerald-300/80 mt-0.5">Signing you in to the Admin Panel...</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Hospital Super Admin"
                  className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Admin Login Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@indexhospital.in"
                  className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Mobile Number (Optional)
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Admin Password (min 6 characters)
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create Admin password"
                  className="w-full min-h-[44px] pl-10 pr-11 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-white"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter Admin password"
                  className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition shadow-lg shadow-purple-900/30"
            >
              <UserPlus className="w-4 h-4" />
              {loading ? 'Creating Super Admin...' : 'Create Super Admin & Open Panel'}
            </button>
          </form>

          {/* How to delete reminder */}
          <div className="mt-5 pt-4 border-t border-slate-800 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
              <Trash2 className="w-3.5 h-3.5 text-rose-400" />
              How to delete this temporary page after adding users:
            </div>
            <ol className="text-[11px] text-slate-400 space-y-1 list-decimal list-inside leading-relaxed">
              <li>Delete <code className="text-slate-200">src/pages/TempAdminSignupPage.jsx</code></li>
              <li>Remove <code className="text-slate-200">/temp-admin-signup</code> route in <code className="text-slate-200">src/App.jsx</code></li>
              <li>Remove the setup link in <code className="text-slate-200">src/pages/LoginPage.jsx</code></li>
            </ol>
            <div className="pt-2 flex items-center justify-between text-[11px]">
              <Link to="/admin/login" className="text-purple-400 hover:underline font-semibold">
                Go to Admin Login
              </Link>
              <Link to="/login" className="text-slate-400 hover:underline">
                All Portals
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
