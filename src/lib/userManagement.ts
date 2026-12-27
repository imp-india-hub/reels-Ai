import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';

export const SUPER_ADMIN_EMAIL = 'impressionschoolsindia@gmail.com';

export type UserRole = 'admin' | 'user';
export type UserStatus = 'active' | 'pending' | 'suspended';
export type PlanTier = 'solo' | 'growth' | 'agency';

export interface PlanDefinition {
  id: PlanTier;
  label: string;
  shortLabel: string;
  defaultChannelLimit: number; // -1 = unlimited
  priceHintInr: string;
  priceHintUsd: string;
}

export const PLAN_DEFINITIONS: Record<PlanTier, PlanDefinition> = {
  solo: {
    id: 'solo',
    label: 'Solo Creator',
    shortLabel: 'Solo',
    defaultChannelLimit: 1,
    priceHintInr: '₹499/mo',
    priceHintUsd: '$9/mo',
  },
  growth: {
    id: 'growth',
    label: 'Growth Channel',
    shortLabel: 'Growth',
    defaultChannelLimit: 5,
    priceHintInr: '₹1,299/mo',
    priceHintUsd: '$24/mo',
  },
  agency: {
    id: 'agency',
    label: 'Agency / Network',
    shortLabel: 'Agency',
    defaultChannelLimit: -1,
    priceHintInr: '₹2,999/mo',
    priceHintUsd: '$59/mo',
  },
};

export interface UserAccount {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  role: UserRole;
  status: UserStatus;
  plan: PlanTier;
  channelLimit: number; // -1 = unlimited, otherwise 1..100
  connectedChannelsCount: number;
  expiresAt: string; // '' or YYYY-MM-DD
  notes: string;
  inviteId: string;
  createdAt: string | null;
  updatedAt: string | null;
  lastLoginAt: string | null;
}

export interface PlatformSettings {
  requireApproval: boolean;
  maxActiveUsers: number; // 0 = unlimited
  defaultTrialDays: number;
  defaultPlan: PlanTier;
  updatedBy: string;
  updatedAt: string | null;
}

export interface UserInvite {
  inviteId: string;
  email: string;
  displayName: string;
  plan: PlanTier;
  channelLimit: number;
  expiresAt: string;
  notes: string;
  status: 'pending' | 'claimed';
  claimedByUid: string;
  createdBy: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  requireApproval: true,
  maxActiveUsers: 0,
  defaultTrialDays: 7,
  defaultPlan: 'solo',
  updatedBy: '',
  updatedAt: null,
};

const DATE_PATTERN = /^(|[0-9]{4}-[0-9]{2}-[0-9]{2})$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clampString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizePhotoUrl(url: unknown): string {
  const clean = clampString(url, 500);
  return clean.startsWith('https://') ? clean : '';
}

export function sanitizeDateInput(value: unknown): string {
  const clean = clampString(value, 10);
  return DATE_PATTERN.test(clean) ? clean : '';
}

export function sanitizeChannelLimit(value: unknown, fallbackPlan: PlanTier): number {
  const num = typeof value === 'number' ? Math.trunc(value) : Number.parseInt(String(value), 10);
  if (num === -1) return -1;
  if (Number.isFinite(num) && num >= 1 && num <= 100) return num;
  return PLAN_DEFINITIONS[fallbackPlan].defaultChannelLimit;
}

export function isValidEmailAddress(email: string): boolean {
  const clean = email.trim().toLowerCase();
  return clean.length >= 3 && clean.length <= 200 && EMAIL_PATTERN.test(clean);
}

export function isSuperAdminEmail(email: string | null | undefined): boolean {
  return (email ?? '').trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}

export function addDaysIsoDate(days: number): string {
  const dt = new Date();
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function isAccountExpired(account: Pick<UserAccount, 'expiresAt' | 'role'>): boolean {
  if (account.role === 'admin') return false;
  if (!account.expiresAt || !DATE_PATTERN.test(account.expiresAt)) return false;
  const todayUtc = new Date().toISOString().slice(0, 10);
  return account.expiresAt < todayUtc;
}

export function formatChannelLimitLabel(limitVal: number): string {
  return limitVal === -1 ? 'Unlimited' : `${limitVal} ${limitVal === 1 ? 'channel' : 'channels'}`;
}

function timestampToIso(value: unknown): string | null {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  ) {
    try {
      return ((value as { toDate: () => Date }).toDate()).toISOString();
    } catch {
      return null;
    }
  }
  return typeof value === 'string' ? value : null;
}

