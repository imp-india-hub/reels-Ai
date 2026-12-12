import React, { useState } from 'react';
import { AlertCircle, Eye, EyeOff, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import { safeFetchJson, setClaimedHashToken } from '../lib/api';

export type AppAuthMode = 'env' | 'claimed' | 'setup_required';

interface AppPasswordGateProps {
  mode: AppAuthMode;
  inline?: boolean;
  sectionLabel?: string;
  checking?: boolean;
  statusError?: string | null;
  onRetryStatus?: () => void;
  onUnlocked: (token: string, nextMode: AppAuthMode) => void;
  onBackHome?: () => void;
  onOpenPrivacy?: () => void;
}

export const AppPasswordGate: React.FC<AppPasswordGateProps> = ({
  mode,
  inline = false,
  sectionLabel = 'Admin Panel',
  checking = false,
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
          ? 'Please choose an admin password of at least 6 characters.'
          : 'Please enter your admin password.'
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
        throw new Error('Authentication did not return an admin session token.');
      }
      if (res.claimedHashToken) {
        setClaimedHashToken(res.claimedHashToken);
      }
      setPassword('');
      setConfirmPassword('');
      onUnlocked(res.token, res.mode || (isSetup ? 'claimed' : mode));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to verify admin password.');
    } finally {
      setSubmitting(false);
    }
  };

  const wrapperClass = inline
    ? 'mx-auto flex w-full max-w-lg items-center justify-center py-10 sm:py-16'
    : 'flex min-h-screen items-start justify-center bg-slate-50 px-4 pt-10 pb-20 sm:items-center sm:py-12';

  return (
    <div className={wrapperClass}>
      <div className="w-full max-w-md rounded-2xl border border-blue-200 bg-white p-7 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-yellow-300 shadow-xs">
              {isSetup ? <KeyRound className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-orange-600">
                Admin Only
              </p>
              <p className="text-sm font-extrabold text-blue-950">{sectionLabel}</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-800 shrink-0">
            <span>
              {statusError
                ? 'Connection Issue'
                : checking
                  ? 'Checking...'
                  : isSetup
                    ? 'First-Run Setup'
                    : 'Locked'}
            </span>
          </span>
        </div>

        {checking ? (
          <div className="mt-6 rounded-xl border border-blue-100 bg-blue-50/50 px-4 py-6 text-center text-xs font-medium text-blue-800">
            Checking admin lock status...
          </div>
        ) : statusError ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-start gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-3 text-xs text-orange-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
              <div className="space-y-1">
                <p className="font-semibold">Unable to verify admin lock status</p>
                <p>{statusError}</p>
              </div>
            </div>
            {onRetryStatus && (
              <button
                type="button"
                onClick={onRetryStatus}
                className="inline-flex w-full items-center justify-center rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-700"
              >
                Retry Connection
              </button>
            )}
          </div>
        ) : (
          <>
            <h1 className="mt-5 text-base font-bold text-blue-950">
              {isSetup ? 'Set Your Admin Password' : 'Enter Admin Password'}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              {isSetup
                ? 'Create a private admin password (min 6 characters) as an extra lock for User Management and Enquiries & Leads. Regular creators never need this password.'
                : 'Enter your private admin password to unlock User Management and Enquiries & Leads. Creators sign in with Google directly and never see this screen.'}
            </p>

            {errorMsg && (
              <div className="mt-4 flex items-start gap-2 rounded-lg border border-orange-300 bg-orange-50 px-3 py-2.5 text-xs text-orange-900">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="app-password-input"
                  className="block text-xs font-semibold text-blue-950"
                >
                  {isSetup ? 'New Admin Password' : 'Admin Password'}
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="app-password-input"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoFocus
                    autoComplete={isSetup ? 'new-password' : 'current-password'}
                    placeholder={isSetup ? 'At least 6 characters...' : 'Enter admin password...'}
                    className="w-full rounded-lg border border-blue-200 bg-blue-50/30 py-2.5 pr-10 pl-3.5 text-sm text-blue-950 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-blue-700"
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
                    className="block text-xs font-semibold text-blue-950"
                  >
                    Confirm Admin Password
                  </label>
                  <input
                    id="app-password-confirm"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    placeholder="Re-enter admin password..."
                    className="mt-1.5 w-full rounded-lg border border-blue-200 bg-blue-50/30 px-3.5 py-2.5 text-sm text-blue-950 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-orange-500 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-orange-600 disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4 text-yellow-200" />
                <span>
                  {submitting
                    ? 'Verifying...'
                    : isSetup
                      ? 'Save Admin Password & Unlock'
                      : 'Unlock Admin Panel'}
                </span>
              </button>
            </form>
          </>
        )}

        <p className="mt-4 rounded-lg border border-yellow-200 bg-yellow-50/70 px-3 py-2 text-[11px] leading-relaxed text-blue-900">
          Keep this password private. For Vercel deployments, set{' '}
          <span className="font-mono font-semibold">APP_PASSWORD</span> in your server environment
          variables to persist it across serverless restarts.
        </p>

        {(onBackHome || onOpenPrivacy) && !inline && (
          <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
            {onBackHome ? (
              <button
                type="button"
                onClick={onBackHome}
                className="font-medium text-blue-700 hover:text-blue-900 hover:underline underline-offset-4"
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
                className="font-medium text-blue-700 hover:text-blue-900 hover:underline underline-offset-4"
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
      setErrorMsg('New admin password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('New passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await safeFetchJson<{ token: string; claimedHashToken?: string }>(
        '/api/app-auth/change',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ currentPassword, newPassword }),
        }
      );
      if (res.claimedHashToken) {
        setClaimedHashToken(res.claimedHashToken);
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onChanged(res.token);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update admin password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-blue-950/40 px-4 pt-12 backdrop-blur-xs sm:items-center sm:pt-0">
      <div className="w-full max-w-md rounded-2xl border border-blue-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-yellow-300 shrink-0">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-blue-950">Change Admin Password</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {mode === 'env'
                  ? 'Controlled by your APP_PASSWORD environment variable.'
                  : 'Update the private admin lock password stored on the server.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-blue-50 hover:text-blue-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {mode === 'env' ? (
          <div className="mt-4 space-y-4">
            <p className="rounded-lg border border-blue-100 bg-blue-50/60 p-3 text-xs leading-relaxed text-blue-900">
              Your admin password is set via the server{' '}
              <span className="font-mono font-semibold">APP_PASSWORD</span> environment variable.
              Update it in your AI Studio Secrets or Vercel Environment Variables and redeploy.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3">
            {errorMsg && (
              <div className="rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-xs text-orange-900">
                {errorMsg}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-blue-950">
                Current Admin Password
              </label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-blue-200 bg-blue-50/30 px-3 py-2 text-xs text-blue-950 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-blue-950">
                New Admin Password (min 6 chars)
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-blue-200 bg-blue-50/30 px-3 py-2 text-xs text-blue-950 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-blue-950">
                Confirm New Password
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-blue-200 bg-blue-50/30 px-3 py-2 text-xs text-blue-950 focus:border-blue-500 focus:bg-white focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-blue-200 bg-white px-3.5 py-2 text-xs font-medium text-blue-800 hover:bg-blue-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-orange-500 px-3.5 py-2 text-xs font-bold text-white hover:bg-orange-600 disabled:opacity-60"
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
