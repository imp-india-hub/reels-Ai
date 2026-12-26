import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import type { YouTubeChannel } from '../types';

interface AuthorizedChannelsPanelProps {
  channels: YouTubeChannel[];
  activeChannelId: string;
  syncingLive: boolean;
  missingChannelIds?: string[];
  hasChannelLiveToken: (channel: YouTubeChannel) => boolean;
  onSelectChannel: (channelId: string) => void;
  onConnectManagedChannel: () => void;
  onConnectDifferentAccount: () => void;
  onRefreshSync?: () => void;
  onUpdateChannelOwnership?: (channelId: string, ownershipType: 'self' | 'managed') => void;
  onRemoveChannel?: (channelId: string) => void;
}

export const AuthorizedChannelsPanel: React.FC<AuthorizedChannelsPanelProps> = ({
  channels,
  activeChannelId,
  syncingLive,
  missingChannelIds = [],
  hasChannelLiveToken,
  onSelectChannel,
  onConnectManagedChannel,
  onConnectDifferentAccount,
  onRefreshSync,
  onUpdateChannelOwnership,
  onRemoveChannel,
}) => {
  const selfChannels = channels.filter((c) => c.ownershipType !== 'managed');
  const managedChannels = channels.filter((c) => c.ownershipType === 'managed');
  const missingSet = new Set(missingChannelIds);
  const missingChannelsCount = channels.filter(
    (c) => Boolean(c.youtubeChannelId && missingSet.has(c.youtubeChannelId))
  ).length;

  const renderChannelCard = (ch: YouTubeChannel) => {
    const isActive = ch.id === activeChannelId;
    const isManaged = ch.ownershipType === 'managed';
    const isMissing = Boolean(ch.youtubeChannelId && missingSet.has(ch.youtubeChannelId));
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

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px]">
          <button
            type="button"
            onClick={() =>
              onUpdateChannelOwnership?.(
                ch.id,
                isManaged ? 'self' : 'managed'
              )
            }
            className={`inline-flex items-center gap-1 font-semibold transition-colors hover:underline ${
              isManaged ? 'text-indigo-700' : 'text-slate-700'
            }`}
            title="Click to move between Self and Other Authorized"
          >
            {isManaged ? (
              <>
                <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
                <span>Other Authorized (Click to move to Self)</span>
              </>
            ) : (
              <>
                <UserCheck className="h-3.5 w-3.5 text-slate-600" />
                <span>Self Authorized (Click to move to Other)</span>
              </>
            )}
          </button>

          {isMissing && onRemoveChannel ? (
            <button
              type="button"
              onClick={() => onRemoveChannel(ch.id)}
              className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-red-600 transition-colors hover:bg-red-50"
            >
              <Trash2 className="h-3 w-3" />
              <span>Remove</span>
            </button>
          ) : (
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
          )}
        </div>
      </div>
    );
  };

  return (
    <section
      aria-label="Authorized YouTube Channels"
      className="mb-6 rounded-xl border border-slate-200 bg-white p-5 space-y-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="text-base font-bold tracking-tight text-slate-900">
              All Authorized Channels ({channels.length})
            </h2>
            <span className="font-mono text-xs text-slate-500 tabular-nums">
              Self Authorized: {selfChannels.length} · Other Authorized:{' '}
              {managedChannels.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            All self-authorized and other authorized managed channels on your account in one view. Click any channel badge to reassign between Self and Other.
          </p>
        </div>

        {onRefreshSync && (
          <button
            type="button"
            onClick={onRefreshSync}
            disabled={syncingLive}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingLive ? 'animate-spin' : ''}`} />
            <span>{syncingLive ? 'Syncing...' : 'Sync'}</span>
          </button>
        )}
      </div>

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

      {/* Self Authorized Section */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          <UserCheck className="h-3.5 w-3.5 text-slate-500" />
          <span>Self Authorized ({selfChannels.length})</span>
        </div>
        {selfChannels.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-4 text-xs text-slate-500">
            No self-owned YouTube channel synced yet. Click{' '}
            <button
              type="button"
              onClick={onRefreshSync}
              className="font-semibold text-blue-700 underline underline-offset-2"
            >
              Sync
            </button>{' '}
            to load your personal YouTube channel.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {selfChannels.map(renderChannelCard)}
          </div>
        )}
      </div>

      {/* Other Authorized (Managed / Brand) Section */}
      <div className="space-y-2.5 border-t border-slate-100 pt-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-indigo-900">
          <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
          <span>Other Authorized ({managedChannels.length})</span>
        </div>
        {managedChannels.length === 0 ? (
          <div className="flex flex-col gap-2.5 rounded-lg border border-dashed border-indigo-200 bg-indigo-50/40 px-4 py-3.5 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-600">
              Why 0? YouTube&apos;s initial sync returns channels under your personal profile token. If KM Workspace or another managed channel is listed under Self Authorized above, click its badge to instantly move it to Other Authorized!
            </p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onConnectManagedChannel}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-900 hover:bg-indigo-50 whitespace-nowrap"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Select Brand / Managed</span>
              </button>
              <button
                type="button"
                onClick={onConnectDifferentAccount}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Users className="h-3.5 w-3.5" />
                <span>Other Google Email</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {managedChannels.map(renderChannelCard)}
          </div>
        )}
      </div>
    </section>
  );
};
