import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  HelpCircle,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { YouTubeChannel } from '../types';

interface AuthorizedChannelsPanelProps {
  channels: YouTubeChannel[];
  activeChannelId: string;
  syncingLive: boolean;
  connectingAdditional?: boolean;
  missingChannelIds?: string[];
  hasChannelLiveToken: (channel: YouTubeChannel) => boolean;
  onSelectChannel: (channelId: string) => void;
  onRefreshSync?: () => void;
  onConnectAdditionalOwner?: () => void;
  onRemoveChannel?: (channelId: string) => void;
}

export const AuthorizedChannelsPanel: React.FC<AuthorizedChannelsPanelProps> = ({
  channels,
  activeChannelId,
  syncingLive,
  connectingAdditional = false,
  missingChannelIds = [],
  hasChannelLiveToken,
  onSelectChannel,
  onRefreshSync,
  onConnectAdditionalOwner,
  onRemoveChannel,
}) => {
  const [showAgencyGuide, setShowAgencyGuide] = useState(false);
  const missingSet = new Set(missingChannelIds);
  const missingChannelsCount = channels.filter(
    (c) => Boolean(c.youtubeChannelId && missingSet.has(c.youtubeChannelId))
  ).length;

  return (
    <section
      aria-label="Connected YouTube Channels"
      className="mb-6 rounded-xl border border-slate-200 bg-white p-5 space-y-4"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold tracking-tight text-slate-900">
            Connected Channels ({channels.length})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Channels owned by your Google account or Brand Accounts where you are invited as{' '}
            <span className="font-semibold text-slate-700">Owner</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setShowAgencyGuide((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap"
          >
            <HelpCircle className="h-3.5 w-3.5 text-blue-600" />
            <span>Agency / Client Guide</span>
          </button>

          {onConnectAdditionalOwner && (
            <button
              type="button"
              onClick={onConnectAdditionalOwner}
              disabled={connectingAdditional || syncingLive}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>
                {connectingAdditional
                  ? 'Connecting...'
                  : 'Connect Owner / Brand Channel'}
              </span>
            </button>
          )}

          {onRefreshSync && (
            <button
              type="button"
              onClick={onRefreshSync}
              disabled={syncingLive || connectingAdditional}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncingLive ? 'animate-spin' : ''}`}
              />
              <span>{syncingLive ? 'Syncing...' : 'Sync'}</span>
            </button>
          )}
        </div>
      </div>

      {(showAgencyGuide || channels.length === 0) && (
        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 text-xs text-slate-700 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold text-blue-950">
              How Clients &amp; Agencies Connect (Brand Account Owner Invite — No Password Sharing)
            </p>
            <a
              href="https://myaccount.google.com/brandaccounts"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
            >
              <span>Open Google Brand Accounts</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <ol className="list-decimal space-y-1 pl-4 text-xs leading-relaxed text-slate-700">
            <li>
              On their own device, the client opens{' '}
              <span className="font-mono text-[11px] font-semibold text-slate-900">
                myaccount.google.com/brandaccounts
              </span>
              , selects their channel&apos;s Brand Account, and clicks{' '}
              <span className="font-semibold text-slate-900">Manage permissions</span>.
            </li>
            <li>
              The client invites the agency&apos;s Google email with role{' '}
              <span className="font-semibold text-blue-950">Owner</span>{' '}
              <span className="text-slate-500">
                (note: YouTube Studio → Settings → Permissions &ldquo;Manager&rdquo; is blocked by Google for third-party apps)
              </span>
              .
            </li>
            <li>
              After accepting the email invite, the agency clicks{' '}
              <span className="font-semibold text-blue-950">
                Connect Owner / Brand Channel
              </span>{' '}
              above and picks that Brand Account inside Google&apos;s selector.
            </li>
          </ol>
        </div>
      )}

      {missingChannelsCount > 0 && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <p className="leading-snug">
            <span className="font-bold">
              {missingChannelsCount} channel{missingChannelsCount > 1 ? 's' : ''} not found on YouTube.
            </span>{' '}
            If deleted or removed on YouTube, click <span className="font-semibold">Remove</span> on the highlighted card below to clean up your Studio.
          </p>
        </div>
      )}

      {channels.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center text-xs text-slate-600">
          No personal YouTube channel on this Google email yet—and that&apos;s completely fine.{' '}
          {onConnectAdditionalOwner && (
            <>
              Click{' '}
              <button
                type="button"
                onClick={onConnectAdditionalOwner}
                className="font-semibold text-blue-700 underline underline-offset-2"
              >
                Connect Owner / Brand Channel
              </button>{' '}
              to connect a Brand Account where you are invited as Owner, or use{' '}
              <span className="font-semibold text-slate-800">Find Channel</span> to preview any channel.
            </>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {channels.map((ch) => {
            const isActive = ch.id === activeChannelId;
            const isMissing = Boolean(
              ch.youtubeChannelId && missingSet.has(ch.youtubeChannelId)
            );
            const liveReady = hasChannelLiveToken(ch);

            return (
              <div
                key={ch.id}
                className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                  isMissing
                    ? 'border-amber-300 bg-amber-50/50'
                    : isActive
                      ? 'border-blue-600 bg-blue-50/40'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectChannel(ch.id)}
                  className="flex items-start gap-3 text-left min-w-0"
                >
                  <img
                    src={ch.avatarUrl}
                    alt={ch.name}
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 shrink-0 rounded-full border border-slate-200 object-cover bg-slate-100"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {ch.name}
                      </p>
                      {isMissing ? (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                          <AlertTriangle className="h-3 w-3 text-amber-700" />
                          Missing on YouTube
                        </span>
                      ) : (
                        isActive && (
                          <span className="shrink-0 text-[11px] font-bold text-blue-700">
                            Active
                          </span>
                        )
                      )}
                    </div>
                    <p className="truncate font-mono text-[11px] text-slate-500">
                      {ch.handle} · {ch.subscriberCount} subscribers
                    </p>
                  </div>
                </button>

                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      liveReady ? 'text-emerald-700' : 'text-slate-500'
                    }`}
                  >
                    <CheckCircle2
                      className={`h-3.5 w-3.5 ${
                        liveReady ? 'text-emerald-600' : 'text-slate-400'
                      }`}
                    />
                    <span>{liveReady ? 'Live Ready' : 'Synced'}</span>
                  </span>

                  {isMissing && onRemoveChannel && (
                    <button
                      type="button"
                      onClick={() => onRemoveChannel(ch.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-600 transition-colors hover:bg-red-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
