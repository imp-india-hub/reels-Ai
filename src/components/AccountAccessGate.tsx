import React from 'react';
import { CalendarClock, Clock, LogOut, Mail, RefreshCw, ShieldAlert } from 'lucide-react';
import { PLAN_DEFINITIONS, type UserAccount } from '../lib/userManagement';

interface AccountAccessGateProps {
  account: UserAccount;
  reason: 'pending' | 'suspended' | 'expired';
  refreshing?: boolean;
  onRefresh: () => void;
  onSignOut: () => void;
}

export const AccountAccessGate: React.FC<AccountAccessGateProps> = ({
  account,
  reason,
  refreshing = false,
  onRefresh,
  onSignOut,
}) => {
  const planInfo = PLAN_DEFINITIONS[account.plan];

  const copy =
    reason === 'pending'
      ? {
          icon: Clock,
          iconBg: 'bg-amber-100 text-orange-600',
          kicker: 'Pending Approval',
          title: 'Your account is waiting for Admin approval',
          body: 'We have registered your Google account and notified our admin team by email. Once approved, TubeWave Studio will unlock automatically on this screen.',
        }
      : reason === 'expired'
        ? {
            icon: CalendarClock,
            iconBg: 'bg-orange-100 text-orange-700',
            kicker: 'Plan Renewal Required',
            title: `Your ${planInfo.label} access expired on ${account.expiresAt}`,
            body: 'Reach out to our team to extend your trial or renew your subscription. Your local video drafts stay safely inside your browser.',
          }
        : {
            icon: ShieldAlert,
            iconBg: 'bg-blue-100 text-blue-800',
            kicker: 'Access Paused',
            title: 'Your workspace access is currently suspended',
            body: 'An administrator has paused access for this account. Contact support below if you believe this is a mistake or need to reactivate your plan.',
          };

  const Icon = copy.icon;

  return (
    <div className="mx-auto max-w-lg py-10 sm:py-16">
      <div className="space-y-6 rounded-2xl border border-blue-200 bg-white p-6 text-center shadow-lg shadow-blue-900/5 sm:p-9">
        <div
          className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${copy.iconBg}`}
        >
          <Icon className="h-7 w-7" />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold tracking-wide text-orange-600 uppercase">
            {copy.kicker}
          </p>
          <h2 className="font-display text-xl font-extrabold tracking-tight text-blue-950 sm:text-2xl">
            {copy.title}
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">{copy.body}</p>
        </div>

        <div className="rounded-xl border border-blue-100 bg-blue-50/50 px-4 py-3 text-left text-xs text-blue-950">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Signed in as</span>
            <span className="truncate font-mono font-semibold">{account.email}</span>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span className="text-slate-500">Assigned Plan</span>
            <span className="font-semibold text-blue-700">{planInfo.label}</span>
          </div>
          {account.expiresAt && (
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <span className="text-slate-500">Expiry Date</span>
              <span className="font-mono font-semibold tabular-nums text-orange-600">
                {account.expiresAt}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Checking...' : 'Check Status'}</span>
          </button>
          <a
            href={`mailto:impressionschoolsindia@gmail.com?subject=${encodeURIComponent(
              `TubeWave Studio Access — ${account.email}`
            )}`}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-orange-500 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-orange-600"
          >
            <Mail className="h-3.5 w-3.5" />
            <span>Contact Support</span>
          </a>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 transition-colors hover:text-blue-900"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign out and switch Google account</span>
        </button>
      </div>
    </div>
  );
};
