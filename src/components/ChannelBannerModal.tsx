import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Monitor,
  RefreshCw,
  Smartphone,
  Sparkles,
  Tv,
  UploadCloud,
  X,
} from 'lucide-react';
import { safeFetchJson } from '../lib/api';

interface ChannelBannerModalProps {
  open: boolean;
  youtubeChannelId: string;
  channelName: string;
  channelHandle?: string;
  niche?: string;
  targetAudience?: string;
  uploadSchedule?: string;
  description?: string;
  currentBannerUrl?: string;
  accessToken: string | null;
  onSignIn: () => Promise<void>;
  onBannerPublished: (bannerImageUrl: string) => void;
  onClose: () => void;
}

interface BannerTheme {
  id: string;
  name: string;
  bgStart: string;
  bgMid: string;
  bgEnd: string;
  accent: string;
  accentSoft: string;
  glow1: string;
  glow2: string;
  textPrimary: string;
  textSecondary: string;
  pillBg: string;
  pillText: string;
  gridColor: string;
  isLight?: boolean;
}

const BANNER_THEMES: BannerTheme[] = [
  {
    id: 'electric',
    name: 'Electric Blue',
    bgStart: '#0B1E4A',
    bgMid: '#123A8C',
    bgEnd: '#091533',
    accent: '#F59E0B',
    accentSoft: '#F97316',
    glow1: 'rgba(56, 189, 248, 0.34)',
    glow2: 'rgba(249, 115, 22, 0.32)',
    textPrimary: '#FFFFFF',
    textSecondary: '#DCE8FF',
    pillBg: 'rgba(255, 255, 255, 0.14)',
    pillText: '#FDE68A',
    gridColor: 'rgba(255, 255, 255, 0.06)',
  },
  {
    id: 'midnight',
    name: 'Studio Crimson',
    bgStart: '#0B0C10',
    bgMid: '#1A1116',
    bgEnd: '#0D0E14',
    accent: '#EF4444',
    accentSoft: '#F97316',
    glow1: 'rgba(239, 68, 68, 0.34)',
    glow2: 'rgba(249, 115, 22, 0.24)',
    textPrimary: '#FFFFFF',
    textSecondary: '#E2E8F0',
    pillBg: 'rgba(239, 68, 68, 0.2)',
    pillText: '#FECACA',
    gridColor: 'rgba(255, 255, 255, 0.05)',
  },
  {
    id: 'solar',
    name: 'Solar Wave',
    bgStart: '#172554',
    bgMid: '#1E3A8A',
    bgEnd: '#9A3412',
    accent: '#FACC15',
    accentSoft: '#FB923C',
    glow1: 'rgba(250, 204, 21, 0.28)',
    glow2: 'rgba(251, 146, 60, 0.38)',
    textPrimary: '#FFFFFF',
    textSecondary: '#FEF3C7',
    pillBg: 'rgba(250, 204, 21, 0.18)',
    pillText: '#FEF08A',
    gridColor: 'rgba(255, 255, 255, 0.06)',
  },
  {
    id: 'editorial',
    name: 'Clean Light',
    bgStart: '#F8FAFC',
    bgMid: '#FFFFFF',
    bgEnd: '#EEF2FF',
    accent: '#2563EB',
    accentSoft: '#F97316',
    glow1: 'rgba(37, 99, 235, 0.14)',
    glow2: 'rgba(249, 115, 22, 0.14)',
    textPrimary: '#0F172A',
    textSecondary: '#334155',
    pillBg: 'rgba(37, 99, 235, 0.1)',
    pillText: '#1D4ED8',
    gridColor: 'rgba(15, 23, 42, 0.045)',
    isLight: true,
  },
  {
    id: 'emerald',
    name: 'Emerald Growth',
    bgStart: '#062825',
    bgMid: '#0A443D',
    bgEnd: '#041C1A',
    accent: '#34D399',
    accentSoft: '#10B981',
    glow1: 'rgba(52, 211, 153, 0.3)',
    glow2: 'rgba(56, 189, 248, 0.22)',
    textPrimary: '#FFFFFF',
    textSecondary: '#D1FAE5',
    pillBg: 'rgba(52, 211, 153, 0.18)',
    pillText: '#A7F3D0',
    gridColor: 'rgba(255, 255, 255, 0.055)',
  },
  {
    id: 'royal',
    name: 'Royal Violet',
    bgStart: '#161138',
    bgMid: '#2E1E6B',
    bgEnd: '#0F0D26',
    accent: '#38BDF8',
    accentSoft: '#A855F7',
    glow1: 'rgba(168, 85, 247, 0.35)',
    glow2: 'rgba(56, 189, 248, 0.28)',
    textPrimary: '#FFFFFF',
    textSecondary: '#E9D5FF',
    pillBg: 'rgba(56, 189, 248, 0.18)',
    pillText: '#BAE6FD',
    gridColor: 'rgba(255, 255, 255, 0.055)',
  },
];

