import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  Heart,
  ImagePlus,
  MessageCircle,
  Save,
  Share2,
  Sparkles,
  Trash2,
  Upload,
  UploadCloud,
  Wand2,
  X,
} from 'lucide-react';
import type {
  ThumbnailAlignment,
  ThumbnailConfig,
  ThumbnailLogoBgStyle,
  VideoFormat,
  VideoPost,
  YouTubeChannel,
} from '../types';
import {
  deduplicateThumbnailTextPackage,
  DEFAULT_THUMBNAIL_BG_URL,
  prepareCleanThumbnailOnTextEdit,
  SHORTS_CTA_PRESETS,
  STUDIO_BACKGROUNDS,
  THUMBNAIL_ACCENTS,
} from '../constants';
import {
  exportThumbnailToPng,
  renderThumbnailToJpegBlob,
  resizeLogoFileToDataUrl,
  ThumbnailPreview,
} from './ThumbnailPreview';
import { ConfirmActionModal } from './ConfirmActionModal';
import { safeFetchJson, uploadThumbnailWithFormatFallback } from '../lib/api';

interface ThumbnailStudioProps {
  channel: YouTubeChannel;
  posts: VideoPost[];
  selectedPost: VideoPost | null;
  accessToken: string | null;
  onSignIn: () => Promise<void>;
  onSelectPost: (postId: string) => void;
  onSavePost: (updated: VideoPost) => Promise<void>;
  onUpdateChannel?: (updated: YouTubeChannel) => Promise<void>;
}

interface CritiqueResult {
  verdict: string;
  improvements: string[];
  variants: {
    kicker?: string;
    headline: string;
    subheadline: string;
    ctaText?: string;
    angle: string;
  }[];
}

