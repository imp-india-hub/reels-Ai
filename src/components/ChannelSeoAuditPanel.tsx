import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  Wand2,
  X,
} from 'lucide-react';
import type { YouTubeChannel } from '../types';
import { safeFetchJson } from '../lib/api';
import { ConfirmActionModal } from './ConfirmActionModal';
import { ChannelBannerModal } from './ChannelBannerModal';

interface LiveChannelBranding {
  id: string;
  title: string;
  customUrl: string;
  description: string;
  keywords: string;
  defaultLanguage: string;
  country: string;
  unsubscribedTrailer: string;
  bannerImageUrl: string;
  avatarUrl: string;
  subscriberCount: string;
  videoCount: string;
  viewCount: string;
  publishedAt: string;
}

interface AuditCheckItem {
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
  fix: string;
}

interface AiChannelAuditResult {
  score: number;
  summary: string;
  checks: AuditCheckItem[];
  suggestedDescription: string;
  suggestedKeywords: string;
  suggestedDefaultLanguage: string;
  suggestedCountry: string;
  manualStudioReminders: string[];
}

interface ChannelSeoAuditPanelProps {
  channel: YouTubeChannel;
  accessToken: string | null;
  onSignIn: () => Promise<void>;
}

const LANGUAGE_OPTIONS = [
  { value: '', label: 'Unset (keep default)' },
  { value: 'en', label: 'English (en)' },
  { value: 'hi', label: 'Hindi (hi)' },
  { value: 'es', label: 'Spanish (es)' },
  { value: 'fr', label: 'French (fr)' },
  { value: 'de', label: 'German (de)' },
  { value: 'pt', label: 'Portuguese (pt)' },
  { value: 'ar', label: 'Arabic (ar)' },
  { value: 'ta', label: 'Tamil (ta)' },
  { value: 'te', label: 'Telugu (te)' },
  { value: 'bn', label: 'Bengali (bn)' },
  { value: 'mr', label: 'Marathi (mr)' },
  { value: 'ja', label: 'Japanese (ja)' },
  { value: 'ko', label: 'Korean (ko)' },
];

const COUNTRY_OPTIONS = [
  { value: '', label: 'Unset' },
  { value: 'IN', label: 'India (IN)' },
  { value: 'US', label: 'United States (US)' },
  { value: 'GB', label: 'United Kingdom (GB)' },
  { value: 'CA', label: 'Canada (CA)' },
  { value: 'AU', label: 'Australia (AU)' },
  { value: 'AE', label: 'United Arab Emirates (AE)' },
  { value: 'SG', label: 'Singapore (SG)' },
  { value: 'DE', label: 'Germany (DE)' },
  { value: 'FR', label: 'France (FR)' },
  { value: 'ES', label: 'Spain (ES)' },
  { value: 'BR', label: 'Brazil (BR)' },
  { value: 'JP', label: 'Japan (JP)' },
];

function formatCompactCount(val?: string): string {
  const num = Number(val || 0);
  if (!Number.isFinite(num) || num <= 0) return '0';
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return num.toLocaleString('en-US');
}

