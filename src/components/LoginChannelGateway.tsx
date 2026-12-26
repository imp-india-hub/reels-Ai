import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Layers,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { YouTubeSearchChannelResult } from '../types';
import { safeFetchJson } from '../lib/api';
import { GoogleSignInButton } from './GoogleSignInButton';

export interface PreSelectedChannel {
  channel: YouTubeSearchChannelResult;
  ownershipType: 'self' | 'managed';
}

interface LoginChannelGatewayProps {
  onSignInWithChannels: (channels: PreSelectedChannel[]) => Promise<void>;
  signingIn: boolean;
  errorMsg: string | null;
  onClearError: () => void;
  onNavigateHome: () => void;
  onNavigatePrivacy: () => void;
  initialQuery?: string;
}

export const LoginChannelGateway: React.FC<LoginChannelGatewayProps> = ({
  onSignInWithChannels,
  signingIn,
  errorMsg,
  onClearError,
  onNavigateHome,
  onNavigatePrivacy,
  initialQuery = '',
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [results, setResults] = useState<YouTubeSearchChannelResult[]>([]);
  const [selectedChannels, setSelectedChannels] = useState<PreSelectedChannel[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);
  const searchSeqRef = useRef(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const runSearch = useCallback(async (searchTerm: string) => {
    const trimmed = searchTerm.trim();
    if (!trimmed) return;

    const reqId = ++searchSeqRef.current;
    setSearching(true);
    setHasSearched(true);
    setLocalError(null);

    try {
      const data = await safeFetchJson<{
        channels?: YouTubeSearchChannelResult[];
      }>(`/api/youtube/search-channels?q=${encodeURIComponent(trimmed)}`);

      if (reqId !== searchSeqRef.current) return;
      setResults(Array.isArray(data.channels) ? data.channels : []);
    } catch (err) {
      if (reqId !== searchSeqRef.current) return;
      setLocalError(
        err instanceof Error
          ? err.message
          : 'Unable to search YouTube channels right now.'
      );
    } finally {
      if (reqId === searchSeqRef.current) {
        setSearching(false);
      }
    }
  }, []);

  // Debounced auto-search when query is long enough
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    const timer = window.setTimeout(() => {
      void runSearch(trimmed);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [query, runSearch]);

  const handleSelectChannel = (
    channel: YouTubeSearchChannelResult,
    ownershipType: 'self' | 'managed'
  ) => {
    onClearError();
    setLocalError(null);
    setSelectedChannels((prev) => {
      const existingIdx = prev.findIndex(
        (p) => p.channel.youtubeChannelId === channel.youtubeChannelId
      );
      if (existingIdx >= 0) {
        // Toggle or update category
        return prev.map((item, idx) =>
          idx === existingIdx ? { ...item, ownershipType } : item
        );
      }
      return [...prev, { channel, ownershipType }];
    });
  };

  const handleRemoveSelected = (channelId: string) => {
    setSelectedChannels((prev) =>
      prev.filter((p) => p.channel.youtubeChannelId !== channelId)
    );
  };

  const handleToggleOwnership = (channelId: string) => {
    setSelectedChannels((prev) =>
      prev.map((item) => {
        if (item.channel.youtubeChannelId === channelId) {
          const nextType: 'self' | 'managed' =
            item.ownershipType === 'self' ? 'managed' : 'self';
          return { ...item, ownershipType: nextType };
        }
        return item;
      })
    );
  };

  const handleProceedSignIn = async () => {
    onClearError();
    setLocalError(null);
    try {
      await onSignInWithChannels(selectedChannels);
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : 'Unable to authorize your selected channel. If it is a Brand Account, try signing in and picking the Brand Account name inside Studio.'
      );
    }
  };

  const activeError = errorMsg || localError;

  return (
    <div className="flex min-h-screen items-start justify-center bg-gradient-to-b from-blue-50/70 via-white to-amber-50/30 px-3 py-4 sm:px-4 sm:py-10">
      <div className="w-full max-w-2xl space-y-5">
        {/* Top Header & Logo */}
        <div className="rounded-2xl border border-blue-200/90 bg-white p-4 shadow-md shadow-blue-900/5 sm:p-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 pb-3.5 sm:pb-4">
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center rounded-lg transition-transform hover:scale-[1.02]"
            >
              <img
                src="/tubewave-logo.jpg"
                alt="TubeWave — Plan, Create, Grow"
                className="h-12 w-auto object-contain sm:h-14"
              />
            </button>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">
              <Layers className="h-3.5 w-3.5 text-blue-600" />
              <span>Studio Quick Setup</span>
            </span>
          </div>

          {/* 3-Step Guided Breadcrumbs */}
          <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
            <div
              className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-[11px] transition-all sm:justify-start sm:gap-2 sm:px-3 sm:text-xs ${
                selectedChannels.length === 0
                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 font-bold text-white shadow-sm shadow-blue-600/25'
                  : 'border border-blue-200 bg-blue-50 font-semibold text-blue-900'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  selectedChannels.length === 0
                    ? 'bg-white text-blue-700'
                    : 'bg-blue-600 text-white'
                }`}
              >
                1
              </span>
              <span className="truncate sm:hidden">Search</span>
              <span className="hidden truncate sm:inline">Search Channels</span>
            </div>
            <div
              className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-[11px] transition-all sm:justify-start sm:gap-2 sm:px-3 sm:text-xs ${
                selectedChannels.length > 0
                  ? 'bg-gradient-to-r from-indigo-600 to-blue-600 font-bold text-white shadow-sm shadow-indigo-600/25'
                  : 'border border-slate-200 bg-slate-50 font-medium text-slate-600'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  selectedChannels.length > 0
                    ? 'bg-white text-indigo-700'
                    : 'bg-indigo-100 text-indigo-700'
                }`}
              >
                2
              </span>
              <span className="truncate sm:hidden">Select</span>
              <span className="hidden truncate sm:inline">Add as Own / Brand</span>
            </div>
            <div
              className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-[11px] transition-all sm:justify-start sm:gap-2 sm:px-3 sm:text-xs ${
                selectedChannels.length > 0
                  ? 'border border-orange-300 bg-orange-50 font-bold text-orange-900'
                  : 'border border-slate-200 bg-slate-50 font-medium text-slate-600'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                  selectedChannels.length > 0
                    ? 'bg-orange-500 text-white'
                    : 'bg-orange-100 text-orange-700'
                }`}
              >
                3
              </span>
              <span className="truncate sm:hidden">Sign In</span>
              <span className="hidden truncate sm:inline">Login &amp; Dashboard</span>
            </div>
          </div>

          <div className="space-y-1 pt-1">
            <h1 className="font-display text-xl font-extrabold tracking-tight text-blue-950 sm:text-2xl">
              Find your channels &amp; connect to Studio
            </h1>
            <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
              Search any YouTube channel you own or manage as a manager. Add it as your Own (Self) or Brand (Other) channel, then sign in with Google to enter your live Dashboard.
            </p>
          </div>

          {activeError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div className="flex-1">{activeError}</div>
              <button
                type="button"
                onClick={() => {
                  onClearError();
                  setLocalError(null);
                }}
                className="text-red-500 hover:text-red-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Search Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runSearch(query);
            }}
            className="space-y-2.5 pt-1"
          >
            <div className="flex flex-col gap-2.5 sm:flex-row sm:gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-blue-600" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Channel name or @handle..."
                  className="min-h-[48px] w-full rounded-xl border-2 border-blue-200 bg-blue-50/40 py-2.5 pr-4 pl-10 text-sm font-medium text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <button
                type="submit"
                disabled={searching || !query.trim()}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-blue-600/25 transition-all hover:from-blue-500 hover:to-indigo-500 active:scale-[0.99] disabled:from-blue-400 disabled:to-indigo-400 disabled:shadow-none whitespace-nowrap shrink-0 sm:w-auto sm:px-6"
              >
                {searching ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>Searching...</span>
                  </>
                ) : (
                  <>
                    <Search className="h-4 w-4" />
                    <span>Find Channel</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Works for personal channels, brand accounts, and channels where you have manager rights.
            </p>
          </form>

          {/* Selected Channels to Connect Tray */}
          {selectedChannels.length > 0 && (
            <div className="rounded-xl border-2 border-blue-500 bg-blue-50/80 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-blue-950">
                  Ready to Connect ({selectedChannels.length} channel
                  {selectedChannels.length > 1 ? 's' : ''})
                </span>
                <span className="text-[11px] text-blue-700">
                  Click category to switch between Self &amp; Brand
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {selectedChannels.map(({ channel, ownershipType }) => (
                  <div
                    key={channel.youtubeChannelId}
                    className="flex items-center justify-between gap-2.5 rounded-lg border border-blue-200 bg-white p-2.5 shadow-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={channel.avatarUrl}
                        alt={channel.name}
                        referrerPolicy="no-referrer"
                        className="h-8 w-8 shrink-0 rounded-full border border-slate-200 object-cover bg-slate-100"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900">
                          {channel.name}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleOwnership(channel.youtubeChannelId)
                          }
                          className={`mt-0.5 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold transition-colors ${
                            ownershipType === 'self'
                              ? 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                              : 'bg-indigo-100 text-indigo-800 hover:bg-indigo-200'
                          }`}
                          title="Click to toggle category"
                        >
                          {ownershipType === 'self' ? (
                            <>
                              <UserCheck className="h-3 w-3 text-slate-600" />
                              <span>Self Authorized (Own)</span>
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="h-3 w-3 text-indigo-600" />
                              <span>Brand / Managed</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleRemoveSelected(channel.youtubeChannelId)
                      }
                      className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-red-600 shrink-0"
                      aria-label="Remove channel"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Login & Launch Action */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleProceedSignIn}
                  disabled={signingIn}
                  className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-orange-500/30 transition-all hover:from-orange-400 hover:to-orange-500 active:scale-[0.99] disabled:opacity-60"
                >
                  <ArrowRight className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {signingIn
                      ? 'Connecting Google & Entering Studio...'
                      : `Sign in with Google & Open Dashboard (${selectedChannels.length})`}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Search Results List */}
          {hasSearched && (
            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold text-slate-800">
                  Search Results ({results.length})
                </h2>
                <span className="text-[11px] text-slate-500">
                  Select ownership category below
                </span>
              </div>

              {searching ? (
                <div className="space-y-2">
                  <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
                  <div className="h-20 animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
                </div>
              ) : results.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center text-xs text-slate-500">
                  No channels found matching &ldquo;{query}&rdquo;. Check spelling or try searching your exact @handle.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                  {results.map((ch) => {
                    const selected = selectedChannels.find(
                      (p) => p.channel.youtubeChannelId === ch.youtubeChannelId
                    );
                    const isSelectedSelf = selected?.ownershipType === 'self';
                    const isSelectedManaged = selected?.ownershipType === 'managed';

                    return (
                      <div
                        key={ch.youtubeChannelId}
                        className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition-colors sm:flex-row sm:items-center ${
                          selected
                            ? 'border-blue-400 bg-blue-50/40'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <img
                            src={ch.avatarUrl}
                            alt={ch.name}
                            referrerPolicy="no-referrer"
                            className="h-10 w-10 shrink-0 rounded-full border border-slate-200 object-cover bg-slate-100"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-baseline gap-x-2">
                              <p className="truncate text-xs font-bold text-slate-900 sm:text-sm">
                                {ch.name}
                              </p>
                              <span className="font-mono text-[11px] text-slate-500">
                                {ch.handle}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500">
                              <span className="font-mono tabular-nums font-medium text-slate-700">
                                {ch.subscriberCount} subscribers
                              </span>
                              {ch.videoCount && (
                                <>
                                  {' '}
                                  ·{' '}
                                  <span className="font-mono tabular-nums">
                                    {ch.videoCount} videos
                                  </span>
                                </>
                              )}
                            </p>
                            {ch.description && (
                              <p className="mt-1 line-clamp-1 text-[11px] text-slate-500">
                                {ch.description}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Category selection buttons */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0 pt-1 sm:pt-0">
                          <button
                            type="button"
                            onClick={() => handleSelectChannel(ch, 'self')}
                            className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold transition-all sm:min-h-[34px] sm:flex-initial sm:rounded-lg sm:px-2.5 sm:py-1.5 ${
                              isSelectedSelf
                                ? 'border border-slate-400 bg-slate-800 text-white shadow-xs'
                                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <UserCheck className="h-3.5 w-3.5" />
                            <span>
                              {isSelectedSelf
                                ? '✓ Self (Selected)'
                                : '+ Add Own (Self)'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSelectChannel(ch, 'managed')}
                            className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold transition-all sm:min-h-[34px] sm:flex-initial sm:rounded-lg sm:px-2.5 sm:py-1.5 ${
                              isSelectedManaged
                                ? 'border border-indigo-700 bg-indigo-700 text-white shadow-xs'
                                : 'border border-indigo-200 bg-indigo-50/70 text-indigo-900 hover:bg-indigo-100'
                            }`}
                          >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>
                              {isSelectedManaged
                                ? '✓ Brand (Selected)'
                                : '+ Add Brand'}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Quick Direct Sign-in option */}
          <div className="rounded-2xl border border-blue-200/90 bg-gradient-to-br from-blue-50/80 via-white to-amber-50/60 p-4 shadow-xs sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-0.5">
                <p className="text-sm font-bold text-blue-950 sm:text-xs">
                  {selectedChannels.length > 0
                    ? 'Ready with your selected channels?'
                    : 'Prefer to sign in with Google directly?'}
                </p>
                <p className="text-xs text-slate-600 sm:text-[11px]">
                  {selectedChannels.length > 0
                    ? selectedChannels.some((s) => s.ownershipType === 'managed')
                      ? 'Brand channels may need a second one-click Brand Account selection right after Google sign-in.'
                      : 'All selected channels will be added to your workspace immediately.'
                    : 'We will automatically load the channels linked to your Google account.'}
                </p>
              </div>
              <GoogleSignInButton
                onClick={handleProceedSignIn}
                disabled={signingIn}
                size="lg"
                label={
                  signingIn
                    ? 'Signing in...'
                    : selectedChannels.length > 0
                    ? `Continue with Google (${selectedChannels.length})`
                    : 'Sign in with Google'
                }
                className="w-full shrink-0 sm:w-auto"
              />
            </div>
          </div>

          {/* Embed Preview warning */}
          {typeof window !== 'undefined' && window.self !== window.top && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2 text-[11px] text-blue-900">
              <span>Testing inside an embedded iframe preview?</span>
              <a
                href={window.location.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-950 hover:underline underline-offset-4 shrink-0"
              >
                <span>Open in a new tab</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}

          {/* Bottom Footer Links */}
          <div className="flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
            <button
              type="button"
              onClick={onNavigateHome}
              className="font-medium text-blue-700 hover:text-blue-950 hover:underline underline-offset-4"
            >
              ← Back to Home
            </button>
            <button
              type="button"
              onClick={onNavigatePrivacy}
              className="font-medium text-blue-700 hover:text-blue-950 hover:underline underline-offset-4"
            >
              Privacy Policy &amp; Terms
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