function parseUserAccount(id: string, data: Record<string, unknown>): UserAccount {
  const plan: PlanTier =
    data.plan === 'growth' || data.plan === 'agency' ? data.plan : 'solo';
  const role: UserRole = data.role === 'admin' ? 'admin' : 'user';
  const status: UserStatus =
    data.status === 'pending' || data.status === 'suspended' ? data.status : 'active';
  return {
    uid: typeof data.uid === 'string' ? data.uid : id,
    email: typeof data.email === 'string' ? data.email : '',
    displayName: typeof data.displayName === 'string' ? data.displayName : '',
    photoURL: typeof data.photoURL === 'string' ? data.photoURL : '',
    role,
    status,
    plan,
    channelLimit: sanitizeChannelLimit(data.channelLimit, plan),
    connectedChannelsCount:
      typeof data.connectedChannelsCount === 'number' && data.connectedChannelsCount >= 0
        ? Math.trunc(data.connectedChannelsCount)
        : 0,
    expiresAt: sanitizeDateInput(data.expiresAt),
    notes: typeof data.notes === 'string' ? data.notes : '',
    inviteId: typeof data.inviteId === 'string' ? data.inviteId : '',
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
    lastLoginAt: timestampToIso(data.lastLoginAt),
  };
}

function parseUserInvite(id: string, data: Record<string, unknown>): UserInvite {
  const plan: PlanTier =
    data.plan === 'growth' || data.plan === 'agency' ? data.plan : 'solo';
  return {
    inviteId: typeof data.inviteId === 'string' ? data.inviteId : id,
    email: typeof data.email === 'string' ? data.email : '',
    displayName: typeof data.displayName === 'string' ? data.displayName : '',
    plan,
    channelLimit: sanitizeChannelLimit(data.channelLimit, plan),
    expiresAt: sanitizeDateInput(data.expiresAt),
    notes: typeof data.notes === 'string' ? data.notes : '',
    status: data.status === 'claimed' ? 'claimed' : 'pending',
    claimedByUid: typeof data.claimedByUid === 'string' ? data.claimedByUid : '',
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  const path = 'settings/platform';
  try {
    const snap = await getDoc(doc(db, 'settings', 'platform'));
    if (!snap.exists()) {
      return { ...DEFAULT_PLATFORM_SETTINGS };
    }
    const d = snap.data() as Record<string, unknown>;
    const defaultPlan: PlanTier =
      d.defaultPlan === 'growth' || d.defaultPlan === 'agency' ? d.defaultPlan : 'solo';
    return {
      requireApproval: typeof d.requireApproval === 'boolean' ? d.requireApproval : true,
      maxActiveUsers:
        typeof d.maxActiveUsers === 'number' && d.maxActiveUsers >= 0
          ? Math.min(100000, Math.trunc(d.maxActiveUsers))
          : 0,
      defaultTrialDays:
        typeof d.defaultTrialDays === 'number' && d.defaultTrialDays >= 0
          ? Math.min(365, Math.trunc(d.defaultTrialDays))
          : 7,
      defaultPlan,
      updatedBy: typeof d.updatedBy === 'string' ? d.updatedBy : '',
      updatedAt: timestampToIso(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function savePlatformSettings(
  adminUid: string,
  input: Pick<
    PlatformSettings,
    'requireApproval' | 'maxActiveUsers' | 'defaultTrialDays' | 'defaultPlan'
  >
): Promise<PlatformSettings> {
  const path = 'settings/platform';
  const payload = {
    requireApproval: Boolean(input.requireApproval),
    maxActiveUsers: Math.max(0, Math.min(100000, Math.trunc(Number(input.maxActiveUsers) || 0))),
    defaultTrialDays: Math.max(0, Math.min(365, Math.trunc(Number(input.defaultTrialDays) || 0))),
    defaultPlan:
      input.defaultPlan === 'growth' || input.defaultPlan === 'agency'
        ? input.defaultPlan
        : ('solo' as PlanTier),
    updatedBy: clampString(adminUid, 128),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, 'settings', 'platform');
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
    return {
      requireApproval: payload.requireApproval,
      maxActiveUsers: payload.maxActiveUsers,
      defaultTrialDays: payload.defaultTrialDays,
      defaultPlan: payload.defaultPlan,
      updatedBy: payload.updatedBy,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

const inFlightEnsure = new Map<string, Promise<UserAccount>>();

export function ensureUserAccount(
  user: User,
  connectedChannelsCount = 0
): Promise<UserAccount> {
  const uid = clampString(user.uid, 128);
  const existing = inFlightEnsure.get(uid);
  if (existing) return existing;

  const task = ensureUserAccountInternal(user, connectedChannelsCount).finally(() => {
    inFlightEnsure.delete(uid);
  });
  inFlightEnsure.set(uid, task);
  return task;
}

async function ensureUserAccountInternal(
  user: User,
  connectedChannelsCount = 0
): Promise<UserAccount> {
  const uid = clampString(user.uid, 128);
  const emailLower = clampString(user.email, 200).toLowerCase();
  const displayName = clampString(user.displayName || emailLower.split('@')[0] || 'Creator', 120);
  const photoURL = sanitizePhotoUrl(user.photoURL);
  const safeCount = Math.max(0, Math.min(1000, Math.trunc(connectedChannelsCount)));
  const userPath = `users/${uid}`;
  const userRef = doc(db, 'users', uid);

  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (existingSnap.exists()) {
    const current = parseUserAccount(existingSnap.id, existingSnap.data() as Record<string, unknown>);
    try {
      await updateDoc(userRef, {
        displayName: current.displayName || displayName,
        photoURL: photoURL || current.photoURL,
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }
    return {
      ...current,
      displayName: current.displayName || displayName,
      photoURL: photoURL || current.photoURL,
      lastLoginAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }

  // First-time registration
  if (isSuperAdminEmail(emailLower)) {
    const adminPayload = {
      uid,
      email: emailLower,
      displayName,
      photoURL,
      role: 'admin' as UserRole,
      status: 'active' as UserStatus,
      plan: 'agency' as PlanTier,
      channelLimit: -1,
      connectedChannelsCount: safeCount,
      expiresAt: '',
      notes: '',
      inviteId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
    };
    try {
      await setDoc(userRef, adminPayload);
      // Ensure default platform settings exist on first admin bootstrap
      const settingsRef = doc(db, 'settings', 'platform');
      const settingsSnap = await getDoc(settingsRef);
      if (!settingsSnap.exists()) {
        await setDoc(settingsRef, {
          requireApproval: true,
          maxActiveUsers: 0,
          defaultTrialDays: 7,
          defaultPlan: 'solo',
          updatedBy: uid,
          updatedAt: serverTimestamp(),
        });
      }
      const nowIso = new Date().toISOString();
      return {
        ...adminPayload,
        createdAt: nowIso,
        updatedAt: nowIso,
        lastLoginAt: nowIso,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
  }

  // Check if an admin pre-approved this customer's email via /invites
  let pendingInvite: UserInvite | null = null;
  try {
    const invQuery = query(
      collection(db, 'invites'),
      where('email', '==', emailLower),
      limit(5)
    );
    const invSnap = await getDocs(invQuery);
    for (const d of invSnap.docs) {
      const parsed = parseUserInvite(d.id, d.data() as Record<string, unknown>);
      if (parsed.status === 'pending') {
        pendingInvite = parsed;
        break;
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'invites');
  }

  if (pendingInvite) {
    const batch = writeBatch(db);
    const nowTs = serverTimestamp();
    const invitedPayload = {
      uid,
      email: emailLower,
      displayName: pendingInvite.displayName || displayName,
      photoURL,
      role: 'user' as UserRole,
      status: 'active' as UserStatus,
      plan: pendingInvite.plan,
      channelLimit: pendingInvite.channelLimit,
      connectedChannelsCount: safeCount,
      expiresAt: pendingInvite.expiresAt,
      notes: pendingInvite.notes,
      inviteId: pendingInvite.inviteId,
      createdAt: nowTs,
      updatedAt: nowTs,
      lastLoginAt: nowTs,
    };
    batch.set(userRef, invitedPayload);
    batch.update(doc(db, 'invites', pendingInvite.inviteId), {
      status: 'claimed',
      claimedByUid: uid,
      updatedAt: nowTs,
    });
    try {
      await batch.commit();
      const nowIso = new Date().toISOString();
      return {
        ...invitedPayload,
        createdAt: nowIso,
        updatedAt: nowIso,
        lastLoginAt: nowIso,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, userPath);
    }
  }

  // Standard self-registration: check platform approval policy (default locked/true)
  let requireApproval = true;
  try {
    const settingsSnap = await getDoc(doc(db, 'settings', 'platform'));
    if (settingsSnap.exists()) {
      requireApproval = settingsSnap.data()?.requireApproval !== false;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'settings/platform');
  }

  const newUserPayload = {
    uid,
    email: emailLower,
    displayName,
    photoURL,
    role: 'user' as UserRole,
    status: (requireApproval ? 'pending' : 'active') as UserStatus,
    plan: 'solo' as PlanTier,
    channelLimit: 1,
    connectedChannelsCount: safeCount,
    expiresAt: '',
    notes: '',
    inviteId: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    lastLoginAt: serverTimestamp(),
  };

  try {
    await setDoc(userRef, newUserPayload);
    const nowIso = new Date().toISOString();
    return {
      ...newUserPayload,
      createdAt: nowIso,
      updatedAt: nowIso,
      lastLoginAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, userPath);
  }
}

export function subscribeUserAccount(
  uid: string,
  onData: (account: UserAccount | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(parseUserAccount(snap.id, snap.data() as Record<string, unknown>));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped);
      }
    }
  );
}

export async function syncConnectedChannelsCount(
  uid: string,
  count: number
): Promise<void> {
  const safeCount = Math.max(0, Math.min(1000, Math.trunc(count)));
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      connectedChannelsCount: safeCount,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAllUsers(maxRows = 200): Promise<UserAccount[]> {
  const path = 'users';
  try {
    const q = query(
      collection(db, 'users'),
      orderBy('createdAt', 'desc'),
      limit(Math.max(1, Math.min(500, maxRows)))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => parseUserAccount(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateUserByAdmin(
  target: UserAccount,
  patch: {
    displayName?: string;
    role?: UserRole;
    status?: UserStatus;
    plan?: PlanTier;
    channelLimit?: number;
    expiresAt?: string;
    notes?: string;
  },
  actingAdminUid: string
): Promise<void> {
  const isTargetSuperAdmin = isSuperAdminEmail(target.email);
  const nextPlan: PlanTier =
    patch.plan === 'growth' || patch.plan === 'agency' || patch.plan === 'solo'
      ? patch.plan
      : target.plan;

  const nextRole: UserRole =
    isTargetSuperAdmin
      ? 'admin'
      : target.uid === actingAdminUid
        ? target.role
        : patch.role === 'admin' || patch.role === 'user'
          ? patch.role
          : target.role;

  const nextStatus: UserStatus =
    isTargetSuperAdmin
      ? 'active'
      : patch.status === 'active' || patch.status === 'pending' || patch.status === 'suspended'
        ? patch.status
        : target.status;

  const updateData = {
    displayName: clampString(
      patch.displayName !== undefined ? patch.displayName : target.displayName,
      120
    ),
    role: nextRole,
    status: nextStatus,
    plan: nextPlan,
    channelLimit:
      patch.channelLimit !== undefined
        ? sanitizeChannelLimit(patch.channelLimit, nextPlan)
        : target.channelLimit,
    expiresAt:
      patch.expiresAt !== undefined
        ? sanitizeDateInput(patch.expiresAt)
        : target.expiresAt,
    notes: clampString(patch.notes !== undefined ? patch.notes : target.notes, 500),
    updatedAt: serverTimestamp(),
  };

  const path = `users/${target.uid}`;
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', target.uid), updateData);

  if (nextRole !== target.role && !isTargetSuperAdmin && target.uid !== actingAdminUid) {
    const adminDocRef = doc(db, 'admins', target.uid);
    if (nextRole === 'admin') {
      batch.set(adminDocRef, {
        uid: target.uid,
        email: target.email.toLowerCase(),
        grantedBy: clampString(actingAdminUid, 128),
        createdAt: serverTimestamp(),
      });
    } else {
      batch.delete(adminDocRef);
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserByAdmin(
  target: UserAccount,
  actingAdminUid: string
): Promise<void> {
  if (target.uid === actingAdminUid || isSuperAdminEmail(target.email)) {
    throw new Error('Cannot delete your own account or the Super Admin account.');
  }
  const path = `users/${target.uid}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'users', target.uid));
  if (target.role === 'admin') {
    batch.delete(doc(db, 'admins', target.uid));
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAllInvites(maxRows = 100): Promise<UserInvite[]> {
  const path = 'invites';
  try {
    const q = query(
      collection(db, 'invites'),
      orderBy('createdAt', 'desc'),
      limit(Math.max(1, Math.min(300, maxRows)))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => parseUserInvite(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function generateInviteId(): string {
  const bytes = new Uint8Array(6);
  window.crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `inv_${Date.now()}_${hex}`;
}

export async function createInviteByAdmin(
  adminUid: string,
  input: {
    email: string;
    displayName: string;
    plan: PlanTier;
    channelLimit: number;
    expiresAt: string;
    notes: string;
  }
): Promise<UserInvite> {
  const emailLower = clampString(input.email, 200).toLowerCase();
  if (!isValidEmailAddress(emailLower)) {
    throw new Error('Please enter a valid Google email address.');
  }
  const plan: PlanTier =
    input.plan === 'growth' || input.plan === 'agency' ? input.plan : 'solo';
  const inviteId = generateInviteId();
  const payload = {
    inviteId,
    email: emailLower,
    displayName: clampString(input.displayName, 120),
    plan,
    channelLimit: sanitizeChannelLimit(input.channelLimit, plan),
    expiresAt: sanitizeDateInput(input.expiresAt),
    notes: clampString(input.notes, 500),
    status: 'pending' as const,
    claimedByUid: '',
    createdBy: clampString(adminUid, 128),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const path = `invites/${inviteId}`;
  try {
    await setDoc(doc(db, 'invites', inviteId), payload);
    const nowIso = new Date().toISOString();
    return {
      ...payload,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteInviteByAdmin(inviteId: string): Promise<void> {
  const cleanId = clampString(inviteId, 128);
  const path = `invites/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'invites', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