type LayoutStyle = 'centered' | 'split' | 'editorial';
type PreviewMode = 'tv' | 'desktop' | 'mobile';

// Official YouTube banner dimensions & safe zones
const BANNER_W = 2560;
const BANNER_H = 1440;
const SAFE_W = 1546;
const SAFE_H = 423;
const SAFE_X = (BANNER_W - SAFE_W) / 2; // 507
const SAFE_Y = (BANNER_H - SAFE_H) / 2; // 508.5

function deriveDefaultTagline(
  niche?: string,
  targetAudience?: string,
  description?: string
): string {
  const cleanNiche = (niche || '').trim();
  if (cleanNiche && cleanNiche.length <= 68 && !/^general/i.test(cleanNiche)) {
    return cleanNiche;
  }
  const cleanAudience = (targetAudience || '').trim();
  if (cleanAudience && cleanAudience.length <= 68) {
    return `Made for ${cleanAudience}`;
  }
  const firstSentence = (description || '')
    .replace(/\s+/g, ' ')
    .split(/[.!?\n]/)[0]
    ?.trim();
  if (firstSentence && firstSentence.length >= 12) {
    return firstSentence.length > 68
      ? `${firstSentence.slice(0, 65).trim()}...`
      : firstSentence;
  }
  return 'Tutorials · Insights · New Videos Every Week';
}

