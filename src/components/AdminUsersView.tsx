import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  PauseCircle,
  Pencil,
  PlayCircle,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';
import { formatFriendlyFirestoreError } from '../lib/firebase';
import {
  addDaysIsoDate,
  createInviteByAdmin,
  DEFAULT_PLATFORM_SETTINGS,
  deleteInviteByAdmin,
  deleteUserByAdmin,
  fetchAllInvites,
  fetchAllUsers,
  formatChannelLimitLabel,
  getPlatformSettings,
  isAccountExpired,
  isSuperAdminEmail,
  isValidEmailAddress,
  PLAN_DEFINITIONS,
  savePlatformSettings,
  SUPER_ADMIN_EMAIL,
  updateUserByAdmin,
  type PlanTier,
  type PlatformSettings,
  type UserAccount,
  type UserInvite,
  type UserRole,
  type UserStatus,
} from '../lib/userManagement';

interface AdminUsersViewProps {
  authUser: User | null;
  currentAccount: UserAccount | null;
  isAdmin: boolean;
  signingIn: boolean;
  onSignIn: () => Promise<void>;
}

type StatusFilter = 'all' | 'active' | 'pending' | 'suspended' | 'expired';
type PlanFilter = 'all' | PlanTier;
type AdminSubTab = 'users' | 'invites';

function getEffectiveStatus(user: UserAccount): 'active' | 'pending' | 'suspended' | 'expired' {
  if (user.status === 'pending') return 'pending';
  if (user.status === 'suspended') return 'suspended';
  if (isAccountExpired(user)) return 'expired';
  return 'active';
}

