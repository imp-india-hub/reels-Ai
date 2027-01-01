import thumbBgStudio from './assets/images/thumb_bg_studio_1795938059963.jpg';
import thumbBgAiWorkflow from './assets/images/thumb_bg_ai_workflow_1795938061230.jpg';
import thumbBgAudioGear from './assets/images/thumb_bg_audio_gear_1795938060400.jpg';
import channelAvatarTech from './assets/images/channel_avatar_tech_1795938058741.jpg';
import channelAvatarDesign from './assets/images/channel_avatar_design_1795938059417.jpg';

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

