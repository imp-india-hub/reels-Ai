import React, { useEffect, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import type { ThumbnailConfig, VideoFormat } from '../types';
import { normalizeAssetUrl } from '../constants';
import { auth } from '../lib/firebase';

interface ThumbnailPreviewProps {
  config: ThumbnailConfig;
  format?: VideoFormat;
  compact?: boolean;
  className?: string;
}

export const ThumbnailPreview: React.FC<ThumbnailPreviewProps> = ({
  config,
  format = 'long_form',
  compact = false,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const isShort = format === 'short';
  const resolvedBgUrl = normalizeAssetUrl(config.bgImageUrl);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedBgUrl]);

  useEffect(() => {
    setLogoFailed(false);
  }, [config.logoUrl]);

  const logoScale = Math.max(0.6, Math.min(1.6, config.logoScale ?? 1));
  const logoBgStyle = config.logoBgStyle || 'none';

  const alignClasses =
    config.textAlignment === 'center'
      ? 'items-center justify-center text-center px-5'
      : config.textAlignment === 'bottom'
        ? `items-start justify-end text-left ${isShort ? 'pb-8 px-4' : 'pb-5 px-5'}`
        : 'items-start justify-center text-left px-5';

  const scrimGradient =
    config.textAlignment === 'left'
      ? `linear-gradient(90deg, rgba(15,23,42,${(config.scrimOpacity / 100).toFixed(2)}) 0%, rgba(15,23,42,${((config.scrimOpacity * 0.55) / 100).toFixed(2)}) 52%, rgba(15,23,42,0.12) 100%)`
      : config.textAlignment === 'bottom'
        ? `linear-gradient(0deg, rgba(15,23,42,${(config.scrimOpacity / 100).toFixed(2)}) 0%, rgba(15,23,42,${((config.scrimOpacity * 0.45) / 100).toFixed(2)}) 55%, rgba(15,23,42,0.1) 100%)`
        : `rgba(15,23,42,${((config.scrimOpacity * 0.72) / 100).toFixed(2)})`;

  const headlineSize = compact
    ? 'text-[11px] leading-tight'
    : 'leading-[0.95] tracking-tight';

  return (
    <div
      className={`relative w-full overflow-hidden bg-slate-900 select-none ${
        isShort ? 'aspect-[9/16]' : 'aspect-video'
      } ${className}`}
    >
      {!imgFailed && resolvedBgUrl ? (
        <img
          src={resolvedBgUrl}
          alt={config.headline || 'Video thumbnail background'}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-slate-500">
          <ImageIcon className={compact ? 'h-4 w-4' : 'h-8 w-8'} />
        </div>
      )}

      <div className="absolute inset-0" style={{ background: scrimGradient }} />

      <div className={`relative z-10 flex h-full w-full flex-col ${alignClasses}`}>
        {!compact && config.kicker && (
          <span
            className="mb-1.5 inline-block rounded-sm px-2 py-0.5 text-[11px] font-bold tracking-wider uppercase"
            style={{
              backgroundColor: config.accentColor || '#DC2626',
              color:
                config.accentColor === '#F8FAFC' || config.accentColor === '#F59E0B'
                  ? '#0F172A'
                  : '#FFFFFF',
            }}
          >
            {config.kicker}
          </span>
        )}

        {config.headline && (
          <div
            className={`font-display font-extrabold uppercase text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] ${headlineSize} ${
              config.textAlignment === 'left' && !compact && !isShort
                ? 'max-w-[65%]'
                : 'max-w-full'
            }`}
            style={
              compact
                ? undefined
                : {
                    fontSize: isShort
                      ? `clamp(1.15rem, ${(2.1 * (config.fontScale || 1)).toFixed(2)}vw, ${(2.25 * (config.fontScale || 1)).toFixed(2)}rem)`
                      : `clamp(1.25rem, ${(2.5 * (config.fontScale || 1)).toFixed(2)}vw, ${(2.75 * (config.fontScale || 1)).toFixed(2)}rem)`,
                  }
            }
          >
            {config.headline}
          </div>
        )}

        {!compact && config.subheadline && (
          <div
            className="mt-1 font-display font-bold uppercase tracking-wide drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]"
            style={{
              color: config.accentColor || '#F59E0B',
              fontSize: isShort
                ? `clamp(0.75rem, ${(1.15 * (config.fontScale || 1)).toFixed(2)}vw, ${(1.25 * (config.fontScale || 1)).toFixed(2)}rem)`
                : `clamp(0.8rem, ${(1.35 * (config.fontScale || 1)).toFixed(2)}vw, ${(1.5 * (config.fontScale || 1)).toFixed(2)}rem)`,
            }}
          >
            {config.subheadline}
          </div>
        )}
      </div>

      {isShort && !compact && (
        <span className="absolute top-2.5 left-2.5 z-10 rounded bg-red-600/90 px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-wide text-white uppercase">
          9:16 Short
        </span>
      )}

      {config.logoUrl && !logoFailed && (
        <div
          className={`pointer-events-none absolute z-20 flex items-center justify-end ${
            logoBgStyle === 'dark'
              ? compact
                ? 'rounded bg-slate-950/85 p-0.5 ring-1 ring-white/20 shadow-sm'
                : 'rounded-lg bg-slate-950/80 p-1.5 ring-1 ring-white/20 shadow-md'
              : logoBgStyle === 'light'
                ? compact
                  ? 'rounded bg-white/95 p-0.5 ring-1 ring-slate-900/10 shadow-sm'
                  : 'rounded-lg bg-white/95 p-1.5 ring-1 ring-slate-900/10 shadow-md'
                : ''
          }`}
          style={{
            top: isShort ? '2.5%' : '4.5%',
            right: isShort ? '4%' : '3%',
            maxWidth: `${(isShort ? 24 : 18) * logoScale}%`,
            maxHeight: `${(isShort ? 8 : 13.5) * logoScale}%`,
          }}
        >
          <img
            src={config.logoUrl}
            alt="Channel logo"
            referrerPolicy="no-referrer"
            onError={() => setLogoFailed(true)}
            className={`max-h-full max-w-full object-contain ${
              logoBgStyle === 'none'
                ? 'drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)]'
                : ''
            }`}
          />
        </div>
      )}

      {config.durationLabel && (
        <span
          className={`absolute right-1.5 bottom-1.5 z-10 rounded bg-black/85 font-mono font-medium text-white tabular-nums ${
            compact ? 'px-1 py-0.5 text-[9px]' : 'px-1.5 py-0.5 text-xs'
          }`}
        >
          {config.durationLabel}
        </span>
      )}
    </div>
  );
};

