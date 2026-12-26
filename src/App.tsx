import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  ExternalLink,
  Eye,
  FileEdit,
  Image as ImageIcon,
  Inbox,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  VideoFormat,
  VideoPost,
  VideoStatus,
  WorkspaceData,
  YouTubeChannel,
  YouTubeSearchChannelResult,
} from './types';
import {
  connectDifferentGoogleAccount,
  connectManagedYouTubeChannel,
  getAccessTokenForChannel,
  getAllAccessTokens,
  googleSignIn,
  initAuth,
  logout,
  registerChannelTokens,
  trySilentYouTubeAuth,
} from './lib/youtubeAuth';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { AuthorizedChannelsPanel } from './components/AuthorizedChannelsPanel';
import { ChannelSearchModal } from './components/ChannelSearchModal';
import { OverviewQueue } from './components/OverviewQueue';
import { PostComposer } from './components/PostComposer';
import { ThumbnailStudio } from './components/ThumbnailStudio';
import { ChannelSettings } from './components/ChannelSettings';
import { PageAgentPanel } from './components/PageAgentPanel';
import {
  AppPasswordGate,
  ChangeAppPasswordModal,
  type AppAuthMode,
} from './components/AppPasswordGate';
import { PublicHomePage } from './components/PublicHomePage';
import { PrivacyPolicyPage } from './components/PrivacyPolicyPage';
import { EnquiriesView } from './components/EnquiriesView';
import { AdminUsersView } from './components/AdminUsersView';
import { AccountAccessGate } from './components/AccountAccessGate';
import {
  LoginChannelGateway,
  type PreSelectedChannel,
} from './components/LoginChannelGateway';
import type { PublicPageRoute } from './components/PublicHeaderFooter';
import {
  safeFetchJson,
  setAppSessionToken,
  setAppUnauthorizedHandler,
} from './lib/api';
import { auth, formatFriendlyFirestoreError } from './lib/firebase';
import {
  ensureUserAccount,
  formatChannelLimitLabel,
  isAccountExpired,
  isSuperAdminEmail,
  PLAN_DEFINITIONS,
  subscribeUserAccount,
  syncConnectedChannelsCount,
  type UserAccount,
} from './lib/userManagement';

const LEGACY_WORKSPACE_STORAGE_KEY = 'tubepilot_workspace_v1';
const WORKSPACE_STORAGE_PREFIX = 'tubepilot_workspace_v2_';

function sanitizeOwnedWorkspace(
  data: Partial<WorkspaceData> | null | undefined
): WorkspaceData {
  const rawChannels = Array.isArray(data?.channels) ? data.channels : [];
  const ownedChannels = rawChannels.filter(
    (c): c is YouTubeChannel =>
      Boolean(
        c &&
          typeof c.id === 'string' &&
          c.isAuthorizedOwned === true &&
          typeof c.youtubeChannelId === 'string' &&
          c.youtubeChannelId.trim().length > 0 &&
          !c.isTemporaryPreview
      )
  );
  const allowedIds = new Set(ownedChannels.map((c) => c.id));
  const rawPosts = Array.isArray(data?.posts) ? data.posts : [];
  const ownedPosts = rawPosts.filter(
    (p): p is VideoPost =>
      Boolean(p && typeof p.id === 'string' && allowedIds.has(p.channelId))
  );
  return { channels: ownedChannels, posts: ownedPosts };
}

