import thumbBgStudio from './assets/images/thumb_bg_studio_1795938059963.jpg';
import thumbBgAiWorkflow from './assets/images/thumb_bg_ai_workflow_1795938061230.jpg';
import thumbBgAudioGear from './assets/images/thumb_bg_audio_gear_1795938060400.jpg';
import channelAvatarTech from './assets/images/channel_avatar_tech_1795938058741.jpg';
import channelAvatarDesign from './assets/images/channel_avatar_design_1795938059417.jpg';
import type { ThumbnailConfig } from './types';

export const DEFAULT_THUMBNAIL_BG_URL = thumbBgStudio;
export const DEFAULT_CHANNEL_AVATAR_URL = channelAvatarTech;

const LEGACY_ASSET_MAP: Record<string, string> = {
  '/src/assets/images/thumb_bg_studio_1795938059963.jpg': thumbBgStudio,
  '/src/assets/images/thumb_bg_ai_workflow_1795938061230.jpg': thumbBgAiWorkflow,
  '/src/assets/images/thumb_bg_audio_gear_1795938060400.jpg': thumbBgAudioGear,
  '/src/assets/images/channel_avatar_tech_1795938058741.jpg': channelAvatarTech,
  '/src/assets/images/channel_avatar_design_1795938059417.jpg': channelAvatarDesign,
};

export function normalizeAssetUrl(url?: string | null): string {
  const clean = (url || '').trim();
  if (!clean) return '';
  return LEGACY_ASSET_MAP[clean] || clean;
}

export const STUDIO_BACKGROUNDS = [
  {
    id: 'studio-rig',
    label: 'Cinema Rig Desk',
    url: thumbBgStudio,
  },
  {
    id: 'ai-workstation',
    label: 'Editor Workstation',
    url: thumbBgAiWorkflow,
  },
  {
    id: 'audio-mic',
    label: 'Broadcast Mic',
    url: thumbBgAudioGear,
  },
];

export const CHANNEL_AVATARS = [
  {
    id: 'avatar-tech',
    label: 'Creator Portrait',
    url: channelAvatarTech,
  },
  {
    id: 'avatar-design',
    label: 'Studio Emblem',
    url: channelAvatarDesign,
  },
];

export const THUMBNAIL_ACCENTS = [
  { name: 'YouTube Crimson', hex: '#DC2626' },
  { name: 'Amber Gold', hex: '#F59E0B' },
  { name: 'Signal Emerald', hex: '#10B981' },
  { name: 'Crisp White', hex: '#F8FAFC' },
  { name: 'Sky Cobalt', hex: '#38BDF8' },
];

export const SHORTS_CTA_PRESETS = [
  'WATCH NOW',
  'SAVE THIS',
  'TRY TODAY',
  'LEARN HOW',
  'FULL GUIDE',
  'COMMENT YES',
] as const;

export const YOUTUBE_TAG_CHAR_LIMIT = 500;
export const YOUTUBE_HASHTAG_MAX = 15;
export const YOUTUBE_TITLE_OPTIMAL_MAX = 60;
export const YOUTUBE_SHORT_TITLE_OPTIMAL_MAX = 50;
export const YOUTUBE_TITLE_HARD_MAX = 100;
export const YOUTUBE_DESCRIPTION_FOLD_CHARS = 150;
export const YOUTUBE_SHORT_FOLD_CHARS = 100;