function formatShortDate(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export const AdminUsersView: React.FC<AdminUsersViewProps> = ({
  authUser,
  currentAccount,
  isAdmin,
  signingIn,
  onSignIn,
}) => {
  const [subTab, setSubTab] = useState<AdminSubTab>('users');
  const [users, setUsers] = useState<UserAccount[]>([]);
  const [invites, setInvites] = useState<UserInvite[]>([]);
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [settingsDraft, setSettingsDraft] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [planFilter, setPlanFilter] = useState<PlanFilter>('all');

  // Edit User Modal
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editPlan, setEditPlan] = useState<PlanTier>('solo');
  const [editUnlimited, setEditUnlimited] = useState(false);
  const [editChannelLimit, setEditChannelLimit] = useState('1');
  const [editStatus, setEditStatus] = useState<UserStatus>('active');
  const [editRole, setEditRole] = useState<UserRole>('user');
  const [editExpiresAt, setEditExpiresAt] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Pre-Approve Invite Modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invEmail, setInvEmail] = useState('');
  const [invName, setInvName] = useState('');
  const [invPlan, setInvPlan] = useState<PlanTier>('solo');
  const [invUnlimited, setInvUnlimited] = useState(false);
  const [invChannelLimit, setInvChannelLimit] = useState('1');
  const [invExpiresAt, setInvExpiresAt] = useState('');
  const [invNotes, setInvNotes] = useState('');
  const [savingInvite, setSavingInvite] = useState(false);

  // Busy row & delete confirmation
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<UserAccount | null>(null);
  const [confirmDeleteInvite, setConfirmDeleteInvite] = useState<UserInvite | null>(null);
  const [deleting, setDeleting] = useState(false);

  const showNotice = useCallback((msg: string) => {
    setNoticeMsg(msg);
    window.setTimeout(() => {
      setNoticeMsg((curr) => (curr === msg ? null : curr));
    }, 3500);
  }, []);

  const loadAdminData = useCallback(async () => {
    if (!authUser || !isAdmin) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [userList, inviteList, platformCfg] = await Promise.all([
        fetchAllUsers(200),
        fetchAllInvites(100),
        getPlatformSettings(),
      ]);
      setUsers(userList);
      setInvites(inviteList);
      setSettings(platformCfg);
      setSettingsDraft(platformCfg);
    } catch (err) {
      setErrorMsg(formatFriendlyFirestoreError(err));
    } finally {
      setLoading(false);
    }
  }, [authUser, isAdmin]);

  useEffect(() => {
    if (authUser && isAdmin) {
      void loadAdminData();
    }
  }, [authUser, isAdmin, loadAdminData]);

  const stats = useMemo(() => {
    let active = 0;
    let pending = 0;
    let suspended = 0;
    let expired = 0;
    for (const u of users) {
      const st = getEffectiveStatus(u);
      if (st === 'active') active += 1;
      else if (st === 'pending') pending += 1;
      else if (st === 'suspended') suspended += 1;
      else if (st === 'expired') expired += 1;
    }
    const pendingInvites = invites.filter((i) => i.status === 'pending').length;
    return { total: users.length, active, pending, suspended, expired, pendingInvites };
  }, [users, invites]);

  const pendingUsers = useMemo(
    () => users.filter((u) => !isSuperAdminEmail(u.email) && u.status === 'pending'),
    [users]
  );

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = users.filter((u) => {
      const eff = getEffectiveStatus(u);
      if (statusFilter !== 'all' && eff !== statusFilter) return false;
      if (planFilter !== 'all' && u.plan !== planFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.notes.toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const aPending = a.status === 'pending' ? 0 : 1;
      const bPending = b.status === 'pending' ? 0 : 1;
      return aPending - bPending;
    });
  }, [users, searchQuery, statusFilter, planFilter]);

  const filteredInvites = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invites.filter((inv) => {
      if (planFilter !== 'all' && inv.plan !== planFilter) return false;
      if (!q) return true;
      return (
        inv.email.toLowerCase().includes(q) ||
        inv.displayName.toLowerCase().includes(q) ||
        inv.notes.toLowerCase().includes(q)
      );
    });
  }, [invites, searchQuery, planFilter]);

  const capReached =
    settings.maxActiveUsers > 0 && stats.active >= settings.maxActiveUsers;

  const openEditModal = (u: UserAccount) => {
    setEditingUser(u);
    setEditDisplayName(u.displayName);
    setEditPlan(u.plan);
    setEditUnlimited(u.channelLimit === -1);
    setEditChannelLimit(u.channelLimit === -1 ? '10' : String(u.channelLimit));
    setEditStatus(u.status);
    setEditRole(u.role);
    setEditExpiresAt(u.expiresAt);
    setEditNotes(u.notes);
  };

  const handleEditPlanChange = (nextPlan: PlanTier) => {
    setEditPlan(nextPlan);
    const def = PLAN_DEFINITIONS[nextPlan].defaultChannelLimit;
    if (def === -1) {
      setEditUnlimited(true);
    } else {
      setEditUnlimited(false);
      setEditChannelLimit(String(def));
    }
  };

  const openInviteModal = () => {
    const defPlan = settings.defaultPlan || 'solo';
    const defLimit = PLAN_DEFINITIONS[defPlan].defaultChannelLimit;
    setInvEmail('');
    setInvName('');
    setInvPlan(defPlan);
    setInvUnlimited(defLimit === -1);
    setInvChannelLimit(defLimit === -1 ? '10' : String(defLimit));
    setInvExpiresAt(settings.defaultTrialDays > 0 ? addDaysIsoDate(settings.defaultTrialDays) : '');
    setInvNotes('');
    setInviteOpen(true);
  };

  const handleInvitePlanChange = (nextPlan: PlanTier) => {
    setInvPlan(nextPlan);
    const def = PLAN_DEFINITIONS[nextPlan].defaultChannelLimit;
    if (def === -1) {
      setInvUnlimited(true);
    } else {
      setInvUnlimited(false);
      setInvChannelLimit(String(def));
    }
  };

  const handleQuickStatusToggle = async (target: UserAccount, nextStatus: UserStatus) => {
    if (!authUser) return;
    if (
      nextStatus === 'active' &&
      getEffectiveStatus(target) !== 'active' &&
      settings.maxActiveUsers > 0 &&
      stats.active >= settings.maxActiveUsers
    ) {
      setErrorMsg(
        `Active user cap (${settings.maxActiveUsers}) reached. Increase Max Active Users in Platform Rules first.`
      );
      return;
    }
    setBusyUid(target.uid);
    setErrorMsg(null);
    try {
      const expiresAt =
        nextStatus === 'active' &&
        target.status === 'pending' &&
        !target.expiresAt &&
        settings.defaultTrialDays > 0
          ? addDaysIsoDate(settings.defaultTrialDays)
          : target.expiresAt;
      await updateUserByAdmin(target, { status: nextStatus, expiresAt }, authUser.uid);
      setUsers((prev) =>
        prev.map((u) => (u.uid === target.uid ? { ...u, status: nextStatus, expiresAt } : u))
      );
      showNotice(
        nextStatus === 'active'
          ? `${target.email} is now active.`
          : `${target.email} access paused.`
      );
    } catch (err) {
      setErrorMsg(formatFriendlyFirestoreError(err));
    } finally {
      setBusyUid(null);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !editingUser) return;
    const numericLimit = editUnlimited
      ? -1
      : Math.max(1, Math.min(100, Number.parseInt(editChannelLimit, 10) || 1));

    setSavingEdit(true);
    setErrorMsg(null);
    try {
      await updateUserByAdmin(
        editingUser,
        {
          displayName: editDisplayName.trim(),
          plan: editPlan,
          channelLimit: numericLimit,
          status: editStatus,
          role: editRole,
          expiresAt: editExpiresAt.trim(),
          notes: editNotes.trim(),
        },
        authUser.uid
      );
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === editingUser.uid
            ? {
                ...u,
                displayName: editDisplayName.trim(),
                plan: editPlan,
                channelLimit: numericLimit,
                status: isSuperAdminEmail(u.email) ? 'active' : editStatus,
                role:
                  isSuperAdminEmail(u.email)
                    ? 'admin'
                    : u.uid === authUser.uid
                      ? u.role
                      : editRole,
                expiresAt: editExpiresAt.trim(),
                notes: editNotes.trim(),
              }
            : u
        )
      );
      showNotice(`Updated ${editingUser.email}.`);
      setEditingUser(null);
    } catch (err) {
      setErrorMsg(formatFriendlyFirestoreError(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;
    const cleanEmail = invEmail.trim().toLowerCase();
    if (!isValidEmailAddress(cleanEmail)) {
      setErrorMsg('Please enter a valid customer Google email address.');
      return;
    }
    if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      setErrorMsg('This email is already registered. Edit their account in the Users list instead.');
      return;
    }
    const numericLimit = invUnlimited
      ? -1
      : Math.max(1, Math.min(100, Number.parseInt(invChannelLimit, 10) || 1));

    setSavingInvite(true);
    setErrorMsg(null);
    try {
      const created = await createInviteByAdmin(authUser.uid, {
        email: cleanEmail,
        displayName: invName.trim(),
        plan: invPlan,
        channelLimit: numericLimit,
        expiresAt: invExpiresAt.trim(),
        notes: invNotes.trim(),
      });
      setInvites((prev) => [created, ...prev]);
      setInviteOpen(false);
      setSubTab('invites');
      showNotice(`Pre-approved ${cleanEmail} on ${PLAN_DEFINITIONS[invPlan].label}.`);
    } catch (err) {
      setErrorMsg(formatFriendlyFirestoreError(err));
    } finally {
      setSavingInvite(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;
    setSavingSettings(true);
    setErrorMsg(null);
    try {
      const saved = await savePlatformSettings(authUser.uid, {
        requireApproval: settingsDraft.requireApproval,
        maxActiveUsers: settingsDraft.maxActiveUsers,
        defaultTrialDays: settingsDraft.defaultTrialDays,
        defaultPlan: settingsDraft.defaultPlan,
      });
      setSettings(saved);
      setSettingsDraft(saved);
      setSettingsOpen(false);
      showNotice('Platform access rules saved.');
    } catch (err) {
      setErrorMsg(formatFriendlyFirestoreError(err));
    } finally {
      setSavingSettings(false);
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!authUser || !confirmDeleteUser) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteUserByAdmin(confirmDeleteUser, authUser.uid);
      setUsers((prev) => prev.filter((u) => u.uid !== confirmDeleteUser.uid));
      showNotice(`Removed ${confirmDeleteUser.email}.`);
      setConfirmDeleteUser(null);
    } catch (err) {
      setErrorMsg(formatFriendlyFirestoreError(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmDeleteInvite = async () => {
    if (!confirmDeleteInvite) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteInviteByAdmin(confirmDeleteInvite.inviteId);
      setInvites((prev) => prev.filter((i) => i.inviteId !== confirmDeleteInvite.inviteId));
      showNotice(`Deleted invite for ${confirmDeleteInvite.email}.`);
      setConfirmDeleteInvite(null);
    } catch (err) {
      setErrorMsg(formatFriendlyFirestoreError(err));
    } finally {
      setDeleting(false);
    }
  };

  // Prompt admin Google login if unlocked via Studio password but not signed in to Firebase yet
  if (!authUser) {
    return (
      <div className="mx-auto max-w-lg py-10 sm:py-16">
        <div className="space-y-5 rounded-2xl border border-blue-200 bg-white p-7 text-center shadow-sm sm:p-9">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-xl font-extrabold text-blue-950">
              Sign in as Admin to Manage Users
            </h1>
            <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
              Connect your admin Google account (
              <span className="font-mono font-semibold text-blue-900">{SUPER_ADMIN_EMAIL}</span>
              ) to approve customers, assign plans and channel limits, set expiry dates, and configure user caps.
            </p>
          </div>
          <GoogleSignInButton
            onClick={() => void onSignIn()}
            disabled={signingIn}
            label={signingIn ? 'Signing in...' : 'Sign in with Google'}
            className="mx-auto"
          />
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-lg py-12">
        <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-7 text-center">
          <h1 className="font-display text-lg font-extrabold text-blue-950">
            Admin Access Required
          </h1>
          <p className="text-xs leading-relaxed text-slate-700">
            Signed in as <span className="font-mono font-semibold">{authUser.email}</span> (
            {currentAccount ? PLAN_DEFINITIONS[currentAccount.plan].label : 'Standard User'}). Only administrators can view and edit user accounts.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1260px] space-y-6 pb-8">
      {/* Header Row */}
      <div className="flex flex-col justify-between gap-4 border-b border-blue-100 pb-5 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <Users className="h-6 w-6 text-blue-600" />
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-blue-950">
              Admin User Management
            </h1>
          </div>
          <p className="text-xs text-slate-600 sm:text-sm">
            Approve accounts, assign Solo / Growth / Agency plans, control YouTube channel limits, and manage renewal dates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openInviteModal}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-4 py-2 text-xs font-bold text-white shadow-sm shadow-orange-500/25 transition-all hover:from-orange-400 hover:to-orange-500"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Pre-Approve Customer</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSettingsDraft(settings);
              setSettingsOpen((prev) => !prev);
            }}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              settingsOpen
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-blue-200 bg-white text-blue-900 hover:bg-blue-50'
            }`}
          >
            <Settings2 className="h-3.5 w-3.5" />
            <span>Platform Rules</span>
          </button>
          <button
            type="button"
            onClick={() => void loadAdminData()}
            disabled={loading}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-xs font-semibold text-blue-900 transition-colors hover:bg-blue-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Feedback alerts */}
      {errorMsg && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-orange-300 bg-orange-50 px-4 py-3 text-xs font-medium text-orange-900"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg(null)} aria-label="Dismiss error">
            <X className="h-4 w-4 text-orange-700" />
          </button>
        </div>
      )}

      {noticeMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-semibold text-blue-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-blue-100 bg-white p-4 sm:p-5">
          <p className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
            Total Users
          </p>
          <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-blue-950">
            {stats.total}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {settings.requireApproval ? 'Admin approval ON' : 'Open self-signup ON'}
          </p>
        </div>

        <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 sm:p-5">
          <p className="text-[11px] font-bold tracking-wide text-blue-700 uppercase">
            Active Accounts
          </p>
          <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-blue-700">
            {stats.active}
            {settings.maxActiveUsers > 0 && (
              <span className="ml-1 text-base font-bold text-slate-500">
                / {settings.maxActiveUsers}
              </span>
            )}
          </p>
          <p className={`mt-1 text-xs ${capReached ? 'font-bold text-orange-600' : 'text-slate-600'}`}>
            {settings.maxActiveUsers > 0
              ? capReached
                ? 'Active user cap reached'
                : `${settings.maxActiveUsers - stats.active} slots left`
              : 'Unlimited active cap'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setSubTab('users');
            setStatusFilter((prev) => (prev === 'pending' ? 'all' : 'pending'));
          }}
          className={`rounded-2xl border p-4 text-left transition-colors sm:p-5 ${
            stats.pending > 0
              ? 'border-amber-300 bg-amber-50/80 hover:border-orange-400'
              : 'border-blue-100 bg-white hover:border-blue-200'
          }`}
        >
          <p className="text-[11px] font-bold tracking-wide text-orange-600 uppercase">
            Pending Approval
          </p>
          <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-orange-600">
            {stats.pending}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            {stats.pending > 0
              ? 'Click to filter waiting signups'
              : `${stats.suspended} paused · ${stats.expired} expired`}
          </p>
        </button>

        <div className="rounded-2xl border border-blue-100 bg-white p-4 sm:p-5">
          <p className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
            Pending Invites
          </p>
          <p className="mt-1 font-display text-3xl font-extrabold tabular-nums text-amber-600">
            {stats.pendingInvites}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Pre-approved emails awaiting login
          </p>
        </div>
      </div>

      {/* Pending Approval Action Queue */}
      {pendingUsers.length > 0 && (
        <div className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50/70 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-orange-600" />
              <h2 className="font-display text-sm font-extrabold text-blue-950">
                New User Approval Requests ({pendingUsers.length})
              </h2>
            </div>
            <span className="text-[11px] font-medium text-amber-900">
              New signups stay locked until you approve them
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {pendingUsers.map((u) => {
              const isBusy = busyUid === u.uid;
              return (
                <div
                  key={u.uid}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-white p-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-blue-950">
                      {u.displayName || 'New Creator'}
                    </p>
                    <p className="truncate font-mono text-[11px] text-slate-600">
                      {u.email}
                    </p>
                    <p className="mt-0.5 text-[10px] text-slate-400">
                      Requested {formatShortDate(u.createdAt)}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleQuickStatusToggle(u, 'active')}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
                    >
                      <UserCheck className="h-3 w-3" />
                      <span>{isBusy ? 'Approving...' : 'Approve'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        openEditModal(u);
                        setEditStatus('active');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-blue-900 hover:bg-blue-50"
                    >
                      <Pencil className="h-3 w-3" />
                      <span>Plan &amp; Approve</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmDeleteUser(u)}
                      aria-label={`Reject ${u.email}`}
                      title="Reject / Remove request"
                      className="inline-flex items-center justify-center rounded-lg border border-orange-200 bg-white p-1.5 text-orange-600 hover:bg-orange-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Collapsible Platform Rules Panel */}
      {settingsOpen && (
        <form
          onSubmit={handleSaveSettings}
          className="space-y-4 rounded-2xl border border-blue-200 bg-gradient-to-br from-blue-50/80 to-amber-50/50 p-5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-extrabold text-blue-950">
                Platform Access &amp; Signup Rules
              </h2>
              <p className="text-xs text-slate-600">
                Control how new YouTubers get access when they sign in with Google for the first time.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-blue-950"
              aria-label="Close platform rules"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-blue-200 bg-white p-3.5">
              <input
                type="checkbox"
                checked={settingsDraft.requireApproval}
                onChange={(e) =>
                  setSettingsDraft((prev) => ({ ...prev, requireApproval: e.target.checked }))
                }
                className="mt-1 h-4 w-4 rounded accent-blue-600"
              />
              <div>
                <span className="block text-xs font-bold text-blue-950">
                  Require Admin Approval
                </span>
                <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
                  New uninvited signups wait in Pending until you approve them.
                </span>
              </div>
            </label>

            <div className="rounded-xl border border-blue-200 bg-white p-3.5">
              <label
                htmlFor="cfg-max-users"
                className="block text-xs font-bold text-blue-950"
              >
                Max Active Users (0 = unlimited)
              </label>
              <input
                id="cfg-max-users"
                type="number"
                min={0}
                max={100000}
                value={settingsDraft.maxActiveUsers}
                onChange={(e) =>
                  setSettingsDraft((prev) => ({
                    ...prev,
                    maxActiveUsers: Math.max(0, Number.parseInt(e.target.value, 10) || 0),
                  }))
                }
                className="mt-1.5 w-full rounded-lg border border-blue-200 bg-blue-50/40 px-3 py-1.5 font-mono text-xs font-semibold text-blue-950 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="rounded-xl border border-blue-200 bg-white p-3.5">
              <label
                htmlFor="cfg-trial-days"
                className="block text-xs font-bold text-blue-950"
              >
                Default Trial Days (0 = none)
              </label>
              <input
                id="cfg-trial-days"
                type="number"
                min={0}
                max={365}
                value={settingsDraft.defaultTrialDays}
                onChange={(e) =>
                  setSettingsDraft((prev) => ({
                    ...prev,
                    defaultTrialDays: Math.max(0, Math.min(365, Number.parseInt(e.target.value, 10) || 0)),
                  }))
                }
                className="mt-1.5 w-full rounded-lg border border-blue-200 bg-blue-50/40 px-3 py-1.5 font-mono text-xs font-semibold text-blue-950 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="rounded-xl border border-blue-200 bg-white p-3.5">
              <label
                htmlFor="cfg-default-plan"
                className="block text-xs font-bold text-blue-950"
              >
                Default Invite Plan
              </label>
              <select
                id="cfg-default-plan"
                value={settingsDraft.defaultPlan}
                onChange={(e) =>
                  setSettingsDraft((prev) => ({
                    ...prev,
                    defaultPlan: e.target.value as PlanTier,
                  }))
                }
                className="mt-1.5 w-full rounded-lg border border-blue-200 bg-blue-50/40 px-2.5 py-1.5 text-xs font-semibold text-blue-950 focus:border-blue-600 focus:bg-white focus:outline-none"
              >
                <option value="solo">Solo Creator (1 ch)</option>
                <option value="growth">Growth Channel (5 ch)</option>
                <option value="agency">Agency / Network (∞)</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="rounded-xl border border-blue-200 bg-white px-4 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{savingSettings ? 'Saving...' : 'Save Rules'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Sub-Tabs + Search & Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="inline-flex self-start rounded-xl border border-blue-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setSubTab('users')}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
              subTab === 'users'
                ? 'bg-blue-600 text-white'
                : 'text-blue-900 hover:bg-blue-50'
            }`}
          >
            Registered Users ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('invites')}
            className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
              subTab === 'invites'
                ? 'bg-orange-500 text-white'
                : 'text-blue-900 hover:bg-amber-50'
            }`}
          >
            Pre-Approved Invites ({invites.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 sm:flex-initial">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-blue-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, note..."
              className="w-full rounded-xl border border-blue-200 bg-white py-2 pr-3 pl-8 text-xs text-blue-950 placeholder-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          {subTab === 'users' && (
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="rounded-xl border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-950 focus:border-blue-600 focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="pending">Pending Approval</option>
              <option value="suspended">Suspended</option>
              <option value="expired">Expired</option>
            </select>
          )}

          <select
            aria-label="Filter by plan"
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value as PlanFilter)}
            className="rounded-xl border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-950 focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All Plans</option>
            <option value="solo">Solo Creator</option>
            <option value="growth">Growth Channel</option>
            <option value="agency">Agency / Network</option>
          </select>
        </div>
      </div>

      {/* REGISTERED USERS LIST */}
      {subTab === 'users' ? (
        loading && users.length === 0 ? (
          <div className="rounded-2xl border border-blue-100 bg-white p-12 text-center text-sm text-slate-500">
            Loading registered users...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-blue-200 bg-white p-12 text-center space-y-2">
            <Users className="mx-auto h-9 w-9 text-blue-400" />
            <p className="font-display text-sm font-bold text-blue-950">No matching users</p>
            <p className="text-xs text-slate-500">
              Try adjusting your search or filter, or click Pre-Approve Customer to add a buyer ahead of time.
            </p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-blue-200/80 bg-white shadow-xs">
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-blue-100 bg-blue-50/60 text-[11px] font-bold tracking-wide text-blue-900 uppercase">
                    <th className="px-5 py-3.5">User</th>
                    <th className="px-4 py-3.5">Plan &amp; Limit</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-4 py-3.5">Expiry / Renewal</th>
                    <th className="px-4 py-3.5">Last Login</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-blue-100">
                  {filteredUsers.map((u) => {
                    const eff = getEffectiveStatus(u);
                    const isSelf = u.uid === authUser.uid;
                    const isSuper = isSuperAdminEmail(u.email);
                    const isBusy = busyUid === u.uid;
                    const planInfo = PLAN_DEFINITIONS[u.plan];

                    return (
                      <tr key={u.uid} className="transition-colors hover:bg-blue-50/30">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            {u.photoURL ? (
                              <img
                                src={u.photoURL}
                                alt={u.displayName || u.email}
                                referrerPolicy="no-referrer"
                                className="h-8 w-8 shrink-0 rounded-full border border-blue-200 object-cover"
                              />
                            ) : (
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 font-display text-xs font-bold text-blue-700">
                                {(u.displayName || u.email || 'U').charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate font-bold text-blue-950">
                                  {u.displayName || 'Creator'}
                                </span>
                                {u.role === 'admin' && (
                                  <span className="font-mono text-[10px] font-bold text-orange-600 uppercase">
                                    · {isSuper ? 'Super Admin' : 'Admin'}
                                  </span>
                                )}
                                {isSelf && (
                                  <span className="text-[10px] font-semibold text-blue-600">
                                    (You)
                                  </span>
                                )}
                              </div>
                              <p className="truncate font-mono text-[11px] text-slate-500">
                                {u.email}
                              </p>
                              {u.notes && (
                                <p className="mt-0.5 max-w-[260px] truncate text-[11px] text-amber-700">
                                  Note: {u.notes}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-4">
                          <p className="font-bold text-blue-950">{planInfo.label}</p>
                          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-600">
                            {u.connectedChannelsCount} /{' '}
                            {u.channelLimit === -1 ? '∞' : u.channelLimit} ch
                          </p>
                        </td>

                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              eff === 'active'
                                ? 'text-blue-700'
                                : eff === 'pending'
                                  ? 'text-amber-600'
                                  : eff === 'expired'
                                    ? 'text-orange-600'
                                    : 'text-slate-500'
                            }`}
                          >
                            {eff === 'active' ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : eff === 'pending' ? (
                              <Clock className="h-3.5 w-3.5" />
                            ) : (
                              <PauseCircle className="h-3.5 w-3.5" />
                            )}
                            <span className="capitalize">{eff}</span>
                          </span>
                        </td>

                        <td className="px-4 py-4 font-mono tabular-nums text-slate-700">
                          {u.expiresAt ? (
                            <span className={eff === 'expired' ? 'font-bold text-orange-600' : ''}>
                              {u.expiresAt}
                            </span>
                          ) : (
                            <span className="text-slate-400">No expiry</span>
                          )}
                        </td>

                        <td className="px-4 py-4 text-slate-600 tabular-nums">
                          {formatShortDate(u.lastLoginAt)}
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-1.5">
                            {!isSuper && u.status === 'pending' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleQuickStatusToggle(u, 'active')}
                                className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
                              >
                                <UserCheck className="h-3 w-3" />
                                <span>Approve</span>
                              </button>
                            )}
                            {!isSuper && u.status === 'active' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleQuickStatusToggle(u, 'suspended')}
                                title="Pause account access"
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-orange-700 transition-colors hover:bg-amber-100 disabled:opacity-50"
                              >
                                <PauseCircle className="h-3 w-3" />
                                <span>Pause</span>
                              </button>
                            )}
                            {!isSuper && u.status === 'suspended' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleQuickStatusToggle(u, 'active')}
                                title="Restore account access"
                                className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-semibold text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-50"
                              >
                                <PlayCircle className="h-3 w-3" />
                                <span>Restore</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-blue-900 transition-colors hover:bg-blue-50"
                            >
                              <Pencil className="h-3 w-3" />
                              <span>Edit</span>
                            </button>
                            {!isSelf && !isSuper && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUser(u)}
                                aria-label={`Delete ${u.email}`}
                                className="inline-flex items-center justify-center rounded-lg border border-orange-200 bg-white p-1.5 text-orange-600 transition-colors hover:bg-orange-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Stacked Cards */}
            <div className="divide-y divide-blue-100 md:hidden">
              {filteredUsers.map((u) => {
                const eff = getEffectiveStatus(u);
                const isSelf = u.uid === authUser.uid;
                const isSuper = isSuperAdminEmail(u.email);
                const isBusy = busyUid === u.uid;
                const planInfo = PLAN_DEFINITIONS[u.plan];

                return (
                  <div key={u.uid} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-display text-sm font-bold text-blue-950">
                          {u.displayName || 'Creator'}{' '}
                          {u.role === 'admin' && (
                            <span className="font-mono text-[10px] text-orange-600 uppercase">
                              · {isSuper ? 'Super Admin' : 'Admin'}
                            </span>
                          )}
                        </p>
                        <p className="truncate font-mono text-[11px] text-slate-500">{u.email}</p>
                      </div>
                      <span
                        className={`shrink-0 text-xs font-bold capitalize ${
                          eff === 'active'
                            ? 'text-blue-700'
                            : eff === 'pending'
                              ? 'text-amber-600'
                              : eff === 'expired'
                                ? 'text-orange-600'
                                : 'text-slate-500'
                        }`}
                      >
                        {eff}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="font-semibold text-blue-900">{planInfo.label}</span>
                      <span className="font-mono tabular-nums">
                        {u.connectedChannelsCount}/{u.channelLimit === -1 ? '∞' : u.channelLimit} ch
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Calendar className="h-3 w-3 text-orange-500" />
                        {u.expiresAt || 'No expiry'}
                      </span>
                    </div>

                    {u.notes && (
                      <p className="text-[11px] text-amber-800">Note: {u.notes}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {!isSuper && u.status === 'pending' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleQuickStatusToggle(u, 'active')}
                          className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white"
                        >
                          Approve
                        </button>
                      )}
                      {!isSuper && u.status === 'active' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleQuickStatusToggle(u, 'suspended')}
                          className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-orange-700"
                        >
                          Pause
                        </button>
                      )}
                      {!isSuper && u.status === 'suspended' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleQuickStatusToggle(u, 'active')}
                          className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700"
                        >
                          Restore
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditModal(u)}
                        className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-900"
                      >
                        Edit Plan
                      </button>
                      {!isSelf && !isSuper && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUser(u)}
                          className="rounded-lg border border-orange-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-orange-600"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )
      ) : /* PRE-APPROVED INVITES LIST */
      filteredInvites.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-blue-200 bg-white p-12 text-center space-y-3">
          <UserPlus className="mx-auto h-9 w-9 text-orange-400" />
          <p className="font-display text-sm font-bold text-blue-950">
            No pre-approved customer invites yet
          </p>
          <p className="mx-auto max-w-md text-xs text-slate-500">
            Add a paying YouTuber&rsquo;s Google email before they log in. The moment they sign in with Google, they&rsquo;ll automatically unlock their assigned plan and channel limit.
          </p>
          <button
            type="button"
            onClick={openInviteModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-orange-500 px-4 py-2 text-xs font-bold text-white hover:bg-orange-600"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Pre-Approve Customer</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredInvites.map((inv) => {
            const planInfo = PLAN_DEFINITIONS[inv.plan];
            return (
              <div
                key={inv.inviteId}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-blue-100 bg-white p-5 shadow-xs"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-bold text-blue-950">
                        {inv.displayName || inv.email}
                      </p>
                      <p className="truncate font-mono text-[11px] text-slate-500">{inv.email}</p>
                    </div>
                    <span
                      className={`shrink-0 text-[11px] font-bold uppercase ${
                        inv.status === 'claimed' ? 'text-blue-600' : 'text-orange-600'
                      }`}
                    >
                      {inv.status}
                    </span>
                  </div>
                  <div className="space-y-1 border-t border-blue-100 pt-2.5 text-xs text-slate-700">
                    <p>
                      <span className="text-slate-500">Plan:</span>{' '}
                      <span className="font-bold text-blue-950">{planInfo.label}</span> (
                      {formatChannelLimitLabel(inv.channelLimit)})
                    </p>
                    <p className="font-mono tabular-nums">
                      <span className="font-sans text-slate-500">Expiry:</span>{' '}
                      {inv.expiresAt || 'No expiry'}
                    </p>
                    {inv.notes && (
                      <p className="text-[11px] text-amber-800">Note: {inv.notes}</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-blue-100 pt-3 text-[11px] text-slate-500">
                  <span>Added {formatShortDate(inv.createdAt)}</span>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteInvite(inv)}
                    className="inline-flex items-center gap-1 rounded-lg border border-orange-200 px-2.5 py-1 font-semibold text-orange-600 hover:bg-orange-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* EDIT USER MODAL */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-blue-950/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-user-title"
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg space-y-4 rounded-2xl border border-blue-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-blue-100 pb-3">
              <div className="min-w-0">
                <h2
                  id="edit-user-title"
                  className="font-display text-lg font-extrabold text-blue-950"
                >
                  Edit User Access
                </h2>
                <p className="truncate font-mono text-xs text-slate-500">{editingUser.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded-lg p-1 text-slate-400 hover:text-blue-950"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-blue-950">Display Name</label>
                <input
                  type="text"
                  maxLength={120}
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  className="w-full rounded-xl border border-blue-200 bg-blue-50/30 px-3 py-2 text-xs text-blue-950 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-blue-950">Account Status</label>
                <select
                  value={editStatus}
                  disabled={isSuperAdminEmail(editingUser.email)}
                  onChange={(e) => setEditStatus(e.target.value as UserStatus)}
                  className="w-full rounded-xl border border-blue-200 bg-blue-50/30 px-3 py-2 text-xs font-semibold text-blue-950 focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-60"
                >
                  <option value="active">Active</option>
                  <option value="pending">Pending Approval</option>
                  <option value="suspended">Suspended / Paused</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-blue-950">Subscription Plan</label>
                <select
                  value={editPlan}
                  onChange={(e) => handleEditPlanChange(e.target.value as PlanTier)}
                  className="w-full rounded-xl border border-blue-200 bg-blue-50/30 px-3 py-2 text-xs font-semibold text-blue-950 focus:border-blue-600 focus:bg-white focus:outline-none"
                >
                  <option value="solo">Solo Creator (1 ch · ₹499/mo)</option>
                  <option value="growth">Growth Channel (5 ch · ₹1,299/mo)</option>
                  <option value="agency">Agency / Network (∞ · ₹2,999/mo)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-blue-950">Role</label>
                <select
                  value={editRole}
                  disabled={
                    isSuperAdminEmail(editingUser.email) || editingUser.uid === authUser.uid
                  }
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="w-full rounded-xl border border-blue-200 bg-blue-50/30 px-3 py-2 text-xs font-semibold text-blue-950 focus:border-blue-600 focus:bg-white focus:outline-none disabled:opacity-60"
                >
                  <option value="user">Customer / Creator</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-blue-100 bg-blue-50/40 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-blue-950">YouTube Channel Limit</span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-blue-800">
                  <input
                    type="checkbox"
                    checked={editUnlimited}
                    onChange={(e) => setEditUnlimited(e.target.checked)}
                    className="h-3.5 w-3.5 accent-blue-600"
                  />
                  <span>Unlimited</span>
                </label>
              </div>
              {!editUnlimited && (
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={editChannelLimit}
                  onChange={(e) => setEditChannelLimit(e.target.value)}
                  className="w-full rounded-lg border border-blue-200 bg-white px-3 py-1.5 font-mono text-xs font-semibold tabular-nums text-blue-950 focus:border-blue-600 focus:outline-none"
                />
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-blue-950">
                Trial / Subscription Expiry Date
              </label>
              <input
                type="date"
                value={editExpiresAt}
                onChange={(e) => setEditExpiresAt(e.target.value)}
                className="w-full rounded-xl border border-blue-200 bg-blue-50/30 px-3 py-2 font-mono text-xs text-blue-950 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => setEditExpiresAt(addDaysIsoDate(settings.defaultTrialDays || 7))}
                  className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-blue-950 hover:bg-amber-100"
                >
                  +{settings.defaultTrialDays || 7}d Trial
                </button>
                <button
                  type="button"
                  onClick={() => setEditExpiresAt(addDaysIsoDate(30))}
                  className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100"
                >
                  +30 Days
                </button>
                <button
                  type="button"
                  onClick={() => setEditExpiresAt(addDaysIsoDate(365))}
                  className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100"
                >
                  +1 Year
                </button>
                <button
                  type="button"
                  onClick={() => setEditExpiresAt('')}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                >
                  No Expiry
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-blue-950">
                Admin Note (payment ref / internal note)
              </label>
              <input
                type="text"
                maxLength={500}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="e.g. Paid ₹1,299 via UPI · Ref #88412"
                className="w-full rounded-xl border border-blue-200 bg-blue-50/30 px-3 py-2 text-xs text-blue-950 placeholder-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-blue-100 pt-4">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded-xl border border-blue-200 bg-white px-4 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {savingEdit ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PRE-APPROVE CUSTOMER MODAL */}
      {inviteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-blue-950/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="invite-user-title"
        >
          <form
            onSubmit={handleCreateInvite}
            className="w-full max-w-lg space-y-4 rounded-2xl border border-blue-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-blue-100 pb-3">
              <div>
                <h2
                  id="invite-user-title"
                  className="font-display text-lg font-extrabold text-blue-950"
                >
                  Pre-Approve Customer Email
                </h2>
                <p className="text-xs text-slate-500">
                  When this customer signs in with Google, their paid plan activates automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:text-blue-950"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1 sm:col-span-2">
                <label className="block text-xs font-bold text-blue-950">
                  Customer Google Email <span className="text-orange-600">*</span>
                </label>
                <input
                  type="email"
                  required
                  maxLength={200}
                  value={invEmail}
                  onChange={(e) => setInvEmail(e.target.value)}
                  placeholder="creator@gmail.com"
                  className="w-full rounded-xl border border-blue-200 bg-blue-50/30 px-3 py-2 text-xs text-blue-950 placeholder-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-blue-950">Customer Name</label>
                <input
                  type="text"
                  maxLength={120}
                  value={invName}
                  onChange={(e) => setInvName(e.target.value)}
                  placeholder="e.g. Rohan Verma"
                  className="w-full rounded-xl border border-blue-200 bg-blue-50/30 px-3 py-2 text-xs text-blue-950 placeholder-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-blue-950">Assigned Plan</label>
                <select
                  value={invPlan}
                  onChange={(e) => handleInvitePlanChange(e.target.value as PlanTier)}
                  className="w-full rounded-xl border border-blue-200 bg-blue-50/30 px-3 py-2 text-xs font-semibold text-blue-950 focus:border-blue-600 focus:bg-white focus:outline-none"
                >
                  <option value="solo">Solo Creator (1 ch)</option>
                  <option value="growth">Growth Channel (5 ch)</option>
                  <option value="agency">Agency / Network (∞)</option>
                </select>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-blue-100 bg-blue-50/40 p-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-blue-950">YouTube Channel Limit</span>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-blue-800">
                  <input
                    type="checkbox"
                    checked={invUnlimited}
                    onChange={(e) => setInvUnlimited(e.target.checked)}
                    className="h-3.5 w-3.5 accent-blue-600"
                  />
                  <span>Unlimited</span>
                </label>
              </div>
              {!invUnlimited && (
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={invChannelLimit}
                  onChange={(e) => setInvChannelLimit(e.target.value)}
                  className="w-full rounded-lg border border-blue-200 bg-white px-3 py-1.5 font-mono text-xs font-semibold tabular-nums text-blue-950 focus:border-blue-600 focus:outline-none"
                />
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-blue-950">
                Expiry / Renewal Date (optional)
              </label>
              <input
                type="date"
                value={invExpiresAt}
                onChange={(e) => setInvExpiresAt(e.target.value)}
                className="w-full rounded-xl border border-blue-200 bg-blue-50/30 px-3 py-2 font-mono text-xs text-blue-950 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => setInvExpiresAt(addDaysIsoDate(7))}
                  className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-blue-950 hover:bg-amber-100"
                >
                  +7d Trial
                </button>
                <button
                  type="button"
                  onClick={() => setInvExpiresAt(addDaysIsoDate(30))}
                  className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100"
                >
                  +30 Days
                </button>
                <button
                  type="button"
                  onClick={() => setInvExpiresAt(addDaysIsoDate(365))}
                  className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-800 hover:bg-blue-100"
                >
                  +1 Year
                </button>
                <button
                  type="button"
                  onClick={() => setInvExpiresAt('')}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                >
                  No Expiry
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-blue-950">Note (optional)</label>
              <input
                type="text"
                maxLength={500}
                value={invNotes}
                onChange={(e) => setInvNotes(e.target.value)}
                placeholder="e.g. Annual Growth plan paid"
                className="w-full rounded-xl border border-blue-200 bg-blue-50/30 px-3 py-2 text-xs text-blue-950 placeholder-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-blue-100 pt-4">
              <button
                type="button"
                onClick={() => setInviteOpen(false)}
                className="rounded-xl border border-blue-200 bg-white px-4 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingInvite}
                className="rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-2 text-xs font-bold text-white hover:from-orange-400 hover:to-orange-500 disabled:opacity-60"
              >
                {savingInvite ? 'Saving...' : 'Save Pre-Approval'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DELETE USER CONFIRM DIALOG */}
      {confirmDeleteUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-blue-950/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm space-y-4 rounded-2xl border border-orange-200 bg-white p-6 shadow-2xl">
            <h2 className="font-display text-base font-extrabold text-blue-950">
              Remove User Account?
            </h2>
            <p className="text-xs leading-relaxed text-slate-600">
              Remove <span className="font-mono font-semibold text-blue-950">{confirmDeleteUser.email}</span> from TubeWave Studio? If they sign in again later, they will be treated as a new signup.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteUser(null)}
                className="rounded-xl border border-blue-200 bg-white px-4 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDeleteUser()}
                className="rounded-xl bg-orange-600 px-4 py-2 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-60"
              >
                {deleting ? 'Removing...' : 'Remove User'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE INVITE CONFIRM DIALOG */}
      {confirmDeleteInvite && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-blue-950/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm space-y-4 rounded-2xl border border-orange-200 bg-white p-6 shadow-2xl">
            <h2 className="font-display text-base font-extrabold text-blue-950">
              Delete Pre-Approval Invite?
            </h2>
            <p className="text-xs leading-relaxed text-slate-600">
              Delete the invite for{' '}
              <span className="font-mono font-semibold text-blue-950">
                {confirmDeleteInvite.email}
              </span>
              ?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteInvite(null)}
                className="rounded-xl border border-blue-200 bg-white px-4 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDeleteInvite()}
                className="rounded-xl bg-orange-600 px-4 py-2 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Delete Invite'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