export const ChannelSeoAuditPanel: React.FC<ChannelSeoAuditPanelProps> = ({
  channel,
  accessToken,
  onSignIn,
}) => {
  const [liveData, setLiveData] = useState<LiveChannelBranding | null>(null);
  const [loadingLive, setLoadingLive] = useState(false);
  const [auditing, setAuditing] = useState(false);
  const [auditProgress, setAuditProgress] = useState(0);
  const [pushing, setPushing] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [bannerModalOpen, setBannerModalOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [auditResult, setAuditResult] = useState<AiChannelAuditResult | null>(null);

  // Editable draft sent to YouTube channels.update (part=brandingSettings)
  const [description, setDescription] = useState('');
  const [keywords, setKeywords] = useState('');
  const [defaultLanguage, setDefaultLanguage] = useState('');
  const [country, setCountry] = useState('');

  const lastChannelIdRef = useRef<string>('');
  const hasDraftRef = useRef<boolean>(false);
  const auditTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (auditTimerRef.current !== null) {
        window.clearInterval(auditTimerRef.current);
      }
    };
  }, []);

  const ytChannelId = channel.youtubeChannelId || '';
  const isPreview = Boolean(channel.isTemporaryPreview);
  const canEditLive = Boolean(ytChannelId && !isPreview);

  const loadLiveBranding = useCallback(
    async (overwriteDraft = true) => {
      if (!accessToken || !ytChannelId) return;
      setLoadingLive(true);
      setErrorMsg(null);
      try {
        const data = await safeFetchJson<{ channel?: LiveChannelBranding }>(
          `/api/youtube/channels/${encodeURIComponent(ytChannelId)}/branding`,
          {
            headers: { 'X-YouTube-Token': accessToken },
          }
        );
        if (data.channel) {
          setLiveData(data.channel);
          if (overwriteDraft) {
            setDescription(data.channel.description || '');
            setKeywords(data.channel.keywords || '');
            setDefaultLanguage(data.channel.defaultLanguage || '');
            setCountry(data.channel.country || '');
            hasDraftRef.current = false;
          }
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to load live channel branding from YouTube.'
        );
      } finally {
        setLoadingLive(false);
      }
    },
    [accessToken, ytChannelId]
  );

  useEffect(() => {
    const channelChanged = lastChannelIdRef.current !== ytChannelId;
    if (channelChanged) {
      lastChannelIdRef.current = ytChannelId;
      hasDraftRef.current = false;
      setAuditResult(null);
      setLiveData(null);
      setErrorMsg(null);
      setSuccessMsg(null);
    }
    if (accessToken && ytChannelId && !isPreview) {
      // Preserve an active draft/audit if the user just signed in to push it live
      void loadLiveBranding(channelChanged || !hasDraftRef.current);
    }
  }, [accessToken, ytChannelId, isPreview, loadLiveBranding]);

  // Fast instant baseline checks computed before/alongside AI audit
  const baselineChecks = useMemo<AuditCheckItem[]>(() => {
    const descLen = description.trim().length;
    const kwLen = keywords.trim().length;
    const hasAngleBrackets = /[<>]/.test(description);
    return [
      {
        label: 'Channel About description length (150–1,000 chars)',
        status:
          hasAngleBrackets || descLen === 0
            ? 'fail'
            : descLen >= 180 && descLen <= 1000
              ? 'pass'
              : 'warn',
        detail: hasAngleBrackets
          ? 'Contains disallowed "<" or ">"'
          : `${descLen} / 1,000 chars`,
        fix: 'Front-load primary keywords in the first 150 chars and end with a clear CTA.',
      },
      {
        label: 'Channel SEO keywords budget (120–500 chars)',
        status: kwLen === 0 ? 'fail' : kwLen >= 120 && kwLen <= 500 ? 'pass' : 'warn',
        detail: `${kwLen} / 500 chars`,
        fix: 'Add 12–20 niche phrases separated by spaces (quote multi-word phrases).',
      },
      {
        label: 'Default language & country targeting',
        status:
          defaultLanguage && country
            ? 'pass'
            : defaultLanguage || country
              ? 'warn'
              : 'fail',
        detail: `${defaultLanguage || 'No lang'} · ${country || 'No country'}`,
        fix: 'Helps YouTube classify your channel for regional and language search.',
      },
      ...(liveData
        ? [
            {
              label: 'Channel banner & trailer branding (Studio)',
              status:
                liveData.bannerImageUrl && liveData.unsubscribedTrailer
                  ? ('pass' as const)
                  : liveData.bannerImageUrl || liveData.unsubscribedTrailer
                    ? ('warn' as const)
                    : ('fail' as const),
              detail: `Banner: ${liveData.bannerImageUrl ? 'Set' : 'Missing'} · Trailer: ${
                liveData.unsubscribedTrailer ? 'Set' : 'Missing'
              }`,
              fix: 'Update images and channel trailer inside YouTube Studio Customization.',
            },
          ]
        : []),
    ];
  }, [description, keywords, defaultLanguage, country, liveData]);

  const activeChecks = auditResult?.checks.length ? auditResult.checks : baselineChecks;
  const computedScore = useMemo(() => {
    if (auditResult) return auditResult.score;
    const points = baselineChecks.reduce(
      (sum, c) => sum + (c.status === 'pass' ? 1 : c.status === 'warn' ? 0.5 : 0),
      0
    );
    return Math.round((points / Math.max(1, baselineChecks.length)) * 100);
  }, [auditResult, baselineChecks]);

  const hasChanges = useMemo(() => {
    if (!liveData) return Boolean(description.trim() || keywords.trim());
    return (
      description.trim() !== liveData.description.trim() ||
      keywords.trim() !== liveData.keywords.trim() ||
      defaultLanguage !== liveData.defaultLanguage ||
      country !== liveData.country
    );
  }, [liveData, description, keywords, defaultLanguage, country]);

  const auditStage =
    auditProgress < 25
      ? 'Reading channel profile & metadata...'
      : auditProgress < 55
        ? 'Evaluating About description & search keywords...'
        : auditProgress < 80
          ? 'Checking language, country & branding signals...'
          : auditProgress < 100
            ? 'Generating optimized SEO rewrite & keyword list...'
            : 'SEO audit complete!';

  const handleRunAiAudit = async () => {
    if (auditTimerRef.current !== null) {
      window.clearInterval(auditTimerRef.current);
    }
    setAuditing(true);
    setAuditProgress(12);
    setErrorMsg(null);
    setSuccessMsg(null);
    auditTimerRef.current = window.setInterval(() => {
      setAuditProgress((prev) => {
        if (prev >= 92) return 92;
        if (prev < 40) return Math.min(92, prev + 8);
        if (prev < 72) return Math.min(92, prev + 5);
        return Math.min(92, prev + 2);
      });
    }, 350);
    try {
      const data = await safeFetchJson<AiChannelAuditResult>('/api/ai/audit-channel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: liveData?.title || channel.name,
          handle: liveData?.customUrl || channel.handle,
          niche: channel.niche,
          targetAudience: channel.targetAudience,
          brandVoice: channel.brandVoice,
          uploadSchedule: channel.uploadSchedule,
          keywordPillars: channel.keywordPillars,
          currentDescription: description,
          currentKeywords: keywords,
          defaultLanguage,
          country,
          hasBanner: Boolean(liveData?.bannerImageUrl),
          hasTrailer: Boolean(liveData?.unsubscribedTrailer),
          videoCount: liveData?.videoCount,
          subscriberCount: liveData?.subscriberCount || channel.subscriberCount,
        }),
      });
      setAuditProgress(100);
      setAuditResult(data);
      setSuccessMsg(
        `SEO audit complete (Score: ${data.score}/100). Review the suggested description and keywords below, then click "Apply to Draft" or "Apply & Push Live".`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to run AI channel SEO audit.'
      );
    } finally {
      if (auditTimerRef.current !== null) {
        window.clearInterval(auditTimerRef.current);
        auditTimerRef.current = null;
      }
      setAuditing(false);
    }
  };

  const handleApplyAiSuggestions = (andOpenConfirm = false) => {
    if (!auditResult) return;
    if (auditResult.suggestedDescription) {
      setDescription(auditResult.suggestedDescription);
    }
    if (auditResult.suggestedKeywords) {
      setKeywords(auditResult.suggestedKeywords);
    }
    if (auditResult.suggestedDefaultLanguage) {
      setDefaultLanguage(auditResult.suggestedDefaultLanguage);
    }
    if (auditResult.suggestedCountry) {
      setCountry(auditResult.suggestedCountry);
    }
    hasDraftRef.current = true;
    setErrorMsg(null);
    if (andOpenConfirm) {
      setConfirmOpen(true);
    } else {
      setSuccessMsg(
        'Applied AI suggestions to the draft form below. Review every field and click "Push Live to YouTube" to publish.'
      );
    }
  };

  const handleAutoFormatKeywords = () => {
    // Splits comma- or newline-separated keywords and quotes multi-word phrases cleanly for YouTube
    const rawParts = keywords
      .split(/[,\n]+/)
      .map((s) => s.replace(/["<>#]/g, '').trim())
      .filter(Boolean);
    if (rawParts.length === 0) return;
    const formatted: string[] = [];
    let len = 0;
    for (const part of rawParts) {
      const token = /\s/.test(part) ? `"${part}"` : part;
      const nextLen = len === 0 ? token.length : len + 1 + token.length;
      if (nextLen <= 500) {
        formatted.push(token);
        len = nextLen;
      }
    }
    setKeywords(formatted.join(' '));
  };

  const handlePushLive = async () => {
    if (!ytChannelId) return;
    if (!accessToken) {
      setConfirmOpen(false);
      try {
        await onSignIn();
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Google sign-in failed or was cancelled.'
        );
      }
      return;
    }
    setPushing(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await safeFetchJson<{
        ok: boolean;
        updated: {
          description: string;
          keywords: string;
          defaultLanguage: string;
          country: string;
          unsubscribedTrailer: string;
          bannerImageUrl: string;
        };
      }>(`/api/youtube/channels/${encodeURIComponent(ytChannelId)}/branding`, {
        method: 'PUT',
        headers: {
          'X-YouTube-Token': accessToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          description: description.trim(),
          keywords: keywords.trim(),
          defaultLanguage,
          country,
        }),
      });
      setLiveData((prev) => ({
        id: prev?.id || ytChannelId,
        title: prev?.title || channel.name,
        customUrl: prev?.customUrl || channel.handle || '',
        description: res.updated.description,
        keywords: res.updated.keywords,
        defaultLanguage: res.updated.defaultLanguage,
        country: res.updated.country,
        unsubscribedTrailer: res.updated.unsubscribedTrailer || prev?.unsubscribedTrailer || '',
        bannerImageUrl: res.updated.bannerImageUrl || prev?.bannerImageUrl || '',
        avatarUrl: prev?.avatarUrl || '',
        subscriberCount: prev?.subscriberCount || channel.subscriberCount || '0',
        videoCount: prev?.videoCount || '0',
        viewCount: prev?.viewCount || '0',
        publishedAt: prev?.publishedAt || '',
      }));
      setDescription(res.updated.description);
      setKeywords(res.updated.keywords);
      setDefaultLanguage(res.updated.defaultLanguage);
      setCountry(res.updated.country);
      hasDraftRef.current = false;
      // Clear stale pre-update audit findings so score & checklist reflect live values
      setAuditResult(null);
      setSuccessMsg(
        'Published live to YouTube! Your channel description, keywords, language, and country are updated.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Failed to update YouTube channel branding.'
      );
    } finally {
      setPushing(false);
      setConfirmOpen(false);
    }
  };

  if (isPreview || !ytChannelId) {
    return null;
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
      <ConfirmActionModal
        open={confirmOpen}
        title="Push Live SEO Updates to YouTube Channel?"
        description={`This will update the public About description, channel keywords, default language, and country for "${
          liveData?.title || channel.name
        }". Existing banner art, channel trailer, and analytics settings are preserved automatically.`}
        details={[
          `Channel ID: ${ytChannelId}`,
          `Description: ${description.trim().length} / 1,000 chars`,
          `Keywords: ${keywords.trim().length} / 500 chars`,
          `Language: ${defaultLanguage || 'Default'} · Country: ${country || 'Unset'}`,
        ]}
        confirmLabel="Confirm & Update Channel"
        busy={pushing}
        onConfirm={() => void handlePushLive()}
        onCancel={() => setConfirmOpen(false)}
      />

      <ChannelBannerModal
        open={bannerModalOpen}
        youtubeChannelId={ytChannelId}
        channelName={liveData?.title || channel.name}
        channelHandle={liveData?.customUrl || channel.handle}
        niche={channel.niche}
        targetAudience={channel.targetAudience}
        uploadSchedule={channel.uploadSchedule}
        description={description || liveData?.description}
        currentBannerUrl={liveData?.bannerImageUrl}
        accessToken={accessToken}
        onSignIn={onSignIn}
        onBannerPublished={(bannerImageUrl) => {
          setLiveData((prev) =>
            prev
              ? { ...prev, bannerImageUrl }
              : {
                  id: ytChannelId,
                  title: channel.name,
                  customUrl: channel.handle || '',
                  description,
                  keywords,
                  defaultLanguage,
                  country,
                  unsubscribedTrailer: '',
                  bannerImageUrl,
                  avatarUrl: '',
                  subscriberCount: channel.subscriberCount || '0',
                  videoCount: '0',
                  viewCount: '0',
                  publishedAt: '',
                }
          );
          setSuccessMsg(
            'Channel banner published live to YouTube! Refresh your channel page in a moment to view it.'
          );
        }}
        onClose={() => setBannerModalOpen(false)}
      />

      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-red-600" />
            <h2 className="text-base font-bold text-slate-900">
              Live YouTube Channel SEO Audit &amp; Updater
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Fetch live channel metadata from YouTube, audit SEO completeness with AI, and push updated description, keywords, language, and country straight to your channel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {accessToken ? (
            <button
              type="button"
              onClick={() => void loadLiveBranding()}
              disabled={loadingLive}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingLive ? 'animate-spin' : ''}`} />
              <span>{loadingLive ? 'Loading...' : 'Fetch Live'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                void onSignIn().catch((err) => {
                  setErrorMsg(
                    err instanceof Error
                      ? err.message
                      : 'Google sign-in failed or was cancelled.'
                  );
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Connect YouTube</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleRunAiAudit()}
            disabled={auditing}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-75"
          >
            {auditing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Wand2 className="h-3.5 w-3.5" />
            )}
            <span>{auditing ? `Auditing... ${auditProgress}%` : 'Run AI SEO Audit'}</span>
          </button>
        </div>
      </div>

      {auditing && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-red-200 bg-red-50/90 p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-red-900">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin text-red-600" />
              <span>{auditStage}</span>
            </div>
            <span className="font-mono text-xs font-bold tabular-nums text-red-700">
              {auditProgress}%
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-red-200/80">
            <div
              className="h-full rounded-full bg-red-600 transition-all duration-300 ease-out animate-pulse"
              style={{ width: `${Math.max(8, auditProgress)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-medium text-red-800/80">
            <span className={auditProgress >= 12 ? 'text-red-900 font-semibold' : ''}>
              1. Channel profile
            </span>
            <span className={auditProgress >= 45 ? 'text-red-900 font-semibold' : ''}>
              2. SEO checks
            </span>
            <span className={auditProgress >= 75 ? 'text-red-900 font-semibold' : ''}>
              3. AI rewrite
            </span>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <span className="flex-1">{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)}>
            <X className="h-3.5 w-3.5 text-red-600" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span className="flex-1">{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg(null)}>
            <X className="h-3.5 w-3.5 text-emerald-700" />
          </button>
        </div>
      )}

      {/* Score & Live Channel Snapshot */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="text-[11px] font-medium text-slate-500">Channel SEO Score</p>
          <p
            className={`mt-0.5 font-mono text-xl font-bold tabular-nums ${
              computedScore >= 80
                ? 'text-emerald-700'
                : computedScore >= 55
                  ? 'text-amber-700'
                  : 'text-red-600'
            }`}
          >
            {computedScore} / 100
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="text-[11px] font-medium text-slate-500">Subscribers</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900">
            {liveData ? formatCompactCount(liveData.subscriberCount) : channel.subscriberCount || '—'}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="text-[11px] font-medium text-slate-500">Videos</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900">
            {liveData ? formatCompactCount(liveData.videoCount) : '—'}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="text-[11px] font-medium text-slate-500">Total Views</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900">
            {liveData ? formatCompactCount(liveData.viewCount) : '—'}
          </p>
        </div>
      </div>

      {/* Audit Checklist + AI Summary */}
      <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-slate-900">
            {auditResult ? 'AI Channel SEO Audit Findings' : 'Quick Channel SEO Checklist'}
          </p>
          {auditResult && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleApplyAiSuggestions(false)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-100"
              >
                <Sparkles className="h-3 w-3" />
                <span>Apply to Draft</span>
              </button>
              <button
                type="button"
                onClick={() => handleApplyAiSuggestions(true)}
                className="inline-flex items-center gap-1 rounded-md bg-red-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-red-700"
              >
                <UploadCloud className="h-3 w-3" />
                <span>Apply &amp; Push Live</span>
              </button>
            </div>
          )}
        </div>

        {auditResult?.summary && (
          <p className="text-xs leading-relaxed text-slate-700">{auditResult.summary}</p>
        )}

        {auditResult && (
          <div className="rounded-md border border-emerald-200 bg-white p-3 space-y-2 text-[11px]">
            <p className="font-semibold text-emerald-800">
              Ready-to-publish AI rewrite preview
            </p>
            <div>
              <span className="font-medium text-slate-500">
                Description ({auditResult.suggestedDescription.length} chars):
              </span>
              <p className="mt-0.5 whitespace-pre-line text-slate-800 leading-relaxed">
                {auditResult.suggestedDescription}
              </p>
            </div>
            <div>
              <span className="font-medium text-slate-500">
                Keywords ({auditResult.suggestedKeywords.length} chars):
              </span>
              <p className="mt-0.5 font-mono text-slate-800 break-words">
                {auditResult.suggestedKeywords}
              </p>
            </div>
            <p className="text-slate-600">
              <span className="font-medium text-slate-500">Targeting:</span>{' '}
              {auditResult.suggestedDefaultLanguage || 'Unchanged'} ·{' '}
              {auditResult.suggestedCountry || 'Unchanged'}
            </p>
          </div>
        )}

        <ul className="divide-y divide-slate-200/80">
          {activeChecks.map((item, idx) => {
            const isBannerRow = /banner/i.test(item.label);
            return (
              <li
                key={idx}
                className="flex flex-col gap-2 py-2.5 text-xs sm:flex-row sm:items-start sm:justify-between sm:gap-3"
              >
                <div className="flex items-start gap-2">
                  {item.status === 'pass' ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        item.status === 'fail' ? 'text-red-600' : 'text-amber-600'
                      }`}
                    />
                  )}
                  <div className="space-y-1.5">
                    <div>
                      <p className="font-medium text-slate-900">{item.label}</p>
                      <p className="text-[11px] text-slate-500">{item.fix}</p>
                    </div>
                    {isBannerRow && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => setBannerModalOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-[11px] font-semibold text-white shadow-xs transition-colors hover:bg-red-700"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                          <span>
                            {liveData?.bannerImageUrl
                              ? 'Regenerate Banner'
                              : 'Generate Banner'}
                          </span>
                        </button>
                        <a
                          href={`https://studio.youtube.com/channel/${encodeURIComponent(
                            ytChannelId
                          )}/editing/images`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <span>Open YT Studio</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    )}
                  </div>
                </div>
                <span className="shrink-0 pl-5 font-mono text-[11px] text-slate-600 tabular-nums sm:pl-0">
                  {item.detail}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Editable Live Branding Fields */}
      <div className="space-y-4">
        <div>
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-slate-800">
              Live Channel Description (About Page)
            </label>
            <span
              className={`font-mono text-[11px] tabular-nums ${
                description.length > 1000 || /[<>]/.test(description)
                  ? 'text-red-600 font-semibold'
                  : 'text-slate-500'
              }`}
            >
              {description.length} / 1,000 chars
            </span>
          </div>
          <textarea
            rows={5}
            maxLength={1000}
            value={description}
            onChange={(e) => {
              hasDraftRef.current = true;
              setDescription(e.target.value);
            }}
            placeholder="Describe who your channel helps, front-load your primary keywords in the first 150 chars, share your upload cadence, and add a subscribe/contact CTA..."
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 focus:border-slate-400 focus:outline-none"
          />
          {/[<>]/.test(description) && (
            <p className="mt-1 text-[11px] font-medium text-red-600">
              Remove &lt; and &gt; characters — YouTube API rejects angle brackets in channel descriptions.
            </p>
          )}
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold text-slate-800">
              Live Channel SEO Keywords
            </label>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleAutoFormatKeywords}
                className="text-[11px] font-medium text-red-600 hover:text-red-700"
              >
                Auto-format comma list
              </button>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  keywords.length > 500 ? 'text-red-600 font-semibold' : 'text-slate-500'
                }`}
              >
                {keywords.length} / 500 chars
              </span>
            </div>
          </div>
          <textarea
            rows={2}
            maxLength={500}
            value={keywords}
            onChange={(e) => {
              hasDraftRef.current = true;
              setKeywords(e.target.value);
            }}
            placeholder='e.g. "youtube seo" "video marketing" creator tips shorts'
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 font-mono text-xs text-slate-900 focus:border-slate-400 focus:outline-none"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            YouTube expects space-separated keywords with multi-word phrases wrapped in quotes (e.g. <code>&quot;tech reviews&quot; tutorials</code>).
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-800">
              Default Channel Language
            </label>
            <select
              value={defaultLanguage}
              onChange={(e) => {
                hasDraftRef.current = true;
                setDefaultLanguage(e.target.value);
              }}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
              {defaultLanguage &&
                !LANGUAGE_OPTIONS.some((opt) => opt.value === defaultLanguage) && (
                  <option value={defaultLanguage}>{defaultLanguage}</option>
                )}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-800">
              Channel Country
            </label>
            <select
              value={country}
              onChange={(e) => {
                hasDraftRef.current = true;
                setCountry(e.target.value);
              }}
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-slate-400 focus:bg-white focus:outline-none"
            >
              {COUNTRY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
              {country && !COUNTRY_OPTIONS.some((opt) => opt.value === country) && (
                <option value={country}>{country}</option>
              )}
            </select>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="space-y-3 border-t border-slate-100 pt-4">
        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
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
            className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span className="flex-1 font-medium">{successMsg}</span>
            <button type="button" onClick={() => setSuccessMsg(null)}>
              <X className="h-3.5 w-3.5 text-emerald-700" />
            </button>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <a
            href={`https://studio.youtube.com/channel/${encodeURIComponent(ytChannelId)}/editing/images`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <span>Edit Banner / Avatar / Handle in YT Studio</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <button
            type="button"
            disabled={
              !canEditLive ||
              pushing ||
              (!hasChanges && Boolean(accessToken)) ||
              description.length > 1000 ||
              keywords.length > 500 ||
              /[<>]/.test(description)
            }
            onClick={() => setConfirmOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <UploadCloud className="h-3.5 w-3.5" />
            <span>
              {pushing
                ? 'Updating...'
                : !accessToken
                  ? 'Connect & Push Live'
                  : 'Push Live to YouTube'}
            </span>
          </button>
        </div>
      </div>

      {/* Manual Studio reminders */}
      {auditResult?.manualStudioReminders &&
        auditResult.manualStudioReminders.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950 space-y-1">
            <p className="font-semibold">Manual YouTube Studio reminders (API read-only):</p>
            <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
              {auditResult.manualStudioReminders.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </div>
        )}

      {/* Viewport-fixed toast so publish confirmation is always visible after modal close */}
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
    </section>
  );
};
