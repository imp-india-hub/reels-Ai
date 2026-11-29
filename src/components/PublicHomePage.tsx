import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Film, ShieldCheck } from 'lucide-react';
import {
  PublicFooter,
  PublicHeader,
  type PublicPageRoute,
} from './PublicHeaderFooter';
import heroCreatorStudioImg from '../assets/images/hero_creator_studio_1795951452402.jpg';

interface PublicHomePageProps {
  isUnlocked: boolean;
  onNavigate: (route: PublicPageRoute, sectionId?: string) => void;
  onLoginClick: () => void;
}

const CHALLENGES = [
  {
    index: '01.',
    title: 'Fragmented Publishing Workflow',
    problem:
      'Creators normally bounce between docs for scripts, keyword tools for tags, design apps for thumbnails, and YouTube Studio to upload—losing 30–60 minutes per release.',
    resolution:
      'TubePilot keeps title variations, chapters, tags, thumbnail design, and live YouTube upload in one single-channel workspace.',
  },
  {
    index: '02.',
    title: '9:16 Shorts vs. 16:9 Video Mismatches',
    problem:
      'Shorts and standard 16:9 videos follow different title lengths, hook timing, #Shorts hashtag rules, and thumbnail safe zones. Generic templates hurt click-through rates.',
    resolution:
      'Format-aware composers tailor hooks, chapter structures, metadata rules, and thumbnail canvases specifically for 9:16 vertical or 16:9 widescreen.',
  },
  {
    index: '03.',
    title: 'Thumbnail Upload Friction & Format Errors',
    problem:
      'Custom thumbnails frequently fail mid-launch due to mismatched aspect ratios, oversized PNG payloads, or proxy restrictions during publishing.',
    resolution:
      'Exports compressed JPEG thumbnails directly from the browser to YouTube with automatic 9:16 to 16:9 fallback if YouTube rejects vertical dimensions.',
  },
  {
    index: '04.',
    title: 'Multi-Channel Voice & Link Drift',
    problem:
      'Managing more than one channel leads to pasted links, wrong hashtags, or off-brand descriptions when rushing to meet upload schedules.',
    resolution:
      'Each channel carries isolated brand voice notes, keyword pillars, default affiliate/newsletter links, and live YouTube sync.',
  },
];

const HERO_IMAGE_PATH = heroCreatorStudioImg;