export const ThumbnailStudio: React.FC<ThumbnailStudioProps> = ({
  channel,
  posts,
  selectedPost,
  accessToken,
  onSignIn,
  onSelectPost,
  onSavePost,
  onUpdateChannel,
}) => {
  const [exporting, setExporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [critiquing, setCritiquing] = useState(false);
  const [optimizingCover, setOptimizingCover] = useState(false);
  const [showSafeZone, setShowSafeZone] = useState(true);
  const [critique, setCritique] = useState<CritiqueResult | null>(null);
  const [confirmUploadOpen, setConfirmUploadOpen] = useState(false);
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!selectedPost) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
        <h2 className="text-base font-semibold text-slate-900">
          Select or create a video post first
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Thumbnails attach directly to video posts in your channel queue.
        </p>
      </div>
    );
  }

  const thumb = selectedPost.thumbnail;
  const isShort = selectedPost.format === 'short';

  const handleFormatSwitch = (nextFormat: VideoFormat) => {
    if (nextFormat === selectedPost.format) return;
    onSavePost({
      ...selectedPost,
      format: nextFormat,
      thumbnail: {
        ...thumb,
        textAlignment: nextFormat === 'short' ? 'center' : 'left',
        durationLabel:
          thumb.durationLabel === '10:00' && nextFormat === 'short'
            ? '0:45'
            : thumb.durationLabel === '0:45' && nextFormat === 'long_form'
              ? '10:00'
              : thumb.durationLabel,
      },
    });
  };

  const updateThumb = <K extends keyof ThumbnailConfig>(
    key: K,
    value: ThumbnailConfig[K]
  ) => {
    const isTextLayer =
      key === 'headline' ||
      key === 'subheadline' ||
      key === 'kicker' ||
      key === 'ctaText';
    if (isTextLayer) {
      const { thumbnail: cleaned, swappedBakedBg } = prepareCleanThumbnailOnTextEdit(
        thumb,
        { [key]: value } as Partial<ThumbnailConfig>
      );
      if (swappedBakedBg) {
        setSuccessMsg(
          'Switched to a clean backdrop so old YouTube thumbnail text does not duplicate behind your new text.'
        );
      }
      onSavePost({
        ...selectedPost,
        thumbnail: cleaned,
      });
      return;
    }

    onSavePost({
      ...selectedPost,
      thumbnail: { ...thumb, [key]: value },
    });
  };

  const handleSelectCleanBackdrop = (url: string) => {
    onSavePost({
      ...selectedPost,
      thumbnail: {
        ...thumb,
        bgImageUrl: url,
        cleanBgImageUrl: url,
        keepYouTubeBg: false,
      },
    });
  };

  const handleRestoreYouTubeBg = () => {
    if (!thumb.youtubeOriginalBgUrl) return;
    onSavePost({
      ...selectedPost,
      thumbnail: {
        ...thumb,
        bgImageUrl: thumb.youtubeOriginalBgUrl,
        keepYouTubeBg: true,
      },
    });
  };

  const handleClearOverlayText = () => {
    onSavePost({
      ...selectedPost,
      thumbnail: {
        ...thumb,
        kicker: '',
        headline: '',
        subheadline: '',
        ctaText: '',
      },
    });
    setSuccessMsg('Cleared all text layers on this thumbnail.');
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        handleSelectCleanBackdrop(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const logoDataUrl = await resizeLogoFileToDataUrl(file);
      onSavePost({
        ...selectedPost,
        thumbnail: {
          ...thumb,
          logoUrl: logoDataUrl,
          logoScale: thumb.logoScale ?? 1,
          logoBgStyle: thumb.logoBgStyle ?? 'none',
        },
      });
      setSuccessMsg('Top-right logo added to thumbnail. It will be included when you export or push to YouTube.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to process logo image.');
    }
  };

  const handleRemoveLogo = () => {
    onSavePost({
      ...selectedPost,
      thumbnail: {
        ...thumb,
        logoUrl: undefined,
      },
    });
  };

  const handleUseChannelDefaultLogo = () => {
    if (!channel.defaultLogoUrl) return;
    onSavePost({
      ...selectedPost,
      thumbnail: {
        ...thumb,
        logoUrl: channel.defaultLogoUrl,
        logoScale: channel.defaultLogoScale ?? thumb.logoScale ?? 1,
        logoBgStyle: channel.defaultLogoBgStyle ?? thumb.logoBgStyle ?? 'none',
      },
    });
    setSuccessMsg('Applied saved channel default logo to top-right.');
  };

  const handleSaveAsChannelDefaultLogo = async () => {
    if (!onUpdateChannel || !thumb.logoUrl) return;
    await onUpdateChannel({
      ...channel,
      defaultLogoUrl: thumb.logoUrl,
      defaultLogoScale: thumb.logoScale ?? 1,
      defaultLogoBgStyle: thumb.logoBgStyle ?? 'none',
    });
    setSuccessMsg('Saved as default channel logo for future posts.');
  };

  const handleExportPng = async () => {
    setExporting(true);
    setErrorMsg(null);
    try {
      const slug = selectedPost.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 36);
      const dims = isShort ? '1080x1920' : '1280x720';
      await exportThumbnailToPng(
        thumb,
        `${slug || 'thumbnail'}-${dims}.png`,
        selectedPost.format
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to export PNG.');
    } finally {
      setExporting(false);
    }
  };

  const handleUploadToYouTube = async () => {
    if (!selectedPost.youtubeVideoId) return;
    if (!accessToken) {
      setConfirmUploadOpen(false);
      await onSignIn().catch((err) =>
        setErrorMsg(err instanceof Error ? err.message : 'Unable to authorize YouTube.')
      );
      return;
    }
    setUploadingThumb(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const { ratio: uploadedRatio } =
        await uploadThumbnailWithFormatFallback(
          accessToken,
          selectedPost.youtubeVideoId,
          selectedPost.format,
          (fmt) => renderThumbnailToJpegBlob(thumb, fmt)
        );
      if (!thumb.bgImageUrl) {
        const cleanFallback = thumb.cleanBgImageUrl || DEFAULT_THUMBNAIL_BG_URL;
        await onSavePost({
          ...selectedPost,
          thumbnail: {
            ...thumb,
            bgImageUrl: cleanFallback,
            cleanBgImageUrl: cleanFallback,
          },
        });
      }
      setSuccessMsg(`Updated live YouTube video thumbnail (${uploadedRatio}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload thumbnail.');
    } finally {
      setUploadingThumb(false);
      setConfirmUploadOpen(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSavePost(selectedPost);
      setSuccessMsg('Thumbnail layout saved.');
    } finally {
      setSaving(false);
    }
  };

  const handleRunCritique = async () => {
    setCritiquing(true);
    setErrorMsg(null);
    try {
      const data = await safeFetchJson<CritiqueResult>('/api/ai/thumbnail-critique', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: selectedPost.title,
          headline: thumb.headline,
          subheadline: thumb.subheadline,
          kicker: thumb.kicker,
          ctaText: thumb.ctaText || '',
          niche: channel.niche,
          format: selectedPost.format,
        }),
      });
      setCritique(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to run CTR critique.');
    } finally {
      setCritiquing(false);
    }
  };

  const handleOptimize9x16WithCta = async () => {
    setOptimizingCover(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const data = await safeFetchJson<CritiqueResult>('/api/ai/thumbnail-critique', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: selectedPost.title,
          headline: thumb.headline,
          subheadline: thumb.subheadline,
          kicker: thumb.kicker,
          ctaText: thumb.ctaText || 'WATCH NOW',
          niche: channel.niche,
          format: 'short',
        }),
      });
      setCritique(data);
      const topVariant = data.variants?.[0];
      const textPack = deduplicateThumbnailTextPackage({
        kicker: topVariant ? topVariant.kicker || '' : thumb.kicker || 'MUST WATCH',
        headline: topVariant ? topVariant.headline || '' : thumb.headline || 'WATCH THIS',
        subheadline: topVariant
          ? topVariant.subheadline || ''
          : thumb.subheadline || 'DO NOT SKIP',
        ctaText: topVariant ? topVariant.ctaText || 'WATCH NOW' : thumb.ctaText || 'WATCH NOW',
      });
      const { thumbnail: cleanedThumb } = prepareCleanThumbnailOnTextEdit(thumb, {
        textAlignment: 'center',
        scrimOpacity: Math.max(60, thumb.scrimOpacity),
        fontScale: Math.max(1.0, Math.min(1.15, thumb.fontScale || 1.05)),
        ...textPack,
        durationLabel: thumb.durationLabel === '10:00' ? '0:45' : thumb.durationLabel,
      });
      await onSavePost({
        ...selectedPost,
        format: 'short',
        thumbnail: cleanedThumb,
      });
      setSuccessMsg(
        'Applied 9:16 safe-zone layout, clean backdrop, fresh hook copy, and CTA badge.'
      );
    } catch (err) {
      // Fall back to deterministic 9:16 safe-zone framing even if AI call fails
      const textPack = deduplicateThumbnailTextPackage({
        kicker: thumb.kicker || 'MUST WATCH',
        headline: thumb.headline || 'WATCH THIS',
        subheadline: thumb.subheadline || 'QUICK TIP',
        ctaText: thumb.ctaText || 'WATCH NOW',
      });
      const { thumbnail: cleanedThumb } = prepareCleanThumbnailOnTextEdit(thumb, {
        textAlignment: 'center',
        scrimOpacity: Math.max(60, thumb.scrimOpacity),
        fontScale: Math.max(1.0, Math.min(1.15, thumb.fontScale || 1.05)),
        ...textPack,
        durationLabel: thumb.durationLabel === '10:00' ? '0:45' : thumb.durationLabel,
      });
      await onSavePost({
        ...selectedPost,
        format: 'short',
        thumbnail: cleanedThumb,
      });
      setSuccessMsg(
        'Applied 9:16 safe-zone framing, high-contrast scrim, and CTA badge.'
      );
      if (err instanceof Error && err.message) {
        setErrorMsg(err.message);
      }
    } finally {
      setOptimizingCover(false);
    }
  };

  return (
    <div className="space-y-6">
      <ConfirmActionModal
        open={confirmUploadOpen}
        title="Push Thumbnail to Live YouTube Video?"
        description={`This will replace the custom thumbnail on "${selectedPost.title}" (Video ID: ${selectedPost.youtubeVideoId}).`}
        details={[
          `Channel: ${channel.name}`,
          `Format: ${isShort ? '9:16 YouTube Short' : '16:9 Long-form Video'}`,
          `YouTube Video ID: ${selectedPost.youtubeVideoId}`,
          `Headline Overlay: ${thumb.headline || '(Clean Frame)'}`,
          `Top-Right Logo: ${thumb.logoUrl ? 'Included' : 'None'}`,
        ]}
        confirmLabel={isShort ? 'Upload 9:16 Thumbnail' : 'Upload 1280×720 Thumbnail'}
        busy={uploadingThumb}
        onConfirm={handleUploadToYouTube}
        onCancel={() => setConfirmUploadOpen(false)}
      />

      {/* Studio Toolbar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <label htmlFor="thumb-post-select" className="text-xs font-semibold text-slate-600">
            Target Video:
          </label>
          <select
            id="thumb-post-select"
            value={selectedPost.id}
            onChange={(e) => {
              setCritique(null);
              onSelectPost(e.target.value);
            }}
            className="w-full min-w-0 sm:w-auto sm:max-w-md truncate rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
          >
            {posts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{saving ? 'Saving...' : 'Save Design'}</span>
          </button>

          {selectedPost.youtubeVideoId && (
            <button
              type="button"
              onClick={() => setConfirmUploadOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
            >
              <UploadCloud className="h-3.5 w-3.5" />
              <span>Push to YouTube</span>
            </button>
          )}

          <div className="flex flex-wrap items-center rounded-lg bg-slate-100 p-1 max-w-full">
            <button
              type="button"
              onClick={() => handleFormatSwitch('long_form')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                !isShort ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              16:9 (1280×720)
            </button>
            <button
              type="button"
              onClick={() => handleFormatSwitch('short')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                isShort ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              9:16 Short (1080×1920)
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportPng}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>
              {exporting
                ? 'Rendering...'
                : isShort
                  ? 'Export 1080×1920 PNG'
                  : 'Export 1280×720 PNG'}
            </span>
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

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Live 16:9 Canvas + Mobile/Desktop Feed Legibility Checks */}
        <div className="space-y-6 xl:col-span-7">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {isShort
                    ? '9:16 Shorts Cover Canvas (1080 × 1920)'
                    : '16:9 Master Canvas (1280 × 720)'}
                </h2>
                <p className="text-xs text-slate-500">
                  Paired title:{' '}
                  <span className="font-medium text-slate-700">{selectedPost.title}</span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isShort && (
                  <button
                    type="button"
                    onClick={() => setShowSafeZone((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      showSafeZone
                        ? 'border-amber-300 bg-amber-50 text-amber-900'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Eye className="h-3 w-3" />
                    <span>{showSafeZone ? 'Safe Zone: ON' : 'Safe Zone: OFF'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleOptimize9x16WithCta()}
                  disabled={optimizingCover}
                  className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  <Wand2 className="h-3 w-3" />
                  <span>{optimizingCover ? 'Optimizing...' : 'Auto-Optimize 9:16 + CTA'}</span>
                </button>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {isShort ? '9:16 VERTICAL' : '16:9 HD'}
                </span>
              </div>
            </div>

            <div
              className={`group relative overflow-hidden rounded-lg border border-slate-200 shadow-xs ${
                isShort ? 'mx-auto max-w-[300px]' : ''
              }`}
            >
              <ThumbnailPreview
                config={thumb}
                format={selectedPost.format}
                showSafeZone={isShort && showSafeZone}
              />
              <label
                title={thumb.logoUrl ? 'Change top-right logo' : 'Upload top-right logo'}
                className={`absolute top-2.5 right-2.5 z-30 inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold shadow-sm transition-opacity ${
                  thumb.logoUrl
                    ? 'bg-slate-900/80 text-white opacity-0 group-hover:opacity-100 hover:bg-slate-900'
                    : 'bg-white/95 text-slate-800 ring-1 ring-slate-300 hover:bg-white'
                }`}
              >
                <ImagePlus className="h-3 w-3 text-red-600" />
                <span>{thumb.logoUrl ? 'Change Logo' : 'Upload Logo'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={(e) => void handleLogoUpload(e)}
                  className="hidden"
                />
              </label>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-[11px] font-semibold text-slate-500">
                  {isShort ? 'YouTube Shorts Player & Shelf Preview' : 'YouTube Home Grid Preview'}
                </p>
                {isShort ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-950 p-3">
                    <div className="relative mx-auto max-w-[170px] overflow-hidden rounded-xl border border-slate-800 shadow-md">
                      <ThumbnailPreview config={thumb} format="short" />
                      {/* Simulated YouTube Shorts Player UI overlay so users can verify zero-overlap */}
                      <div className="pointer-events-none absolute right-2 bottom-10 z-20 flex flex-col items-center gap-2 text-white/90 drop-shadow">
                        <Heart className="h-3.5 w-3.5" />
                        <MessageCircle className="h-3.5 w-3.5" />
                        <Share2 className="h-3.5 w-3.5" />
                      </div>
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-2.5 pt-6 pb-2 pr-7">
                        <div className="flex items-center gap-1.5">
                          <img
                            src={channel.avatarUrl}
                            alt={channel.name}
                            referrerPolicy="no-referrer"
                            className="h-4 w-4 shrink-0 rounded-full object-cover"
                          />
                          <span className="truncate text-[9px] font-semibold text-white">
                            {channel.handle || channel.name}
                          </span>
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-[9px] font-medium text-white/90">
                          {selectedPost.title}
                        </p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <div className="overflow-hidden rounded-md">
                      <ThumbnailPreview config={thumb} format={selectedPost.format} />
                    </div>
                    <div className="mt-2.5 flex gap-2.5">
                      <img
                        src={channel.avatarUrl}
                        alt={channel.name}
                        referrerPolicy="no-referrer"
                        className="h-7 w-7 shrink-0 rounded-full object-cover"
                      />
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-xs font-semibold leading-snug text-slate-900">
                          {selectedPost.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {channel.name} · {selectedPost.status}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div>
                <p className="mb-2 text-[11px] font-semibold text-slate-500">
                  Mobile Compact Legibility Check
                </p>
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <div className="flex items-start gap-2.5">
                    <div
                      className={`${
                        isShort ? 'w-20' : 'w-40'
                      } shrink-0 overflow-hidden rounded`}
                    >
                      <ThumbnailPreview
                        config={thumb}
                        format={selectedPost.format}
                        compact
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="line-clamp-3 text-xs font-semibold leading-snug text-slate-900">
                        {selectedPost.title}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">{channel.handle}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* AI CTR Critique */}
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  AI CTR &amp; Curiosity Gap Critique
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Checks whether your thumbnail creates tension with your title without repeating
                  words.
                </p>
              </div>
              <button
                type="button"
                onClick={handleRunCritique}
                disabled={critiquing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{critiquing ? 'Analyzing...' : 'Analyze CTR Packaging'}</span>
              </button>
            </div>

            {critique && (
              <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
                <p className="text-xs leading-relaxed text-slate-700">{critique.verdict}</p>

                <div>
                  <p className="text-[11px] font-semibold text-slate-500">Actionable Tweaks</p>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-600">
                    {critique.improvements.map((imp, idx) => (
                      <li key={idx}>· {imp}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <p className="text-[11px] font-semibold text-slate-500">
                    Alternative Hook Variants (click to apply)
                  </p>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {critique.variants.map((v, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          const deduped = deduplicateThumbnailTextPackage({
                            kicker: v.kicker || '',
                            headline: v.headline || '',
                            subheadline: v.subheadline || '',
                            ctaText: v.ctaText || '',
                          });
                          const { thumbnail: cleanedThumb } = prepareCleanThumbnailOnTextEdit(
                            thumb,
                            deduped
                          );
                          onSavePost({
                            ...selectedPost,
                            thumbnail: cleanedThumb,
                          });
                        }}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-left transition-colors hover:border-slate-300 hover:bg-white"
                      >
                        {v.kicker && (
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            {v.kicker}
                          </p>
                        )}
                        <p className="text-xs font-bold uppercase text-slate-900">
                          {v.headline}
                        </p>
                        <p className="text-[11px] font-semibold uppercase text-red-600">
                          {v.subheadline}
                        </p>
                        {v.ctaText && (
                          <span className="mt-1.5 inline-block rounded-full bg-slate-900 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                            {v.ctaText} →
                          </span>
                        )}
                        <p className="mt-1.5 text-[11px] text-slate-500">{v.angle}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Right: Thumbnail Layer Controls */}
        <div className="space-y-6 xl:col-span-5">
          <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
            <h2 className="text-sm font-semibold text-slate-900">
              Thumbnail Layers &amp; Styling
            </h2>

            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-700">
                  Studio Backdrop Photo
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload Frame</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {STUDIO_BACKGROUNDS.map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => handleSelectCleanBackdrop(bg.url)}
                    className={`overflow-hidden rounded-lg border text-left transition-all ${
                      thumb.bgImageUrl === bg.url
                        ? 'border-red-600 ring-2 ring-red-600/20'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <img
                      src={bg.url}
                      alt={bg.label}
                      referrerPolicy="no-referrer"
                      className="aspect-video w-full object-cover"
                    />
                    <span className="block truncate px-2 py-1 text-[11px] font-medium text-slate-700">
                      {bg.label}
                    </span>
                  </button>
                ))}
              </div>
              {thumb.youtubeOriginalBgUrl &&
                thumb.bgImageUrl !== thumb.youtubeOriginalBgUrl && (
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
                    <span>
                      Using clean backdrop so previous YouTube text does not duplicate.
                    </span>
                    <button
                      type="button"
                      onClick={handleRestoreYouTubeBg}
                      className="shrink-0 font-semibold text-amber-800 underline hover:text-amber-950"
                    >
                      Use YT Image
                    </button>
                  </div>
                )}
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-slate-700">
                    Top-Right Brand Logo
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Stamped onto the top-right corner when exported or posted.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-100">
                    <ImagePlus className="h-3.5 w-3.5 text-red-600" />
                    <span>{thumb.logoUrl ? 'Replace Logo' : 'Upload Logo'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      onChange={(e) => void handleLogoUpload(e)}
                      className="hidden"
                    />
                  </label>
                  {channel.defaultLogoUrl && thumb.logoUrl !== channel.defaultLogoUrl && (
                    <button
                      type="button"
                      onClick={handleUseChannelDefaultLogo}
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Use Default
                    </button>
                  )}
                  {thumb.logoUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveLogo}
                      className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-white px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>

              {thumb.logoUrl && (
                <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-10 w-14 items-center justify-center overflow-hidden rounded border border-slate-200 bg-slate-900 p-1">
                        <img
                          src={thumb.logoUrl}
                          alt="Uploaded logo preview"
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <span className="text-[11px] font-medium text-emerald-700">
                        Active on top-right
                      </span>
                    </div>
                    {onUpdateChannel &&
                      !channel.isTemporaryPreview &&
                      channel.defaultLogoUrl !== thumb.logoUrl && (
                        <button
                          type="button"
                          onClick={() => void handleSaveAsChannelDefaultLogo()}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Save as Channel Default
                        </button>
                      )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600">
                      Logo Backdrop Badge
                    </label>
                    <div className="mt-1 grid grid-cols-3 gap-1 rounded-lg bg-slate-200/70 p-1">
                      {(
                        [
                          { id: 'none', label: 'Transparent' },
                          { id: 'dark', label: 'Dark Pill' },
                          { id: 'light', label: 'White Pill' },
                        ] as { id: ThumbnailLogoBgStyle; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateThumb('logoBgStyle', opt.id)}
                          className={`rounded-md py-1 text-[11px] font-medium transition-colors ${
                            (thumb.logoBgStyle || 'none') === opt.id
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-slate-600">Logo Size</span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {(thumb.logoScale ?? 1).toFixed(2)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.6}
                      max={1.6}
                      step={0.05}
                      value={thumb.logoScale ?? 1}
                      onChange={(e) => updateThumb('logoScale', Number(e.target.value))}
                      className="mt-1 w-full accent-red-600"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-3 border-t border-slate-100 pt-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Text Layers
                </span>
                {(thumb.kicker || thumb.headline || thumb.subheadline || thumb.ctaText) && (
                  <button
                    type="button"
                    onClick={handleClearOverlayText}
                    className="text-[11px] font-medium text-slate-500 hover:text-red-600"
                  >
                    Clear All Text
                  </button>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Kicker Badge (2 words max)
                </label>
                <input
                  type="text"
                  maxLength={24}
                  value={thumb.kicker}
                  onChange={(e) => updateThumb('kicker', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold uppercase text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Primary Headline (2–4 punchy words)
                </label>
                <input
                  type="text"
                  maxLength={28}
                  value={thumb.headline}
                  onChange={(e) => updateThumb('headline', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold uppercase text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Subheadline
                  </label>
                  <input
                    type="text"
                    maxLength={28}
                    value={thumb.subheadline}
                    onChange={(e) => updateThumb('subheadline', e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold uppercase text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Duration Label
                  </label>
                  <input
                    type="text"
                    maxLength={8}
                    value={thumb.durationLabel}
                    onChange={(e) => updateThumb('durationLabel', e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-700">
                    CTA Pill Badge (2 words max)
                  </label>
                  {thumb.ctaText && (
                    <button
                      type="button"
                      onClick={() => updateThumb('ctaText', '')}
                      className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
                    >
                      Clear CTA
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  maxLength={18}
                  placeholder="WATCH NOW"
                  value={thumb.ctaText || ''}
                  onChange={(e) => updateThumb('ctaText', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold uppercase text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {SHORTS_CTA_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => updateThumb('ctaText', preset)}
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase transition-colors ${
                        (thumb.ctaText || '').toUpperCase() === preset
                          ? 'border-red-600 bg-red-600 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-4 border-t border-slate-100 pt-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Text Composition
                </label>
                <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
                  {(['left', 'bottom', 'center'] as ThumbnailAlignment[]).map((align) => (
                    <button
                      key={align}
                      type="button"
                      onClick={() => updateThumb('textAlignment', align)}
                      className={`rounded-md py-1.5 text-xs font-medium capitalize transition-colors ${
                        thumb.textAlignment === align
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {align}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Accent Color
                </label>
                <div className="mt-2 flex items-center gap-2.5">
                  {THUMBNAIL_ACCENTS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      title={c.name}
                      onClick={() => updateThumb('accentColor', c.hex)}
                      className={`h-7 w-7 rounded-full border transition-transform ${
                        thumb.accentColor === c.hex
                          ? 'scale-110 border-slate-900 ring-2 ring-slate-900/20'
                          : 'border-slate-300 hover:scale-105'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">Contrast Scrim</span>
                  <span className="font-mono text-slate-500 tabular-nums">
                    {thumb.scrimOpacity}%
                  </span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={90}
                  value={thumb.scrimOpacity}
                  onChange={(e) => updateThumb('scrimOpacity', Number(e.target.value))}
                  className="mt-1.5 w-full accent-red-600"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">Headline Scale</span>
                  <span className="font-mono text-slate-500 tabular-nums">
                    {thumb.fontScale.toFixed(2)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.3}
                  step={0.05}
                  value={thumb.fontScale}
                  onChange={(e) => updateThumb('fontScale', Number(e.target.value))}
                  className="mt-1.5 w-full accent-red-600"
                />
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
