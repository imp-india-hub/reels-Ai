import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Plus,
  Save,
  Trash2,
  UploadCloud,
  Wand2,
  X,
} from 'lucide-react';
import type {
  GroundingSource,
  TrendTagSuggestion,
  VideoChapter,
  VideoFormat,
  VideoPost,
  VideoStatus,
  YouTubeChannel,
  YouTubePrivacyStatus,
} from '../types';
import {
  YOUTUBE_DESCRIPTION_FOLD_CHARS,
  YOUTUBE_SHORT_FOLD_CHARS,
  YOUTUBE_SHORT_TITLE_OPTIMAL_MAX,
  YOUTUBE_TAG_CHAR_LIMIT,
  YOUTUBE_TITLE_HARD_MAX,
  YOUTUBE_TITLE_OPTIMAL_MAX,
} from '../constants';
import { renderThumbnailToJpegBlob, ThumbnailPreview } from './ThumbnailPreview';
import { GoogleSignInButton } from './GoogleSignInButton';
import { ConfirmActionModal } from './ConfirmActionModal';
import { safeFetchJson, uploadThumbnailWithFormatFallback } from '../lib/api';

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
}) => {
  const [targetKeywords, setTargetKeywords] = useState('');
  const [newTagInput, setNewTagInput] = useState('');
  const [newHashtagInput, setNewHashtagInput] = useState('');
  const [optimizing, setOptimizing] = useState(false);
  const [researchingTags, setResearchingTags] = useState(false);
  const [saving, setSaving] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Live YouTube Publishing Controls
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [privacyStatus, setPrivacyStatus] = useState<YouTubePrivacyStatus>('private');
  const [alsoUploadThumbnail, setAlsoUploadThumbnail] = useState(true);
  const [pendingAction, setPendingAction] = useState<PendingLiveAction>(null);
  const [liveBusy, setLiveBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const [trendSummary, setTrendSummary] = useState<string>('');
  const [trendSuggestions, setTrendSuggestions] = useState<TrendTagSuggestion[]>([]);
  const [groundingSources, setGroundingSources] = useState<GroundingSource[]>([]);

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
      !/#shorts\b/i.test(selectedPost.title) &&
      !/#shorts\b/i.test(selectedPost.description)
    ) {
      baseHashtags.unshift('#Shorts');
    }
    const hashtagsBlock =
      baseHashtags.length > 0 ? `\n\n${baseHashtags.slice(0, 5).join(' ')}` : '';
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
      /#shorts\b/i.test(selectedPost.title) ||
      /#shorts\b/i.test(selectedPost.description);

    return [
      {
        label: shortMode
          ? `Short title within ${titleMax}-char Shorts feed limit`
          : `Title length within ${titleMax}-char browse feed limit`,
        passed: titleLen > 0 && titleLen <= titleMax,
        detail: `${titleLen} / ${titleMax} chars`,
      },
      {
        label: `Primary topic keyword in first ${foldChars} description chars`,
        passed: keywordInFold,
        detail: keywordInFold ? 'Above-the-fold aligned' : 'Add primary keyword to line 1',
      },
      ...(shortMode
        ? [
            {
              label: '#Shorts indexing tag included for Shorts shelf',
              passed: hasShortsTag,
              detail: hasShortsTag ? '#Shorts active' : 'Auto-added on export/publish',
            },
          ]
        : [
            {
              label: 'Hashtags configured (2–3 searchable hashtags)',
              passed: selectedPost.hashtags.length >= 2,
              detail: `${selectedPost.hashtags.length} hashtags`,
            },
          ]),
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
          ? '9:16 vertical cover headline contrast set'
          : '16:9 thumbnail headline contrast hook set',
        passed: Boolean(selectedPost.thumbnail.headline.trim()),
        detail: selectedPost.thumbnail.headline || 'Missing headline',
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
      nextHashtags = ['#Shorts', ...nextHashtags].slice(0, 5);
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

  const handleAuthorize = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    try {
      await onSignIn();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google authorization failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const executeConfirmedLiveAction = async () => {
    if (!pendingAction || !accessToken) return;
    setLiveBusy(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      if (pendingAction.type === 'publish_video') {
        if (!videoFile) throw new Error('Select a video file to upload first.');
        const publishAt =
          privacyStatus === 'private' && selectedPost.status === 'scheduled'
            ? selectedPost.scheduledFor
            : undefined;

        setUploadProgress(0);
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
              publishAt,
              format: selectedPost.format,
              contentType: videoFile.type || 'video/mp4',
              contentLength: videoFile.size,
            }),
          }
        );

        const CHUNK_SIZE = 4 * 1024 * 1024; // 4 MB (multiple of 256 KB, safely under Cloud Run 32 MB cap)
        let newVideoId = '';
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

        let thumbResultMsg = '';
        if (alsoUploadThumbnail) {
          try {
            const uploadedRatio = await uploadThumbnailWithFormatFallback(
              accessToken,
              newVideoId,
              selectedPost.format,
              (fmt) => renderThumbnailToJpegBlob(selectedPost.thumbnail, fmt)
            );
            thumbResultMsg = ` + ${uploadedRatio} thumbnail`;
          } catch (thumbErr) {
            setErrorMsg(
              `Video uploaded (ID: ${newVideoId}), but thumbnail upload reported: ${
                thumbErr instanceof Error
                  ? thumbErr.message
                  : 'channel verification may be required'
              }`
            );
          }
        }

        await onSavePost({
          ...selectedPost,
          youtubeVideoId: newVideoId,
          privacyStatus,
          status:
            privacyStatus === 'public'
              ? 'published'
              : selectedPost.status === 'scheduled'
                ? 'scheduled'
                : 'draft',
        });
        setVideoFile(null);
        setSuccessMsg(`Uploaded to YouTube (Video ID: ${newVideoId}${thumbResultMsg}).`);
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
            }),
          }
        );

        let pushedThumbNote = '';
        if (alsoUploadThumbnail) {
          try {
            const uploadedRatio = await uploadThumbnailWithFormatFallback(
              accessToken,
              selectedPost.youtubeVideoId,
              selectedPost.format,
              (fmt) => renderThumbnailToJpegBlob(selectedPost.thumbnail, fmt)
            );
            pushedThumbNote = ` and ${uploadedRatio} thumbnail`;
          } catch (thumbErr) {
            setErrorMsg(
              `SEO metadata updated on YouTube, but thumbnail upload reported: ${
                thumbErr instanceof Error
                  ? thumbErr.message
                  : 'channel verification may be required'
              }`
            );
          }
        }

        setSuccessMsg(
          `Updated live YouTube title, SEO description, ${selectedPost.tags.length} tags${pushedThumbNote}.`
        );
      } else if (pendingAction.type === 'upload_thumbnail') {
        if (!selectedPost.youtubeVideoId) throw new Error('Missing YouTube Video ID.');
        const uploadedRatio = await uploadThumbnailWithFormatFallback(
          accessToken,
          selectedPost.youtubeVideoId,
          selectedPost.format,
          (fmt) => renderThumbnailToJpegBlob(selectedPost.thumbnail, fmt)
        );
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
      setPendingAction(null);
    }
  };

  const handleOptimizeAll = async () => {
    setOptimizing(true);
    setErrorMsg(null);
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
        title: data.recommendedTitle || selectedPost.title,
        altTitles: Array.isArray(data.altTitles) ? data.altTitles : selectedPost.altTitles,
        description: data.seoDescription || selectedPost.description,
        chapters: Array.isArray(data.chapters) ? data.chapters : selectedPost.chapters,
        tags: Array.isArray(data.tags) ? data.tags : selectedPost.tags,
        hashtags: Array.isArray(data.hashtags) ? data.hashtags : selectedPost.hashtags,
        pinnedComment: data.pinnedComment || selectedPost.pinnedComment,
        seoNotes: Array.isArray(data.seoNotes) ? data.seoNotes : selectedPost.seoNotes,
        thumbnail: {
          ...selectedPost.thumbnail,
          headline: (data.thumbnailHeadline || selectedPost.thumbnail.headline).toUpperCase(),
          subheadline: (
            data.thumbnailSubheadline || selectedPost.thumbnail.subheadline
          ).toUpperCase(),
          kicker: (data.thumbnailKicker || selectedPost.thumbnail.kicker).toUpperCase(),
        },
      };
      await onSavePost(nextPost);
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

  const handleAddHashtag = () => {
    const clean = newHashtagInput.trim().replace(/\s+/g, '');
    if (!clean) return;
    const formatted = clean.startsWith('#') ? clean : `#${clean}`;
    if (!selectedPost.hashtags.includes(formatted)) {
      updateField('hashtags', [...selectedPost.hashtags, formatted].slice(0, 5));
    }
    setNewHashtagInput('');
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
              ? ` · Scheduled for ${selectedPost.scheduledFor}`
              : ''
          }`,
          `Tags: ${selectedPost.tags.length} tags (${tagCharCount} chars)`,
          alsoUploadThumbnail
            ? isShort
              ? 'Custom 9:16 cover thumbnail (with 16:9 fallback) will be uploaded automatically'
              : 'Custom 1280×720 thumbnail will also be uploaded'
            : 'No custom thumbnail uploaded yet',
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
              ? 'Thumbnail: Upload 9:16 cover (16:9 fallback if needed)'
              : 'Thumbnail: Upload 1280×720 thumbnail'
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
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold text-slate-900">
                  02. {isShort ? 'Shorts Title' : 'Video Title'} &amp; Publishing Slot
                </label>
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
              <input
                type="text"
                maxLength={YOUTUBE_TITLE_HARD_MAX}
                value={selectedPost.title}
                onChange={(e) => updateField('title', e.target.value)}
                className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-slate-400 focus:outline-none"
              />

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

            <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3">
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
                  onChange={(e) => updateField('scheduledFor', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
                />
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
                <label className="block text-xs font-semibold text-slate-700">
                  Above-Title Hashtags (up to 3 shown)
                </label>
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
                    placeholder={isShort ? '#Shorts or #TopicTag' : '#TopicTag'}
                    className="flex-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs focus:border-slate-400 focus:bg-white focus:outline-none"
                  />
                  {isShort &&
                    !selectedPost.hashtags.some((h) => h.toLowerCase() === '#shorts') && (
                      <button
                        type="button"
                        onClick={() =>
                          updateField(
                            'hashtags',
                            ['#Shorts', ...selectedPost.hashtags].slice(0, 5)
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
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Pinned Engagement Comment
                </label>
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

            {!accessToken ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3">
                <p className="text-xs leading-relaxed text-slate-600">
                  Sign in with Google to authorize uploading videos, updating live SEO
                  titles/tags/descriptions, and setting thumbnails on your YouTube channel.
                </p>
                <GoogleSignInButton
                  onClick={handleAuthorize}
                  disabled={signingIn}
                  label={signingIn ? 'Authorizing...' : 'Sign in with Google'}
                />
              </div>
            ) : selectedPost.youtubeVideoId ? (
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
                      onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                      className="mt-1 block w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border file:border-slate-200 file:bg-slate-50 file:px-2.5 file:py-1.5 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-100"
                    />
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
                      <span>Uploading video chunks to YouTube...</span>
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
                      ? `Uploading (${uploadProgress}%)...`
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
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                {isShort ? 'YouTube Shorts Feed Preview (9:16)' : 'YouTube Search & Feed Preview (16:9)'}
              </h2>
              <button
                type="button"
                onClick={() => onOpenThumbnailStudio(selectedPost.id)}
                className="text-xs font-medium text-red-600 hover:text-red-700"
              >
                {isShort ? 'Edit 9:16 Cover' : 'Edit 16:9 Thumbnail'}
              </button>
            </div>
            <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
              <div className={isShort ? 'bg-slate-950 p-4' : ''}>
                <div className={isShort ? 'mx-auto max-w-[200px] overflow-hidden rounded-lg' : ''}>
                  <ThumbnailPreview
                    config={selectedPost.thumbnail}
                    format={selectedPost.format}
                  />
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
    </div>
  );
};