export const PublicHomePage: React.FC<PublicHomePageProps> = ({
  isUnlocked,
  onNavigate,
  onLoginClick,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <PublicHeader
        activeRoute="home"
        isUnlocked={isUnlocked}
        onNavigate={onNavigate}
        onLoginClick={onLoginClick}
      />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="border-b border-slate-200 bg-white">
          <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:py-20">
            <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
              <div className="flex flex-col justify-between gap-6 lg:col-span-6">
                <div className="space-y-5">
                  <p className="text-xs font-semibold tracking-wide text-red-600">
                    YouTube Creator Publishing &amp; SEO Workspace
                  </p>
                  <h1
                    className="font-display font-extrabold tracking-tight text-slate-900"
                    style={{
                      fontSize: 'clamp(2.25rem, 4vw, 3.35rem)',
                      lineHeight: 1.08,
                      textWrap: 'balance',
                    }}
                  >
                    Plan, optimize, and publish directly to YouTube.
                  </h1>
                  <p className="max-w-xl text-base leading-relaxed text-slate-600">
                    TubePilot Studio brings live YouTube channel import, Shorts and 16:9 SEO writing, thumbnail design, and direct video publishing into one workspace—without storing your Google credentials on third-party servers.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={onLoginClick}
                    className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-700 whitespace-nowrap shrink-0"
                  >
                    <span>{isUnlocked ? 'Enter TubePilot Studio' : 'Login to Studio'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('privacy')}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    Privacy Policy
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative h-full min-h-[280px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-900">
                  {!heroImgFailed ? (
                    <img
                      src={HERO_IMAGE_PATH}
                      alt="Creator studio workstation displaying video editing timeline and channel analytics"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="h-full w-full object-cover lg:h-full"
                    />
                  ) : (
                    <div className="flex h-full min-h-[300px] flex-col items-center justify-center gap-3 bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-8 text-center text-white">
                      <Film className="h-10 w-10 text-red-500" />
                      <p className="font-display text-lg font-bold">TubePilot Studio</p>
                      <p className="max-w-xs text-xs text-slate-300">
                        Direct 9:16 Shorts &amp; 16:9 YouTube publishing workflow
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 4-Column Capability Strip below hero split */}
            <div className="mt-12 grid grid-cols-1 gap-6 border-t border-slate-200 pt-8 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <p className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                  9:16 &amp; 16:9
                </p>
                <p className="text-xs leading-relaxed text-slate-600">
                  Dedicated workflows for YouTube Shorts and long-form widescreen videos.
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                  Direct CORS Push
                </p>
                <p className="text-xs leading-relaxed text-slate-600">
                  Uploads videos and custom JPEG thumbnails directly to YouTube Data API v3.
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                  In-Memory OAuth
                </p>
                <p className="text-xs leading-relaxed text-slate-600">
                  Google access tokens remain strictly in browser memory during your active session.
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                  2 Scoped Permissions
                </p>
                <p className="text-xs leading-relaxed text-slate-600">
                  Requests only YouTube manage and upload scopes for actions you trigger.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Challenges Section */}
        <section id="challenges" className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:py-20">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold text-slate-500">
              Creator Challenges Solved
            </p>
            <h2
              className="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
              style={{ textWrap: 'balance' }}
            >
              Why shipping consistently on YouTube stalls between edit and publish
            </h2>
            <p className="text-sm leading-relaxed text-slate-600">
              Recording the video is only half the work. Publishing across channels breaks down when metadata prep, thumbnail sizing, and API upload steps live in disconnected tools.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
            {CHALLENGES.map((item) => (
              <div
                key={item.index}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 space-y-5"
              >
                <div className="space-y-2.5">
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-mono text-xs font-semibold tabular-nums text-red-600">
                      {item.index}
                    </span>
                    <h3 className="font-display text-base font-bold text-slate-900">
                      {item.title}
                    </h3>
                  </div>
                  <p className="text-sm leading-relaxed text-slate-600">
                    {item.problem}
                  </p>
                </div>
                <div className="border-t border-slate-100 pt-4">
                  <p className="text-xs font-semibold text-slate-900">How TubePilot handles it</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {item.resolution}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Benefits Section (Asymmetric Bento Grid) */}
        <section id="benefits" className="border-y border-slate-200 bg-white">
          <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:py-20">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold text-slate-500">
                Platform Benefits
              </p>
              <h2
                className="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
                style={{ textWrap: 'balance' }}
              >
                Built for creators managing live channels without extra overhead
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Wide Benefit 1 */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-7 lg:col-span-2 flex flex-col justify-between gap-5">
                <div className="space-y-2.5">
                  <p className="font-mono text-xs font-semibold tabular-nums text-red-600">
                    01. Direct YouTube Publishing
                  </p>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Upload Videos, Update Live Metadata, and Push Thumbnails in One Flow
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-600">
                    Sign in with Google to import your live YouTube channels and published videos. Push new 16:9 uploads or 9:16 Shorts directly as Private, Unlisted, or Public, update existing titles and tags, and attach JPEG thumbnails directly via YouTube&rsquo;s upload endpoint.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                  <span>Channel auto-sync on sign-in</span>
                  <span aria-hidden="true">·</span>
                  <span>Live video metadata updates</span>
                  <span aria-hidden="true">·</span>
                  <span>Automatic 9:16 / 16:9 thumbnail fallback</span>
                </div>
              </div>

              {/* Narrow Benefit 2 */}
              <div className="rounded-xl border border-slate-200 bg-white p-7 flex flex-col justify-between gap-5">
                <div className="space-y-2.5">
                  <p className="font-mono text-xs font-semibold tabular-nums text-red-600">
                    02. Search-Focused SEO
                  </p>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Titles, Chapters &amp; Tags Tuned to Your Niche
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-600">
                    Generate alternative title angles, timestamped chapters, pinned comment hooks, and high-intent tags grounded in each channel&rsquo;s target audience and voice.
                  </p>
                </div>
                <p className="text-xs text-slate-500">
                  Includes Page Agent actions for batch queue optimization.
                </p>
              </div>

              {/* Narrow Benefit 3 */}
              <div className="rounded-xl border border-slate-200 bg-white p-7 flex flex-col justify-between gap-5">
                <div className="space-y-2.5">
                  <p className="font-mono text-xs font-semibold tabular-nums text-red-600">
                    03. Thumbnail Studio
                  </p>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Canvas Designer With Live Safe-Zone Previews
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-600">
                    Compose high-contrast headlines, adjust scrims and accents, preview how your frame crops on mobile feeds, and push directly to any live video ID.
                  </p>
                </div>
                <p className="text-xs text-slate-500">
                  Exports 1280×720 (16:9) and 1080×1920 (9:16) JPEG assets.
                </p>
              </div>

              {/* Wide Benefit 4 */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-7 lg:col-span-2 flex flex-col justify-between gap-5">
                <div className="space-y-2.5">
                  <p className="font-mono text-xs font-semibold tabular-nums text-red-600">
                    04. Creator-Owned Privacy &amp; Security
                  </p>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Browser-Local Workspace With Memory-Only OAuth Sessions
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-600">
                    Your channel drafts stay locally in your browser rather than external third-party storage, while Google/YouTube OAuth tokens stay strictly in memory and vanish when you sign out or close the tab.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                  <span>Zero credential persistence</span>
                  <span aria-hidden="true">·</span>
                  <span>Server-verified studio password lock</span>
                  <span aria-hidden="true">·</span>
                  <span>Google Limited Use compliant</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Google OAuth Scope Transparency & Reviewer Section */}
        <section id="oauth-scope" className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:py-20">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-10">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
              <div className="space-y-4 lg:col-span-7">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                  <ShieldCheck className="h-4 w-4" />
                  <span>Google OAuth &amp; YouTube API Data Transparency</span>
                </div>
                <h2 className="font-display text-2xl font-extrabold tracking-tight text-slate-900">
                  Exact permissions requested when you sign in with Google
                </h2>
                <p className="text-sm leading-relaxed text-slate-600">
                  TubePilot Studio only asks for YouTube permissions needed to fetch your channels, upload videos you select, update video metadata, and set thumbnails. No background scraping, no ad tracking, and no third-party data resale.
                </p>

                <ul className="space-y-2.5 pt-2 text-sm text-slate-700">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>
                      <code className="font-mono text-xs font-semibold text-slate-900">
                        .../auth/youtube
                      </code>{' '}
                      — Read your channel list/videos, update video titles, descriptions, tags, and upload custom thumbnails.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>
                      <code className="font-mono text-xs font-semibold text-slate-900">
                        .../auth/youtube.upload
                      </code>{' '}
                      — Upload your 16:9 videos and 9:16 Shorts directly to your authorized channel.
                    </span>
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 space-y-4 lg:col-span-5">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Ready to open the studio?
                </h3>
                <p className="text-xs leading-relaxed text-slate-600">
                  Sign in with your studio password to access the YouTube channel workspace and authorize your Google account, or review our full data handling disclosures first.
                </p>
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={onLoginClick}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    <span>{isUnlocked ? 'Open Studio' : 'Login to Studio'}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('privacy')}
                    className="inline-flex flex-1 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
                  >
                    Read Privacy Policy
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter onNavigate={onNavigate} onLoginClick={onLoginClick} />
    </div>
  );
};