async function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function loadSafeCanvasImage(
  rawUrl?: string
): Promise<{ image: HTMLImageElement; cleanup: () => void } | null> {
  const src = normalizeAssetUrl(rawUrl);
  if (!src) return null;

  if (src.startsWith('data:') || src.startsWith('blob:') || src.startsWith('/')) {
    const img = await loadImageElement(src);
    return img ? { image: img, cleanup: () => {} } : null;
  }

  // Fetch remote image with CORS cache bypass, then fall back to authenticated backend proxy
  try {
    const directRes = await fetch(src, { mode: 'cors', cache: 'no-store' });
    if (directRes.ok) {
      const blob = await directRes.blob();
      const objUrl = URL.createObjectURL(blob);
      const img = await loadImageElement(objUrl);
      if (img) {
        return { image: img, cleanup: () => URL.revokeObjectURL(objUrl) };
      }
      URL.revokeObjectURL(objUrl);
    }
  } catch {
    // Fall back to backend image proxy
  }

  try {
    const headers: Record<string, string> = {};
    if (auth.currentUser) {
      const idToken = await auth.currentUser.getIdToken();
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
    }
    const proxyRes = await fetch(
      `/api/youtube/image-proxy?url=${encodeURIComponent(src)}`,
      { headers }
    );
    if (proxyRes.ok) {
      const blob = await proxyRes.blob();
      const objUrl = URL.createObjectURL(blob);
      const img = await loadImageElement(objUrl);
      if (img) {
        return { image: img, cleanup: () => URL.revokeObjectURL(objUrl) };
      }
      URL.revokeObjectURL(objUrl);
    }
  } catch {
    // Ignore proxy failure and draw fallback canvas background
  }

  return null;
}

