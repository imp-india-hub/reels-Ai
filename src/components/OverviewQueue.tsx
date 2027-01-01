import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Edit3,
  FileText,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { VideoFormat, VideoPost, VideoStatus, YouTubeChannel } from '../types';
import { normalizeAssetUrl, YOUTUBE_TAG_CHAR_LIMIT } from '../constants';
import { ThumbnailPreview } from './ThumbnailPreview';

interface OverviewQueueProps {
  channel: YouTubeChannel;
  posts: VideoPost[];
  isAuthorized: boolean;
  onOpenChannelSearch: () => void;
  onCreatePost: (format?: VideoFormat) => void;
  onEditPost: (postId: string) => void;
  onEditThumbnail: (postId: string) => void;
  onUpdateStatus: (postId: string, status: VideoStatus) => void;
  onDeletePost: (postId: string) => void;
  onOpenChannelSettings: () => void;
  onSyncAllVideos?: () => Promise<{
    syncedCount: number;
    totalYouTubeVideos?: number | null;
    hasMoreVideos?: boolean;
  } | null>;
}

export const OverviewQueue: React.FC<OverviewQueueProps> = ({
  channel,
  posts,
  isAuthorized,
  onOpenChannelSearch,
  onCreatePost,
  onEditPost,
  onEditThumbnail,
  onUpdateStatus,
  onDeletePost,
  onOpenChannelSettings,
  onSyncAllVideos,
}) => {
  const [filter, setFilter] = useState<'all' | VideoStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncSummary, setSyncSummary] = useState<string | null>(null);

  const metrics = useMemo(() => {
    const scheduled = posts.filter((p) => p.status === 'scheduled').length;
    const drafts = posts.filter((p) => p.status === 'draft').length;
    const published = posts.filter((p) => p.status === 'published').length;
    const avgTagChars =
      posts.length > 0
        ? Math.round(
            posts.reduce((sum, p) => sum + p.tags.join(',').length, 0) / posts.length
          )
        : 0;
    return { total: posts.length, scheduled, drafts, published, avgTagChars };
  }, [posts]);

  const filteredPosts = useMemo(() => {
    return posts.filter((post) => {
      if (filter !== 'all' && post.status !== filter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          post.title.toLowerCase().includes(q) ||
          post.tags.some((t) => t.toLowerCase().includes(q)) ||
          post.topicBrief.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [posts, filter, searchQuery]);

  const renderStatus = (status: VideoStatus) => {
    if (status === 'published') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>Published</span>
        </span>
      );
    }
    if (status === 'scheduled') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
          <CalendarClock className="h-3.5 w-3.5 shrink-0" />
          <span>Scheduled</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
        <FileText className="h-3.5 w-3.5 shrink-0" />
        <span>Draft</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Channel Summary Header Strip */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <img
              src={normalizeAssetUrl(channel.avatarUrl)}
              alt={channel.name}
              referrerPolicy="no-referrer"
              className="h-14 w-14 shrink-0 rounded-full border border-slate-200 object-cover bg-slate-100"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h1 className="text-xl font-bold tracking-tight text-slate-900">
                  {channel.name}
                </h1>
                <span className="font-mono text-xs text-slate-500">{channel.handle}</span>
                {channel.youtubeChannelId && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {channel.isAuthorizedOwned && isAuthorized
                        ? 'Authorized for Live Posting'
                        : 'Connected YouTube Channel'}
                    </span>
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-slate-600">{channel.niche}</p>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                <span className="font-mono tabular-nums text-slate-700">
                  {channel.subscriberCount} subscribers
                </span>
                <span aria-hidden="true">·</span>
                <span>Cadence: {channel.uploadSchedule}</span>
                {channel.keywordPillars.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      Core keywords: {channel.keywordPillars.slice(0, 3).join(' / ')}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenChannelSearch}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Find Channel</span>
            </button>
            <button
              type="button"
              onClick={onOpenChannelSettings}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              Channel Settings
            </button>
            <button
              type="button"
              onClick={() => onCreatePost('short')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5 text-red-600" />
              <span>New Short (9:16)</span>
            </button>
            <button
              type="button"
              onClick={() => onCreatePost('long_form')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New 16:9 Video</span>
            </button>
          </div>
        </div>

        {/* 4-column tabular KPI strip */}
        <div className="mt-6 grid grid-cols-2 gap-6 border-t border-slate-100 pt-5 sm:grid-cols-4">
          <div>
            <p className="text-xs font-medium text-slate-500">Queue Inventory</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {metrics.total}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">Managed video posts</p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Scheduled Releases</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {metrics.scheduled}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">Queued for publish</p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Active Drafts</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {metrics.drafts}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">In SEO &amp; thumbnail prep</p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500">Avg Tag Utilization</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
              {metrics.avgTagChars}
              <span className="text-sm font-normal text-slate-400">
                /{YOUTUBE_TAG_CHAR_LIMIT}
              </span>
            </p>
            <p className="mt-0.5 text-xs text-slate-500">Characters per upload</p>
          </div>
        </div>
      </section>

      {/* Publishing Queue Table */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 self-start max-w-full">
            {(
              [
                { key: 'all', label: `All (${posts.length})` },
                { key: 'scheduled', label: `Scheduled (${metrics.scheduled})` },
                { key: 'draft', label: `Drafts (${metrics.drafts})` },
                { key: 'published', label: `Published (${metrics.published})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  filter === tab.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:justify-end">
            {channel.youtubeChannelId && isAuthorized && onSyncAllVideos && (
              <button
                type="button"
                disabled={syncingAll}
                onClick={async () => {
                  setSyncingAll(true);
                  setSyncSummary(null);
                  try {
                    const result = await onSyncAllVideos();
                    if (result) {
                      const totalSuffix = result.totalYouTubeVideos
                        ? ` of ${result.totalYouTubeVideos} on YouTube`
                        : '';
                      setSyncSummary(
                        `Synced ${result.syncedCount} YouTube posts${totalSuffix} for SEO check.`
                      );
                    }
                  } catch {
                    // Handled by parent error banner
                  } finally {
                    setSyncingAll(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-60 whitespace-nowrap shrink-0"
                title="Fetch up to 300 channel videos from YouTube so you can check SEO on every post"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncingAll ? 'animate-spin' : ''}`} />
                <span>{syncingAll ? 'Syncing Posts...' : 'Sync All YT Posts'}</span>
              </button>
            )}
            <div className="relative flex-1 sm:w-72 sm:flex-initial">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search titles, tags, or topics..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>
        {syncSummary && (
          <div className="border-b border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-800">
            {syncSummary}
          </div>
        )}

        {filteredPosts.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <p className="text-sm font-semibold text-slate-900">
              {posts.length === 0
                ? 'No video posts yet for this channel'
                : 'No posts match your active filter'}
            </p>
            <p className="mt-1 max-w-md text-xs text-slate-500">
              Create a new video post to generate an SEO-optimized description, high-performing
              tags, and a 1280×720 thumbnail.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => onCreatePost('short')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5 text-red-600" />
                <span>Create 9:16 Short</span>
              </button>
              <button
                type="button"
                onClick={() => onCreatePost('long_form')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create 16:9 Video</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 pr-4 pl-5">Video &amp; Packaging</th>
                  <th className="px-4 py-3">Format</th>
                  <th className="px-4 py-3">Publish Slot</th>
                  <th className="px-4 py-3 text-right">Tags</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="py-3 pr-5 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredPosts.map((post) => {
                  const tagChars = post.tags.join(',').length;
                  const formattedDate = post.scheduledFor
                    ? `${post.scheduledFor.replace('T', ' ')}${
                        post.scheduledTimezone
                          ? ` (${post.scheduledTimezone.split('/').pop()?.replace(/_/g, ' ') || post.scheduledTimezone})`
                          : ''
                      }`
                    : 'Unscheduled';

                  return (
                    <tr
                      key={post.id}
                      className="group transition-colors hover:bg-slate-50/80"
                    >
                      <td className="py-3 pr-4 pl-5">
                        <div className="flex items-center gap-3.5">
                          <button
                            type="button"
                            onClick={() => onEditThumbnail(post.id)}
                            title="Open in Thumbnail Studio"
                            className="w-28 shrink-0 overflow-hidden rounded-md border border-slate-200 transition-transform group-hover:scale-[1.01]"
                          >
                            <ThumbnailPreview config={post.thumbnail} compact />
                          </button>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onEditPost(post.id)}
                              className="block max-w-md truncate text-left font-medium text-slate-900 hover:text-red-600"
                            >
                              {post.title}
                            </button>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <span className="truncate max-w-[180px]">
                                Thumb: {post.thumbnail.headline || 'Custom Frame'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {post.chapters.length} chapters
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {post.title.length}/60 title chars
                              </span>
                              {post.youtubeVideoId && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono text-emerald-700">
                                    YT:{post.youtubeVideoId}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {post.format === 'short' ? '9:16 Short' : '16:9 Video'}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formattedDate}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <span className="text-slate-900">{post.tags.length}</span>
                        <span className="text-slate-400"> · {tagChars}c</span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            const order: VideoStatus[] = ['draft', 'scheduled', 'published'];
                            const next =
                              order[(order.indexOf(post.status) + 1) % order.length];
                            onUpdateStatus(post.id, next);
                          }}
                          title="Click to cycle status"
                          className="rounded-md px-2 py-1 transition-colors hover:bg-slate-100"
                        >
                          {renderStatus(post.status)}
                        </button>
                      </td>
                      <td className="py-3 pr-5 pl-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onEditPost(post.id)}
                            title="Edit SEO & Posting"
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>SEO</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditThumbnail(post.id)}
                            title="Open Thumbnail Studio"
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                          >
                            <ImageIcon className="h-3.5 w-3.5" />
                            <span>Thumb</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeletePost(post.id)}
                            title="Remove post from queue"
                            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
