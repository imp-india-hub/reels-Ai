export type VideoStatus = 'draft' | 'scheduled' | 'published';
export type VideoFormat = 'long_form' | 'short';
export type ThumbnailAlignment = 'left' | 'bottom' | 'center';
export type ThumbnailLogoBgStyle = 'none' | 'dark' | 'light';
export type YouTubePrivacyStatus = 'private' | 'unlisted' | 'public';

export interface ThumbnailConfig {
  bgImageUrl: string;
  cleanBgImageUrl?: string;
  youtubeOriginalBgUrl?: string;
  keepYouTubeBg?: boolean;
  headline: string;
  subheadline: string;
  kicker: string;
  accentColor: string;
  textAlignment: ThumbnailAlignment;
  scrimOpacity: number;
  durationLabel: string;
  fontScale: number;
  ctaText?: string;
  logoUrl?: string;
  logoScale?: number;
  logoBgStyle?: ThumbnailLogoBgStyle;
}

export interface VideoChapter {
  time: string;
  label: string;
}

export interface VideoPost {
  id: string;
  channelId: string;
  youtubeVideoId?: string;
  privacyStatus?: YouTubePrivacyStatus;
  title: string;
  altTitles: string[];
  topicBrief: string;
  status: VideoStatus;
  format: VideoFormat;
  scheduledFor: string;
  description: string;
  chapters: VideoChapter[];
  tags: string[];
  hashtags: string[];
  pinnedComment: string;
  scheduledTimezone?: string;
  playlistId?: string;
  playlistTitle?: string;
  autoAddToPlaylist?: boolean;
  autoPostComment?: boolean;
  postedCommentId?: string;
  thumbnail: ThumbnailConfig;
  seoNotes: string[];
  updatedAt: string;
}

export interface YouTubeChannel {
  id: string;
  youtubeChannelId?: string;
  isAuthorizedOwned?: boolean;
  isTemporaryPreview?: boolean;
  ownershipType?: 'self' | 'managed';
  name: string;
  handle: string;
  niche: string;
  targetAudience: string;
  brandVoice: string;
  avatarUrl: string;
  subscriberCount: string;
  uploadSchedule: string;
  defaultLinks: string;
  defaultHashtags: string[];
  keywordPillars: string[];
  defaultLogoUrl?: string;
  defaultLogoScale?: number;
  defaultLogoBgStyle?: ThumbnailLogoBgStyle;
  createdAt: string;
}

export interface YouTubeSearchChannelResult {
  youtubeChannelId: string;
  name: string;
  handle: string;
  description: string;
  avatarUrl: string;
  subscriberCount: string;
  videoCount: string;
  isOwnedByUser: boolean;
  ownershipType?: 'self' | 'managed';
}

export interface WorkspaceData {
  channels: YouTubeChannel[];
  posts: VideoPost[];
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface AgentMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  actionsPerformed?: string[];
  groundingSources?: GroundingSource[];
  timestamp: string;
}

export interface TrendTagSuggestion {
  tag: string;
  intent: 'high_volume' | 'long_tail' | 'trending';
  rationale: string;
}