export function formatBrandHashtag(brandName?: string | null): string {
  const cleaned = (brandName || '')
    .trim()
    .replace(/^[@#]+/, '')
    .split(/[^\p{L}\p{N}_]+/u)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
  return cleaned ? `#${cleaned}` : '';
}

export function replaceShortsInTitleWithBrand(
  rawTitle: string,
  brandName?: string,
  maxLen = YOUTUBE_TITLE_HARD_MAX
): string {
  const trimmed = (rawTitle || '').trim();
  if (!trimmed) return '';
  if (!/(?:^|[\s(\[|\-—:/•,])#shorts\b/i.test(trimmed)) {
    return trimmed.slice(0, maxLen).trim();
  }

  const stripped = trimmed
    .replace(/\(\s*#shorts\b\s*\)|\[\s*#shorts\b\s*\]/gi, ' ')
    .replace(/(?:^|\s*[|\-—:/•]+\s*)#shorts\b(?:\s*[|\-—:/•]+\s*)?/gi, ' ')
    .replace(/(^|\s)#shorts\b/gi, '$1')
    .replace(/\s*[|\-—:/•]+\s*$/g, '')
    .replace(/^\s*[|\-—:/•]+\s*/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  const brandTag = formatBrandHashtag(brandName);
  if (!stripped) {
    return (brandTag || (brandName || '').trim() || 'Video Update')
      .slice(0, maxLen)
      .trim();
  }
  if (
    brandTag &&
    !stripped.toLowerCase().includes(brandTag.toLowerCase()) &&
    !(brandName && stripped.toLowerCase().includes(brandName.trim().toLowerCase()))
  ) {
    const suffix = ` ${brandTag}`;
    if (stripped.length + suffix.length <= maxLen) {
      return `${stripped}${suffix}`;
    }
    const available = maxLen - suffix.length;
    if (available >= 16) {
      return `${stripped.slice(0, available).trim()}${suffix}`;
    }
  }
  return stripped.slice(0, maxLen).trim();
}

export const stripHashtagsFromTitle = replaceShortsInTitleWithBrand;

const YT_RAW_STILL_RE = /\/(?:hq)?[123]\.(?:jpg|webp)(?:\?|$)/i;

export function isYouTubeBakedThumbUrl(url?: string | null): boolean {
  const clean = (url || '').trim();
  if (!clean) return false;
  if (!/^https?:\/\/[^/]*ytimg\.com\//i.test(clean)) return false;
  return !YT_RAW_STILL_RE.test(clean);
}

export function sanitizeThumbnailTextField(value?: string | null): string {
  const raw = (value || '').replace(/\s+/g, ' ').trim().toUpperCase();
  if (!raw) return '';
  const words = raw.split(' ').filter(Boolean);
  // Collapse immediate word repetitions (e.g. "WATCH WATCH NOW" -> "WATCH NOW")
  const dedupedWords: string[] = [];
  for (const w of words) {
    if (dedupedWords[dedupedWords.length - 1] !== w) {
      dedupedWords.push(w);
    }
  }
  const joined = dedupedWords.join(' ');
  // Collapse repeated multi-word halves (e.g. "SAVE THIS SAVE THIS" -> "SAVE THIS")
  const half = Math.floor(dedupedWords.length / 2);
  if (
    dedupedWords.length >= 2 &&
    dedupedWords.length % 2 === 0 &&
    dedupedWords.slice(0, half).join(' ') === dedupedWords.slice(half).join(' ')
  ) {
    return dedupedWords.slice(0, half).join(' ');
  }
  return joined;
}

export function deduplicateThumbnailTextPackage(input: {
  kicker?: string;
  headline?: string;
  subheadline?: string;
  ctaText?: string;
}): {
  kicker: string;
  headline: string;
  subheadline: string;
  ctaText: string;
} {
  let kicker = sanitizeThumbnailTextField(input.kicker);
  const headline = sanitizeThumbnailTextField(input.headline);
  let subheadline = sanitizeThumbnailTextField(input.subheadline);
  let ctaText = sanitizeThumbnailTextField(input.ctaText);

  if (headline) {
    if (subheadline === headline) {
      subheadline = '';
    } else if (subheadline.includes(headline) && subheadline.length > headline.length) {
      subheadline = subheadline.replace(headline, '').replace(/\s+/g, ' ').trim();
    }
    if (kicker === headline || (subheadline && kicker === subheadline)) {
      kicker = '';
    } else if (kicker.includes(headline) && kicker.length > headline.length) {
      kicker = kicker.replace(headline, '').replace(/\s+/g, ' ').trim();
    }
  }

  if (kicker && subheadline && kicker === subheadline) {
    subheadline = '';
  }

  if (
    ctaText &&
    (ctaText === headline || ctaText === subheadline || ctaText === kicker)
  ) {
    const fallbackCta =
      SHORTS_CTA_PRESETS.find(
        (p) => p !== headline && p !== subheadline && p !== kicker
      ) || '';
    ctaText = fallbackCta;
  }

  return { kicker, headline, subheadline, ctaText };
}

export function prepareCleanThumbnailOnTextEdit(
  current: ThumbnailConfig,
  updates: Partial<ThumbnailConfig>
): { thumbnail: ThumbnailConfig; swappedBakedBg: boolean } {
  const next: ThumbnailConfig = {
    ...current,
    ...updates,
  };
  const hasAnyOverlayText = Boolean(
    next.headline?.trim() ||
      next.subheadline?.trim() ||
      next.kicker?.trim() ||
      next.ctaText?.trim()
  );

  if (hasAnyOverlayText && isYouTubeBakedThumbUrl(next.bgImageUrl) && !next.keepYouTubeBg) {
    const cleanFallback =
      next.cleanBgImageUrl && !isYouTubeBakedThumbUrl(next.cleanBgImageUrl)
        ? normalizeAssetUrl(next.cleanBgImageUrl)
        : DEFAULT_THUMBNAIL_BG_URL;
    return {
      swappedBakedBg: true,
      thumbnail: {
        ...next,
        youtubeOriginalBgUrl: next.youtubeOriginalBgUrl || next.bgImageUrl,
        cleanBgImageUrl: cleanFallback,
        bgImageUrl: cleanFallback,
      },
    };
  }

  return {
    swappedBakedBg: false,
    thumbnail: next,
  };
}

