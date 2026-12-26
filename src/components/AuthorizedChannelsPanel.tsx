import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { YouTubeChannel } from '../types';

interface AuthorizedChannelsPanelProps {
  channels: YouTubeChannel[];
  activeChannelId: string;
  syncingLive: boolean;
  missingChannelIds?: string[];
  hasChannelLiveToken: (channel: YouTubeChannel) => boolean;
  onSelectChannel: (channelId: string) => void;
  onRefreshSync?: () => void;
  onRemoveChannel?: (channelId: string) => void;
}

export const AuthorizedChannelsPanel: React.FC<AuthorizedChannelsPanelProps> = ({
  channels,
  activeChannelId,
  syncingLive,
  missingChannelIds = [],
  hasChannelLiveToken,
  onSelectChannel,
  onRefreshSync,
  onRemoveChannel,
}) => {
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
            YouTube channels owned by your signed-in Google account.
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

      {channels.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center text-xs text-slate-500">
          No owned YouTube channel synced yet.{' '}
          {onRefreshSync && (
            <>
              Click{' '}
              <button
                type="button"
                onClick={onRefreshSync}
                className="font-semibold text-blue-700 underline underline-offset-2"
              >
                Sync
              </button>{' '}
              to load the YouTube channel owned by this Google account.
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
