import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ExternalLink,
  PlayCircle,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { VideoPost, YouTubeChannel, YouTubeSearchChannelResult } from '../types';
import { safeFetchJson } from '../lib/api';
import {
  connectManagedYouTubeChannel,
  getAccessTokenForChannel,
  getAllAccessTokens,
  registerChannelTokens,
} from '../lib/youtubeAuth';

interface ChannelSearchModalProps {
  open: boolean;
  initialQuery?: string;
  accessToken: string | null;
  ownedChannelIds?: string[];
  onChannelImported: (channel: YouTubeChannel, importedPosts: VideoPost[]) => void;
  onChannelPreview: (channel: YouTubeChannel, previewPosts: VideoPost[]) => void;
  onClose: () => void;
}

export const ChannelSearchModal: React.FC<ChannelSearchModalProps> = ({
  open,
  initialQuery = '',
  accessToken,
  ownedChannelIds = [],
  onChannelImported,
  onChannelPreview,
  onClose,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [searching, setSearching] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [results, setResults] = useState<YouTubeSearchChannelResult[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notManagedTarget, setNotManagedTarget] = useState<{
    channel: YouTubeSearchChannelResult;
    ownershipType: 'self' | 'managed';
  } | null>(null);
  const [authorizingBrand, setAuthorizingBrand] = useState(false);
  const [apiNotice, setApiNotice] = useState<string | null>(null);
  const [enableApiUrl, setEnableApiUrl] = useState<string | null>(null);
  const searchSeqRef = useRef(0);

  const managedChannelIdSet = useMemo(
    () => new Set<string>(ownedChannelIds),
    [ownedChannelIds]
  );

  useEffect(() => {
    if (open) {
      setQuery(initialQuery);
      setErrorMsg(null);
      setNotManagedTarget(null);
    } else {
      setResults([]);
      setHasSearched(false);
      setNotManagedTarget(null);
    }
  }, [open, initialQuery]);

  const runSearch = useCallback(
    async (searchTerm: string) => {
      const trimmed = searchTerm.trim();
      if (!trimmed) return;

      const reqId = ++searchSeqRef.current;
      setSearching(true);
      setHasSearched(true);
      setErrorMsg(null);
      try {
        const headers: Record<string, string> = {};
        const allTokens = getAllAccessTokens();
        if (accessToken) {
          headers['X-YouTube-Token'] = accessToken;
        }
        if (allTokens.length > 0) {
          headers['X-YouTube-Tokens'] = JSON.stringify(allTokens);
        }
        const data = await safeFetchJson<{
          channels?: YouTubeSearchChannelResult[];
          apiNotice?: string;
          enableApiUrl?: string;
        }>(`/api/youtube/search-channels?q=${encodeURIComponent(trimmed)}`, {
          headers,
        });
        if (reqId !== searchSeqRef.current) return;
        setResults(Array.isArray(data.channels) ? data.channels : []);
        if (data.apiNotice) {
          setApiNotice(data.apiNotice);
          setEnableApiUrl(data.enableApiUrl || null);
        }
      } catch (err) {
        if (reqId !== searchSeqRef.current) return;
        setErrorMsg(err instanceof Error ? err.message : 'Channel search failed.');
      } finally {
        if (reqId === searchSeqRef.current) {
          setSearching(false);
        }
      }
    },
    [accessToken]
  );

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    const timer = window.setTimeout(() => {
      void runSearch(trimmed);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [open, query, runSearch]);

  if (!open) return null;

  const handleAddAsOwnership = async (
    ch: YouTubeSearchChannelResult,
    ownershipType: 'self' | 'managed'
  ) => {
    setOpeningId(ch.youtubeChannelId);
    setErrorMsg(null);
    setNotManagedTarget(null);
    const channelTok = getAccessTokenForChannel(ch.youtubeChannelId) || accessToken;
    const allTokens = getAllAccessTokens();

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (channelTok) headers['X-YouTube-Token'] = channelTok;
      if (allTokens.length > 0) headers['X-YouTube-Tokens'] = JSON.stringify(allTokens);

      const data = await safeFetchJson<{
        channel: YouTubeChannel;
        importedPosts?: VideoPost[];
      }>('/api/youtube/import-channel', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          channel: ch,
          importVideos: true,
          ownershipType,
        }),
      });
      onChannelImported(
        { ...data.channel, ownershipType },
        Array.isArray(data.importedPosts) ? data.importedPosts : []
      );
      onClose();
    } catch (err) {
      const apiData =
        typeof err === 'object' && err !== null && 'data' in err
          ? (err as { data?: Record<string, unknown> | null }).data
          : null;
      if (apiData?.notManaged) {
        setNotManagedTarget({ channel: ch, ownershipType });
      }
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add channel.');
    } finally {
      setOpeningId(null);
    }
  };

  const handleAuthorizeBrandForChannel = async (
    targetChannel: YouTubeSearchChannelResult,
    ownershipType: 'self' | 'managed'
  ) => {
    setNotManagedTarget({ channel: targetChannel, ownershipType });
    setAuthorizingBrand(true);
    setErrorMsg(null);
    // Launch synchronously inside the click handler so browsers do not block Google's popup.
    connectManagedYouTubeChannel()
      .then(async ({ accessToken: brandToken }) => {
        const mineData = await safeFetchJson<{
          channels?: YouTubeSearchChannelResult[];
        }>('/api/youtube/my-channels', {
          headers: { 'X-YouTube-Token': brandToken },
        });
        const discovered = Array.isArray(mineData.channels) ? mineData.channels : [];
        const discoveredIds = discovered.map((c) => c.youtubeChannelId).filter(Boolean);
        registerChannelTokens(brandToken, discoveredIds);

        if (!discoveredIds.includes(targetChannel.youtubeChannelId)) {
          const pickedNames = discovered.map((c) => c.name).join(', ');
          setNotManagedTarget({ channel: targetChannel, ownershipType });
          setErrorMsg(
            pickedNames
              ? `Google returned "${pickedNames}", not "${targetChannel.name}". Click "Select Brand Account" and choose the "${targetChannel.name}" Brand Account inside Google's popup (not your personal profile).`
              : `No YouTube channels were returned for that selection. Choose the "${targetChannel.name}" Brand Account inside Google's popup (note: YouTube Studio Permissions alone cannot authorize third-party apps).`
          );
          return;
        }
        await handleAddAsOwnership(targetChannel, ownershipType);
      })
      .catch((err) => {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to authorize the Brand Account channel.'
        );
      })
      .finally(() => {
        setAuthorizingBrand(false);
      });
  };

  const handleAuthorizeBrandAndRetry = async () => {
    const target = notManagedTarget;
    if (!target) return;
    await handleAuthorizeBrandForChannel(target.channel, target.ownershipType);
  };

  const handleOpenPreview = async (ch: YouTubeSearchChannelResult) => {
    setOpeningId(ch.youtubeChannelId);
    setErrorMsg(null);
    try {
      const data = await safeFetchJson<{
        channel: YouTubeChannel;
        previewPosts?: VideoPost[];
      }>('/api/youtube/preview-channel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: ch }),
      });
      onChannelPreview(
        data.channel,
        Array.isArray(data.previewPosts) ? data.previewPosts : []
      );
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to open channel preview.'
      );
    } finally {
      setOpeningId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="channel-search-title"
    >
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50 shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
          <div>
            <h2 id="channel-search-title" className="text-base font-bold text-slate-900">
              Search YouTube Channels
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Connect channels you own or manage via Google OAuth, or open any channel in read-only preview mode.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close channel search"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Channel Search Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runSearch(query);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search any YouTube channel by name or @handle..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searching || !query.trim()}
              className="rounded-lg bg-red-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {searching ? 'Searching...' : 'Search Channel'}
            </button>
          </form>

          {errorMsg && (
            <div className="flex flex-col gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span className="leading-relaxed">{errorMsg}</span>
              </div>
              {notManagedTarget && (
                <button
                  type="button"
                  disabled={authorizingBrand}
                  onClick={() => void handleAuthorizeBrandAndRetry()}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-indigo-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>
                    {authorizingBrand ? 'Opening Google...' : 'Select Brand Account'}
                  </span>
                </button>
              )}
            </div>
          )}

          {apiNotice && (
            <div className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
              <p className="leading-relaxed">{apiNotice}</p>
              {enableApiUrl && (
                <a
                  href={enableApiUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 whitespace-nowrap shrink-0"
                >
                  <span>Enable YouTube API</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          )}

          {/* Search Results */}
          {hasSearched && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-700">
                  Channel Results ({results.length})
                </h3>
                <span className="text-[11px] text-slate-500">
                  Temporary unless authorized on your account
                </span>
              </div>
              {searching ? (
                <div className="space-y-2">
                  <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white" />
                  <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white" />
                </div>
              ) : results.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                  No YouTube channels matched &ldquo;{query}&rdquo;. Try another channel name or handle.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {results.map((ch) => {
                    const isManagedByUser = Boolean(
                      ch.isOwnedByUser || managedChannelIdSet.has(ch.youtubeChannelId)
                    );
                    const isOpening = openingId === ch.youtubeChannelId;
                    return (
                      <div
                        key={ch.youtubeChannelId}
                        className="rounded-xl border border-slate-200 bg-white p-4"
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex items-start gap-3.5 min-w-0">
                            <img
                              src={ch.avatarUrl}
                              alt={ch.name}
                              referrerPolicy="no-referrer"
                              className="h-12 w-12 shrink-0 rounded-full border border-slate-200 object-cover bg-slate-100"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-baseline gap-x-2">
                                <h3 className="text-sm font-semibold text-slate-900 truncate">
                                  {ch.name}
                                </h3>
                                <span className="font-mono text-xs text-slate-500">
                                  {ch.handle}
                                </span>
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                                <span className="font-mono tabular-nums text-slate-700">
                                  {ch.subscriberCount} subscribers
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  {ch.videoCount} videos
                                </span>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={`inline-flex items-center gap-1 font-medium ${
                                    isManagedByUser ? 'text-emerald-700' : 'text-amber-700'
                                  }`}
                                >
                                  <ShieldCheck className="h-3.5 w-3.5" />
                                  <span>
                                    {isManagedByUser
                                      ? 'Authorized on your account'
                                      : 'Requires Google / Brand Account sign-in'}
                                  </span>
                                </span>
                              </div>
                              {ch.description && (
                                <p className="mt-1.5 line-clamp-1 text-xs text-slate-500">
                                  {ch.description}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isOpening || authorizingBrand}
                              onClick={() => void handleOpenPreview(ch)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                            >
                              <PlayCircle className="h-3.5 w-3.5" />
                              <span>Preview</span>
                            </button>
                            <button
                              type="button"
                              disabled={isOpening || authorizingBrand}
                              onClick={() => void handleAddAsOwnership(ch, 'self')}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                            >
                              <span>{isOpening ? 'Adding...' : '+ Add as Own (Self)'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isOpening || authorizingBrand}
                              onClick={() => {
                                if (!isManagedByUser) {
                                  void handleAuthorizeBrandForChannel(ch, 'managed');
                                } else {
                                  void handleAddAsOwnership(ch, 'managed');
                                }
                              }}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" />
                              <span>
                                {isOpening
                                  ? 'Adding...'
                                  : authorizingBrand && notManagedTarget?.channel.youtubeChannelId === ch.youtubeChannelId
                                  ? 'Opening Google...'
                                  : '+ Add as Brand / Managed'}
                              </span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
