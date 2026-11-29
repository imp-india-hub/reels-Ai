import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Lock,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { VideoPost, YouTubeChannel, YouTubeSearchChannelResult } from '../types';
import { safeFetchJson } from '../lib/api';
import { GoogleSignInButton } from './GoogleSignInButton';

interface ChannelSearchModalProps {
  open: boolean;
  initialQuery?: string;
  user: User | null;
  accessToken: string | null;
  onSignIn: () => Promise<void>;
  onChannelImported: (channel: YouTubeChannel, importedPosts: VideoPost[]) => void;
  onClose: () => void;
}

export const ChannelSearchModal: React.FC<ChannelSearchModalProps> = ({
  open,
  initialQuery = '',
  user,
  accessToken,
  onSignIn,
  onChannelImported,
  onClose,
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [searching, setSearching] = useState(false);
  const [loadingMine, setLoadingMine] = useState(false);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [myChannels, setMyChannels] = useState<YouTubeSearchChannelResult[]>([]);
  const [results, setResults] = useState<YouTubeSearchChannelResult[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [apiNotice, setApiNotice] = useState<string | null>(null);
  const [enableApiUrl, setEnableApiUrl] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setQuery(initialQuery);
      setErrorMsg(null);
    }
  }, [open, initialQuery]);

  const loadMyChannels = useCallback(async (token: string) => {
    setLoadingMine(true);
    try {
      const data = await safeFetchJson<{
        channels?: YouTubeSearchChannelResult[];
        apiNotice?: string;
        enableApiUrl?: string;
      }>('/api/youtube/my-channels', { headers: { 'X-YouTube-Token': token } });
      setMyChannels(Array.isArray(data.channels) ? data.channels : []);
      if (data.apiNotice) {
        setApiNotice(data.apiNotice);
        setEnableApiUrl(data.enableApiUrl || null);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to fetch your YouTube channels.'
      );
    } finally {
      setLoadingMine(false);
    }
  }, []);

  const runSearch = useCallback(
    async (searchTerm: string, tokenOverride?: string) => {
      const activeToken = tokenOverride || accessToken;
      const trimmed = searchTerm.trim();
      if (!trimmed) return;

      setSearching(true);
      setHasSearched(true);
      setErrorMsg(null);
      try {
        const headers: Record<string, string> = {};
        if (activeToken) {
          headers['X-YouTube-Token'] = activeToken;
        }
        const data = await safeFetchJson<{
          channels?: YouTubeSearchChannelResult[];
          apiNotice?: string;
          enableApiUrl?: string;
        }>(`/api/youtube/search-channels?q=${encodeURIComponent(trimmed)}`, {
          headers,
        });
        setResults(Array.isArray(data.channels) ? data.channels : []);
        if (data.apiNotice) {
          setApiNotice(data.apiNotice);
          setEnableApiUrl(data.enableApiUrl || null);
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Channel search failed.');
      } finally {
        setSearching(false);
      }
    },
    [accessToken]
  );

  useEffect(() => {
    if (!open) return;
    if (accessToken) {
      loadMyChannels(accessToken);
    }
    if (initialQuery.trim()) {
      runSearch(initialQuery, accessToken || undefined);
    }
  }, [open, accessToken, initialQuery, loadMyChannels, runSearch]);

  if (!open) return null;

  const handleAuthorizeClick = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    try {
      await onSignIn();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleConnectChannel = async (ch: YouTubeSearchChannelResult) => {
    setImportingId(ch.youtubeChannelId);
    setErrorMsg(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (accessToken) {
        headers['X-YouTube-Token'] = accessToken;
      }
      const data = await safeFetchJson<{
        channel: YouTubeChannel;
        importedPosts?: VideoPost[];
      }>('/api/youtube/import-channel', {
        method: 'POST',
        headers,
        body: JSON.stringify({ channel: ch, importVideos: true }),
      });
      onChannelImported(
        data.channel,
        Array.isArray(data.importedPosts) ? data.importedPosts : []
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to connect channel.');
    } finally {
      setImportingId(null);
    }
  };

  const renderChannelRow = (ch: YouTubeSearchChannelResult) => (
    <div
      key={ch.youtubeChannelId}
      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3.5 min-w-0">
        <img
          src={ch.avatarUrl}
          alt={ch.name}
          referrerPolicy="no-referrer"
          className="h-12 w-12 shrink-0 rounded-full border border-slate-200 object-cover bg-slate-100"
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <h3 className="text-sm font-semibold text-slate-900 truncate">{ch.name}</h3>
            <span className="font-mono text-xs text-slate-500">{ch.handle}</span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
            <span className="font-mono tabular-nums text-slate-700">
              {ch.subscriberCount} subscribers
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{ch.videoCount} videos</span>
            <span aria-hidden="true">·</span>
            {ch.isOwnedByUser ? (
              <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Authorized to manage &amp; post</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-slate-500">
                <Lock className="h-3 w-3" />
                <span>Live YouTube channel</span>
              </span>
            )}
          </div>
          {ch.description && (
            <p className="mt-1.5 line-clamp-1 text-xs text-slate-500">{ch.description}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {!accessToken && (
          <button
            type="button"
            onClick={handleAuthorizeClick}
            disabled={signingIn}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            Authorize Account
          </button>
        )}
        <button
          type="button"
          disabled={importingId === ch.youtubeChannelId}
          onClick={() => handleConnectChannel(ch)}
          className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
        >
          {importingId === ch.youtubeChannelId
            ? 'Connecting...'
            : ch.isOwnedByUser
              ? 'Manage & Post'
              : 'Import & Manage'}
        </button>
      </div>
    </div>
  );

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
              Search YouTube Channels &amp; Authorize Access
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Find any channel by name and grant YouTube permissions to manage metadata,
              thumbnails, and publish videos.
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
          {/* Authorization Gate / Status */}
          {!accessToken ? (
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1.5">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Authorize YouTube Channel Permissions
                  </h3>
                  <p className="text-xs leading-relaxed text-slate-600">
                    Sign in with the Google account that owns or manages your YouTube
                    channel to search live channels and enable posting, SEO updates, and
                    custom thumbnail uploads.
                  </p>
                  <ul className="pt-1 space-y-1 text-xs text-slate-600">
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      <span>Search channels by name &amp; import channel videos</span>
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      <span>Upload, schedule &amp; publish videos with tags and SEO copy</span>
                    </li>
                    <li className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                      <span>Update live video descriptions, tags &amp; 1280×720 thumbnails</span>
                    </li>
                  </ul>
                </div>
                <div className="shrink-0">
                  <GoogleSignInButton
                    onClick={handleAuthorizeClick}
                    disabled={signingIn}
                    label={signingIn ? 'Authorizing...' : 'Sign in with Google'}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3">
              <div className="flex items-center gap-2.5 text-xs text-emerald-900">
                <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
                <span>
                  Authorized as <span className="font-semibold">{user?.email || user?.displayName}</span>{' '}
                  · Manage &amp; Upload permissions active
                </span>
              </div>
              <button
                type="button"
                onClick={handleAuthorizeClick}
                disabled={signingIn}
                className="text-xs font-medium text-emerald-800 underline hover:text-emerald-950"
              >
                Switch Google Account
              </button>
            </div>
          )}

          {/* Channel Search Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runSearch(query);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search YouTube channel by name (e.g., Frame & Signal, MKBHD)..."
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
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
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
              <h3 className="text-xs font-semibold text-slate-700">
                Channel Search Results ({results.length})
              </h3>
              {searching ? (
                <div className="space-y-2">
                  <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white" />
                  <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white" />
                </div>
              ) : results.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
                  No YouTube channels matched "{query}". Try another channel name or handle.
                </div>
              ) : (
                <div className="space-y-2.5">{results.map(renderChannelRow)}</div>
              )}
            </div>
          )}

          {/* Authenticated User's Own Channels */}
          {accessToken && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-slate-700">
                Your Authorized YouTube Channels ({myChannels.length})
              </h3>
              {loadingMine ? (
                <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-white" />
              ) : myChannels.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-500">
                  No YouTube channels were found on this Google account. Use "Switch Google
                  Account" above if your channel is managed under another Brand Account.
                </div>
              ) : (
                <div className="space-y-2.5">{myChannels.map(renderChannelRow)}</div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
