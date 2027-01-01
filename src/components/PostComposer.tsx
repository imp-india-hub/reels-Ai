import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  ImagePlus,
  ListVideo,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  UploadCloud,
  Wand2,
  X,
} from 'lucide-react';
import type {
  GroundingSource,
  ThumbnailLogoBgStyle,
  TrendTagSuggestion,
  VideoChapter,
  VideoFormat,
  VideoPost,
  VideoStatus,
  YouTubeChannel,
  YouTubePrivacyStatus,
} from '../types';
import {
  formatBrandHashtag,
  replaceShortsInTitleWithBrand,
  SHORTS_CTA_PRESETS,
  YOUTUBE_DESCRIPTION_FOLD_CHARS,
  YOUTUBE_HASHTAG_MAX,
  YOUTUBE_SHORT_FOLD_CHARS,
  YOUTUBE_SHORT_TITLE_OPTIMAL_MAX,
  YOUTUBE_TAG_CHAR_LIMIT,
  YOUTUBE_TITLE_HARD_MAX,
  YOUTUBE_TITLE_OPTIMAL_MAX,
} from '../constants';
import {
  renderThumbnailToJpegBlob,
  resizeLogoFileToDataUrl,
  ThumbnailPreview,
} from './ThumbnailPreview';
import { ConfirmActionModal } from './ConfirmActionModal';
import {
  safeFetchJson,
  uploadThumbnailWithFormatFallback,
  waitForYouTubeVideoProcessing,
} from '../lib/api';
import {
  buildPresetDateTime,
  formatInTimeZone,
  formatRelativeTimeFromNow,
  getLocalTimeZone,
  getTimeZoneOffsetLabel,
  getTimeZoneOptions,
  zonedDateTimeToIso,
} from '../lib/timezone';
import {
  getCommentAccessToken,
  requestYouTubeCommentToken,
} from '../lib/youtubeAuth';

interface YouTubePlaylistOption {
  id: string;
  title: string;
  itemCount: number;
  privacyStatus: string;
  thumbnailUrl?: string;
}

interface PostComposerProps {
  channel: YouTubeChannel;
  posts: VideoPost[];
  selectedPost: VideoPost | null;
  accessToken: string | null;
  onSignIn: () => Promise<void>;
  onSelectPost: (postId: string) => void;
  onCreatePost: (format?: VideoFormat) => void;
  onSavePost: (updated: VideoPost) => Promise<void>;
  onDeletePost: (postId: string) => Promise<void>;
  onOpenThumbnailStudio: (postId: string) => void;
  onUpdateChannel?: (updated: YouTubeChannel) => Promise<void>;
}

type PendingLiveAction =
  | { type: 'publish_video' }
  | { type: 'update_metadata' }
  | { type: 'upload_thumbnail' }
  | { type: 'delete_live_video' }
  | null;