function readLocalWorkspace(uid: string): WorkspaceData | null {
  try {
    window.localStorage.removeItem(LEGACY_WORKSPACE_STORAGE_KEY);
    if (!uid) return null;
    const raw = window.localStorage.getItem(`${WORKSPACE_STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    return sanitizeOwnedWorkspace(JSON.parse(raw) as WorkspaceData);
  } catch {
    // Ignore storage errors
  }
  return null;
}

function writeLocalWorkspace(uid: string, data: WorkspaceData): void {
  try {
    window.localStorage.removeItem(LEGACY_WORKSPACE_STORAGE_KEY);
    if (!uid) return;
    const sanitized = sanitizeOwnedWorkspace(data);
    window.localStorage.setItem(
      `${WORKSPACE_STORAGE_PREFIX}${uid}`,
      JSON.stringify(sanitized)
    );
  } catch {
    // Ignore storage errors
  }
}

type NavTab =
  | 'overview'
  | 'composer'
  | 'thumbnails'
  | 'agent'
  | 'settings'
  | 'enquiries'
  | 'users';
type AppView = 'home' | 'privacy' | 'terms' | 'studio';

function resolveViewFromPath(pathname: string): AppView {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/privacy') return 'privacy';
  if (clean === '/terms') return 'terms';
  if (clean === '/login' || clean === '/studio') return 'studio';
  return 'home';
}

export default function App() {
  const [appView, setAppView] = useState<AppView>(() =>
    resolveViewFromPath(window.location.pathname)
  );
  const [workspace, setWorkspace] = useState<WorkspaceData>({
    channels: [],
    posts: [],
  });
  const [activeChannelId, setActiveChannelId] = useState<string>('');
  const [selectedPostId, setSelectedPostId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Temporary-only channel search preview (never saved to localStorage or DB)
  const [temporaryPreview, setTemporaryPreview] = useState<{
    channel: YouTubeChannel;
    posts: VideoPost[];
  } | null>(null);

  // YouTube OAuth state (in-memory token only)
  const [firebaseAuthReady, setFirebaseAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [, setTokenVersion] = useState(0);
  const [signingIn, setSigningIn] = useState(false);
  const [syncingLive, setSyncingLive] = useState(false);
  const [missingChannelIds, setMissingChannelIds] = useState<string[]>([]);
  const [pendingBrandChannels, setPendingBrandChannels] = useState<
    Array<{ youtubeChannelId: string; name: string }>
  >([]);
  const [channelSearchOpen, setChannelSearchOpen] = useState(false);
  const [sidebarSearchQuery, setSidebarSearchQuery] = useState('');

  // Admin-only password lock state (session token stored in memory only)
  const [authChecking, setAuthChecking] = useState(false);
  const [appUnlocked, setAppUnlocked] = useState(false);
  const [appAuthMode, setAppAuthMode] = useState<AppAuthMode>('setup_required');
  const [authStatusError, setAuthStatusError] = useState<string | null>(null);
  const [changePassOpen, setChangePassOpen] = useState(false);

  // Firestore user account & RBAC state
  const [userAccount, setUserAccount] = useState<UserAccount | null>(null);
  const [accountRefreshing, setAccountRefreshing] = useState(false);
  const channelsCountRef = useRef(0);
  const notifiedPendingUidsRef = useRef<Set<string>>(new Set());
  const channelsRef = useRef<YouTubeChannel[]>([]);
  const userAccountRef = useRef<UserAccount | null>(null);

  useEffect(() => {
    channelsCountRef.current = workspace.channels.length;
    channelsRef.current = workspace.channels;
  }, [workspace.channels]);

  useEffect(() => {
    userAccountRef.current = userAccount;
  }, [userAccount]);

  const isAdminUser = useMemo(
    () =>
      Boolean(
        authUser?.emailVerified &&
          (userAccount?.role === 'admin' || isSuperAdminEmail(authUser.email))
      ),
    [authUser, userAccount]
  );

  const accountBlockReason = useMemo<'pending' | 'suspended' | 'expired' | null>(() => {
    if (!authUser || isAdminUser || !userAccount) return null;
    if (userAccount.status === 'pending') return 'pending';
    if (userAccount.status === 'suspended') return 'suspended';
    if (isAccountExpired(userAccount)) return 'expired';
    return null;
  }, [authUser, isAdminUser, userAccount]);

  const authUidRef = useRef<string>('');
  useEffect(() => {
    authUidRef.current = authUser?.uid ?? '';
  }, [authUser]);

  const updateWorkspace = useCallback(
    (updater: WorkspaceData | ((prev: WorkspaceData) => WorkspaceData)) => {
      setWorkspace((prev) => {
        const next = sanitizeOwnedWorkspace(
          typeof updater === 'function' ? updater(prev) : updater
        );
        if (authUidRef.current) {
          writeLocalWorkspace(authUidRef.current, next);
        }
        return next;
      });
    },
    []
  );

  const mergeImportedChannel = useCallback(
    (importedChannel: YouTubeChannel, importedPosts: VideoPost[]) => {
      if (!importedChannel.isAuthorizedOwned || !importedChannel.youtubeChannelId) {
        return;
      }
      const cleanImported: YouTubeChannel = {
        ...importedChannel,
        isAuthorizedOwned: true,
        isTemporaryPreview: false,
      };
      updateWorkspace((prev) => {
        const hasCh = prev.channels.some(
          (c) =>
            c.id === cleanImported.id ||
            (cleanImported.youtubeChannelId &&
              c.youtubeChannelId === cleanImported.youtubeChannelId)
        );
        const nextChannels = hasCh
          ? prev.channels.map((c) =>
              c.id === cleanImported.id ||
              (cleanImported.youtubeChannelId &&
                c.youtubeChannelId === cleanImported.youtubeChannelId)
                ? { ...c, ...cleanImported, id: c.id }
                : c
            )
          : [cleanImported, ...prev.channels];

        const existingCh = prev.channels.find(
          (c) =>
            c.id === cleanImported.id ||
            (cleanImported.youtubeChannelId &&
              c.youtubeChannelId === cleanImported.youtubeChannelId)
        );
        const resolvedChannelId = existingCh?.id || cleanImported.id;

        const existingVideoIds = new Set(
          prev.posts.map((p) => p.youtubeVideoId).filter(Boolean)
        );
        const freshPosts = importedPosts
          .filter((p) => !p.youtubeVideoId || !existingVideoIds.has(p.youtubeVideoId))
          .map((p) => ({ ...p, channelId: resolvedChannelId }));

        return {
          channels: nextChannels,
          posts: [...freshPosts, ...prev.posts],
        };
      });
    },
    [updateWorkspace]
  );

  const syncLiveYouTubeChannels = useCallback(
    async (token: string, accountOverride?: UserAccount | null) => {
      setSyncingLive(true);
      try {
        const acct = accountOverride ?? userAccountRef.current;
        const isAcctAdmin =
          acct?.role === 'admin' || isSuperAdminEmail(acct?.email);
        if (acct && !isAcctAdmin && (acct.status !== 'active' || isAccountExpired(acct))) {
          return;
        }
        const limitCap =
          !acct || isAcctAdmin || acct.channelLimit === -1 ? 15 : acct.channelLimit;
        const allTokens = getAllAccessTokens();
        const data = await safeFetchJson<{
          channels?: YouTubeSearchChannelResult[];
          apiNotice?: string;
        }>('/api/youtube/my-channels', {
          headers: {
            'X-YouTube-Token': token,
            'X-YouTube-Tokens': JSON.stringify(
              allTokens.length > 0 ? allTokens : [token]
            ),
          },
        });
        const ownChannels = Array.isArray(data.channels) ? data.channels : [];
        registerChannelTokens(
          token,
          ownChannels.map((c) => c.youtubeChannelId).filter(Boolean)
        );
        setTokenVersion((v) => v + 1);

        if (ownChannels.length > 0) {
          let firstImportedId: string | null = null;
          let importedNewCount = 0;
          const existingCount = channelsCountRef.current;
          const maxToImport = Math.min(15, Math.max(1, limitCap));
          for (const ch of ownChannels.slice(0, maxToImport)) {
            const existingChannel = channelsRef.current.find(
              (c) => c.youtubeChannelId && c.youtubeChannelId === ch.youtubeChannelId
            );
            const alreadyConnected = Boolean(existingChannel);
            if (
              !isAcctAdmin &&
              acct &&
              acct.channelLimit !== -1 &&
              !alreadyConnected &&
              existingCount + importedNewCount >= acct.channelLimit
            ) {
              setErrorMsg(
                `Your ${PLAN_DEFINITIONS[acct.plan].label} plan allows up to ${formatChannelLimitLabel(acct.channelLimit)}. Upgrade or ask admin to raise your channel limit to import additional channels.`
              );
              break;
            }
            const channelTok = getAccessTokenForChannel(ch.youtubeChannelId) || token;
            const imported = await safeFetchJson<{
              channel: YouTubeChannel;
              importedPosts?: VideoPost[];
            }>('/api/youtube/import-channel', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-YouTube-Token': channelTok,
                'X-YouTube-Tokens': JSON.stringify(
                  allTokens.length > 0 ? allTokens : [channelTok]
                ),
              },
              body: JSON.stringify({
                channel: ch,
                importVideos: true,
                ownershipType: existingChannel?.ownershipType || ch.ownershipType || 'self',
              }),
            });
            mergeImportedChannel(
              imported.channel,
              Array.isArray(imported.importedPosts) ? imported.importedPosts : []
            );
            if (!alreadyConnected) importedNewCount += 1;
            if (!firstImportedId) firstImportedId = imported.channel.id;
          }
          if (firstImportedId) {
            setActiveChannelId((prev) => prev || firstImportedId || '');
          }
        }

        // Verify saved channels still exist publicly on YouTube (safe across Brand/multi-account setups)
        const savedYouTubeIds = Array.from(
          new Set(
            [
              ...channelsRef.current.map((c) => c.youtubeChannelId || ''),
              ...ownChannels.map((c) => c.youtubeChannelId || ''),
            ]
              .map((id) => id.trim())
              .filter((id) => /^UC[a-zA-Z0-9_-]{20,}$/.test(id))
          )
        );
        if (savedYouTubeIds.length > 0) {
          try {
            const check = await safeFetchJson<{
              ok?: boolean;
              missingIds?: string[];
            }>('/api/youtube/check-channels', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-YouTube-Token': token,
              },
              body: JSON.stringify({ channelIds: savedYouTubeIds }),
            });
            if (check.ok && Array.isArray(check.missingIds)) {
              setMissingChannelIds(check.missingIds);
            }
          } catch {
            // Leave existing status unchanged if the existence check fails
          }
        } else {
          setMissingChannelIds([]);
        }
      } catch {
        // Silent best-effort sync; user can still search channels temporarily or reconnect
      } finally {
        setSyncingLive(false);
      }
    },
    [mergeImportedChannel]
  );

  useEffect(() => {
    let active = true;
    const unsub = initAuth(
      (user, token) => {
        if (!active) return;
        setAuthUser(user);
        setAccessToken(token);
        setFirebaseAuthReady(true);
      },
      (user) => {
        if (!active) return;
        setAuthUser(user);
        setAccessToken(null);
        setFirebaseAuthReady(true);
      }
    );
    return () => {
      active = false;
      unsub();
    };
  }, [syncLiveYouTubeChannels]);

  // Sync & subscribe to the signed-in user's Firestore account document
  const authUid = authUser?.uid ?? null;
  const authEmailVerified = authUser?.emailVerified ?? false;
  useEffect(() => {
    if (!authUid || !authUser || !authEmailVerified) {
      setUserAccount(null);
      return;
    }
    let active = true;
    let unsubscribe: (() => void) | null = null;

    const maybeNotifyPendingAdmin = (acct: UserAccount) => {
      if (acct.role === 'admin' || acct.status !== 'pending') return;
      if (notifiedPendingUidsRef.current.has(acct.uid)) return;
      notifiedPendingUidsRef.current.add(acct.uid);
      void safeFetchJson('/api/admin/notify-pending-approval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: acct.displayName || '' }),
      }).catch(() => {
        // Non-blocking best-effort notification
      });
    };

    void ensureUserAccount(authUser, channelsCountRef.current)
      .then((acct) => {
        if (!active) return;
        setUserAccount(acct);
        maybeNotifyPendingAdmin(acct);
        unsubscribe = subscribeUserAccount(
          authUid,
          (liveAcct) => {
            if (!active) return;
            if (liveAcct) {
              setUserAccount(liveAcct);
              maybeNotifyPendingAdmin(liveAcct);
            }
          },
          (err) => {
            if (!active) return;
            setErrorMsg(formatFriendlyFirestoreError(err));
          }
        );
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(formatFriendlyFirestoreError(err));
      });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [authUid, authEmailVerified, authUser]);

  // Keep Firestore connectedChannelsCount synced without no-op writes
  useEffect(() => {
    if (!authUid || !userAccount) return;
    if (userAccount.connectedChannelsCount === workspace.channels.length) return;
    const timer = window.setTimeout(() => {
      void syncConnectedChannelsCount(authUid, workspace.channels.length).catch(() => {});
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [authUid, userAccount, workspace.channels.length]);

  // Redirect non-admin users away from admin-only tabs
  useEffect(() => {
    if (!isAdminUser && (activeTab === 'users' || activeTab === 'enquiries')) {
      setActiveTab('overview');
    }
  }, [isAdminUser, activeTab]);

  const handleRefreshAccount = useCallback(async () => {
    if (!authUser) return;
    setAccountRefreshing(true);
    try {
      const updated = await ensureUserAccount(authUser, channelsCountRef.current);
      setUserAccount(updated);
    } catch (err) {
      setErrorMsg(formatFriendlyFirestoreError(err));
    } finally {
      setAccountRefreshing(false);
    }
  }, [authUser]);

  const handleSignIn = useCallback(
    async (preSelectedChannels?: PreSelectedChannel[]) => {
      setSigningIn(true);
      setErrorMsg(null);
      try {
        const result = await googleSignIn();
        setAuthUser(result.user);
        setAccessToken(result.accessToken);
        let loadedAcct: UserAccount | null = null;
        if (result.user.emailVerified) {
          try {
            loadedAcct = await ensureUserAccount(result.user, channelsCountRef.current);
            setUserAccount(loadedAcct);
          } catch (acctErr) {
            setErrorMsg(formatFriendlyFirestoreError(acctErr));
          }
        }

        // Import pre-selected channels chosen by user prior to login
        if (Array.isArray(preSelectedChannels) && preSelectedChannels.length > 0) {
          const allToks = getAllAccessTokens();
          let needsBrandAuth: PreSelectedChannel[] = [];
          let otherImportErr: string | null = null;

          const tryImportChannel = async (
            item: PreSelectedChannel,
            primaryTok: string
          ): Promise<{ ok: boolean; notManaged?: boolean; error?: string }> => {
            const tokensList = getAllAccessTokens();
            try {
              const imported = await safeFetchJson<{
                channel: YouTubeChannel;
                importedPosts?: VideoPost[];
              }>('/api/youtube/import-channel', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'X-YouTube-Token': primaryTok,
                  'X-YouTube-Tokens': JSON.stringify(
                    tokensList.length > 0 ? tokensList : [primaryTok]
                  ),
                },
                body: JSON.stringify({
                  channel: item.channel,
                  importVideos: true,
                  ownershipType: item.ownershipType,
                }),
              });
              mergeImportedChannel(
                imported.channel,
                Array.isArray(imported.importedPosts) ? imported.importedPosts : []
              );
              setActiveChannelId((prev) => prev || imported.channel.id);
              return { ok: true };
            } catch (importErr) {
              const apiData =
                typeof importErr === 'object' && importErr !== null && 'data' in importErr
                  ? (importErr as { data?: Record<string, unknown> | null }).data
                  : null;
              if (apiData?.notManaged) {
                return { ok: false, notManaged: true };
              }
              return {
                ok: false,
                error:
                  importErr instanceof Error
                    ? importErr.message
                    : 'Unable to import the selected YouTube channel.',
              };
            }
          };

          for (const item of preSelectedChannels) {
            const outcome = await tryImportChannel(
              item,
              allToks[0] || result.accessToken
            );
            if (!outcome.ok) {
              if (outcome.notManaged) {
                needsBrandAuth.push(item);
              } else if (outcome.error) {
                otherImportErr = outcome.error;
              }
            }
          }

          if (needsBrandAuth.length > 0) {
            setPendingBrandChannels(
              needsBrandAuth.map((c) => ({
                youtubeChannelId: c.channel.youtubeChannelId,
                name: c.channel.name,
              }))
            );
            const names = needsBrandAuth.map((c) => c.channel.name).join(', ');
            setErrorMsg(
              `Signed in! Next, click "Select Brand Account" to pick "${names}" in Google's channel chooser.`
            );
          } else if (otherImportErr) {
            setPendingBrandChannels([]);
            setErrorMsg(otherImportErr);
          } else {
            setPendingBrandChannels([]);
            setErrorMsg(null);
          }
        }

        const isAcctAdmin =
          loadedAcct?.role === 'admin' || isSuperAdminEmail(result.user.email);
        if (
          !loadedAcct ||
          isAcctAdmin ||
          (loadedAcct.status === 'active' && !isAccountExpired(loadedAcct))
        ) {
          void syncLiveYouTubeChannels(result.accessToken, loadedAcct);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Google sign-in failed or was cancelled.'
        );
        throw err;
      } finally {
        setSigningIn(false);
      }
    },
    [syncLiveYouTubeChannels, mergeImportedChannel]
  );

  const connectWithTokenFetcher = useCallback(
    async (
      fetcher: () => Promise<{ accessToken: string }>,
      ownershipType: 'self' | 'managed' = 'managed'
    ): Promise<string[]> => {
      setErrorMsg(null);
      const { accessToken: channelToken } = await fetcher();
      if (!accessToken) {
        setAccessToken(channelToken);
      }

      const mineData = await safeFetchJson<{
        channels?: YouTubeSearchChannelResult[];
        apiNotice?: string;
      }>('/api/youtube/my-channels', {
        headers: { 'X-YouTube-Token': channelToken },
      });

      if (mineData.apiNotice) {
        setErrorMsg(mineData.apiNotice);
      }

      const discovered = Array.isArray(mineData.channels) ? mineData.channels : [];
      const discoveredIds = discovered
        .map((c) => c.youtubeChannelId)
        .filter(Boolean);
      registerChannelTokens(channelToken, discoveredIds);
      if (discoveredIds.length > 0) {
        const discoveredSet = new Set(discoveredIds);
        setPendingBrandChannels((prev) =>
          prev.filter((p) => !discoveredSet.has(p.youtubeChannelId))
        );
      }
      setTokenVersion((v) => v + 1);

      const acct = userAccountRef.current;
      const isAcctAdmin =
        acct?.role === 'admin' || isSuperAdminEmail(acct?.email || authUser?.email);
      const limitCap =
        !acct || isAcctAdmin || acct.channelLimit === -1 ? 15 : acct.channelLimit;
      let importedNewCount = 0;
      const existingCount = channelsCountRef.current;

      for (const ch of discovered.slice(0, Math.min(15, Math.max(1, limitCap)))) {
        const existingChannel = channelsRef.current.find(
          (c) => c.youtubeChannelId && c.youtubeChannelId === ch.youtubeChannelId
        );
        const alreadyConnected = Boolean(existingChannel);
        if (
          !isAcctAdmin &&
          acct &&
          acct.channelLimit !== -1 &&
          !alreadyConnected &&
          existingCount + importedNewCount >= acct.channelLimit
        ) {
          setErrorMsg(
            `Channel limit reached: your ${PLAN_DEFINITIONS[acct.plan].label} plan allows up to ${formatChannelLimitLabel(acct.channelLimit)}. Contact admin to upgrade your plan.`
          );
          break;
        }
        const imported = await safeFetchJson<{
          channel: YouTubeChannel;
          importedPosts?: VideoPost[];
        }>('/api/youtube/import-channel', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-YouTube-Token': channelToken,
            'X-YouTube-Tokens': JSON.stringify(getAllAccessTokens()),
          },
          body: JSON.stringify({
            channel: ch,
            importVideos: true,
            ownershipType: existingChannel?.ownershipType || ch.ownershipType || ownershipType,
          }),
        });
        mergeImportedChannel(
          imported.channel,
          Array.isArray(imported.importedPosts) ? imported.importedPosts : []
        );
        if (!alreadyConnected) importedNewCount += 1;
        setActiveChannelId((prev) => prev || imported.channel.id);
      }

      if (!mineData.apiNotice) {
        if (discovered.length === 0) {
          setErrorMsg(
            'No YouTube channels were found on that Google selection. If you manage a channel via YouTube Studio → Settings → Permissions (instead of a Brand Account), Google blocks third-party API access unless authorized by the Primary Owner.'
          );
        } else if (ownershipType === 'managed' && importedNewCount === 0) {
          const names = discovered.map((c) => c.name).join(', ');
          setErrorMsg(
            `Google returned only your already-connected channel (${names}). In Google's popup, pick the Brand Account name instead of your personal profile — or note that channels shared via YouTube Studio Permissions cannot be added without Primary Owner authorization.`
          );
        }
      }

      return discoveredIds;
    },
    [accessToken, authUser?.email, mergeImportedChannel]
  );

  const handleConnectManagedChannel = useCallback(
    () => connectWithTokenFetcher(connectManagedYouTubeChannel, 'managed'),
    [connectWithTokenFetcher]
  );

  const handleConnectDifferentAccount = useCallback(
    () => connectWithTokenFetcher(connectDifferentGoogleAccount, 'managed'),
    [connectWithTokenFetcher]
  );

  const handleRefreshSync = useCallback(async () => {
    setErrorMsg(null);
    const token = accessToken || (await trySilentYouTubeAuth(authUser?.email));
    if (token) {
      if (!accessToken) setAccessToken(token);
      await syncLiveYouTubeChannels(token);
    } else {
      await handleConnectManagedChannel();
    }
  }, [
    accessToken,
    authUser?.email,
    syncLiveYouTubeChannels,
    handleConnectManagedChannel,
  ]);

  const handleSignOut = async () => {
    await logout();
    setAppSessionToken(null);
    setAppUnlocked(false);
    setChangePassOpen(false);
    setTemporaryPreview(null);
    setAuthUser(null);
    setAccessToken(null);
    setUserAccount(null);
    setPendingBrandChannels([]);
    setActiveTab('overview');
    try {
      window.localStorage.removeItem(LEGACY_WORKSPACE_STORAGE_KEY);
    } catch {
      // Ignore
    }
    setWorkspace({ channels: [], posts: [] });
    setActiveChannelId('');
  };

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const uid = authUser?.uid || '';
    try {
      if (!uid) {
        setWorkspace({ channels: [], posts: [] });
        setActiveChannelId('');
        setTemporaryPreview(null);
        setLoading(false);
        return;
      }
      const local = readLocalWorkspace(uid);
      if (local && local.channels.length > 0) {
        setWorkspace(local);
        setActiveChannelId((prev) =>
          prev && local.channels.some((c) => c.id === prev)
            ? prev
            : local.channels[0]?.id || ''
        );
        setLoading(false);
        return;
      }
      const data = sanitizeOwnedWorkspace(
        await safeFetchJson<WorkspaceData>('/api/workspace', {
          headers: accessToken ? { 'X-YouTube-Token': accessToken } : undefined,
        })
      );
      updateWorkspace((prev) => {
        if (prev.channels.length === 0) return data;
        const existingChannelIds = new Set(prev.channels.map((c) => c.id));
        const existingYtIds = new Set(
          prev.channels.map((c) => c.youtubeChannelId).filter(Boolean)
        );
        const extraChannels = data.channels.filter(
          (c) =>
            !existingChannelIds.has(c.id) &&
            (!c.youtubeChannelId || !existingYtIds.has(c.youtubeChannelId))
        );
        const existingPostIds = new Set(prev.posts.map((p) => p.id));
        const extraPosts = data.posts.filter((p) => !existingPostIds.has(p.id));
        return {
          channels: [...prev.channels, ...extraChannels],
          posts: [...prev.posts, ...extraPosts],
        };
      });
      setActiveChannelId((prev) =>
        prev ||
        channelsRef.current[0]?.id ||
        data.channels[0]?.id ||
        ''
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load workspace.');
    } finally {
      setLoading(false);
    }
  }, [authUser?.uid, accessToken, updateWorkspace]);

  const checkAuthStatus = useCallback(async () => {
    if (!isAdminUser) {
      setAppUnlocked(false);
      setAuthStatusError(null);
      setAuthChecking(false);
      return;
    }
    setAuthChecking(true);
    setAuthStatusError(null);
    try {
      const status = await safeFetchJson<{
        mode: AppAuthMode;
        unlocked: boolean;
      }>('/api/app-auth/status');
      setAppAuthMode(status.mode);
      setAppUnlocked(Boolean(status.unlocked));
    } catch (err) {
      setAuthStatusError(
        err instanceof Error ? err.message : 'Unable to verify admin lock status.'
      );
    } finally {
      setAuthChecking(false);
    }
  }, [isAdminUser]);

  useEffect(() => {
    setAppUnauthorizedHandler(() => {
      setAppUnlocked(false);
    });
    if (isAdminUser) {
      void checkAuthStatus();
    } else {
      setAppSessionToken(null);
      setAppUnlocked(false);
      setAuthStatusError(null);
      setAuthChecking(false);
    }
    return () => {
      setAppUnauthorizedHandler(null);
    };
  }, [isAdminUser, checkAuthStatus]);

  useEffect(() => {
    if (authUser) {
      void loadWorkspace();
    } else {
      setLoading(false);
    }
  }, [authUser, accessToken, loadWorkspace]);

  useEffect(() => {
    if (appView === 'studio' && authUser && window.location.pathname === '/login') {
      window.history.replaceState({}, '', '/studio');
    }
  }, [appView, authUser]);

  useEffect(() => {
    const onPopState = () => {
      setAppView(resolveViewFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const seoMap: Record<
      AppView,
      { title: string; description: string; path: string; robots: string }
    > = {
      home: {
        title: 'TubeWave Studio — YouTube Upload, SEO Audit & Channel Manager',
        description:
          'Upload 16:9 videos and Shorts in one click, run live YouTube channel SEO audits, schedule across timezones, and craft custom thumbnails with TubeWave Studio.',
        path: '/',
        robots: 'index, follow',
      },
      privacy: {
        title: 'Privacy Policy — TubeWave Studio',
        description:
          'Read how TubeWave Studio handles Google OAuth scopes, browser-memory YouTube tokens, and creator channel privacy.',
        path: '/privacy',
        robots: 'index, follow',
      },
      terms: {
        title: 'Terms of Service — TubeWave Studio',
        description:
          'Terms of Service and YouTube API client usage terms for TubeWave Studio by DMN Group, India.',
        path: '/terms',
        robots: 'index, follow',
      },
      studio: {
        title: 'Workspace — TubeWave Studio',
        description: 'TubeWave Studio creator workspace for YouTube channel publishing and SEO.',
        path: window.location.pathname || '/studio',
        robots: 'noindex, nofollow',
      },
    };

    const meta = seoMap[appView];
    document.title = meta.title;
    const canonicalUrl = `${window.location.origin}${meta.path}`;

    const setMeta = (selector: string, attr: string, value: string) => {
      const el = document.querySelector<HTMLElement>(selector);
      if (el) el.setAttribute(attr, value);
    };
    setMeta('meta[name="description"]', 'content', meta.description);
    setMeta('meta[name="robots"]', 'content', meta.robots);
    setMeta('meta[property="og:title"]', 'content', meta.title);
    setMeta('meta[property="og:description"]', 'content', meta.description);
    setMeta('meta[property="og:url"]', 'content', canonicalUrl);
    setMeta('link[rel="canonical"]', 'href', canonicalUrl);
  }, [appView]);

  const navigatePublic = useCallback(
    (route: PublicPageRoute, sectionId?: string) => {
      const targetPath =
        route === 'privacy' ? '/privacy' : route === 'terms' ? '/terms' : '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
      setAppView(route);
      if (sectionId) {
        window.setTimeout(() => {
          document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
        }, 60);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    []
  );

  const openStudioOrLogin = useCallback(() => {
    const hasActiveUser = Boolean(authUser || auth.currentUser);
    const targetPath = hasActiveUser ? '/studio' : '/login';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setAppView('studio');
    window.scrollTo({ top: 0 });
  }, [authUser]);

  const handleAppUnlocked = useCallback((token: string, nextMode: AppAuthMode) => {
    setAppSessionToken(token);
    setAppAuthMode(nextMode);
    setAppUnlocked(true);
  }, []);

  const handleLockApp = useCallback(() => {
    setAppUnlocked(false);
    setChangePassOpen(false);
    setMobileMenuOpen(false);
    setActiveTab((prev) => (prev === 'users' || prev === 'enquiries' ? 'overview' : prev));
  }, []);

  const activeChannel = useMemo(
    () =>
      temporaryPreview?.channel ||
      workspace.channels.find((c) => c.id === activeChannelId) ||
      workspace.channels[0] ||
      null,
    [temporaryPreview, workspace.channels, activeChannelId]
  );

  const channelPosts = useMemo(() => {
    if (!activeChannel) return [];
    if (temporaryPreview) return temporaryPreview.posts;
    return workspace.posts.filter((p) => p.channelId === activeChannel.id);
  }, [temporaryPreview, workspace.posts, activeChannel]);

  const selectedPost = useMemo(() => {
    if (channelPosts.length === 0) return null;
    return channelPosts.find((p) => p.id === selectedPostId) || channelPosts[0];
  }, [channelPosts, selectedPostId]);

  const handleCreatePost = async (format: VideoFormat = 'long_form') => {
    if (!activeChannel) return;
    setErrorMsg(null);
    const isShort = format === 'short';
    const localDraft: VideoPost = {
      id: `post-${Date.now()}`,
      channelId: activeChannel.id,
      title: isShort ? 'Untitled YouTube Short Draft' : 'Untitled 16:9 Video Draft',
      altTitles: [],
      topicBrief: '',
      status: 'draft',
      format,
      scheduledFor: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 16),
      description: '',
      chapters: isShort
        ? [
            { time: '00:00', label: 'Scroll-stop hook (0–2s)' },
            { time: '00:05', label: 'Core payoff / fast demo' },
            { time: '00:40', label: 'Loop ending & comment CTA' },
          ]
        : [],
      tags: [],
      hashtags: isShort ? ['#Shorts'] : [],
      pinnedComment: '',
      thumbnail: {
        bgImageUrl: '/src/assets/images/thumb_bg_studio_1795938059963.jpg',
        headline: isShort ? 'WATCH THIS' : 'NEW VIDEO',
        subheadline: isShort ? 'IN 45 SECONDS' : 'FULL GUIDE',
        kicker: isShort ? 'YOUTUBE SHORT' : '16:9 EDITION',
        accentColor: '#DC2626',
        textAlignment: isShort ? 'center' : 'left',
        scrimOpacity: 58,
        durationLabel: isShort ? '0:45' : '10:00',
        fontScale: 1,
        ...(activeChannel.defaultLogoUrl
          ? {
              logoUrl: activeChannel.defaultLogoUrl,
              logoScale: activeChannel.defaultLogoScale ?? 1,
              logoBgStyle: activeChannel.defaultLogoBgStyle ?? 'none',
            }
          : {}),
      },
      seoNotes: [],
      updatedAt: new Date().toISOString(),
    };

    if (temporaryPreview) {
      setTemporaryPreview((prev) =>
        prev ? { ...prev, posts: [localDraft, ...prev.posts] } : prev
      );
      setSelectedPostId(localDraft.id);
      setActiveTab('composer');
      return;
    }

    updateWorkspace((prev) => ({
      ...prev,
      posts: [localDraft, ...prev.posts],
    }));
    setSelectedPostId(localDraft.id);
    setActiveTab('composer');

    safeFetchJson<VideoPost>('/api/posts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(localDraft),
    }).catch(() => {});
  };

  const handleSavePost = async (updated: VideoPost) => {
    const stamped = { ...updated, updatedAt: new Date().toISOString() };
    if (temporaryPreview) {
      setTemporaryPreview((prev) =>
        prev
          ? {
              ...prev,
              posts: prev.posts.map((p) => (p.id === stamped.id ? stamped : p)),
            }
          : prev
      );
      return;
    }
    updateWorkspace((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => (p.id === stamped.id ? stamped : p)),
    }));
    safeFetchJson<VideoPost>(`/api/posts/${stamped.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(stamped),
    }).catch(() => {});
  };

  const handleUpdateStatus = async (postId: string, status: VideoStatus) => {
    const pool = temporaryPreview ? temporaryPreview.posts : workspace.posts;
    const existing = pool.find((p) => p.id === postId);
    if (!existing) return;
    await handleSavePost({ ...existing, status });
  };

  const handleDeletePost = async (postId: string) => {
    setErrorMsg(null);
    if (temporaryPreview) {
      setTemporaryPreview((prev) =>
        prev
          ? { ...prev, posts: prev.posts.filter((p) => p.id !== postId) }
          : prev
      );
      if (selectedPostId === postId) {
        setSelectedPostId('');
      }
      return;
    }
    updateWorkspace((prev) => ({
      ...prev,
      posts: prev.posts.filter((p) => p.id !== postId),
    }));
    if (selectedPostId === postId) {
      setSelectedPostId('');
    }
    safeFetchJson(`/api/posts/${postId}`, { method: 'DELETE' }).catch(() => {});
  };

  const handleUpdateChannel = async (updated: YouTubeChannel) => {
    if (temporaryPreview || updated.isTemporaryPreview) return;
    updateWorkspace((prev) => ({
      ...prev,
      channels: prev.channels.map((c) => (c.id === updated.id ? updated : c)),
    }));
    safeFetchJson<YouTubeChannel>(`/api/channels/${updated.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    }).catch(() => {});
  };

  const handleUpdateChannelOwnership = useCallback(
    (channelId: string, ownershipType: 'self' | 'managed') => {
      const target = workspace.channels.find((c) => c.id === channelId);
      if (!target) return;
      void handleUpdateChannel({ ...target, ownershipType });
    },
    [workspace.channels, handleUpdateChannel]
  );

  const handleDeleteChannel = async (channelId: string) => {
    const targetYtId = workspace.channels.find((c) => c.id === channelId)?.youtubeChannelId;
    updateWorkspace((prev) => {
      const remainingChannels = prev.channels.filter((c) => c.id !== channelId);
      const remainingPosts = prev.posts.filter((p) => p.channelId !== channelId);
      if (activeChannelId === channelId) {
        setActiveChannelId(remainingChannels[0]?.id || '');
      }
      return { channels: remainingChannels, posts: remainingPosts };
    });
    if (targetYtId) {
      setMissingChannelIds((prev) => prev.filter((id) => id !== targetYtId));
    }
    setActiveTab('overview');
    safeFetchJson(`/api/channels/${channelId}`, { method: 'DELETE' }).catch(() => {});
  };

  const showAdminTabs = isAdminUser;

  const navItems: {
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    adminOnly?: boolean;
  }[] = [
    { id: 'overview', label: 'Overview & Queue', icon: LayoutDashboard },
    { id: 'composer', label: 'Post Composer & SEO', icon: FileEdit },
    { id: 'thumbnails', label: 'Thumbnail Studio', icon: ImageIcon },
    { id: 'agent', label: 'Page Agent', icon: Bot },
    ...(showAdminTabs
      ? [
          {
            id: 'users' as NavTab,
            label: 'User Management',
            icon: Users,
            adminOnly: true,
          },
          {
            id: 'enquiries' as NavTab,
            label: 'Enquiries & Leads',
            icon: Inbox,
            adminOnly: true,
          },
        ]
      : []),
    { id: 'settings', label: 'Channel Settings', icon: Settings },
  ];

  const activeTabLabel = navItems.find((n) => n.id === activeTab)?.label || 'Overview';

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white">
      <div className="flex-1 overflow-y-auto space-y-5 p-4">
        <div className="flex items-center justify-between px-1 pt-0.5">
          <button
            type="button"
            onClick={() => {
              setActiveTab('overview');
              setMobileMenuOpen(false);
            }}
            aria-label="TubeWave Studio Overview"
            className="inline-flex items-center rounded-md focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <img
              src="/tubewave-logo.jpg"
              alt="TubeWave — Plan, Create, Grow"
              className="h-12 w-auto object-contain sm:h-14"
            />
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="rounded-md p-1 text-slate-400 hover:text-slate-700 lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Quick Search YouTube Channel by Name */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setChannelSearchOpen(true);
            setMobileMenuOpen(false);
          }}
          className="space-y-1.5 border-t border-slate-100 pt-4"
        >
          <label
            htmlFor="sidebar-channel-search"
            className="block px-1 text-[11px] font-semibold text-slate-500"
          >
            Search YouTube Channel
          </label>
          <div className="flex gap-1.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                id="sidebar-channel-search"
                type="text"
                value={sidebarSearchQuery}
                onChange={(e) => setSidebarSearchQuery(e.target.value)}
                placeholder="Channel name..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-2 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 shrink-0"
            >
              Find
            </button>
          </div>
        </form>

        {/* All Authorized Channels List (Self Authorized & Other Authorized in one go) */}
        <div className="space-y-2">
          <div className="px-1">
            <span className="text-[11px] font-semibold text-slate-500">
              Authorized Channels ({workspace.channels.length})
            </span>
          </div>
          {(() => {
            const selfList = workspace.channels.filter(
              (c) => c.ownershipType !== 'managed'
            );
            const otherList = workspace.channels.filter(
              (c) => c.ownershipType === 'managed'
            );
            const renderSidebarItem = (ch: YouTubeChannel) => {
              const isSelected = !temporaryPreview && activeChannel?.id === ch.id;
              const isMissing = Boolean(
                ch.youtubeChannelId && missingChannelIds.includes(ch.youtubeChannelId)
              );
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    setTemporaryPreview(null);
                    setActiveChannelId(ch.id);
                    setSelectedPostId('');
                    setMobileMenuOpen(false);
                  }}
                  className={`flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors ${
                    isMissing
                      ? 'border-amber-300 bg-amber-50/70 text-amber-950'
                      : isSelected
                        ? 'border-blue-500 bg-blue-50/70 text-blue-950'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <img
                    src={ch.avatarUrl}
                    alt={ch.name}
                    referrerPolicy="no-referrer"
                    className="h-6 w-6 shrink-0 rounded-full border border-slate-200 object-cover bg-slate-100"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <p className="truncate text-xs font-semibold">{ch.name}</p>
                      {isMissing && (
                        <span className="shrink-0 rounded bg-amber-200/80 px-1 py-0.5 text-[9px] font-bold text-amber-950">
                          Missing
                        </span>
                      )}
                    </div>
                    <p className="truncate font-mono text-[10px] text-slate-500">
                      {ch.handle}
                    </p>
                  </div>
                </button>
              );
            };

            return (
              <div className="max-h-56 space-y-2 overflow-y-auto pr-0.5">
                <div className="space-y-1">
                  <p className="px-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                    Self Authorized ({selfList.length})
                  </p>
                  {selfList.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-500">
                      No self channel synced yet
                    </p>
                  ) : (
                    selfList.map(renderSidebarItem)
                  )}
                </div>

                <div className="space-y-1">
                  <p className="px-1 text-[10px] font-semibold uppercase tracking-wide text-indigo-500">
                    Other Authorized ({otherList.length})
                  </p>
                  {otherList.length === 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        void handleConnectManagedChannel().catch((e) =>
                          setErrorMsg(
                            e instanceof Error
                              ? e.message
                              : 'Unable to load Brand / managed channels.'
                          )
                        )
                      }
                      className="w-full rounded-lg border border-dashed border-indigo-200 bg-indigo-50/40 px-2.5 py-1.5 text-left text-[11px] font-medium text-indigo-800 hover:bg-indigo-50"
                    >
                      Select Brand / Managed channels
                    </button>
                  ) : (
                    otherList.map(renderSidebarItem)
                  )}
                </div>
              </div>
            );
          })()}
        </div>

        {/* Primary Navigation */}
        <nav className="space-y-1" aria-label="Workspace sections">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-blue-50 hover:text-blue-950'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-yellow-300' : 'text-slate-400'
                  }`}
                />
                <span className="flex-1 text-left">{item.label}</span>
                {item.adminOnly && !appUnlocked && (
                  <Lock
                    className={`h-3 w-3 shrink-0 ${
                      isActive ? 'text-yellow-200' : 'text-orange-500'
                    }`}
                    aria-label="Admin password required"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Authorization & App Security */}
      <div className="border-t border-slate-200 p-4 space-y-3">
        {authUser ? (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="h-4 w-4 shrink-0 text-blue-600" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-900">
                  {authUser.displayName || 'Google Authorized'}
                </p>
                <p className="truncate text-[11px] text-slate-500">{authUser.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900"
            >
              <LogOut className="h-3.5 w-3.5 text-slate-500" />
              <span>Sign Out</span>
            </button>
            {userAccount && (
              <div className="flex items-center justify-between rounded-lg border border-blue-100 bg-blue-50/60 px-2.5 py-1.5 text-[11px]">
                <span className="font-bold text-blue-900">
                  {isAdminUser
                    ? 'Admin'
                    : PLAN_DEFINITIONS[userAccount.plan].shortLabel}
                </span>
                <span className="font-mono tabular-nums text-blue-700">
                  {workspace.channels.length} /{' '}
                  {isAdminUser || userAccount.channelLimit === -1
                    ? '∞'
                    : userAccount.channelLimit}{' '}
                  ch
                </span>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-[11px] leading-snug text-slate-500">
              Authorize YouTube to search live channels and publish videos directly.
            </p>
            <GoogleSignInButton
              onClick={handleSignIn}
              disabled={signingIn}
              label={signingIn ? 'Authorizing...' : 'Sign in with Google'}
              className="w-full"
            />
          </div>
        )}

        {isAdminUser && appUnlocked && (
          <div className="flex items-center gap-2 border-t border-slate-100 pt-2.5">
            <button
              type="button"
              onClick={() => {
                setChangePassOpen(true);
                setMobileMenuOpen(false);
              }}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-blue-800 hover:bg-blue-50"
            >
              <KeyRound className="h-3 w-3 text-orange-500" />
              <span>Admin PIN</span>
            </button>
            <button
              type="button"
              onClick={handleLockApp}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-[11px] font-semibold text-orange-800 hover:bg-orange-100"
            >
              <Lock className="h-3 w-3 text-orange-600" />
              <span>Lock Admin</span>
            </button>
          </div>
        )}

        <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              navigatePublic('home');
            }}
            className="hover:text-slate-900 hover:underline underline-offset-4"
          >
            Public Home
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              navigatePublic('privacy');
            }}
            className="hover:text-slate-900 hover:underline underline-offset-4"
          >
            Privacy Policy
          </button>
        </div>
      </div>
    </div>
  );

  if (appView === 'home') {
    return (
      <PublicHomePage
        isUnlocked={Boolean(authUser)}
        onNavigate={navigatePublic}
        onLoginClick={openStudioOrLogin}
      />
    );
  }

  if (appView === 'privacy' || appView === 'terms') {
    return (
      <PrivacyPolicyPage
        mode={appView}
        isUnlocked={Boolean(authUser)}
        onNavigate={navigatePublic}
        onLoginClick={openStudioOrLogin}
      />
    );
  }

  if (!firebaseAuthReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-blue-50/40 px-4">
        <div className="w-full max-w-sm rounded-2xl border border-blue-200 bg-white p-6 text-center shadow-xs space-y-2">
          <img
            src="/tubewave-logo.jpg"
            alt="TubeWave — Plan, Create, Grow"
            className="mx-auto h-14 w-auto object-contain"
          />
          <p className="text-xs font-medium text-blue-800">Loading your TubeWave Studio...</p>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return (
      <LoginChannelGateway
        onSignInWithChannels={handleSignIn}
        signingIn={signingIn}
        errorMsg={errorMsg}
        onClearError={() => setErrorMsg(null)}
        onNavigateHome={() => navigatePublic('home')}
        onNavigatePrivacy={() => navigatePublic('privacy')}
      />
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <ChangeAppPasswordModal
        open={changePassOpen}
        mode={appAuthMode}
        onChanged={(t) => setAppSessionToken(t)}
        onClose={() => setChangePassOpen(false)}
      />

      <ChannelSearchModal
        open={channelSearchOpen}
        initialQuery={sidebarSearchQuery}
        accessToken={accessToken}
        ownedChannelIds={workspace.channels
          .filter((c) => c.isAuthorizedOwned && c.youtubeChannelId)
          .map((c) => c.youtubeChannelId as string)}
        onChannelImported={(importedChannel, importedPosts) => {
          const alreadyExists = workspace.channels.some(
            (c) =>
              c.id === importedChannel.id ||
              (importedChannel.youtubeChannelId &&
                c.youtubeChannelId === importedChannel.youtubeChannelId)
          );
          if (
            !alreadyExists &&
            !isAdminUser &&
            userAccount &&
            userAccount.channelLimit !== -1 &&
            workspace.channels.length >= userAccount.channelLimit
          ) {
            setErrorMsg(
              `Channel limit reached: your ${PLAN_DEFINITIONS[userAccount.plan].label} plan allows up to ${formatChannelLimitLabel(userAccount.channelLimit)}. Contact admin to upgrade your plan.`
            );
            setChannelSearchOpen(false);
            return;
          }
          setTemporaryPreview(null);
          mergeImportedChannel(importedChannel, importedPosts);
          setActiveChannelId(importedChannel.id);
          setSelectedPostId('');
          setActiveTab('overview');
        }}
        onChannelPreview={(previewChannel, previewPosts) => {
          const starterPost: VideoPost = {
            id: `post-preview-${Date.now()}`,
            channelId: previewChannel.id,
            title: `${previewChannel.name} — New Video Draft`,
            altTitles: [],
            topicBrief: '',
            status: 'draft',
            format: 'long_form',
            scheduledFor: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 16),
            description: '',
            chapters: [],
            tags: [],
            hashtags: [],
            pinnedComment: '',
            thumbnail: {
              bgImageUrl: '/src/assets/images/thumb_bg_studio_1795938059963.jpg',
              headline: 'NEW VIDEO',
              subheadline: 'FULL GUIDE',
              kicker: previewChannel.name.toUpperCase(),
              accentColor: '#DC2626',
              textAlignment: 'left',
              scrimOpacity: 58,
              durationLabel: '10:00',
              fontScale: 1,
            },
            seoNotes: [],
            updatedAt: new Date().toISOString(),
          };
          setTemporaryPreview({
            channel: { ...previewChannel, isTemporaryPreview: true, isAuthorizedOwned: false },
            posts: previewPosts.length > 0 ? previewPosts : [starterPost],
          });
          setSelectedPostId('');
          setActiveTab('overview');
        }}
        onClose={() => setChannelSearchOpen(false)}
      />

      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 border-r border-slate-200 bg-white">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 py-2.5 backdrop-blur-xs sm:gap-4 sm:px-6 sm:py-3">
          <div className="flex items-center gap-2 min-w-0 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 lg:hidden shrink-0"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>

            <img
              src="/favicon-64x64.png"
              alt="TubeWave"
              className="h-7 w-7 rounded-md object-contain lg:hidden shrink-0"
            />

            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-xs text-slate-500 min-w-0"
            >
              <span className="font-medium text-slate-700 truncate hidden md:inline">
                {activeChannel?.name || 'Workspace'}
              </span>
              <span className="hidden md:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {activeTabLabel}
              </span>
            </nav>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 sm:gap-2.5">
            {accessToken && (
              <button
                type="button"
                onClick={() => syncLiveYouTubeChannels(accessToken)}
                disabled={syncingLive}
                title="Sync YouTube"
                aria-label="Sync YouTube"
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 sm:min-h-0 sm:px-3"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncingLive ? 'animate-spin' : ''}`}
                />
                <span className="hidden md:inline">
                  {syncingLive ? 'Fetching...' : 'Sync YouTube'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setChannelSearchOpen(true)}
              title="Find Channel"
              aria-label="Find Channel"
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 sm:min-h-0 sm:px-3.5"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Find Channel</span>
            </button>
            <button
              type="button"
              onClick={() => handleCreatePost('short')}
              disabled={!activeChannel}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 sm:min-h-0 sm:gap-1.5 sm:px-3"
            >
              <Plus className="h-3.5 w-3.5 text-red-600" />
              <span className="sm:hidden">Short</span>
              <span className="hidden sm:inline">New Short (9:16)</span>
            </button>
            <button
              type="button"
              onClick={() => handleCreatePost('long_form')}
              disabled={!activeChannel}
              className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-red-600 px-2.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50 whitespace-nowrap shrink-0 sm:min-h-0 sm:gap-1.5 sm:px-3.5"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="sm:hidden">16:9</span>
              <span className="hidden sm:inline">New 16:9 Video</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1360px] flex-1 p-4 sm:p-6">
          {temporaryPreview && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
              <div className="flex items-center gap-2 min-w-0">
                <Eye className="h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  <span className="font-bold">Opened Channel (Temporary):</span>{' '}
                  {temporaryPreview.channel.name} ({temporaryPreview.channel.handle}) — Ready to
                  manage, optimize &amp; post directly (clears on exit or refresh).
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTemporaryPreview(null);
                  setSelectedPostId('');
                }}
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 shrink-0"
              >
                Exit Channel
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              className={`mb-5 flex flex-col gap-2.5 rounded-xl border px-4 py-3 text-xs sm:flex-row sm:items-center ${
                pendingBrandChannels.length > 0
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-950'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              <div className="flex flex-1 items-start gap-2.5">
                {pendingBrandChannels.length > 0 ? (
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                )}
                <div className="flex-1 leading-relaxed">{errorMsg}</div>
              </div>
              <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
                {pendingBrandChannels.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      // Call synchronously from click event so browsers never block the Google popup
                      connectManagedYouTubeChannel()
                        .then(async ({ accessToken: brandToken }) => {
                          setErrorMsg(null);
                          const mineData = await safeFetchJson<{
                            channels?: YouTubeSearchChannelResult[];
                          }>('/api/youtube/my-channels', {
                            headers: { 'X-YouTube-Token': brandToken },
                          });
                          const discovered = Array.isArray(mineData.channels)
                            ? mineData.channels
                            : [];
                          const discoveredIds = discovered
                            .map((c) => c.youtubeChannelId)
                            .filter(Boolean);
                          registerChannelTokens(brandToken, discoveredIds);
                          setTokenVersion((v) => v + 1);
                          if (discoveredIds.length > 0) {
                            const discoveredSet = new Set(discoveredIds);
                            const remaining = pendingBrandChannels.filter(
                              (p) => !discoveredSet.has(p.youtubeChannelId)
                            );
                            setPendingBrandChannels(remaining);
                            if (remaining.length > 0) {
                              const pickedNames = discovered.map((c) => c.name).join(', ');
                              const missingNames = remaining.map((c) => c.name).join(', ');
                              setErrorMsg(
                                `Google returned "${pickedNames}", not "${missingNames}". Click "Select Brand Account" and choose the Brand Account name instead of your personal profile.`
                              );
                            }
                          } else {
                            setErrorMsg(
                              'No YouTube channels were found on that Google selection. Make sure you pick the Brand Account name (note: YouTube Studio Permissions alone are blocked by YouTube\'s API).'
                            );
                          }
                          for (const ch of discovered.slice(0, 15)) {
                            const imported = await safeFetchJson<{
                              channel: YouTubeChannel;
                              importedPosts?: VideoPost[];
                            }>('/api/youtube/import-channel', {
                              method: 'POST',
                              headers: {
                                'Content-Type': 'application/json',
                                'X-YouTube-Token': brandToken,
                                'X-YouTube-Tokens': JSON.stringify(getAllAccessTokens()),
                              },
                              body: JSON.stringify({
                                channel: ch,
                                importVideos: true,
                                ownershipType: 'managed',
                              }),
                            });
                            mergeImportedChannel(
                              imported.channel,
                              Array.isArray(imported.importedPosts)
                                ? imported.importedPosts
                                : []
                            );
                            setActiveChannelId((prev) => prev || imported.channel.id);
                          }
                        })
                        .catch((e) => {
                          setErrorMsg(
                            e instanceof Error
                              ? e.message
                              : 'Unable to open Google Brand Account selector.'
                          );
                        });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-2 text-[11px] font-semibold text-white hover:bg-indigo-800 whitespace-nowrap"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Select Brand Account</span>
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Dismiss message"
                  onClick={() => {
                    setErrorMsg(null);
                    setPendingBrandChannels([]);
                  }}
                >
                  <X
                    className={`h-4 w-4 ${
                      pendingBrandChannels.length > 0
                        ? 'text-indigo-700'
                        : 'text-red-600'
                    }`}
                  />
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="space-y-6">
              <div className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white" />
              <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
            </div>
          ) : accountBlockReason && userAccount ? (
            <AccountAccessGate
              account={userAccount}
              reason={accountBlockReason}
              refreshing={accountRefreshing}
              onRefresh={() => void handleRefreshAccount()}
              onSignOut={() => void handleSignOut()}
            />
          ) : activeTab === 'users' && showAdminTabs ? (
            appUnlocked ? (
              <AdminUsersView
                authUser={authUser}
                currentAccount={userAccount}
                isAdmin={isAdminUser}
                signingIn={signingIn}
                onSignIn={handleSignIn}
              />
            ) : (
              <AppPasswordGate
                inline
                sectionLabel="User Management"
                mode={appAuthMode}
                checking={authChecking}
                statusError={authStatusError}
                onRetryStatus={checkAuthStatus}
                onUnlocked={handleAppUnlocked}
              />
            )
          ) : activeTab === 'enquiries' && showAdminTabs ? (
            appUnlocked ? (
              <EnquiriesView />
            ) : (
              <AppPasswordGate
                inline
                sectionLabel="Enquiries & Leads"
                mode={appAuthMode}
                checking={authChecking}
                statusError={authStatusError}
                onRetryStatus={checkAuthStatus}
                onUnlocked={handleAppUnlocked}
              />
            )
          ) : !activeChannel ? (
            <AuthorizedChannelsPanel
              channels={workspace.channels}
              activeChannelId={activeChannelId}
              syncingLive={syncingLive}
              missingChannelIds={missingChannelIds}
              onRemoveChannel={(channelId) => void handleDeleteChannel(channelId)}
              hasChannelLiveToken={(ch) =>
                Boolean(
                  getAccessTokenForChannel(ch.youtubeChannelId) ||
                    (ch.ownershipType !== 'managed' && accessToken)
                )
              }
              onSelectChannel={(channelId) => {
                setTemporaryPreview(null);
                setActiveChannelId(channelId);
                setSelectedPostId('');
                setActiveTab('overview');
              }}
              onConnectManagedChannel={() =>
                void handleConnectManagedChannel().catch((e) =>
                  setErrorMsg(e instanceof Error ? e.message : 'Failed to connect channel.')
                )
              }
              onConnectDifferentAccount={() =>
                void handleConnectDifferentAccount().catch((e) =>
                  setErrorMsg(e instanceof Error ? e.message : 'Failed to connect channel.')
                )
              }
              onRefreshSync={() =>
                void handleRefreshSync().catch((e) =>
                  setErrorMsg(e instanceof Error ? e.message : 'Failed to sync channels.')
                )
              }
              onUpdateChannelOwnership={handleUpdateChannelOwnership}
            />
          ) : (
            <>
              {activeTab === 'overview' && !temporaryPreview && (
                <AuthorizedChannelsPanel
                  channels={workspace.channels}
                  activeChannelId={activeChannel.id}
                  syncingLive={syncingLive}
                  missingChannelIds={missingChannelIds}
                  onRemoveChannel={(channelId) => void handleDeleteChannel(channelId)}
                  hasChannelLiveToken={(ch) =>
                    Boolean(
                      getAccessTokenForChannel(ch.youtubeChannelId) ||
                        (ch.ownershipType !== 'managed' && accessToken)
                    )
                  }
                  onSelectChannel={(channelId) => {
                    setTemporaryPreview(null);
                    setActiveChannelId(channelId);
                    setSelectedPostId('');
                  }}
                  onConnectManagedChannel={() =>
                    void handleConnectManagedChannel().catch((e) =>
                      setErrorMsg(e instanceof Error ? e.message : 'Failed to connect channel.')
                    )
                  }
                  onConnectDifferentAccount={() =>
                    void handleConnectDifferentAccount().catch((e) =>
                      setErrorMsg(e instanceof Error ? e.message : 'Failed to connect channel.')
                    )
                  }
                  onRefreshSync={() =>
                    void handleRefreshSync().catch((e) =>
                      setErrorMsg(e instanceof Error ? e.message : 'Failed to sync channels.')
                    )
                  }
                  onUpdateChannelOwnership={handleUpdateChannelOwnership}
                />
              )}

              {activeTab === 'overview' && (
                <OverviewQueue
                  channel={activeChannel}
                  posts={channelPosts}
                  isAuthorized={Boolean(
                    getAccessTokenForChannel(activeChannel?.youtubeChannelId) || accessToken
                  )}
                  onOpenChannelSearch={() => setChannelSearchOpen(true)}
                  onCreatePost={handleCreatePost}
                  onEditPost={(postId) => {
                    setSelectedPostId(postId);
                    setActiveTab('composer');
                  }}
                  onEditThumbnail={(postId) => {
                    setSelectedPostId(postId);
                    setActiveTab('thumbnails');
                  }}
                  onUpdateStatus={handleUpdateStatus}
                  onDeletePost={handleDeletePost}
                  onOpenChannelSettings={() => setActiveTab('settings')}
                />
              )}

              {activeTab === 'composer' && (
                <PostComposer
                  channel={activeChannel}
                  posts={channelPosts}
                  selectedPost={selectedPost}
                  accessToken={
                    getAccessTokenForChannel(activeChannel?.youtubeChannelId) || accessToken
                  }
                  onSignIn={handleSignIn}
                  onSelectPost={(postId) => setSelectedPostId(postId)}
                  onCreatePost={handleCreatePost}
                  onSavePost={handleSavePost}
                  onDeletePost={handleDeletePost}
                  onOpenThumbnailStudio={(postId) => {
                    setSelectedPostId(postId);
                    setActiveTab('thumbnails');
                  }}
                  onUpdateChannel={handleUpdateChannel}
                />
              )}

              {activeTab === 'thumbnails' && (
                <ThumbnailStudio
                  channel={activeChannel}
                  posts={channelPosts}
                  selectedPost={selectedPost}
                  accessToken={
                    getAccessTokenForChannel(activeChannel?.youtubeChannelId) || accessToken
                  }
                  onSignIn={handleSignIn}
                  onSelectPost={(postId) => setSelectedPostId(postId)}
                  onSavePost={handleSavePost}
                  onUpdateChannel={handleUpdateChannel}
                />
              )}

              {activeTab === 'agent' && (
                <PageAgentPanel
                  channel={activeChannel}
                  posts={channelPosts}
                  onAgentChanges={({ createdPosts, updatedPosts, updatedChannel }) => {
                    if (temporaryPreview) {
                      setTemporaryPreview((prev) => {
                        if (!prev) return prev;
                        let nextPosts = prev.posts;
                        if (Array.isArray(updatedPosts) && updatedPosts.length > 0) {
                          const map = new Map(updatedPosts.map((p) => [p.id, p]));
                          nextPosts = nextPosts.map((p) => map.get(p.id) || p);
                        }
                        if (Array.isArray(createdPosts) && createdPosts.length > 0) {
                          nextPosts = [...createdPosts, ...nextPosts];
                        }
                        return {
                          channel: updatedChannel
                            ? { ...updatedChannel, isTemporaryPreview: true, isAuthorizedOwned: false }
                            : prev.channel,
                          posts: nextPosts,
                        };
                      });
                      return;
                    }
                    updateWorkspace((prev) => {
                      let nextChannels = prev.channels;
                      if (updatedChannel) {
                        nextChannels = prev.channels.map((c) =>
                          c.id === updatedChannel.id ? updatedChannel : c
                        );
                      }
                      let nextPosts = prev.posts;
                      if (Array.isArray(updatedPosts) && updatedPosts.length > 0) {
                        const map = new Map(updatedPosts.map((p) => [p.id, p]));
                        nextPosts = nextPosts.map((p) => map.get(p.id) || p);
                      }
                      if (Array.isArray(createdPosts) && createdPosts.length > 0) {
                        nextPosts = [...createdPosts, ...nextPosts];
                      }
                      return { channels: nextChannels, posts: nextPosts };
                    });
                  }}
                />
              )}

              {activeTab === 'settings' && (
                <ChannelSettings
                  channel={activeChannel}
                  totalChannels={workspace.channels.length}
                  isMissingOnYouTube={Boolean(
                    activeChannel.youtubeChannelId &&
                      missingChannelIds.includes(activeChannel.youtubeChannelId)
                  )}
                  accessToken={
                    getAccessTokenForChannel(activeChannel?.youtubeChannelId) || accessToken
                  }
                  onSignIn={handleSignIn}
                  onUpdateChannel={handleUpdateChannel}
                  onOpenChannelSearch={() => setChannelSearchOpen(true)}
                  onDeleteChannel={handleDeleteChannel}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
