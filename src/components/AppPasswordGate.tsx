import React, { useState } from 'react';
import { AlertCircle, Eye, EyeOff, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import { safeFetchJson, setClaimedHashToken } from '../lib/api';

export type AppAuthMode = 'env' | 'claimed' | 'setup_required';

interface AppPasswordGateProps {
  mode: AppAuthMode;
  statusError?: string | null;
  onRetryStatus?: () => void;
  onUnlocked: (token: string, nextMode: AppAuthMode) => void;
  onBackHome?: () => void;
  onOpenPrivacy?: () => void;
}

export const AppPasswordGate: React.FC<AppPasswordGateProps> = ({
  mode,
  statusError,
  onRetryStatus,
  onUnlocked,
  onBackHome,
  onOpenPrivacy,
}) => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isSetup = mode === 'setup_required';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (password.length < (isSetup ? 6 : 1)) {
      setErrorMsg(
        isSetup
          ? 'Please choose an app password of at least 6 characters.'
          : 'Please enter your app password.'
      );
      return;
    }

    if (isSetup && password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isSetup ? '/api/app-auth/setup' : '/api/app-auth/login';
      const res = await safeFetchJson<{
        token: string;
        claimedHashToken?: string;
        mode: AppAuthMode;
      }>(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (!res.token) {
        throw new Error('Authentication did not return a session token.');
      }
      if (res.claimedHashToken) {
        setClaimedHashToken(res.claimedHashToken);
      }
      setPassword('');
      setConfirmPassword('');
      onUnlocked(res.token, res.mode || (isSetup ? 'claimed' : mode));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to verify app password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-start justify-center bg-slate-50 px-4 pt-10 pb-20 sm:items-center sm:py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-xs">
        <div className="flex items-center justify-between gap-3">
          <img
            src="/logo.png"
            alt="TubePilot — Plan, Create, Grow"
            className="h-10 w-auto object-contain"
          />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 shrink-0">
            {isSetup ? <KeyRound className="h-3 w-3 text-orange-500" /> : <Lock className="h-3 w-3 text-orange-500" />}
            <span>
              {statusError
                ? 'Connection Issue'
                : isSetup
                  ? 'First-Run Setup'
                  : 'Protected'}
            </span>
          </span>
        </div>

        {statusError ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-3 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div className="space-y-1">
                <p className="font-semibold">Unable to reach studio authentication API</p>
                <p>{statusError}</p>
              </div>
            </div>
            {onRetryStatus && (
              <button
                type="button"
                onClick={onRetryStatus}
                className="inline-flex w-full items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
              >
                Retry Connection
              </button>
            )}
          </div>
        ) : (
          <>
            <h1 className="mt-5 text-base font-bold text-slate-900">
              {isSetup ? 'Set Your App Password' : 'Enter App Password'}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              {isSetup
                ? 'Create a studio password (min 6 characters) to protect your YouTube publishing tools, AI workflows, and workspace access.'
                : 'Unlock your TubePilot Studio workspace to fetch channels, optimize SEO, and publish directly to YouTube.'}
            </p>

            {errorMsg && (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="app-password-input"
              className="block text-xs font-semibold text-slate-700"
            >
              {isSetup ? 'New App Password' : 'App Password'}
            </label>
            <div className="relative mt-1.5">
              <input
                id="app-password-input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
                autoComplete={isSetup ? 'new-password' : 'current-password'}
                placeholder={isSetup ? 'At least 6 characters...' : 'Enter password...'}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pr-10 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {isSetup && (
            <div>
              <label
                htmlFor="app-password-confirm"
                className="block text-xs font-semibold text-slate-700"
              >
                Confirm App Password
              </label>
              <input
                id="app-password-confirm"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="Re-enter password..."
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
          >
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>
              {submitting
                ? 'Verifying...'
                : isSetup
                  ? 'Set Password & Enter Studio'
                  : 'Unlock Studio'}
            </span>
          </button>
        </form>
          </>
        )}

        <p className="mt-4 text-[11px] leading-relaxed text-slate-400">
          For production deployments on Vercel, set <span className="font-mono text-slate-500">APP_PASSWORD</span> in your environment secrets to enforce a persistent passcode across all serverless instances.
        </p>

        {(onBackHome || onOpenPrivacy) && (
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
            {onBackHome ? (
              <button
                type="button"
                onClick={onBackHome}
                className="font-medium text-slate-600 hover:text-slate-900 hover:underline underline-offset-4"
              >
                ← Back to Home
              </button>
            ) : (
              <span />
            )}
            {onOpenPrivacy && (
              <button
                type="button"
                onClick={onOpenPrivacy}
                className="font-medium text-slate-600 hover:text-slate-900 hover:underline underline-offset-4"
              >
                Privacy Policy
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

interface ChangeAppPasswordModalProps {
  open: boolean;
  mode: AppAuthMode;
  onChanged: (token: string) => void;
  onClose: () => void;
}

export const ChangeAppPasswordModal: React.FC<ChangeAppPasswordModalProps> = ({
  open,
  mode,
  onChanged,
  onClose,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (newPassword.length < 6) {
      setErrorMsg('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('New passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await safeFetchJson<{ token: string }>('/api/app-auth/change', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onChanged(res.token);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/45 px-4 pt-12 sm:items-center sm:pt-0">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <img
              src="/favicon-64x64.png"
              alt="TubePilot"
              className="h-8 w-8 rounded-lg border border-slate-100 object-contain shrink-0"
            />
            <div>
              <h2 className="text-sm font-bold text-slate-900">Change App Password</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {mode === 'env'
                  ? 'Controlled by your APP_PASSWORD environment variable.'
                  : 'Update the studio access password stored on the server.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {mode === 'env' ? (
          <div className="mt-4 space-y-4">
            <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
              Your app password is currently set via the server <span className="font-mono font-medium">APP_PASSWORD</span> environment variable. Update it in your AI Studio Secrets or Vercel Environment Variables and redeploy.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {errorMsg}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Current Password
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                New Password (min 6 chars)
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Confirm New Password
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {busy ? 'Saving...' : 'Update Password'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