async function renderThumbnailToCanvas(
  config: ThumbnailConfig,
  format: VideoFormat = 'long_form'
): Promise<HTMLCanvasElement> {
  const isShort = format === 'short';
  const width = isShort ? 1080 : 1280;
  const height = isShort ? 1920 : 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable in this browser.');
  }

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, width, height);

  const loadedBg = await loadSafeCanvasImage(config.bgImageUrl);
  if (loadedBg) {
    try {
      const img = loadedBg.image;
      const imgRatio = img.width / img.height;
      const canvasRatio = width / height;
      let drawW = width;
      let drawH = height;
      let offsetX = 0;
      let offsetY = 0;

      if (imgRatio > canvasRatio) {
        drawW = height * imgRatio;
        offsetX = (width - drawW) / 2;
      } else {
        drawH = width / imgRatio;
        offsetY = (height - drawH) / 2;
      }
      ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
    } finally {
      loadedBg.cleanup();
    }
  }

  const alpha = Math.max(0, Math.min(1, config.scrimOpacity / 100));
  if (config.textAlignment === 'left') {
    const grad = ctx.createLinearGradient(0, 0, width, 0);
    grad.addColorStop(0, `rgba(15, 23, 42, ${alpha})`);
    grad.addColorStop(0.55, `rgba(15, 23, 42, ${(alpha * 0.55).toFixed(2)})`);
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.12)');
    ctx.fillStyle = grad;
  } else if (config.textAlignment === 'bottom') {
    const grad = ctx.createLinearGradient(0, height, 0, 0);
    grad.addColorStop(0, `rgba(15, 23, 42, ${alpha})`);
    grad.addColorStop(0.55, `rgba(15, 23, 42, ${(alpha * 0.45).toFixed(2)})`);
    grad.addColorStop(1, 'rgba(15, 23, 42, 0.10)');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = `rgba(15, 23, 42, ${(alpha * 0.72).toFixed(2)})`;
  }
  ctx.fillRect(0, 0, width, height);

  const scale = config.fontScale || 1;
  const headlineSize = Math.round((isShort ? 104 : 92) * scale);
  const subSize = Math.round((isShort ? 52 : 48) * scale);
  const padX = isShort ? 80 : 72;

  ctx.textBaseline = 'top';
  ctx.textAlign = config.textAlignment === 'center' ? 'center' : 'left';
  const anchorX = config.textAlignment === 'center' ? width / 2 : padX;

  let startY = isShort ? 680 : 230;
  if (config.textAlignment === 'bottom') {
    startY = isShort ? height - 560 : height - 290;
  } else if (config.textAlignment === 'center') {
    startY = height / 2 - (isShort ? 160 : 110);
  }

  if (config.kicker) {
    ctx.font = `700 ${isShort ? 28 : 24}px "Plus Jakarta Sans", sans-serif`;
    const kickerText = config.kicker.toUpperCase();
    const metrics = ctx.measureText(kickerText);
    const boxW = metrics.width + 32;
    const boxH = isShort ? 48 : 40;
    const boxX = config.textAlignment === 'center' ? anchorX - boxW / 2 : anchorX;

    ctx.fillStyle = config.accentColor || '#DC2626';
    ctx.fillRect(boxX, startY, boxW, boxH);

    ctx.fillStyle =
      config.accentColor === '#F8FAFC' || config.accentColor === '#F59E0B'
        ? '#0F172A'
        : '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.fillText(kickerText, boxX + 16, startY + (isShort ? 10 : 8));
    startY += isShort ? 70 : 56;
    ctx.textAlign = config.textAlignment === 'center' ? 'center' : 'left';
  }

  if (config.headline) {
    ctx.font = `800 ${headlineSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = '#FFFFFF';

    const maxWidth =
      config.textAlignment === 'left' && !isShort ? width * 0.6 : width - padX * 2;
    const words = config.headline.toUpperCase().split(' ');
    const lines: string[] = [];
    let currentLine = '';

    for (const w of words) {
      const testLine = currentLine ? `${currentLine} ${w}` : w;
      if (ctx.measureText(testLine).width > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = w;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine);

    for (const line of lines.slice(0, 3)) {
      ctx.fillText(line, anchorX, startY);
      startY += headlineSize * 1.04;
    }
  }

  if (config.subheadline) {
    ctx.font = `700 ${subSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = config.accentColor || '#F59E0B';
    ctx.fillText(config.subheadline.toUpperCase(), anchorX, startY + 12);
  }

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  if (config.logoUrl) {
    const loadedLogo = await loadSafeCanvasImage(config.logoUrl);
    if (loadedLogo) {
      try {
        const logoImg = loadedLogo.image;
        const natW = logoImg.naturalWidth || logoImg.width || 0;
        const natH = logoImg.naturalHeight || logoImg.height || 0;
        if (natW && natH) {
          const scaleLogo = Math.max(0.6, Math.min(1.6, config.logoScale ?? 1));
          const marginTop = Math.round(height * (isShort ? 0.025 : 0.045));
          const marginRight = Math.round(width * (isShort ? 0.04 : 0.03));
          const maxBoxW = Math.round(width * (isShort ? 0.24 : 0.18) * scaleLogo);
          const maxBoxH = Math.round(height * (isShort ? 0.075 : 0.125) * scaleLogo);
          const bgStyle = config.logoBgStyle || 'none';
          const pad = bgStyle === 'none' ? 0 : isShort ? 14 : 12;

          const availW = Math.max(24, maxBoxW - pad * 2);
          const availH = Math.max(24, maxBoxH - pad * 2);
          const ratio = Math.min(availW / natW, availH / natH);
          const drawW = Math.max(16, Math.round(natW * ratio));
          const drawH = Math.max(16, Math.round(natH * ratio));
          const boxW = drawW + pad * 2;
          const boxH = drawH + pad * 2;
          const boxX = width - marginRight - boxW;
          const boxY = marginTop;

          ctx.save();
          if (bgStyle === 'dark' || bgStyle === 'light') {
            const radius = isShort ? 16 : 12;
            ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
            ctx.shadowBlur = 16;
            ctx.shadowOffsetY = 4;
            drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, radius);
            ctx.fillStyle =
              bgStyle === 'dark' ? 'rgba(15, 23, 42, 0.82)' : 'rgba(255, 255, 255, 0.95)';
            ctx.fill();

            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;
            ctx.shadowOffsetY = 0;
            ctx.lineWidth = 2;
            ctx.strokeStyle =
              bgStyle === 'dark' ? 'rgba(255, 255, 255, 0.22)' : 'rgba(15, 23, 42, 0.12)';
            ctx.stroke();

            ctx.drawImage(logoImg, boxX + pad, boxY + pad, drawW, drawH);
          } else {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
            ctx.shadowBlur = 14;
            ctx.shadowOffsetY = 3;
            ctx.drawImage(logoImg, boxX, boxY, drawW, drawH);
          }
          ctx.restore();
        }
      } finally {
        loadedLogo.cleanup();
      }
    }
  }

  return canvas;
}

