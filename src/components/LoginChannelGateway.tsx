import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  LogIn,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { YouTubeSearchChannelResult } from '../types';
import { safeFetchJson } from '../lib/api';
import { GoogleSignInButton } from './GoogleSignInButton';

interface LoginChannelGatewayProps {
  onSignIn: (selectedChannel?: YouTubeSearchChannelResult) => Promise<void>;
  signingIn: boolean;
  errorMsg: string | null;
  onClearError: () => void;
  onNavigateHome: () => void;
  onNavigatePrivacy: () => void;
  initialQuery?: string;
}

export const LoginChannelGateway: React.FC<LoginChannelGatewayProps> = ({
  onSignIn,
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
  const [localError, setLocalError] = useState<string | null>(null);
  const [signingChannelId, setSigningChannelId] = useState<string | null>(null);
  const searchSeqRef = useRef(0);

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

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    const timer = window.setTimeout(() => {
      void runSearch(trimmed);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [query, runSearch]);

  const handleDirectSignIn = async (selectedChannel?: YouTubeSearchChannelResult) => {
    onClearError();
    setLocalError(null);
    setSigningChannelId(selectedChannel?.youtubeChannelId || null);
    try {
      await onSignIn(selectedChannel);
    } catch (err) {
      setLocalError(
        err instanceof Error
          ? err.message
          : 'Google sign-in failed or was cancelled.'
      );
    } finally {
      setSigningChannelId(null);
    }
  };

  const activeError = errorMsg || localError;

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-blue-50/70 via-white to-amber-50/30 px-4 py-8 sm:py-10">
      <div className="w-full max-w-xl rounded-2xl border border-blue-200/90 bg-white p-5 shadow-md shadow-blue-900/5 sm:p-7 space-y-5">
        {/* Logo Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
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
          <span className="text-xs font-semibold text-blue-700">
            Owner Sign-In
          </span>
        </div>

        {/* Heading & Copy */}
        <div className="space-y-1.5">
          <h1 className="font-display text-xl font-extrabold tracking-tight text-blue-950 sm:text-2xl">
            Find your channel &amp; login as owner
          </h1>
          <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
            Search your YouTube channel below and click <span className="font-semibold text-blue-950">Login as Owner</span>, or sign in directly with Google to load your owned channels automatically.
          </p>
        </div>

        {/* Inline Error */}
        {activeError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <div className="flex-1 leading-relaxed">{activeError}</div>
            <button
              type="button"
              aria-label="Dismiss error"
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

        {/* Search Own Channel Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch(query);
          }}
          className="space-y-2"
        >
          <label
            htmlFor="login-channel-search"
            className="block text-xs font-semibold text-slate-700"
          >
            Search your own YouTube channel
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-blue-600" />
              <input
                id="login-channel-search"
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Channel name or @handle..."
                className="min-h-[44px] w-full rounded-xl border border-blue-200 bg-blue-50/40 py-2 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>
            <button
              type="submit"
              disabled={searching || !query.trim()}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {searching ? (
                <>
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  <span>Searching...</span>
                </>
              ) : (
                <>
                  <Search className="h-3.5 w-3.5" />
                  <span>Find Channel</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Search Results */}
        {hasSearched && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">
                Search Results ({results.length})
              </span>
              <span className="text-[11px] text-slate-500">
                Owner Google account required
              </span>
            </div>

            {searching ? (
              <div className="space-y-2">
                <div className="h-16 animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
                <div className="h-16 animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
              </div>
            ) : results.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs text-slate-500">
                No channels matched &ldquo;{query}&rdquo;. Try your exact channel name or @handle.
              </div>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
                {results.map((ch) => {
                  const isBusy = signingIn && signingChannelId === ch.youtubeChannelId;
                  return (
                    <div
                      key={ch.youtubeChannelId}
                      className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white p-3 transition-colors hover:border-blue-300 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-3 min-w-0">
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
                          <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {ch.subscriberCount} subscribers
                            {ch.videoCount ? ` · ${ch.videoCount} videos` : ''}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={signingIn}
                        onClick={() => void handleDirectSignIn(ch)}
                        className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        <span>{isBusy ? 'Signing in...' : 'Login as Owner'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Direct Google Sign-In CTA */}
        <div className="space-y-3 rounded-xl border border-blue-100 bg-blue-50/50 p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-blue-950">
                Or sign in directly as owner
              </p>
              <p className="text-[11px] text-slate-600">
                Automatically loads all channels owned by your Google account.
              </p>
            </div>
            <GoogleSignInButton
              onClick={() => handleDirectSignIn()}
              disabled={signingIn}
              size="lg"
              label={
                signingIn && !signingChannelId
                  ? 'Signing in...'
                  : 'Sign in with Google'
              }
              className="w-full shrink-0 sm:w-auto"
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>Official Google OAuth</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>Tokens stay in browser memory only</span>
            </span>
          </div>
        </div>

        {/* Embedded Preview Helper */}
        {typeof window !== 'undefined' && window.self !== window.top && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2 text-[11px] text-blue-900">
            <span>Testing inside an embedded preview?</span>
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

        {/* Footer Links */}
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
  );
};
