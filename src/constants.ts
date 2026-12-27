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

export const YOUTUBE_TAG_CHAR_LIMIT = 500;
export const YOUTUBE_HASHTAG_MAX = 15;
export const YOUTUBE_TITLE_OPTIMAL_MAX = 60;
export const YOUTUBE_SHORT_TITLE_OPTIMAL_MAX = 50;
export const YOUTUBE_TITLE_HARD_MAX = 100;
export const YOUTUBE_DESCRIPTION_FOLD_CHARS = 150;
export const YOUTUBE_SHORT_FOLD_CHARS = 100;