function drawRoundedRectPath(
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
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export async function resizeLogoFileToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a PNG, JPG, WebP, or SVG logo image.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Logo file is too large (max 10 MB).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read the selected logo image.'));
      el.src = objectUrl;
    });

    const maxDim = 360;
    const rawW = img.naturalWidth || img.width || maxDim;
    const rawH = img.naturalHeight || img.height || maxDim;
    const scale = Math.min(1, maxDim / Math.max(rawW, rawH));
    const targetW = Math.max(1, Math.round(rawW * scale));
    const targetH = Math.max(1, Math.round(rawH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.');
    }
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function renderThumbnailToPngBlob(
  config: ThumbnailConfig,
  format: VideoFormat = 'long_form'
): Promise<Blob> {
  const canvas = await renderThumbnailToCanvas(config, format);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode PNG thumbnail.'));
    }, 'image/png');
  });
}

const MAX_YOUTUBE_THUMBNAIL_BYTES = 1_900_000;

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode JPEG thumbnail.'));
      },
      'image/jpeg',
      quality
    );
  });
}

export async function renderThumbnailToJpegBlob(
  config: ThumbnailConfig,
  format: VideoFormat = 'long_form'
): Promise<Blob> {
  const canvas = await renderThumbnailToCanvas(config, format);
  let lastBlob: Blob | null = null;
  for (const quality of [0.92, 0.84, 0.74, 0.62, 0.5]) {
    const blob = await canvasToJpegBlob(canvas, quality);
    lastBlob = blob;
    if (blob.size <= MAX_YOUTUBE_THUMBNAIL_BYTES) {
      return blob;
    }
  }
  return lastBlob!;
}

export async function renderThumbnailToJpegBase64(
  config: ThumbnailConfig,
  format: VideoFormat = 'long_form'
): Promise<{ imageBase64: string; mimeType: 'image/jpeg' }> {
  const blob = await renderThumbnailToJpegBlob(config, format);
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to encode JPEG thumbnail.'));
    };
    reader.onerror = () => reject(new Error('Failed to encode JPEG thumbnail.'));
    reader.readAsDataURL(blob);
  });
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Failed to encode JPEG thumbnail.');
  }
  return {
    imageBase64: dataUrl.slice(commaIdx + 1),
    mimeType: 'image/jpeg',
  };
}

export async function exportThumbnailToPng(
  config: ThumbnailConfig,
  filename?: string,
  format: VideoFormat = 'long_form'
): Promise<void> {
  const resolvedName =
    filename ||
    (format === 'short'
      ? 'youtube-short-cover-1080x1920.png'
      : 'youtube-thumbnail-1280x720.png');
  const blob = await renderThumbnailToPngBlob(config, format);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = resolvedName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