function getInitials(name: string): string {
  const words = name
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'YT';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapHeadline(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ['Your Channel'];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const remaining = words.slice(i).join(' ');
        current = remaining;
        break;
      }
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function renderBannerToCanvas(
  canvas: HTMLCanvasElement,
  params: {
    title: string;
    tagline: string;
    badgeText: string;
    scheduleText: string;
    theme: BannerTheme;
    layout: LayoutStyle;
    showMonogram: boolean;
    variantSeed: number;
  }
) {
  const { title, tagline, badgeText, scheduleText, theme, layout, showMonogram, variantSeed } =
    params;

  canvas.width = BANNER_W;
  canvas.height = BANNER_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // 1. Rich diagonal background gradient
  const angleOffset = (variantSeed % 3) * 180;
  const bgGrad = ctx.createLinearGradient(0 + angleOffset, 0, BANNER_W - angleOffset, BANNER_H);
  bgGrad.addColorStop(0, theme.bgStart);
  bgGrad.addColorStop(0.5, theme.bgMid);
  bgGrad.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, BANNER_W, BANNER_H);

  // 2. Ambient radial light glows
  const g1x = variantSeed % 2 === 0 ? 480 : 2080;
  const g1y = 320 + (variantSeed % 3) * 120;
  const glow1 = ctx.createRadialGradient(g1x, g1y, 40, g1x, g1y, 920);
  glow1.addColorStop(0, theme.glow1);
  glow1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, BANNER_W, BANNER_H);

  const g2x = variantSeed % 2 === 0 ? 2120 : 520;
  const g2y = 1080 - (variantSeed % 2) * 160;
  const glow2 = ctx.createRadialGradient(g2x, g2y, 40, g2x, g2y, 860);
  glow2.addColorStop(0, theme.glow2);
  glow2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, BANNER_W, BANNER_H);

  // 3. Subtle studio grid across full TV canvas
  ctx.save();
  ctx.strokeStyle = theme.gridColor;
  ctx.lineWidth = 2;
  const gridStep = 80;
  for (let x = 0; x <= BANNER_W; x += gridStep) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, BANNER_H);
    ctx.stroke();
  }
  for (let y = 0; y <= BANNER_H; y += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(BANNER_W, y);
    ctx.stroke();
  }
  ctx.restore();

  // 4. Decorative side kinetic arcs (TV / Desktop wings)
  ctx.save();
  ctx.strokeStyle = theme.accent;
  ctx.globalAlpha = theme.isLight ? 0.22 : 0.26;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(-60, BANNER_H / 2, 540, -0.7, 0.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(BANNER_W + 60, BANNER_H / 2, 540, Math.PI - 0.7, Math.PI + 0.7);
  ctx.stroke();

  ctx.strokeStyle = theme.accentSoft;
  ctx.globalAlpha = theme.isLight ? 0.14 : 0.18;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(-60, BANNER_H / 2, 650, -0.65, 0.65);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(BANNER_W + 60, BANNER_H / 2, 650, Math.PI - 0.65, Math.PI + 0.65);
  ctx.stroke();
  ctx.restore();

  // Subtle diagonal accent bars along outer edges
  ctx.save();
  ctx.fillStyle = theme.accent;
  ctx.globalAlpha = theme.isLight ? 0.16 : 0.2;
  ctx.fillRect(0, BANNER_H - 18, BANNER_W, 18);
  ctx.fillStyle = theme.accentSoft;
  ctx.fillRect(0, 0, BANNER_W, 12);
  ctx.restore();

  // 5. All readable content STRICTLY inside 1546x423 safe zone
  const safeLeft = SAFE_X + 64;
  const safeRight = SAFE_X + SAFE_W - 64;
  const safeCenterX = BANNER_W / 2;
  const safeCenterY = BANNER_H / 2;
  const safeInnerW = safeRight - safeLeft;

  const cleanTitle = title.trim() || 'Your YouTube Channel';
  const cleanTagline = tagline.trim();
  const cleanBadge = badgeText.trim();
  const cleanSchedule = scheduleText.trim();

  if (layout === 'split') {
    // Left circular monogram badge, Right bold left-aligned text
    let textStartX = safeLeft;
    if (showMonogram) {
      const r = 104;
      const cx = safeLeft + r;
      const cy = safeCenterY;

      const ringGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
      ringGrad.addColorStop(0, theme.accent);
      ringGrad.addColorStop(1, theme.accentSoft);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r + 8, 0, Math.PI * 2);
      ctx.fillStyle = ringGrad;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = theme.isLight ? '#FFFFFF' : theme.bgStart;
      ctx.fill();

      ctx.fillStyle = theme.isLight ? theme.textPrimary : '#FFFFFF';
      ctx.font = '800 84px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(getInitials(cleanTitle), cx, cy + 4);
      ctx.restore();

      textStartX = safeLeft + r * 2 + 54;
    }

    const availW = safeRight - textStartX;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    // Handle / Eyebrow pill
    let curY = safeCenterY - 122;
    if (cleanBadge) {
      ctx.font = '700 28px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      const badgeW = Math.min(availW, ctx.measureText(cleanBadge).width + 44);
      drawRoundedRect(ctx, textStartX, curY - 22, badgeW, 44, 22);
      ctx.fillStyle = theme.pillBg;
      ctx.fill();
      ctx.fillStyle = theme.pillText;
      ctx.fillText(cleanBadge, textStartX + 22, curY + 1, badgeW - 44);
      curY += 74;
    } else {
      curY += 30;
    }

    // Main Title auto-sized
    let fontSize = 104;
    while (fontSize > 58) {
      ctx.font = `900 ${fontSize}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
      if (ctx.measureText(cleanTitle).width <= availW) break;
      fontSize -= 4;
    }
    const lines = wrapHeadline(ctx, cleanTitle, availW, 2);
    ctx.fillStyle = theme.textPrimary;
    if (lines.length === 1) {
      ctx.fillText(lines[0], textStartX, curY + 10, availW);
      curY += 74;
    } else {
      ctx.font = `900 ${Math.min(fontSize, 74)}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
      ctx.fillText(lines[0], textStartX, curY - 4, availW);
      ctx.fillText(lines[1], textStartX, curY + 68, availW);
      curY += 126;
    }

    // Accent bar + tagline
    ctx.fillStyle = theme.accent;
    drawRoundedRect(ctx, textStartX, curY - 4, 88, 7, 4);
    ctx.fill();

    if (cleanTagline) {
      ctx.font = '600 32px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = theme.textSecondary;
      ctx.fillText(cleanTagline, textStartX, curY + 38, availW);
      curY += 78;
    } else {
      curY += 34;
    }

    if (cleanSchedule) {
      ctx.font = '600 24px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = theme.pillText;
      ctx.fillText(cleanSchedule, textStartX, Math.min(safeCenterY + 158, curY + 8), availW);
    }
  } else if (layout === 'editorial') {
    // Bold vertical accent bar on left + clean high-contrast typography
    ctx.fillStyle = theme.accent;
    drawRoundedRect(ctx, safeLeft, safeCenterY - 145, 14, 290, 7);
    ctx.fill();

    const textX = safeLeft + 48;
    const availW = safeRight - textX - (showMonogram ? 180 : 0);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    if (cleanBadge) {
      ctx.font = '800 26px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = theme.pillText;
      ctx.fillText(cleanBadge.toUpperCase(), textX, safeCenterY - 108, availW);
    }

    let fontSize = 112;
    while (fontSize > 62) {
      ctx.font = `900 ${fontSize}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
      if (ctx.measureText(cleanTitle).width <= availW) break;
      fontSize -= 4;
    }
    ctx.fillStyle = theme.textPrimary;
    ctx.fillText(cleanTitle, textX, safeCenterY - 18, availW);

    if (cleanTagline) {
      ctx.font = '500 34px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = theme.textSecondary;
      ctx.fillText(cleanTagline, textX, safeCenterY + 62, availW);
    }

    if (cleanSchedule) {
      ctx.font = '700 26px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      const sw = Math.min(availW, ctx.measureText(cleanSchedule).width + 44);
      drawRoundedRect(ctx, textX, safeCenterY + 104, sw, 46, 10);
      ctx.fillStyle = theme.pillBg;
      ctx.fill();
      ctx.fillStyle = theme.pillText;
      ctx.fillText(cleanSchedule, textX + 22, safeCenterY + 128, sw - 44);
    }

    if (showMonogram) {
      const r = 68;
      const cx = safeRight - r;
      const cy = safeCenterY;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = theme.accent;
      ctx.fill();
      ctx.fillStyle = theme.isLight ? '#FFFFFF' : '#0F172A';
      ctx.font = '900 54px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(getInitials(cleanTitle), cx, cy + 3);
      ctx.restore();
    }
  } else {
    // Centered classic creator banner
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (cleanBadge) {
      ctx.font = '700 28px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      const badgeW = Math.min(safeInnerW, ctx.measureText(cleanBadge).width + 52);
      drawRoundedRect(ctx, safeCenterX - badgeW / 2, safeCenterY - 152, badgeW, 46, 23);
      ctx.fillStyle = theme.pillBg;
      ctx.fill();
      ctx.fillStyle = theme.pillText;
      ctx.fillText(cleanBadge, safeCenterX, safeCenterY - 128, badgeW - 36);
    }

    let fontSize = 114;
    while (fontSize > 60) {
      ctx.font = `900 ${fontSize}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
      if (ctx.measureText(cleanTitle).width <= safeInnerW) break;
      fontSize -= 4;
    }
    ctx.save();
    if (!theme.isLight) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 6;
    }
    ctx.fillStyle = theme.textPrimary;
    ctx.fillText(cleanTitle, safeCenterX, safeCenterY - 26, safeInnerW);
    ctx.restore();

    // Accent divider line
    const lineGrad = ctx.createLinearGradient(
      safeCenterX - 180,
      0,
      safeCenterX + 180,
      0
    );
    lineGrad.addColorStop(0, 'rgba(255,255,255,0)');
    lineGrad.addColorStop(0.25, theme.accent);
    lineGrad.addColorStop(0.75, theme.accentSoft);
    lineGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lineGrad;
    ctx.fillRect(safeCenterX - 180, safeCenterY + 34, 360, 6);

    if (cleanTagline) {
      ctx.font = '600 34px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = theme.textSecondary;
      ctx.fillText(cleanTagline, safeCenterX, safeCenterY + 84, safeInnerW);
    }

    if (cleanSchedule) {
      ctx.font = '700 26px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = theme.pillText;
      ctx.fillText(cleanSchedule, safeCenterX, safeCenterY + 144, safeInnerW);
    }
  }
}