export const PostComposer: React.FC<PostComposerProps> = ({
  channel,
  posts,
  selectedPost,
  accessToken,
  onSignIn,
  onSelectPost,
  onCreatePost,
  onSavePost,
  onDeletePost,
  onOpenThumbnailStudio,
  onUpdateChannel,
}) => {
  const [targetKeywords, setTargetKeywords] = useState('');
  const [newTagInput, setNewTagInput] = useState('');
  const [newHashtagInput, setNewHashtagInput] = useState('');
  const [optimizing, setOptimizing] = useState(false);
  const [optimizedDone, setOptimizedDone] = useState(false);
  const [researchingTags, setResearchingTags] = useState(false);
  const [researchingHashtags, setResearchingHashtags] = useState(false);
  const [hashtagStrategySummary, setHashtagStrategySummary] = useState('');
  const [hashtagGroups, setHashtagGroups] = useState<{
    required: Array<{ tag: string; reason: string }>;
    reach: Array<{ tag: string; reason: string }>;
    hooks: Array<{ tag: string; reason: string }>;
    niches: Array<{ tag: string; reason: string }>;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setOptimizedDone(false);
    setHashtagGroups(null);
    setHashtagStrategySummary('');
  }, [selectedPost?.id]);

  // Live YouTube Publishing Controls
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [detectedVideoDims, setDetectedVideoDims] = useState<{
    width: number;
    height: number;
    duration: number;
  } | null>(null);
  const [privacyStatus, setPrivacyStatus] = useState<YouTubePrivacyStatus>('private');
  const [alsoUploadThumbnail, setAlsoUploadThumbnail] = useState(true);
  const [pendingAction, setPendingAction] = useState<PendingLiveAction>(null);
  const [liveBusy, setLiveBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadStageText, setUploadStageText] = useState<string>('');

  // Playlists & Pinned Comment Automation
  const [playlists, setPlaylists] = useState<YouTubePlaylistOption[]>([]);
  const [playlistsLoading, setPlaylistsLoading] = useState(false);
  const [playlistsError, setPlaylistsError] = useState<string | null>(null);
  const [addingToPlaylist, setAddingToPlaylist] = useState(false);
  const [postingComment, setPostingComment] = useState(false);

  const [trendSummary, setTrendSummary] = useState<string>('');
  const [trendSuggestions, setTrendSuggestions] = useState<TrendTagSuggestion[]>([]);
  const [groundingSources, setGroundingSources] = useState<GroundingSource[]>([]);

  const browserTimeZone = useMemo(() => getLocalTimeZone(), []);
  const activeTimeZone = selectedPost?.scheduledTimezone || browserTimeZone;
  const timeZoneOptions = useMemo(
    () => getTimeZoneOptions(activeTimeZone),
    [activeTimeZone]
  );

  const scheduleInfo = useMemo(() => {
    if (!selectedPost?.scheduledFor) {
      return {
        isoUtc: null as string | null,
        selectedLabel: '',
        utcLabel: '',
        browserLabel: '',
        relativeLabel: '',
        isPast: false,
        offsetLabel: getTimeZoneOffsetLabel(activeTimeZone),
      };
    }
    const isoUtc = zonedDateTimeToIso(selectedPost.scheduledFor, activeTimeZone);
    if (!isoUtc) {
      return {
        isoUtc: null,
        selectedLabel: 'Invalid date/time',
        utcLabel: '',
        browserLabel: '',
        relativeLabel: '',
        isPast: false,
        offsetLabel: getTimeZoneOffsetLabel(activeTimeZone),
      };
    }
    const targetDate = new Date(isoUtc);
    return {
      isoUtc,
      selectedLabel: formatInTimeZone(isoUtc, activeTimeZone),
      utcLabel: formatInTimeZone(isoUtc, 'UTC'),
      browserLabel: formatInTimeZone(isoUtc, browserTimeZone),
      relativeLabel: formatRelativeTimeFromNow(isoUtc),
      isPast: targetDate.getTime() <= Date.now(),
      offsetLabel: getTimeZoneOffsetLabel(activeTimeZone, targetDate),
    };
  }, [selectedPost?.scheduledFor, activeTimeZone, browserTimeZone]);

  const loadPlaylists = useCallback(async () => {
    if (!accessToken) {
      setPlaylists([]);
      setPlaylistsError(null);
      return;
    }
    setPlaylistsLoading(true);
    setPlaylistsError(null);
    try {
      const qs = channel.youtubeChannelId
        ? `?channelId=${encodeURIComponent(channel.youtubeChannelId)}`
        : '';
      const data = await safeFetchJson<{ playlists?: YouTubePlaylistOption[] }>(
        `/api/youtube/playlists${qs}`,
        {
          headers: { 'X-YouTube-Token': accessToken },
        }
      );
      setPlaylists(Array.isArray(data.playlists) ? data.playlists : []);
    } catch (err) {
      setPlaylistsError(
        err instanceof Error ? err.message : 'Unable to load YouTube playlists.'
      );
    } finally {
      setPlaylistsLoading(false);
    }
  }, [accessToken, channel.youtubeChannelId]);

  useEffect(() => {
    if (accessToken) {
      void loadPlaylists();
    } else {
      setPlaylists([]);
    }
  }, [accessToken, channel.youtubeChannelId, loadPlaylists]);

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      setErrorMsg('Clipboard access is unavailable in this browser context.');
    }
  };

  const tagString = useMemo(
    () => (selectedPost ? selectedPost.tags.join(',') : ''),
    [selectedPost]
  );
  const tagCharCount = tagString.length;

  const isShort = selectedPost?.format === 'short';
  const optimalTitleMax = isShort
    ? YOUTUBE_SHORT_TITLE_OPTIMAL_MAX
    : YOUTUBE_TITLE_OPTIMAL_MAX;
  const foldLimitChars = isShort
    ? YOUTUBE_SHORT_FOLD_CHARS
    : YOUTUBE_DESCRIPTION_FOLD_CHARS;

  const fullCompiledDescription = useMemo(() => {
    if (!selectedPost) return '';
    const chaptersBlock =
      selectedPost.chapters.length > 0 && selectedPost.format !== 'short'
        ? `\n\nChapters:\n${selectedPost.chapters
            .map((c) => `${c.time} ${c.label}`)
            .join('\n')}`
        : '';
    const linksBlock = channel.defaultLinks.trim()
      ? `\n\n${channel.defaultLinks.trim()}`
      : '';
    const baseHashtags = [...selectedPost.hashtags];
    if (
      selectedPost.format === 'short' &&
      !baseHashtags.some((h) => h.toLowerCase() === '#shorts') &&
      !/#shorts\b/i.test(selectedPost.description)
    ) {
      baseHashtags.unshift('#Shorts');
    }
    const hashtagsBlock =
      baseHashtags.length > 0
        ? `\n\n${baseHashtags.slice(0, YOUTUBE_HASHTAG_MAX).join(' ')}`
        : '';
    return `${selectedPost.description.trim()}${chaptersBlock}${linksBlock}${hashtagsBlock}`.trim();
  }, [selectedPost, channel.defaultLinks]);

  const checklist = useMemo(() => {
    if (!selectedPost) return [];
    const shortMode = selectedPost.format === 'short';
    const titleMax = shortMode
      ? YOUTUBE_SHORT_TITLE_OPTIMAL_MAX
      : YOUTUBE_TITLE_OPTIMAL_MAX;
    const foldChars = shortMode
      ? YOUTUBE_SHORT_FOLD_CHARS
      : YOUTUBE_DESCRIPTION_FOLD_CHARS;
    const titleLen = selectedPost.title.trim().length;
    const descFirstFold = selectedPost.description
      .slice(0, foldChars)
      .toLowerCase();
    const firstWordTokens = selectedPost.title
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 3);
    const keywordInFold =
      firstWordTokens.some((w) => descFirstFold.includes(w)) ||
      selectedPost.tags.some((t) => descFirstFold.includes(t.toLowerCase()));
    const hasShortsTag =
      selectedPost.hashtags.some((h) => h.toLowerCase() === '#shorts') ||
      /#shorts\b/i.test(selectedPost.description);
    const titleHasNoShorts = !/#shorts\b/i.test(selectedPost.title);

    return [
      {
        label: shortMode
          ? `Short title within ${titleMax}-char Shorts feed limit`
          : `Title length within ${titleMax}-char browse feed limit`,
        passed: titleLen > 0 && titleLen <= titleMax,
        detail: `${titleLen} / ${titleMax} chars`,
      },
      {
        label: `Title avoids #Shorts (use ${formatBrandHashtag(channel.name) || '#Brand'} instead)`,
        passed: titleHasNoShorts,
        detail: titleHasNoShorts ? 'No #Shorts in title' : 'Swap #Shorts for brand tag',
      },
      {
        label: `Primary topic keyword in first ${foldChars} description chars`,
        passed: keywordInFold,
        detail: keywordInFold ? 'Above-the-fold aligned' : 'Add primary keyword to line 1',
      },
      ...(shortMode
        ? [
            {
              label: '#Shorts indexing tag included in description hashtags',
              passed: hasShortsTag,
              detail: hasShortsTag ? '#Shorts active' : 'Auto-added on export/publish',
            },
          ]
        : []),
      {
        label: `Max # Hashtags (Required, Reach, Hooks, Niches: 8–${YOUTUBE_HASHTAG_MAX})`,
        passed:
          selectedPost.hashtags.length >= 8 &&
          selectedPost.hashtags.length <= YOUTUBE_HASHTAG_MAX,
        detail: `${selectedPost.hashtags.length} / ${YOUTUBE_HASHTAG_MAX} # tags`,
      },
      {
        label: shortMode
          ? 'Pacing beats mapped (3+ Hook/Payoff/Loop beats)'
          : 'Chapters / timestamps included (3+ markers)',
        passed: selectedPost.chapters.length >= 3,
        detail: shortMode
          ? `${selectedPost.chapters.length} beats`
          : `${selectedPost.chapters.length} chapters`,
      },
      {
        label: 'Tag budget utilized (280–500 chars)',
        passed: tagCharCount >= 280 && tagCharCount <= YOUTUBE_TAG_CHAR_LIMIT,
        detail: `${tagCharCount} / ${YOUTUBE_TAG_CHAR_LIMIT} chars`,
      },
      {
        label: shortMode
          ? '9:16 vertical cover headline & CTA badge set'
          : '16:9 thumbnail headline contrast hook set',
        passed: shortMode
          ? Boolean(
              selectedPost.thumbnail.headline.trim() &&
                (selectedPost.thumbnail.ctaText || '').trim()
            )
          : Boolean(selectedPost.thumbnail.headline.trim()),
        detail: shortMode
          ? selectedPost.thumbnail.headline
            ? `${selectedPost.thumbnail.headline} · ${selectedPost.thumbnail.ctaText || 'Add CTA'}`
            : 'Missing headline + CTA'
          : selectedPost.thumbnail.headline || 'Missing headline',
      },
    ];
  }, [selectedPost, tagCharCount]);

  if (!selectedPost) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
        <h2 className="text-base font-semibold text-slate-900">No video post selected</h2>
        <p className="mt-1 text-sm text-slate-500">
          Create a 9:16 YouTube Short or a 16:9 video post to build its optimized SEO package.
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => onCreatePost('short')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5 text-red-600" />
            <span>New Short (9:16)</span>
          </button>
          <button
            type="button"
            onClick={() => onCreatePost('long_form')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New 16:9 Video</span>
          </button>
        </div>
      </div>
    );
  }

  const updateField = <K extends keyof VideoPost>(key: K, value: VideoPost[K]) => {
    onSavePost({ ...selectedPost, [key]: value });
  };

  const handleFormatChange = (nextFormat: VideoFormat) => {
    if (nextFormat === selectedPost.format) return;
    let nextHashtags = [...selectedPost.hashtags];
    if (nextFormat === 'short' && !nextHashtags.some((h) => h.toLowerCase() === '#shorts')) {
      nextHashtags = ['#Shorts', ...nextHashtags].slice(0, YOUTUBE_HASHTAG_MAX);
    }
    const nextDuration =
      nextFormat === 'short' && selectedPost.thumbnail.durationLabel === '10:00'
        ? '0:45'
        : nextFormat === 'long_form' && selectedPost.thumbnail.durationLabel === '0:45'
          ? '10:00'
          : selectedPost.thumbnail.durationLabel;
    onSavePost({
      ...selectedPost,
      format: nextFormat,
      hashtags: nextHashtags,
      thumbnail: {
        ...selectedPost.thumbnail,
        textAlignment: nextFormat === 'short' ? 'center' : 'left',
        durationLabel: nextDuration,
      },
    });
  };

  const handleManualSave = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSavePost(selectedPost);
      setSuccessMsg('Draft saved to workspace.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save post.');
    } finally {
      setSaving(false);
    }
  };

  const postEngagementComment = async (
    youtubeVideoId: string,
    text: string
  ): Promise<{ commentId: string }> => {
    const cleanText = text.trim();
    if (!cleanText) {
      throw new Error('Add a Pinned Engagement Comment first.');
    }
    const tokenToTry = getCommentAccessToken() || accessToken;
    if (!tokenToTry) {
      throw new Error('Sign in with YouTube to post a comment.');
    }

    const doRequest = (token: string) =>
      safeFetchJson<{ commentId?: string }>(
        `/api/youtube/videos/${encodeURIComponent(youtubeVideoId)}/comment`,
        {
          method: 'POST',
          headers: {
            'X-YouTube-Token': token,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ text: cleanText }),
        }
      );

    try {
      const res = await doRequest(tokenToTry);
      return { commentId: res.commentId || 'posted' };
    } catch (err) {
      const apiErr = err as Error & { data?: { needsCommentScope?: boolean } | null };
      if (apiErr?.data?.needsCommentScope) {
        // Incrementally ask for youtube.force-ssl only when required
        const elevatedToken = await requestYouTubeCommentToken();
        const retryRes = await doRequest(elevatedToken);
        return { commentId: retryRes.commentId || 'posted' };
      }
      throw err;
    }
  };

  const handleManualPostComment = async () => {
    if (!selectedPost.youtubeVideoId) {
      setErrorMsg('Upload or link this video on YouTube before posting a comment.');
      return;
    }
    if (!selectedPost.pinnedComment.trim()) {
      setErrorMsg('Enter your engagement comment text first.');
      return;
    }
    if (!accessToken) {
      setErrorMsg('Connect your YouTube account first to post a comment.');
      return;
    }
    setPostingComment(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const { commentId } = await postEngagementComment(
        selectedPost.youtubeVideoId,
        selectedPost.pinnedComment
      );
      await onSavePost({ ...selectedPost, postedCommentId: commentId });
      setSuccessMsg(
        'Comment posted on YouTube! Click "Pin in YT Studio" to pin it to the top in one click.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to post comment to YouTube.'
      );
    } finally {
      setPostingComment(false);
    }
  };

  const handleManualAddToPlaylist = async () => {
    if (!selectedPost.youtubeVideoId) {
      setErrorMsg('Upload or link this video on YouTube first.');
      return;
    }
    if (!selectedPost.playlistId) {
      setErrorMsg('Choose a YouTube playlist first.');
      return;
    }
    if (!accessToken) {
      setErrorMsg('Connect your YouTube account first.');
      return;
    }
    setAddingToPlaylist(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const result = await safeFetchJson<{ alreadyPresent?: boolean }>(
        '/api/youtube/playlists/add-video',
        {
          method: 'POST',
          headers: {
            'X-YouTube-Token': accessToken,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            playlistId: selectedPost.playlistId,
            youtubeVideoId: selectedPost.youtubeVideoId,
          }),
        }
      );
      const label = selectedPost.playlistTitle || 'selected playlist';
      setSuccessMsg(
        result.alreadyPresent
          ? `Video is already inside "${label}".`
          : `Video added to playlist "${label}".`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to add video to playlist.'
      );
    } finally {
      setAddingToPlaylist(false);
    }
  };

  const executeConfirmedLiveAction = async () => {
    if (!pendingAction) return;
    if (!accessToken) {
      setPendingAction(null);
      setLiveBusy(true);
      setErrorMsg(null);
      try {
        await onSignIn();
        setSuccessMsg('YouTube session connected — click upload again to publish live.');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Google authorization failed.');
      } finally {
        setLiveBusy(false);
      }
      return;
    }
    setLiveBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      if (pendingAction.type === 'publish_video') {
        if (!videoFile) throw new Error('Select a video file to upload first.');
        const isScheduling =
          privacyStatus === 'private' && selectedPost.status === 'scheduled';
        const publishAtIso = isScheduling ? scheduleInfo.isoUtc || undefined : undefined;
        if (isScheduling && (!publishAtIso || scheduleInfo.isPast)) {
          throw new Error(
            'Scheduled publish date & time must be in the future. Check your timezone and update the slot before uploading.'
          );
        }

        const isVerticalFile = Boolean(
          detectedVideoDims && detectedVideoDims.height > detectedVideoDims.width
        );
        const effectiveFormat: VideoFormat = isVerticalFile
          ? 'short'
          : selectedPost.format;

        setUploadProgress(0);
        setUploadStageText('Initializing upload with YouTube...');
        const { uploadUrl } = await safeFetchJson<{ uploadUrl: string }>(
          '/api/youtube/videos/init-upload',
          {
            method: 'POST',
            headers: {
              'X-YouTube-Token': accessToken,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              title: selectedPost.title,
              description: fullCompiledDescription,
              tags: selectedPost.tags,
              privacyStatus,
              publishAt: publishAtIso,
              format: effectiveFormat,
              channelName: channel.name,
              contentType: videoFile.type || 'video/mp4',
              contentLength: videoFile.size,
            }),
          }
        );

        const CHUNK_SIZE = 4 * 1024 * 1024; // 4 MB (multiple of 256 KB, safely under Cloud Run 32 MB cap)
        let newVideoId = '';
        setUploadStageText('Uploading video chunks to YouTube...');
        for (let start = 0; start < videoFile.size; start += CHUNK_SIZE) {
          const end = Math.min(start + CHUNK_SIZE, videoFile.size);
          const chunkBlob = videoFile.slice(start, end);
          const chunkData = await safeFetchJson<{ done: boolean; youtubeVideoId?: string }>(
            '/api/youtube/videos/upload-chunk',
            {
              method: 'POST',
              headers: {
                'Content-Type': videoFile.type || 'video/mp4',
                'x-upload-url': uploadUrl,
                'x-content-range': `bytes ${start}-${end - 1}/${videoFile.size}`,
                'x-post-id': selectedPost.id,
                'x-privacy-status': privacyStatus,
                'x-is-scheduled': String(selectedPost.status === 'scheduled'),
              },
              body: chunkBlob,
            }
          );
          setUploadProgress(Math.round((end / videoFile.size) * 100));
          if (chunkData.done && chunkData.youtubeVideoId) {
            newVideoId = chunkData.youtubeVideoId;
            break;
          }
        }

        if (!newVideoId) {
          throw new Error('Upload completed without receiving a YouTube Video ID.');
        }

        const warnings: string[] = [];
        const extras: string[] = [];

        let syncedThumbUrl: string | undefined;
        if (alsoUploadThumbnail) {
          try {
            setUploadStageText(
              effectiveFormat === 'short'
                ? 'Processing 9:16 Short on YouTube so thumbnail locks in...'
                : 'Processing video on YouTube before locking thumbnail...'
            );
            await waitForYouTubeVideoProcessing(accessToken, newVideoId, (procStatus) => {
              setUploadStageText(
                effectiveFormat === 'short'
                  ? `Processing 9:16 Short on YouTube (${procStatus}) before setting thumbnail...`
                  : `Processing video on YouTube (${procStatus}) before setting thumbnail...`
              );
            });
            setUploadStageText(
              effectiveFormat === 'short'
                ? 'Uploading 9:16 Short thumbnail to YouTube...'
                : 'Uploading 1280×720 thumbnail to YouTube...'
            );
            const { ratio: uploadedRatio, thumbnailUrl } =
              await uploadThumbnailWithFormatFallback(
                accessToken,
                newVideoId,
                effectiveFormat,
                (fmt) => renderThumbnailToJpegBlob(selectedPost.thumbnail, fmt)
              );
            syncedThumbUrl = thumbnailUrl;
            extras.push(`${uploadedRatio} thumbnail`);
          } catch (thumbErr) {
            warnings.push(
              `Thumbnail: ${
                thumbErr instanceof Error
                  ? thumbErr.message
                  : 'channel verification may be required'
              }`
            );
          }
        }

        // Auto-add uploaded video to selected playlist
        if (selectedPost.autoAddToPlaylist && selectedPost.playlistId) {
          try {
            const plRes = await safeFetchJson<{ alreadyPresent?: boolean }>(
              '/api/youtube/playlists/add-video',
              {
                method: 'POST',
                headers: {
                  'X-YouTube-Token': accessToken,
                  'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                  playlistId: selectedPost.playlistId,
                  youtubeVideoId: newVideoId,
                }),
              }
            );
            extras.push(
              plRes.alreadyPresent
                ? `already in "${selectedPost.playlistTitle || 'playlist'}"`
                : `added to "${selectedPost.playlistTitle || 'playlist'}"`
            );
          } catch (plErr) {
            warnings.push(
              `Playlist: ${
                plErr instanceof Error ? plErr.message : 'could not add to playlist'
              }`
            );
          }
        }

        // Auto-post top-level engagement comment (can be pinned in 1 click in YT Studio)
        let postedCommentId = selectedPost.postedCommentId;
        if (selectedPost.autoPostComment && selectedPost.pinnedComment.trim()) {
          if (privacyStatus === 'private') {
            warnings.push(
              'Comment skipped because YouTube blocks comments on Private/Scheduled videos until they go Public or Unlisted — use "Post Comment Now" once live.'
            );
          } else {
            try {
              const commentRes = await postEngagementComment(
                newVideoId,
                selectedPost.pinnedComment
              );
              postedCommentId = commentRes.commentId || 'posted';
              extras.push('engagement comment posted');
            } catch (commentErr) {
              warnings.push(
                `Comment: ${
                  commentErr instanceof Error
                    ? commentErr.message
                    : 'could not auto-post comment'
                }`
              );
            }
          }
        }

        if (warnings.length > 0) {
          setErrorMsg(
            `Video uploaded (ID: ${newVideoId}), with notes: ${warnings.join(' · ')}`
          );
        }

        await onSavePost({
          ...selectedPost,
          format: effectiveFormat,
          youtubeVideoId: newVideoId,
          privacyStatus,
          postedCommentId,
          scheduledTimezone: activeTimeZone,
          thumbnail:
            syncedThumbUrl && !selectedPost.thumbnail.bgImageUrl
              ? { ...selectedPost.thumbnail, bgImageUrl: syncedThumbUrl }
              : selectedPost.thumbnail,
          status:
            privacyStatus === 'public'
              ? 'published'
              : selectedPost.status === 'scheduled'
                ? 'scheduled'
                : 'draft',
        });
        setVideoFile(null);
        setDetectedVideoDims(null);
        const extraSummary = extras.length > 0 ? ` + ${extras.join(' + ')}` : '';
        setSuccessMsg(`Uploaded to YouTube (Video ID: ${newVideoId}${extraSummary}).`);
      } else if (pendingAction.type === 'update_metadata') {
        if (!selectedPost.youtubeVideoId) throw new Error('Missing YouTube Video ID.');
        await safeFetchJson(
          `/api/youtube/videos/${encodeURIComponent(selectedPost.youtubeVideoId)}`,
          {
            method: 'PUT',
            headers: {
              'X-YouTube-Token': accessToken,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              title: selectedPost.title,
              description: fullCompiledDescription,
              tags: selectedPost.tags,
              privacyStatus: selectedPost.privacyStatus || privacyStatus,
              channelName: channel.name,
            }),
          }
        );

        let pushedThumbNote = '';
        let thumbUploadFailed = false;
        let syncedThumbUrl: string | undefined;
        if (alsoUploadThumbnail) {
          try {
            const { ratio: uploadedRatio, thumbnailUrl } =
              await uploadThumbnailWithFormatFallback(
                accessToken,
                selectedPost.youtubeVideoId,
                selectedPost.format,
                (fmt) => renderThumbnailToJpegBlob(selectedPost.thumbnail, fmt)
              );
            syncedThumbUrl = thumbnailUrl;
            pushedThumbNote = ` and ${uploadedRatio} thumbnail`;
          } catch (thumbErr) {
            thumbUploadFailed = true;
            setErrorMsg(
              `SEO metadata updated on YouTube, but thumbnail upload failed: ${
                thumbErr instanceof Error
                  ? thumbErr.message
                  : 'channel verification may be required'
              }`
            );
          }
        }

        if (syncedThumbUrl && !selectedPost.thumbnail.bgImageUrl) {
          await onSavePost({
            ...selectedPost,
            thumbnail: { ...selectedPost.thumbnail, bgImageUrl: syncedThumbUrl },
          });
        }

        if (!thumbUploadFailed) {
          setSuccessMsg(
            `Updated live YouTube title, SEO description, ${selectedPost.tags.length} tags${pushedThumbNote}.`
          );
        }
      } else if (pendingAction.type === 'upload_thumbnail') {
        if (!selectedPost.youtubeVideoId) throw new Error('Missing YouTube Video ID.');
        const { ratio: uploadedRatio, thumbnailUrl } =
          await uploadThumbnailWithFormatFallback(
            accessToken,
            selectedPost.youtubeVideoId,
            selectedPost.format,
            (fmt) => renderThumbnailToJpegBlob(selectedPost.thumbnail, fmt)
          );
        if (thumbnailUrl && !selectedPost.thumbnail.bgImageUrl) {
          await onSavePost({
            ...selectedPost,
            thumbnail: { ...selectedPost.thumbnail, bgImageUrl: thumbnailUrl },
          });
        }
        setSuccessMsg(`Updated live ${uploadedRatio} thumbnail on YouTube.`);
      } else if (pendingAction.type === 'delete_live_video') {
        if (!selectedPost.youtubeVideoId) throw new Error('Missing YouTube Video ID.');
        await safeFetchJson(
          `/api/youtube/videos/${encodeURIComponent(selectedPost.youtubeVideoId)}`,
          {
            method: 'DELETE',
            headers: { 'X-YouTube-Token': accessToken },
          }
        );
        await onDeletePost(selectedPost.id);
        setSuccessMsg('Deleted video from YouTube and removed from workspace.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Live YouTube operation failed.');
    } finally {
      setLiveBusy(false);
      setUploadProgress(null);
      setUploadStageText('');
      setPendingAction(null);
    }
  };

  const handleOptimizeAll = async () => {
    setOptimizing(true);
    setOptimizedDone(false);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const data = await safeFetchJson<{
        recommendedTitle?: string;
        altTitles?: string[];
        seoDescription?: string;
        chapters?: VideoChapter[];
        tags?: string[];
        hashtags?: string[];
        pinnedComment?: string;
        seoNotes?: string[];
        thumbnailHeadline?: string;
        thumbnailSubheadline?: string;
        thumbnailKicker?: string;
        thumbnailCta?: string;
      }>('/api/ai/optimize-post', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel,
          topicBrief: selectedPost.topicBrief || selectedPost.title,
          currentTitle: selectedPost.title,
          format: selectedPost.format,
          targetKeywords,
        }),
      });
      const nextPost: VideoPost = {
        ...selectedPost,
        title: replaceShortsInTitleWithBrand(
          data.recommendedTitle || selectedPost.title,
          channel.name
        ),
        altTitles: Array.isArray(data.altTitles)
          ? data.altTitles.map((t) => replaceShortsInTitleWithBrand(t, channel.name))
          : selectedPost.altTitles,
        description: data.seoDescription || selectedPost.description,
        chapters: Array.isArray(data.chapters) ? data.chapters : selectedPost.chapters,
        tags: Array.isArray(data.tags) ? data.tags : selectedPost.tags,
        hashtags: Array.isArray(data.hashtags)
          ? data.hashtags.slice(0, YOUTUBE_HASHTAG_MAX)
          : selectedPost.hashtags,
        pinnedComment: data.pinnedComment || selectedPost.pinnedComment,
        seoNotes: Array.isArray(data.seoNotes) ? data.seoNotes : selectedPost.seoNotes,
        thumbnail: {
          ...selectedPost.thumbnail,
          textAlignment:
            selectedPost.format === 'short' ? 'center' : selectedPost.thumbnail.textAlignment,
          scrimOpacity:
            selectedPost.format === 'short'
              ? Math.max(60, selectedPost.thumbnail.scrimOpacity)
              : selectedPost.thumbnail.scrimOpacity,
          headline: (data.thumbnailHeadline || selectedPost.thumbnail.headline).toUpperCase(),
          subheadline: (
            data.thumbnailSubheadline || selectedPost.thumbnail.subheadline
          ).toUpperCase(),
          kicker: (data.thumbnailKicker || selectedPost.thumbnail.kicker).toUpperCase(),
          ctaText: (
            data.thumbnailCta ||
            selectedPost.thumbnail.ctaText ||
            (selectedPost.format === 'short' ? 'WATCH NOW' : '')
          ).toUpperCase(),
        },
      };
      await onSavePost(nextPost);
      setOptimizedDone(true);
      setSuccessMsg(
        `Post is optimised! Updated SEO title, description, tags, and ${nextPost.hashtags.length} # hashtags.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to run SEO optimization.');
    } finally {
      setOptimizing(false);
    }
  };

  const handleResearchTrends = async () => {
    setResearchingTags(true);
    setErrorMsg(null);
    try {
      const data = await safeFetchJson<{
        summary?: string;
        suggestions?: TrendTagSuggestion[];
        groundingSources?: GroundingSource[];
      }>('/api/ai/trending-tags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          niche: channel.niche,
          channelName: channel.name,
          topic: selectedPost.topicBrief || selectedPost.title,
          format: selectedPost.format,
        }),
      });
      setTrendSummary(data.summary || '');
      setTrendSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
      setGroundingSources(Array.isArray(data.groundingSources) ? data.groundingSources : []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to research search trends.');
    } finally {
      setResearchingTags(false);
    }
  };

  const handleAddTags = (raw: string) => {
    const incoming = raw
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter((t) => t.length > 0 && !selectedPost.tags.includes(t));
    if (incoming.length === 0) {
      setNewTagInput('');
      return;
    }
    const nextTags = [...selectedPost.tags];
    for (const tag of incoming) {
      const candidate = [...nextTags, tag].join(',');
      if (candidate.length <= YOUTUBE_TAG_CHAR_LIMIT) {
        nextTags.push(tag);
      }
    }
    updateField('tags', nextTags);
    setNewTagInput('');
  };

  const handleRemoveTag = (tagToRemove: string) => {
    updateField(
      'tags',
      selectedPost.tags.filter((t) => t !== tagToRemove)
    );
  };

  const handleAddChapter = () => {
    const last = selectedPost.chapters[selectedPost.chapters.length - 1];
    const nextTime = last ? '08:00' : '00:00';
    const nextChapters: VideoChapter[] = [
      ...selectedPost.chapters,
      { time: nextTime, label: 'New section topic' },
    ];
    updateField('chapters', nextChapters);
  };

  const handleUpdateChapter = (index: number, field: 'time' | 'label', val: string) => {
    const next = selectedPost.chapters.map((ch, idx) =>
      idx === index ? { ...ch, [field]: val } : ch
    );
    updateField('chapters', next);
  };

  const handleDeleteChapter = (index: number) => {
    updateField(
      'chapters',
      selectedPost.chapters.filter((_, idx) => idx !== index)
    );
  };

  const mergeHashtags = (incoming: string[], base: string[] = selectedPost.hashtags) => {
    const seen = new Set<string>();
    const out: string[] = [];
    if (selectedPost.format === 'short') {
      seen.add('#shorts');
      out.push('#Shorts');
    }
    for (const raw of [...base, ...incoming]) {
      const cleaned = raw
        .trim()
        .replace(/^#+/, '')
        .replace(/[^\p{L}\p{N}_]/gu, '');
      if (!cleaned) continue;
      const formatted = `#${cleaned}`;
      const key = formatted.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(formatted);
      if (out.length >= YOUTUBE_HASHTAG_MAX) break;
    }
    return out;
  };

  const handleAddHashtag = () => {
    const tokens = newHashtagInput
      .split(/[\s,]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (tokens.length === 0) return;
    const merged = mergeHashtags(tokens);
    updateField('hashtags', merged);
    setNewHashtagInput('');
  };

  const handleResearchMaxHashtags = async () => {
    setResearchingHashtags(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const data = await safeFetchJson<{
        strategySummary?: string;
        groups?: {
          required: Array<{ tag: string; reason: string }>;
          reach: Array<{ tag: string; reason: string }>;
          hooks: Array<{ tag: string; reason: string }>;
          niches: Array<{ tag: string; reason: string }>;
        };
        hashtags?: string[];
      }>('/api/ai/research-hashtags', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel,
          topicBrief: selectedPost.topicBrief || selectedPost.title,
          title: selectedPost.title,
          description: selectedPost.description,
          format: selectedPost.format,
          targetKeywords,
        }),
      });
      if (data.groups) {
        setHashtagGroups(data.groups);
      }
      setHashtagStrategySummary(data.strategySummary || '');
      const aiList = Array.isArray(data.hashtags) ? data.hashtags : [];
      if (aiList.length > 0) {
        const merged = mergeHashtags(aiList);
        updateField('hashtags', merged);
        setSuccessMsg(
          `Found & applied ${merged.length} max # hashtags across Required, Reach, Hooks & Niches.`
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to find max hashtags right now.'
      );
    } finally {
      setResearchingHashtags(false);
    }
  };

  const handleUploadThumbnailLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const logoDataUrl = await resizeLogoFileToDataUrl(file);
      await onSavePost({
        ...selectedPost,
        thumbnail: {
          ...selectedPost.thumbnail,
          logoUrl: logoDataUrl,
          logoScale: selectedPost.thumbnail.logoScale ?? 1,
          logoBgStyle: selectedPost.thumbnail.logoBgStyle ?? 'none',
        },
      });
      setSuccessMsg('Top-right thumbnail logo added — it will be included when you post to YouTube.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load logo image.');
    }
  };

  const handleRemoveThumbnailLogo = () => {
    void onSavePost({
      ...selectedPost,
      thumbnail: {
        ...selectedPost.thumbnail,
        logoUrl: undefined,
      },
    });
  };

  const handleUseChannelDefaultLogo = () => {
    if (!channel.defaultLogoUrl) return;
    void onSavePost({
      ...selectedPost,
      thumbnail: {
        ...selectedPost.thumbnail,
        logoUrl: channel.defaultLogoUrl,
        logoScale:
          channel.defaultLogoScale ?? selectedPost.thumbnail.logoScale ?? 1,
        logoBgStyle:
          channel.defaultLogoBgStyle ?? selectedPost.thumbnail.logoBgStyle ?? 'none',
      },
    });
    setSuccessMsg('Applied channel default logo to the top-right corner.');
  };

  const handleSaveChannelDefaultLogo = async () => {
    if (!onUpdateChannel || !selectedPost.thumbnail.logoUrl) return;
    await onUpdateChannel({
      ...channel,
      defaultLogoUrl: selectedPost.thumbnail.logoUrl,
      defaultLogoScale: selectedPost.thumbnail.logoScale ?? 1,
      defaultLogoBgStyle: selectedPost.thumbnail.logoBgStyle ?? 'none',
    });
    setSuccessMsg('Saved as default channel logo for new posts.');
  };

  const modalConfig = (() => {
    if (!pendingAction) return null;
    if (pendingAction.type === 'publish_video') {
      return {
        title: isShort ? 'Publish 9:16 Short to YouTube?' : 'Publish 16:9 Video to YouTube?',
        description: `This will upload "${videoFile?.name}" as a ${
          isShort ? '9:16 YouTube Short (#Shorts)' : '16:9 Video'
        } to your authorized YouTube account.`,
        details: [
          `Channel: ${channel.name} (${channel.handle})`,
          `Format: ${isShort ? '9:16 YouTube Short (≤60s)' : '16:9 Long-form Video'}`,
          `Title: ${selectedPost.title}`,
          `Privacy: ${privacyStatus}${
            privacyStatus === 'private' && selectedPost.status === 'scheduled'
              ? ` · Scheduled for ${scheduleInfo.selectedLabel} (${scheduleInfo.utcLabel})`
              : ''
          }`,
          `Tags: ${selectedPost.tags.length} tags (${tagCharCount} chars)`,
          alsoUploadThumbnail
            ? isShort
              ? `Custom 9:16 cover thumbnail (with 16:9 fallback)${
                  selectedPost.thumbnail.logoUrl ? ' + top-right logo' : ''
                } will be uploaded automatically`
              : `Custom 1280×720 thumbnail${
                  selectedPost.thumbnail.logoUrl ? ' + top-right logo' : ''
                } will also be uploaded`
            : 'No custom thumbnail uploaded yet',
          selectedPost.autoAddToPlaylist && selectedPost.playlistId
            ? `Playlist: Auto-add to "${selectedPost.playlistTitle || selectedPost.playlistId}"`
            : 'Playlist: Not auto-added',
          selectedPost.autoPostComment && selectedPost.pinnedComment.trim()
            ? privacyStatus === 'private'
              ? 'Comment: Skipped while Private/Scheduled (post once live)'
              : 'Comment: Auto-post top-level engagement comment'
            : 'Comment: Not auto-posted',
        ],
        confirmLabel: isShort ? 'Confirm & Upload Short' : 'Confirm & Upload Video',
        danger: false,
      };
    }
    if (pendingAction.type === 'update_metadata') {
      return {
        title: alsoUploadThumbnail
          ? 'Push SEO & Thumbnail to YouTube?'
          : 'Overwrite Live YouTube Video Metadata?',
        description: `This will update the live YouTube ${
          isShort ? 'Short' : 'video'
        } (${selectedPost.youtubeVideoId}) with your current SEO title, description, tags${
          alsoUploadThumbnail ? ', and rendered thumbnail' : ''
        }.`,
        details: [
          `Video ID: ${selectedPost.youtubeVideoId}`,
          `Format: ${isShort ? '9:16 YouTube Short' : '16:9 Long-form Video'}`,
          `New Title: ${selectedPost.title}`,
          `Tags: ${selectedPost.tags.length} tags (${tagCharCount} chars)`,
          `Description Length: ${fullCompiledDescription.length} characters`,
          alsoUploadThumbnail
            ? isShort
              ? `Thumbnail: Upload 9:16 cover${
                  selectedPost.thumbnail.logoUrl ? ' + top-right logo' : ''
                } (16:9 fallback if needed)`
              : `Thumbnail: Upload 1280×720 thumbnail${
                  selectedPost.thumbnail.logoUrl ? ' + top-right logo' : ''
                }`
            : 'Thumbnail: Unchanged',
        ],
        confirmLabel: alsoUploadThumbnail
          ? 'Confirm & Push SEO + Thumbnail'
          : 'Confirm & Update SEO',
        danger: false,
      };
    }
    if (pendingAction.type === 'upload_thumbnail') {
      return {
        title: 'Replace Live YouTube Thumbnail?',
        description: `This will upload your ${
          isShort ? '1080×1920 (9:16)' : '1280×720 (16:9)'
        } studio thumbnail to YouTube video ${selectedPost.youtubeVideoId}.`,
        details: [
          `Video Title: ${selectedPost.title}`,
          `Format: ${isShort ? '9:16 YouTube Short' : '16:9 Long-form Video'}`,
          `Thumbnail Headline: ${selectedPost.thumbnail.headline || '(Custom Frame)'}`,
          `Top-Right Logo: ${selectedPost.thumbnail.logoUrl ? 'Included' : 'None'}`,
        ],
        confirmLabel: 'Upload Thumbnail',
        danger: false,
      };
    }
    return {
      title: 'Delete Video from YouTube?',
      description: `This will permanently delete "${selectedPost.title}" (ID: ${selectedPost.youtubeVideoId}) from YouTube. This action cannot be undone.`,
      details: [
        `YouTube Video ID: ${selectedPost.youtubeVideoId}`,
        `Channel: ${channel.name}`,
      ],
      confirmLabel: 'Permanently Delete Video',
      danger: true,
    };
  })();

  return (
    <div className="space-y-6">
      {modalConfig && (
        <ConfirmActionModal
          open={Boolean(pendingAction)}
          title={modalConfig.title}
          description={modalConfig.description}
          details={modalConfig.details}
          confirmLabel={modalConfig.confirmLabel}
          danger={modalConfig.danger}
          busy={liveBusy}
          onConfirm={executeConfirmedLiveAction}
          onCancel={() => setPendingAction(null)}
        />
      )}

      {/* Top Post Switcher & Save Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <label htmlFor="post-select" className="text-xs font-semibold text-slate-600">
            Active Video:
          </label>
          <select
            id="post-select"
            value={selectedPost.id}
            onChange={(e) => onSelectPost(e.target.value)}
            className="w-full min-w-0 sm:w-auto sm:max-w-md truncate rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
          >
            {posts.map((p) => (
              <option key={p.id} value={p.id}>
                [{p.status.toUpperCase()}] {p.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenThumbnailStudio(selectedPost.id)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>Thumbnail Studio</span>
          </button>
          <button
            type="button"
            onClick={handleManualSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Saving...' : 'Save Post'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <div className="flex-1">{errorMsg}</div>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X className="h-4 w-4 text-red-600" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <div className="flex-1">{successMsg}</div>
          <button type="button" onClick={() => setSuccessMsg(null)}>
            <X className="h-4 w-4 text-emerald-700" />
          </button>
        </div>
      )}

      {/* Main 2-column Workbench */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Column */}
        <div className="space-y-6 xl:col-span-7">
          {/* AI Topic Brief & Full SEO Package Generator */}
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  01. Video Concept &amp; AI {isShort ? 'Shorts' : '16:9'} SEO Package
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {isShort
                    ? 'Optimizes ≤50-char Shorts title, 100-char hook, #Shorts tags, 3 retention beats, and 9:16 cover copy.'
                    : 'Optimizes 60-char search title, 150-char search hook, searchable chapters, tags, and 16:9 thumbnail copy.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleOptimizeAll}
                disabled={optimizing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>
                  {optimizing
                    ? 'Optimizing...'
                    : isShort
                      ? 'Optimize 9:16 Short'
                      : 'Optimize 16:9 Package'}
                </span>
              </button>
            </div>

            {!optimizing && optimizedDone && (
              <div
                role="status"
                className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                <span>Post is optimised</span>
              </div>
            )}

            {/* Prominent Post Format Selector */}
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleFormatChange('long_form')}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  !isShort
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">16:9 Video Post</span>
                  <span className="font-mono text-[11px] opacity-80">1280×720</span>
                </div>
                <p className="mt-0.5 text-[11px] opacity-80">
                  Search &amp; browse feed · 5–6 chapters · custom thumbnail
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleFormatChange('short')}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  isShort
                    ? 'border-red-600 bg-red-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">9:16 YouTube Short (≤60s)</span>
                  <span className="font-mono text-[11px] opacity-80">1080×1920</span>
                </div>
                <p className="mt-0.5 text-[11px] opacity-85">
                  Shorts shelf &amp; loop pacing · #Shorts indexing · vertical cover
                </p>
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  {isShort ? 'Short Hook & Script Beats' : 'Topic Brief / Script Notes'}
                </label>
                <textarea
                  rows={2}
                  value={selectedPost.topicBrief}
                  onChange={(e) => updateField('topicBrief', e.target.value)}
                  placeholder={
                    isShort
                      ? 'e.g., 35-second vertical teardown showing 1 lighting tweak that doubles camera sharpness...'
                      : 'e.g., Walking through my single-person 4K desk setup with fixed key light and zero cable clutter...'
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Priority Target Keywords (optional)
                </label>
                <input
                  type="text"
                  value={targetKeywords}
                  onChange={(e) => setTargetKeywords(e.target.value)}
                  placeholder={
                    isShort
                      ? 'e.g., youtube shorts lighting, creator tips, 60 second studio'
                      : 'e.g., youtube studio setup, solo creator desk, key light placement'
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Title & Posting Metadata */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
            <div>
              {(() => {
                const brandTag = formatBrandHashtag(channel.name);
                const hasBrandTagInTitle = Boolean(
                  brandTag &&
                    selectedPost.title.toLowerCase().includes(brandTag.toLowerCase())
                );
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-sm font-semibold text-slate-900">
                      02. {isShort ? 'Shorts Title' : 'Video Title'} &amp; Publishing Slot
                    </label>
                    <div className="flex items-center gap-2">
                      {brandTag && !hasBrandTagInTitle && (
                        <button
                          type="button"
                          onClick={() => {
                            const base = replaceShortsInTitleWithBrand(
                              selectedPost.title,
                              channel.name
                            );
                            const nextTitle = base.toLowerCase().includes(brandTag.toLowerCase())
                              ? base
                              : `${base.trim()} ${brandTag}`.trim().slice(0, YOUTUBE_TITLE_HARD_MAX);
                            updateField('title', nextTitle);
                          }}
                          className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                        >
                          + {brandTag}
                        </button>
                      )}
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          selectedPost.title.length > optimalTitleMax
                            ? 'text-amber-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {selectedPost.title.length} / {optimalTitleMax} optimal (max{' '}
                        {YOUTUBE_TITLE_HARD_MAX})
                      </span>
                    </div>
                  </div>
                );
              })()}
              <input
                type="text"
                maxLength={YOUTUBE_TITLE_HARD_MAX}
                value={selectedPost.title}
                onChange={(e) => updateField('title', e.target.value)}
                className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-slate-400 focus:outline-none"
              />
              {/#shorts\b/i.test(selectedPost.title) && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  <span>
                    Title contains <span className="font-mono font-semibold">#Shorts</span>. Use{' '}
                    <span className="font-mono font-semibold">
                      {formatBrandHashtag(channel.name) || channel.name}
                    </span>{' '}
                    in the title instead and keep <span className="font-mono">#Shorts</span> in
                    Section 03 Hashtags.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextTitle = replaceShortsInTitleWithBrand(
                        selectedPost.title,
                        channel.name
                      );
                      const nextHashtags =
                        isShort &&
                        !selectedPost.hashtags.some(
                          (h) => h.toLowerCase() === '#shorts'
                        )
                          ? ['#Shorts', ...selectedPost.hashtags].slice(
                              0,
                              YOUTUBE_HASHTAG_MAX
                            )
                          : selectedPost.hashtags;
                      void onSavePost({
                        ...selectedPost,
                        title: nextTitle,
                        hashtags: nextHashtags,
                      });
                    }}
                    className="rounded-md bg-amber-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-800 whitespace-nowrap"
                  >
                    Use {formatBrandHashtag(channel.name) || channel.name} instead
                  </button>
                </div>
              )}

              {selectedPost.altTitles.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  <p className="text-[11px] font-medium text-slate-500">
                    A/B Title Variants (click to swap):
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {selectedPost.altTitles.map((alt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => updateField('title', alt)}
                        className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs text-slate-700 transition-colors hover:border-slate-300 hover:bg-white hover:text-slate-900"
                      >
                        <span className="truncate pr-3">{alt}</span>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                          {alt.length}c
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Format</label>
                  <select
                    value={selectedPost.format}
                    onChange={(e) => handleFormatChange(e.target.value as VideoFormat)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
                  >
                    <option value="long_form">16:9 Video (Long-form)</option>
                    <option value="short">9:16 YouTube Short (≤60s)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Status</label>
                  <select
                    value={selectedPost.status}
                    onChange={(e) => updateField('status', e.target.value as VideoStatus)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
                  >
                    <option value="draft">Draft</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="published">Published</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Publish Date &amp; Time
                  </label>
                  <input
                    type="datetime-local"
                    value={selectedPost.scheduledFor}
                    onChange={(e) =>
                      onSavePost({
                        ...selectedPost,
                        scheduledFor: e.target.value,
                        scheduledTimezone: activeTimeZone,
                      })
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Schedule Timezone
                  </label>
                  <select
                    value={activeTimeZone}
                    onChange={(e) =>
                      updateField('scheduledTimezone', e.target.value)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
                  >
                    {timeZoneOptions.map((tz) => (
                      <option key={tz.value} value={tz.value}>
                        {tz.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Timezone clarity & quick presets */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <Clock className="h-3.5 w-3.5 text-slate-500" />
                    <span>
                      Schedule Clarity ({scheduleInfo.offsetLabel})
                    </span>
                    {scheduleInfo.relativeLabel && (
                      <span
                        className={`font-mono text-[11px] font-medium ${
                          scheduleInfo.isPast && selectedPost.status === 'scheduled'
                            ? 'text-red-600'
                            : 'text-emerald-700'
                        }`}
                      >
                        · {scheduleInfo.relativeLabel}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onSavePost({
                          ...selectedPost,
                          status: 'scheduled',
                          scheduledTimezone: activeTimeZone,
                          scheduledFor: buildPresetDateTime('plus2h', activeTimeZone),
                        })
                      }
                      className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      +2 Hours
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSavePost({
                          ...selectedPost,
                          status: 'scheduled',
                          scheduledTimezone: activeTimeZone,
                          scheduledFor: buildPresetDateTime('tomorrow_18', activeTimeZone),
                        })
                      }
                      className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Tomorrow 6 PM
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSavePost({
                          ...selectedPost,
                          status: 'scheduled',
                          scheduledTimezone: activeTimeZone,
                          scheduledFor: buildPresetDateTime('next_sat_11', activeTimeZone),
                        })
                      }
                      className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                    >
                      Next Sat 11 AM
                    </button>
                  </div>
                </div>

                {scheduleInfo.isoUtc && (
                  <div className="grid grid-cols-1 gap-2 border-t border-slate-200/80 pt-2 text-[11px] sm:grid-cols-2">
                    <div>
                      <span className="text-slate-500">Selected timezone: </span>
                      <span className="font-mono font-medium text-slate-900">
                        {scheduleInfo.selectedLabel}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Sent to YouTube (UTC): </span>
                      <span className="font-mono font-medium text-slate-900">
                        {scheduleInfo.utcLabel}
                      </span>
                    </div>
                    {activeTimeZone !== browserTimeZone && (
                      <div className="sm:col-span-2">
                        <span className="text-slate-500">
                          Your browser time ({browserTimeZone}):{' '}
                        </span>
                        <span className="font-mono font-medium text-slate-900">
                          {scheduleInfo.browserLabel}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {selectedPost.status === 'scheduled' && scheduleInfo.isPast && (
                  <p className="text-[11px] font-medium text-red-600">
                    This scheduled time is in the past. Pick a future date/time before uploading to YouTube.
                  </p>
                )}
                {selectedPost.status === 'scheduled' &&
                  !selectedPost.youtubeVideoId &&
                  privacyStatus !== 'private' && (
                    <p className="text-[11px] font-medium text-amber-700">
                      YouTube only honors scheduled publish times when Visibility is set to{' '}
                      <strong>Private (or Scheduled)</strong>.
                    </p>
                  )}
              </div>
            </div>
          </section>

          {/* SEO Description & Timestamps */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  03. SEO-Optimized Description &amp;{' '}
                  {isShort ? 'Pacing Beats' : 'Chapters'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  First {foldLimitChars} chars appear directly in{' '}
                  {isShort ? 'Shorts feed previews' : 'YouTube Search snippets'}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => copyText('full-desc', fullCompiledDescription)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                {copiedId === 'full-desc' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>
                  {copiedId === 'full-desc' ? 'Copied Full Description' : 'Copy Ready-to-Paste'}
                </span>
              </button>
            </div>

            <textarea
              rows={isShort ? 4 : 5}
              value={selectedPost.description}
              onChange={(e) => updateField('description', e.target.value)}
              placeholder={
                isShort
                  ? 'Front-load the keyword hook in the first 100 chars, followed by a concise takeaway and loop CTA...'
                  : 'Write a search-rich opening hook followed by key viewer takeaways...'
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 focus:border-slate-400 focus:outline-none"
            />

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-semibold text-slate-500">
                {isShort
                  ? 'Shorts Feed Opening Hook Preview'
                  : 'Above-the-Fold Search Snippet Preview'}{' '}
                ({Math.min(selectedPost.description.length, foldLimitChars)}/{foldLimitChars}{' '}
                chars):
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">
                {selectedPost.description.slice(0, foldLimitChars) ||
                  'Add a description opening to preview how it appears in YouTube feeds.'}
                {selectedPost.description.length > foldLimitChars ? '...' : ''}
              </p>
            </div>

            {/* Chapters / Shorts Retention Beats Builder */}
            <div className="border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-700">
                  {isShort
                    ? `Retention Beat Markers (${selectedPost.chapters.length})`
                    : `Timestamp Chapters (${selectedPost.chapters.length})`}
                </h3>
                <button
                  type="button"
                  onClick={handleAddChapter}
                  className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{isShort ? 'Add Beat' : 'Add Chapter'}</span>
                </button>
              </div>
              <div className="mt-2.5 space-y-2">
                {selectedPost.chapters.map((ch, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={ch.time}
                      onChange={(e) => handleUpdateChapter(idx, 'time', e.target.value)}
                      placeholder="00:00"
                      className="w-20 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:border-slate-400 focus:bg-white focus:outline-none"
                    />
                    <input
                      type="text"
                      value={ch.label}
                      onChange={(e) => handleUpdateChapter(idx, 'label', e.target.value)}
                      placeholder="Chapter topic"
                      className="flex-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleDeleteChapter(idx)}
                      className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Hashtags & Pinned Comment */}
            <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Max # Hashtags (Required · Reach · Hooks · Niches)
                    </label>
                    <p className="text-[11px] text-slate-500">
                      Top 3 show above title; up to {YOUTUBE_HASHTAG_MAX} indexed in description.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`font-mono text-xs font-semibold tabular-nums ${
                        selectedPost.hashtags.length > YOUTUBE_HASHTAG_MAX
                          ? 'text-red-600'
                          : selectedPost.hashtags.length >= 10
                            ? 'text-emerald-700'
                            : 'text-amber-600'
                      }`}
                    >
                      {selectedPost.hashtags.length}/{YOUTUBE_HASHTAG_MAX}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        copyText('all-hashtags', selectedPost.hashtags.join(' '))
                      }
                      disabled={selectedPost.hashtags.length === 0}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      {copiedId === 'all-hashtags' ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedId === 'all-hashtags' ? 'Copied' : 'Copy #'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleResearchMaxHashtags}
                      disabled={researchingHashtags}
                      className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      <Wand2 className="h-3 w-3" />
                      <span>
                        {researchingHashtags
                          ? 'Finding Max #...'
                          : `Find Max # Tags (${YOUTUBE_HASHTAG_MAX})`}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {selectedPost.hashtags.map((ht) => (
                    <span
                      key={ht}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-700"
                    >
                      <span>{ht}</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateField(
                            'hashtags',
                            selectedPost.hashtags.filter((h) => h !== ht)
                          )
                        }
                        className="text-slate-400 hover:text-slate-700"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="mt-2 flex gap-1.5">
                  <input
                    type="text"
                    value={newHashtagInput}
                    onChange={(e) => setNewHashtagInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddHashtag()}
                    placeholder={
                      isShort
                        ? '#Shorts, #HookTag, #NicheTag (space or comma)'
                        : '#ReachTag, #HookTag, #NicheTag (space or comma)'
                    }
                    className="flex-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs focus:border-slate-400 focus:bg-white focus:outline-none"
                  />
                  {isShort &&
                    !selectedPost.hashtags.some((h) => h.toLowerCase() === '#shorts') && (
                      <button
                        type="button"
                        onClick={() =>
                          updateField(
                            'hashtags',
                            ['#Shorts', ...selectedPost.hashtags].slice(
                              0,
                              YOUTUBE_HASHTAG_MAX
                            )
                          )
                        }
                        className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 whitespace-nowrap"
                      >
                        + #Shorts
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={handleAddHashtag}
                    className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Add
                  </button>
                </div>

                {hashtagGroups && (
                  <div className="mt-3 space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-800">
                        Max # Breakdown (Click to toggle)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const all = [
                            ...hashtagGroups.required,
                            ...hashtagGroups.hooks,
                            ...hashtagGroups.niches,
                            ...hashtagGroups.reach,
                          ].map((x) => x.tag);
                          updateField('hashtags', mergeHashtags(all));
                        }}
                        className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800"
                      >
                        Fill All Max ({YOUTUBE_HASHTAG_MAX})
                      </button>
                    </div>
                    {hashtagStrategySummary && (
                      <p className="text-[11px] leading-relaxed text-slate-600">
                        {hashtagStrategySummary}
                      </p>
                    )}
                    {(
                      [
                        {
                          key: 'required',
                          label: 'Required',
                          cls: 'border-red-200 bg-red-50 text-red-800',
                        },
                        {
                          key: 'hooks',
                          label: 'Hooks',
                          cls: 'border-amber-200 bg-amber-50 text-amber-800',
                        },
                        {
                          key: 'niches',
                          label: 'Niches',
                          cls: 'border-blue-200 bg-blue-50 text-blue-800',
                        },
                        {
                          key: 'reach',
                          label: 'Reach',
                          cls: 'border-emerald-200 bg-emerald-50 text-emerald-800',
                        },
                      ] as const
                    ).map((cat) => {
                      const items = hashtagGroups[cat.key] || [];
                      if (items.length === 0) return null;
                      return (
                        <div key={cat.key} className="space-y-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            {cat.label}
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {items.map((item) => {
                              const active = selectedPost.hashtags.some(
                                (h) => h.toLowerCase() === item.tag.toLowerCase()
                              );
                              return (
                                <button
                                  key={item.tag}
                                  type="button"
                                  title={item.reason}
                                  onClick={() => {
                                    if (active) {
                                      updateField(
                                        'hashtags',
                                        selectedPost.hashtags.filter(
                                          (h) =>
                                            h.toLowerCase() !== item.tag.toLowerCase()
                                        )
                                      );
                                    } else {
                                      updateField(
                                        'hashtags',
                                        mergeHashtags([item.tag])
                                      );
                                    }
                                  }}
                                  className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                                    active
                                      ? cat.cls
                                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                                  }`}
                                >
                                  {active ? '✓ ' : '+ '}
                                  {item.tag}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Pinned Engagement Comment
                  </label>
                  {selectedPost.postedCommentId && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" />
                      <span>Posted</span>
                    </span>
                  )}
                </div>
                <textarea
                  rows={3}
                  value={selectedPost.pinnedComment}
                  onChange={(e) => updateField('pinnedComment', e.target.value)}
                  placeholder={
                    isShort
                      ? 'Quick poll or 1-word question to trigger comment velocity while the Short loops...'
                      : 'Question or resource link to spark comment threads right after publishing...'
                  }
                  className="mt-2 w-full rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
                />
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copyText('pinned-comment', selectedPost.pinnedComment)}
                    disabled={!selectedPost.pinnedComment.trim()}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {copiedId === 'pinned-comment' ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    <span>{copiedId === 'pinned-comment' ? 'Copied' : 'Copy'}</span>
                  </button>
                  {selectedPost.youtubeVideoId && (
                    <>
                      <button
                        type="button"
                        disabled={postingComment || !selectedPost.pinnedComment.trim()}
                        onClick={() => void handleManualPostComment()}
                        className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        <MessageSquarePlus className="h-3 w-3" />
                        <span>
                          {postingComment ? 'Posting...' : 'Post Comment Now'}
                        </span>
                      </button>
                      <a
                        href={`https://studio.youtube.com/video/${selectedPost.youtubeVideoId}/comments`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-red-600 hover:text-red-700"
                      >
                        <span>Pin in YT Studio</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </>
                  )}
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Posts as a top-level comment via YouTube API; pinning itself takes 1 click in YouTube Studio Comments.
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Live YouTube Publishing, Tags, Preview & Checklist */}
        <div className="space-y-6 xl:col-span-5">
          {/* Live YouTube Publish & Sync Panel */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Live YouTube Publishing &amp; Sync
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {selectedPost.youtubeVideoId
                    ? `Linked YouTube Video ID: ${selectedPost.youtubeVideoId}`
                    : 'Upload a video file or push SEO & thumbnails to your authorized channel.'}
                </p>
              </div>
              {selectedPost.youtubeVideoId && (
                <a
                  href={`https://studio.youtube.com/video/${selectedPost.youtubeVideoId}/edit`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 whitespace-nowrap"
                >
                  <span>YT Studio</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>

            {/* Auto-add to Playlist & Comment Automation */}
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <ListVideo className="h-3.5 w-3.5 text-slate-600" />
                  <span>Playlist &amp; Comment Automation</span>
                </span>
                {accessToken && (
                  <button
                    type="button"
                    onClick={() => void loadPlaylists()}
                    disabled={playlistsLoading}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-3 w-3 ${playlistsLoading ? 'animate-spin' : ''}`}
                    />
                    <span>{playlistsLoading ? 'Loading...' : 'Refresh'}</span>
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <select
                  aria-label="Select YouTube playlist"
                  value={selectedPost.playlistId || ''}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    const match = playlists.find((p) => p.id === nextId);
                    onSavePost({
                      ...selectedPost,
                      playlistId: nextId || undefined,
                      playlistTitle: match?.title || undefined,
                      autoAddToPlaylist: nextId ? selectedPost.autoAddToPlaylist ?? true : false,
                    });
                  }}
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
                >
                  <option value="">
                    {accessToken
                      ? playlistsLoading
                        ? 'Loading channel playlists...'
                        : playlists.length === 0
                          ? 'No playlists found on channel'
                          : 'None (do not assign playlist)'
                      : 'Connect YouTube to load playlists'}
                  </option>
                  {selectedPost.playlistId &&
                    !playlists.some((p) => p.id === selectedPost.playlistId) && (
                      <option value={selectedPost.playlistId}>
                        {selectedPost.playlistTitle || selectedPost.playlistId} (saved)
                      </option>
                    )}
                  {playlists.map((pl) => (
                    <option key={pl.id} value={pl.id}>
                      {pl.title} ({pl.itemCount} videos · {pl.privacyStatus})
                    </option>
                  ))}
                </select>
                {selectedPost.youtubeVideoId && selectedPost.playlistId && (
                  <button
                    type="button"
                    disabled={addingToPlaylist || !accessToken}
                    onClick={() => void handleManualAddToPlaylist()}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{addingToPlaylist ? 'Adding...' : 'Add Now'}</span>
                  </button>
                )}
              </div>

              {playlistsError && (
                <p className="text-[11px] text-red-600">{playlistsError}</p>
              )}

              {!selectedPost.youtubeVideoId && (
                <div className="space-y-1.5 pt-1">
                  <label className="flex items-start gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedPost.autoAddToPlaylist && selectedPost.playlistId)}
                      disabled={!selectedPost.playlistId}
                      onChange={(e) =>
                        updateField('autoAddToPlaylist', e.target.checked)
                      }
                      className="mt-0.5 rounded border-slate-300 accent-red-600"
                    />
                    <span className={!selectedPost.playlistId ? 'text-slate-400' : ''}>
                      Auto-add video to selected playlist after upload
                    </span>
                  </label>
                  <label className="flex items-start gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(
                        selectedPost.autoPostComment && selectedPost.pinnedComment.trim()
                      )}
                      disabled={!selectedPost.pinnedComment.trim()}
                      onChange={(e) =>
                        updateField('autoPostComment', e.target.checked)
                      }
                      className="mt-0.5 rounded border-slate-300 accent-red-600"
                    />
                    <span
                      className={!selectedPost.pinnedComment.trim() ? 'text-slate-400' : ''}
                    >
                      Auto-post engagement comment after upload (Public / Unlisted)
                    </span>
                  </label>
                </div>
              )}
            </div>

            {selectedPost.youtubeVideoId ? (
              <div className="space-y-3">
                <label className="flex items-start gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={alsoUploadThumbnail}
                    onChange={(e) => setAlsoUploadThumbnail(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 accent-red-600"
                  />
                  <span>
                    {isShort
                      ? 'Also push 9:16 thumbnail (auto 16:9 fallback) when pushing SEO updates'
                      : 'Also push 1280×720 thumbnail when pushing SEO updates'}
                  </span>
                </label>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingAction({ type: 'update_metadata' })}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <UploadCloud className="h-3.5 w-3.5" />
                    <span>
                      {alsoUploadThumbnail
                        ? 'Push SEO & Thumbnail to YouTube'
                        : 'Push SEO Updates to YouTube'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingAction({ type: 'upload_thumbnail' })}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>
                      {isShort ? 'Sync 9:16 Thumbnail' : 'Sync 1280×720 Thumbnail'}
                    </span>
                  </button>
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" />
                    <span className="flex-1 font-medium">{errorMsg}</span>
                    <button type="button" onClick={() => setErrorMsg(null)}>
                      <X className="h-3.5 w-3.5 text-red-600" />
                    </button>
                  </div>
                )}

                {successMsg && (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900"
                  >
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span className="flex-1 font-medium">{successMsg}</span>
                    <button type="button" onClick={() => setSuccessMsg(null)}>
                      <X className="h-3.5 w-3.5 text-emerald-700" />
                    </button>
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-[11px] text-slate-500">
                    All live changes require confirmation before applying.
                  </span>
                  <button
                    type="button"
                    onClick={() => setPendingAction({ type: 'delete_live_video' })}
                    className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete on YouTube</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      Video File (MP4 / MOV / WebM)
                    </label>
                    <input
                      type="file"
                      accept="video/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null;
                        setVideoFile(file);
                        setDetectedVideoDims(null);
                        if (!file) return;
                        const probeUrl = URL.createObjectURL(file);
                        const videoEl = document.createElement('video');
                        videoEl.preload = 'metadata';
                        videoEl.onloadedmetadata = () => {
                          const w = videoEl.videoWidth || 0;
                          const h = videoEl.videoHeight || 0;
                          const dur = Number.isFinite(videoEl.duration)
                            ? videoEl.duration
                            : 0;
                          URL.revokeObjectURL(probeUrl);
                          if (w > 0 && h > 0) {
                            setDetectedVideoDims({ width: w, height: h, duration: dur });
                            if (h > w && selectedPost.format !== 'short') {
                              const nextTags = selectedPost.hashtags.some(
                                (t) => t.toLowerCase() === '#shorts'
                              )
                                ? selectedPost.hashtags
                                : ['#Shorts', ...selectedPost.hashtags].slice(
                                    0,
                                    YOUTUBE_HASHTAG_MAX
                                  );
                              void onSavePost({
                                ...selectedPost,
                                format: 'short',
                                hashtags: nextTags,
                                thumbnail: {
                                  ...selectedPost.thumbnail,
                                  textAlignment:
                                    selectedPost.thumbnail.textAlignment === 'left'
                                      ? 'center'
                                      : selectedPost.thumbnail.textAlignment,
                                },
                              });
                            }
                          }
                        };
                        videoEl.onerror = () => {
                          URL.revokeObjectURL(probeUrl);
                        };
                        videoEl.src = probeUrl;
                      }}
                      className="mt-1 block w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border file:border-slate-200 file:bg-slate-50 file:px-2.5 file:py-1.5 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-100"
                    />
                    {detectedVideoDims && (
                      <p className="mt-1 text-[11px] font-medium text-slate-600">
                        {detectedVideoDims.height > detectedVideoDims.width
                          ? `Detected 9:16 vertical Short (${detectedVideoDims.width}×${detectedVideoDims.height})`
                          : `Detected 16:9 landscape video (${detectedVideoDims.width}×${detectedVideoDims.height})`}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700">
                      YouTube Visibility
                    </label>
                    <select
                      value={privacyStatus}
                      onChange={(e) =>
                        setPrivacyStatus(e.target.value as YouTubePrivacyStatus)
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
                    >
                      <option value="private">Private (or Scheduled)</option>
                      <option value="unlisted">Unlisted</option>
                      <option value="public">Public</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-start gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={alsoUploadThumbnail}
                    onChange={(e) => setAlsoUploadThumbnail(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 accent-red-600"
                  />
                  <span>
                    {isShort
                      ? 'Also publish with rendered 9:16 thumbnail (auto 16:9 fallback)'
                      : 'Also publish with rendered 1280×720 thumbnail'}
                  </span>
                </label>

                {uploadProgress !== null && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-medium text-slate-600">
                      <span>{uploadStageText || 'Uploading video chunks to YouTube...'}</span>
                      <span className="font-mono tabular-nums">{uploadProgress}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full bg-red-600 transition-all"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!videoFile || liveBusy}
                  onClick={() => setPendingAction({ type: 'publish_video' })}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-red-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50"
                >
                  <UploadCloud className="h-4 w-4" />
                  <span>
                    {uploadProgress !== null
                      ? uploadProgress >= 100 && uploadStageText
                        ? uploadStageText
                        : `Uploading (${uploadProgress}%)...`
                      : videoFile
                        ? isShort
                          ? `Upload & Post 9:16 Short "${videoFile.name}"`
                          : `Upload & Post 16:9 Video "${videoFile.name}"`
                        : isShort
                          ? 'Select a 9:16 Short Video File (≤60s) to Post'
                          : 'Select a 16:9 Video File to Post'}
                  </span>
                </button>
              </div>
            )}
          </section>

          {/* High-Performing Tag Engine */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  04. High-Performing Video Tags
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Click any tag to copy, or paste comma-separated keywords below.
                </p>
              </div>
              <span
                className={`font-mono text-xs font-medium tabular-nums shrink-0 ${
                  tagCharCount > YOUTUBE_TAG_CHAR_LIMIT ? 'text-red-600' : 'text-slate-700'
                }`}
              >
                {tagCharCount} / {YOUTUBE_TAG_CHAR_LIMIT}
              </span>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full transition-all ${
                  tagCharCount > YOUTUBE_TAG_CHAR_LIMIT
                    ? 'bg-red-600'
                    : tagCharCount >= 280
                      ? 'bg-emerald-600'
                      : 'bg-amber-500'
                }`}
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((tagCharCount / YOUTUBE_TAG_CHAR_LIMIT) * 100)
                  )}%`,
                }}
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {selectedPost.tags.map((tag) => (
                <div
                  key={tag}
                  className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 text-xs text-slate-800"
                >
                  <button
                    type="button"
                    onClick={() => copyText(`tag-${tag}`, tag)}
                    className="px-2 py-1 hover:text-slate-950"
                    title="Copy tag"
                  >
                    {copiedId === `tag-${tag}` ? 'Copied' : tag}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    aria-label={`Remove tag ${tag}`}
                    className="border-l border-slate-200 px-1.5 py-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newTagInput}
                onChange={(e) => setNewTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTags(newTagInput);
                  }
                }}
                placeholder="Add tags (comma-separated)..."
                className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => handleAddTags(newTagInput)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Add
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => copyText('all-tags', tagString)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {copiedId === 'all-tags' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>
                  {copiedId === 'all-tags' ? 'Copied All Tags' : 'Copy Comma-Separated Tags'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleResearchTrends}
                disabled={researchingTags}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <Globe className="h-3.5 w-3.5" />
                <span>
                  {researchingTags ? 'Searching Trends...' : 'Research Live Search Trends'}
                </span>
              </button>
            </div>

            {(trendSummary || trendSuggestions.length > 0) && (
              <div className="space-y-3 border-t border-slate-200 pt-4">
                {trendSummary && (
                  <p className="text-xs leading-relaxed text-slate-600">{trendSummary}</p>
                )}
                <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
                  {trendSuggestions.map((item, idx) => {
                    const alreadyAdded = selectedPost.tags.includes(item.tag.toLowerCase());
                    return (
                      <div
                        key={idx}
                        className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-medium text-slate-900">{item.tag}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[11px] text-slate-500">
                              {item.intent.replace('_', ' ')}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-500">{item.rationale}</p>
                        </div>
                        <button
                          type="button"
                          disabled={alreadyAdded}
                          onClick={() => handleAddTags(item.tag)}
                          className="shrink-0 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                        >
                          {alreadyAdded ? 'Added' : '+ Add'}
                        </button>
                      </div>
                    );
                  })}
                </div>
                {groundingSources.length > 0 && (
                  <div className="space-y-1 pt-1">
                    <p className="text-[11px] font-medium text-slate-500">
                      Search Grounding Sources:
                    </p>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {groundingSources.map((src, i) => (
                        <a
                          key={i}
                          href={src.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-slate-600 underline hover:text-slate-900"
                        >
                          <span className="max-w-[160px] truncate">{src.title}</span>
                          <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Live YouTube Feed Preview */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                {isShort ? 'YouTube Shorts Feed Preview (9:16)' : 'YouTube Search & Feed Preview (16:9)'}
              </h2>
              <div className="flex items-center gap-2">
                {isShort && (
                  <button
                    type="button"
                    onClick={() =>
                      onSavePost({
                        ...selectedPost,
                        thumbnail: {
                          ...selectedPost.thumbnail,
                          textAlignment: 'center',
                          scrimOpacity: Math.max(62, selectedPost.thumbnail.scrimOpacity),
                          fontScale: Math.max(1.0, Math.min(1.15, selectedPost.thumbnail.fontScale || 1.05)),
                          kicker: (selectedPost.thumbnail.kicker || 'MUST WATCH').toUpperCase(),
                          headline: (selectedPost.thumbnail.headline || 'WATCH THIS').toUpperCase(),
                          ctaText: (selectedPost.thumbnail.ctaText || 'WATCH NOW').toUpperCase(),
                        },
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-red-700"
                  >
                    <Wand2 className="h-3 w-3" />
                    <span>Optimize 9:16 + CTA</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenThumbnailStudio(selectedPost.id)}
                  className="text-xs font-medium text-red-600 hover:text-red-700"
                >
                  {isShort ? 'Edit 9:16 Cover' : 'Edit 16:9 Thumbnail'}
                </button>
              </div>
            </div>
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className={`group relative ${isShort ? 'bg-slate-950 p-4' : ''}`}>
                <div
                  className={`relative overflow-hidden ${
                    isShort ? 'mx-auto max-w-[205px] rounded-xl ring-1 ring-white/10' : ''
                  }`}
                >
                  <ThumbnailPreview
                    config={selectedPost.thumbnail}
                    format={selectedPost.format}
                    showSafeZone={isShort}
                  />
                  <label
                    title={
                      selectedPost.thumbnail.logoUrl
                        ? 'Change top-right logo'
                        : 'Upload logo to top-right corner'
                    }
                    className={`absolute top-2.5 right-2.5 z-30 inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold shadow-sm transition-opacity ${
                      selectedPost.thumbnail.logoUrl
                        ? 'bg-slate-900/80 text-white opacity-0 group-hover:opacity-100 hover:bg-slate-900'
                        : 'bg-white/95 text-slate-800 ring-1 ring-slate-300 hover:bg-white'
                    }`}
                  >
                    <ImagePlus className="h-3 w-3 text-red-600" />
                    <span>
                      {selectedPost.thumbnail.logoUrl ? 'Change Logo' : '+ Upload Logo'}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={(e) => void handleUploadThumbnailLogo(e)}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
              <div className="flex gap-3 p-3.5">
                <img
                  src={channel.avatarUrl}
                  alt={channel.name}
                  referrerPolicy="no-referrer"
                  className="h-9 w-9 shrink-0 rounded-full object-cover bg-slate-100"
                />
                <div className="min-w-0">
                  <p className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900">
                    {selectedPost.title || 'Untitled Video'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {channel.name} · {isShort ? '9:16 Short' : '16:9 Video'} · {selectedPost.status}
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                    {selectedPost.description.slice(0, foldLimitChars)}
                  </p>
                </div>
              </div>
            </div>

            {/* Inline Cover CTA & Safe-Zone Controls */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  {isShort ? '9:16 Cover CTA Pill Badge' : 'Thumbnail CTA Pill Badge'}
                </span>
                {selectedPost.thumbnail.ctaText && (
                  <button
                    type="button"
                    onClick={() =>
                      onSavePost({
                        ...selectedPost,
                        thumbnail: { ...selectedPost.thumbnail, ctaText: '' },
                      })
                    }
                    className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
                  >
                    Clear
                  </button>
                )}
              </div>
              <input
                type="text"
                maxLength={18}
                placeholder="WATCH NOW"
                value={selectedPost.thumbnail.ctaText || ''}
                onChange={(e) =>
                  onSavePost({
                    ...selectedPost,
                    thumbnail: { ...selectedPost.thumbnail, ctaText: e.target.value },
                  })
                }
                className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold uppercase text-slate-900 focus:border-slate-400 focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {SHORTS_CTA_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      onSavePost({
                        ...selectedPost,
                        thumbnail: { ...selectedPost.thumbnail, ctaText: preset },
                      })
                    }
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase transition-colors ${
                      (selectedPost.thumbnail.ctaText || '').toUpperCase() === preset
                        ? 'border-red-600 bg-red-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* Top-Right Thumbnail Logo Controls */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ImagePlus className="h-3.5 w-3.5 text-red-600" />
                  <span className="text-xs font-semibold text-slate-800">
                    Top-Right Thumbnail Logo
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100">
                    <span>
                      {selectedPost.thumbnail.logoUrl ? 'Change Logo' : 'Upload Logo'}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={(e) => void handleUploadThumbnailLogo(e)}
                      className="hidden"
                    />
                  </label>
                  {channel.defaultLogoUrl &&
                    selectedPost.thumbnail.logoUrl !== channel.defaultLogoUrl && (
                      <button
                        type="button"
                        onClick={handleUseChannelDefaultLogo}
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                      >
                        Use Channel Logo
                      </button>
                    )}
                  {selectedPost.thumbnail.logoUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveThumbnailLogo}
                      className="rounded-md border border-red-200 bg-white px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              {selectedPost.thumbnail.logoUrl ? (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2">
                  <div className="flex items-center gap-1 rounded-md bg-slate-200/70 p-0.5">
                    {(
                      [
                        { id: 'none', label: 'Clear' },
                        { id: 'dark', label: 'Dark Pill' },
                        { id: 'light', label: 'White Pill' },
                      ] as { id: ThumbnailLogoBgStyle; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          void onSavePost({
                            ...selectedPost,
                            thumbnail: {
                              ...selectedPost.thumbnail,
                              logoBgStyle: opt.id,
                            },
                          })
                        }
                        className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                          (selectedPost.thumbnail.logoBgStyle || 'none') === opt.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-500">Size</span>
                    <input
                      type="range"
                      min={0.6}
                      max={1.6}
                      step={0.05}
                      value={selectedPost.thumbnail.logoScale ?? 1}
                      onChange={(e) =>
                        void onSavePost({
                          ...selectedPost,
                          thumbnail: {
                            ...selectedPost.thumbnail,
                            logoScale: Number(e.target.value),
                          },
                        })
                      }
                      className="w-20 accent-red-600"
                    />
                    {onUpdateChannel &&
                      !channel.isTemporaryPreview &&
                      channel.defaultLogoUrl !== selectedPost.thumbnail.logoUrl && (
                        <button
                          type="button"
                          onClick={() => void handleSaveChannelDefaultLogo()}
                          className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Save Default
                        </button>
                      )}
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">
                  Upload a PNG, JPG, WebP, or SVG logo to stamp it on the top-right of your thumbnail when posting to YouTube.
                </p>
              )}
            </div>
          </section>

          {/* Verifiable SEO Readiness Checklist */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Publish Readiness Checklist
            </h2>
            <ul className="divide-y divide-slate-100">
              {checklist.map((item, idx) => (
                <li key={idx} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="flex items-start gap-2">
                    <CheckCircle2
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        item.passed ? 'text-emerald-600' : 'text-slate-300'
                      }`}
                    />
                    <span className="text-xs text-slate-800">{item.label}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                    {item.detail}
                  </span>
                </li>
              ))}
            </ul>
            {selectedPost.seoNotes.length > 0 && (
              <div className="border-t border-slate-100 pt-3">
                <p className="text-[11px] font-semibold text-slate-500">Strategy Notes</p>
                <ul className="mt-1.5 space-y-1 text-xs text-slate-600">
                  {selectedPost.seoNotes.map((note, idx) => (
                    <li key={idx}>· {note}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Viewport-fixed toast so publish confirmation is always visible regardless of scroll */}
      {(successMsg || errorMsg) && (
        <div
          role={errorMsg ? 'alert' : 'status'}
          className={`fixed bottom-5 right-5 z-50 flex max-w-md items-start gap-2.5 rounded-xl border px-4 py-3 text-xs shadow-lg ${
            errorMsg
              ? 'border-red-200 bg-red-50 text-red-900'
              : 'border-emerald-200 bg-emerald-50 text-emerald-950'
          }`}
        >
          {errorMsg ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          )}
          <span className="flex-1 font-medium leading-snug">
            {errorMsg || successMsg}
          </span>
          <button
            type="button"
            onClick={() => {
              if (errorMsg) setErrorMsg(null);
              else setSuccessMsg(null);
            }}
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4 opacity-70 hover:opacity-100" />
          </button>
        </div>
      )}
    </div>
  );
};