export const ChannelBannerModal: React.FC<ChannelBannerModalProps> = ({
  open,
  youtubeChannelId,
  channelName,
  channelHandle,
  niche,
  targetAudience,
  uploadSchedule,
  description,
  currentBannerUrl,
  accessToken,
  onSignIn,
  onBannerPublished,
  onClose,
}) => {
  const defaultTagline = useMemo(
    () => deriveDefaultTagline(niche, targetAudience, description),
    [niche, targetAudience, description]
  );

  const [title, setTitle] = useState(channelName);
  const [tagline, setTagline] = useState(defaultTagline);
  const [badgeText, setBadgeText] = useState(channelHandle || 'Official YouTube Channel');
  const [scheduleText, setScheduleText] = useState(
    uploadSchedule?.trim() || 'Subscribe for new videos every week'
  );
  const [themeId, setThemeId] = useState<string>(BANNER_THEMES[0].id);
  const [layout, setLayout] = useState<LayoutStyle>('centered');
  const [showMonogram, setShowMonogram] = useState(true);
  const [showSafeZone, setShowSafeZone] = useState(true);
  const [previewMode, setPreviewMode] = useState<PreviewMode>('tv');
  const [variantSeed, setVariantSeed] = useState(0);
  const [publishing, setPublishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Re-seed fields cleanly whenever the modal opens for a channel
  useEffect(() => {
    if (!open) return;
    setTitle(channelName);
    setTagline(defaultTagline);
    setBadgeText(channelHandle || 'Official YouTube Channel');
    setScheduleText(uploadSchedule?.trim() || 'Subscribe for new videos every week');
    setErrorMsg(null);
    setSuccessMsg(null);
  }, [open, channelName, channelHandle, defaultTagline, uploadSchedule]);

  const activeTheme = useMemo(
    () => BANNER_THEMES.find((t) => t.id === themeId) || BANNER_THEMES[0],
    [themeId]
  );

  const redraw = useCallback(() => {
    if (!open || !canvasRef.current) return;
    renderBannerToCanvas(canvasRef.current, {
      title,
      tagline,
      badgeText,
      scheduleText,
      theme: activeTheme,
      layout,
      showMonogram,
      variantSeed,
    });
  }, [open, title, tagline, badgeText, scheduleText, activeTheme, layout, showMonogram, variantSeed]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  const handleShuffle = () => {
    const nextThemeIdx =
      (BANNER_THEMES.findIndex((t) => t.id === themeId) + 1) % BANNER_THEMES.length;
    const layouts: LayoutStyle[] = ['centered', 'split', 'editorial'];
    const nextLayout = layouts[(layouts.indexOf(layout) + 1) % layouts.length];
    setThemeId(BANNER_THEMES[nextThemeIdx].id);
    setLayout(nextLayout);
    setVariantSeed((s) => s + 1);
  };

  const handleDownload = () => {
    if (!canvasRef.current) return;
    const dataUrl = canvasRef.current.toDataURL('image/jpeg', 0.92);
    const slug = (title || 'youtube-banner')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${slug || 'channel'}-banner-2560x1440.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setSuccessMsg('Banner JPEG (2560×1440) downloaded! Ready for YouTube.');
  };

  const handlePublishLive = async () => {
    if (!canvasRef.current) return;
    if (!accessToken) {
      try {
        await onSignIn();
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Google sign-in failed or was cancelled.'
        );
      }
      return;
    }

    setPublishing(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const imageDataUrl = canvasRef.current.toDataURL('image/jpeg', 0.9);
      const res = await safeFetchJson<{ ok: boolean; bannerImageUrl?: string }>(
        `/api/youtube/channels/${encodeURIComponent(youtubeChannelId)}/banner`,
        {
          method: 'POST',
          headers: {
            'X-YouTube-Token': accessToken,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ imageDataUrl }),
        }
      );
      if (res.bannerImageUrl) {
        onBannerPublished(res.bannerImageUrl);
      }
      setSuccessMsg(
        'Channel banner uploaded and published live to YouTube! It may take a moment to refresh on your channel page.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Failed to upload banner to YouTube. You can download the JPEG and upload it manually in YouTube Studio.'
      );
    } finally {
      setPublishing(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="banner-modal-title"
    >
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <ImageIcon className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="banner-modal-title"
                className="text-base font-bold text-slate-900"
              >
                1-Click Channel Banner Generator
              </h2>
              <p className="text-xs text-slate-500">
                Built for &ldquo;{channelName}&rdquo; at YouTube&apos;s exact 2560×1440 size with safe-zone protection.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close banner generator"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 sm:px-6">
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span className="flex-1 font-medium">{errorMsg}</span>
              <button type="button" onClick={() => setErrorMsg(null)}>
                <X className="h-3.5 w-3.5 text-red-600" />
              </button>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span className="flex-1 font-medium">{successMsg}</span>
              <button type="button" onClick={() => setSuccessMsg(null)}>
                <X className="h-3.5 w-3.5 text-emerald-700" />
              </button>
            </div>
          )}

          {/* Preview Toolbar */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setPreviewMode('tv')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-semibold transition-colors ${
                    previewMode === 'tv'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Tv className="h-3.5 w-3.5" />
                  <span>Full (TV)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('desktop')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-semibold transition-colors ${
                    previewMode === 'desktop'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Monitor className="h-3.5 w-3.5" />
                  <span>Desktop</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('mobile')}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-semibold transition-colors ${
                    previewMode === 'mobile'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  <span>Mobile</span>
                </button>
              </div>

              <div className="flex items-center gap-3">
                {previewMode === 'tv' && (
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-600">
                    <input
                      type="checkbox"
                      checked={showSafeZone}
                      onChange={(e) => setShowSafeZone(e.target.checked)}
                      className="rounded border-slate-300 text-red-600 focus:ring-red-500"
                    />
                    <span>Safe-zone guide</span>
                  </label>
                )}
                <button
                  type="button"
                  onClick={handleShuffle}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Sparkles className="h-3.5 w-3.5 text-orange-500" />
                  <span>Shuffle Design</span>
                </button>
              </div>
            </div>

            {/* Live Canvas Frame (always kept full-res 2560x1440 in DOM, CSS-cropped per device preview) */}
            <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-slate-900/5 p-3">
              <div
                className={`relative overflow-hidden rounded-lg border border-slate-300 bg-slate-900 shadow-sm transition-all ${
                  previewMode === 'tv'
                    ? 'w-full aspect-[16/9]'
                    : previewMode === 'desktop'
                      ? 'w-full aspect-[2560/423]'
                      : 'w-full max-w-[540px] aspect-[1546/423]'
                }`}
              >
                <canvas
                  ref={canvasRef}
                  className={
                    previewMode === 'tv'
                      ? 'h-full w-full block'
                      : previewMode === 'desktop'
                        ? 'absolute left-0 top-1/2 w-full -translate-y-1/2 block'
                        : 'absolute left-1/2 top-1/2 w-[165.588%] max-w-none -translate-x-1/2 -translate-y-1/2 block'
                  }
                />

                {/* Dashed safe-zone overlay (exact percentage coordinates of 1546x423 in 2560x1440) */}
                {previewMode === 'tv' && showSafeZone && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                  >
                    <div
                      className="absolute border-y border-dashed border-white/55 bg-white/0"
                      style={{
                        left: 0,
                        right: 0,
                        top: `${(SAFE_Y / BANNER_H) * 100}%`,
                        height: `${(SAFE_H / BANNER_H) * 100}%`,
                      }}
                    />
                    <div
                      className="absolute flex items-start justify-end border-2 border-dashed border-amber-300/90 p-1"
                      style={{
                        left: `${(SAFE_X / BANNER_W) * 100}%`,
                        width: `${(SAFE_W / BANNER_W) * 100}%`,
                        top: `${(SAFE_Y / BANNER_H) * 100}%`,
                        height: `${(SAFE_H / BANNER_H) * 100}%`,
                      }}
                    >
                      <span className="rounded bg-slate-950/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
                        All devices safe zone
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
            {currentBannerUrl && (
              <p className="text-[11px] text-slate-500">
                Note: Publishing will replace your channel&apos;s current live banner image.
              </p>
            )}
          </div>

          {/* Style Controls */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-7">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Banner Headline (Channel Name)
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={60}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Handle / Top Label
                  </label>
                  <input
                    type="text"
                    value={badgeText}
                    onChange={(e) => setBadgeText(e.target.value)}
                    maxLength={40}
                    placeholder="@yourhandle"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-400 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Tagline / Niche Subtitle
                </label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  maxLength={85}
                  placeholder="Tutorials · Reviews · Creator Tips"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Schedule / Subscribe Line
                </label>
                <input
                  type="text"
                  value={scheduleText}
                  onChange={(e) => setScheduleText(e.target.value)}
                  maxLength={60}
                  placeholder="New videos every week"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-3 lg:col-span-5">
              <div>
                <p className="text-xs font-semibold text-slate-700">Color Theme</p>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {BANNER_THEMES.map((t) => {
                    const active = t.id === themeId;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setThemeId(t.id)}
                        className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-all ${
                          active
                            ? 'border-red-600 bg-red-50/50 text-slate-900 ring-1 ring-red-600'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/10"
                          style={{
                            background: `linear-gradient(135deg, ${t.bgMid}, ${t.accent})`,
                          }}
                        />
                        <span className="truncate">{t.name.split(' ')[0]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700">Layout Style</p>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'centered', label: 'Centered' },
                      { id: 'split', label: 'Badge + Text' },
                      { id: 'editorial', label: 'Editorial' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLayout(opt.id)}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                        layout === opt.id
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {layout !== 'centered' && (
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={showMonogram}
                    onChange={(e) => setShowMonogram(e.target.checked)}
                    className="rounded border-slate-300 text-red-600 focus:ring-red-500"
                  />
                  <span>Show channel initials badge</span>
                </label>
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <a
            href={`https://studio.youtube.com/channel/${encodeURIComponent(youtubeChannelId)}/editing/images`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <span>Open YouTube Studio Branding</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 sm:flex-initial"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download 2560×1440</span>
            </button>

            <button
              type="button"
              onClick={() => void handlePublishLive()}
              disabled={publishing}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-red-700 disabled:opacity-60 sm:flex-initial"
            >
              {publishing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : accessToken ? (
                <UploadCloud className="h-3.5 w-3.5" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>
                {publishing
                  ? 'Publishing...'
                  : accessToken
                    ? 'Publish Banner Live'
                    : 'Connect & Publish'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
