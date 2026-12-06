import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Mail, Phone, ShieldCheck, Sparkles, User } from 'lucide-react';
import {
  PublicFooter,
  PublicHeader,
  type PublicPageRoute,
} from './PublicHeaderFooter';
import heroCreatorStudioImg from '../assets/images/hero_creator_studio_1795951452402.jpg';
import { safeFetchJson } from '../lib/api';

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
  const [contactName, setContactName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactSuccess, setContactSuccess] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactNumber.trim() || !contactEmail.trim()) {
      setContactError('Please fill in Name, Number, and Email.');
      return;
    }
    setContactSubmitting(true);
    setContactError(null);
    try {
      await safeFetchJson('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: contactName,
          number: contactNumber,
          email: contactEmail,
        }),
      });
      setContactSuccess(true);
    } catch (err) {
      setContactError(
        err instanceof Error ? err.message : 'Failed to submit enquiry. Please try again.'
      );
    } finally {
      setContactSubmitting(false);
    }
  };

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
                  <div className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-3.5 py-1 text-xs font-semibold text-orange-600 border border-amber-200/80 shadow-sm animate-pulse">
                    <span className="h-2 w-2 rounded-full bg-orange-500" />
                    <span>YouTube Creator Publishing &amp; SEO Workspace</span>
                  </div>
                  <h1
                    className="font-display font-extrabold tracking-tight text-slate-900"
                    style={{
                      fontSize: 'clamp(2.25rem, 4vw, 3.35rem)',
                      lineHeight: 1.08,
                      textWrap: 'balance',
                    }}
                  >
                    Plan, optimize, and <span className="bg-gradient-to-r from-blue-600 via-orange-500 to-yellow-500 bg-clip-text text-transparent">publish directly</span> to YouTube.
                  </h1>
                  <p className="max-w-xl text-base leading-relaxed text-slate-600">
                    TubePilot Studio brings live YouTube channel import, Shorts and 16:9 SEO writing, thumbnail design, and direct video publishing into one workspace—without storing your Google credentials on third-party servers.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={onLoginClick}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-blue-600/30 transition-all hover:from-blue-500 hover:to-blue-600 hover:scale-[1.02] whitespace-nowrap shrink-0"
                  >
                    <span>{isUnlocked ? 'Enter TubePilot Studio' : 'Login to Studio'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('privacy')}
                    className="rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-medium text-slate-700 transition-all hover:bg-slate-50 hover:border-slate-300 whitespace-nowrap shrink-0"
                  >
                    Privacy Policy
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative h-full min-h-[280px] overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-900 shadow-2xl animate-float">
                  {!heroImgFailed ? (
                    <img
                      src={HERO_IMAGE_PATH}
                      alt="Creator studio workstation displaying video editing timeline and channel analytics"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="h-full w-full object-cover lg:h-full transform hover:scale-105 transition-transform duration-700"
                    />
                  ) : (
                    <div className="flex h-full min-h-[300px] flex-col items-center justify-center gap-3 bg-gradient-to-br from-blue-950 via-slate-900 to-orange-950 p-8 text-center text-white">
                      <img
                        src="/logo.png"
                        alt="TubePilot — Plan, Create, Grow"
                        className="h-12 w-auto rounded-xl bg-white px-3 py-1.5 object-contain shadow-md"
                      />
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
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 space-y-5 hover:-translate-y-1.5 hover:shadow-xl hover:border-orange-300 transition-all duration-300"
              >
                <div className="space-y-2.5">
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-mono text-xs font-semibold tabular-nums text-orange-600">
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

        {/* Benefits Section (Asymmetric Bento Grid with Detailed Time & Ease Benefits) */}
        <section id="benefits" className="border-y border-slate-200 bg-white">
          <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:py-20">
            <div className="max-w-3xl space-y-3">
              <p className="text-xs font-semibold text-orange-600 uppercase tracking-wide">
                Why Creators Choose TubePilot Studio
              </p>
              <h2
                className="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl"
                style={{ textWrap: 'balance' }}
              >
                Eliminate 4+ hours of manual overhead per release with frictionless publishing &amp; AI
              </h2>
              <p className="text-sm leading-relaxed text-slate-600">
                Managing a YouTube channel shouldn&rsquo;t mean jumping between five different tabs. TubePilot combines channel management, SEO copywriting, and direct publishing into one lightning-fast workspace designed for speed and simplicity.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Wide Benefit 1 */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-7 lg:col-span-2 flex flex-col justify-between gap-5 shadow-sm">
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-2 rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-700">
                    <span>Time Benefit: Save 4+ Hours Per Week</span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 sm:text-xl">
                    Zero Context Switching: Push Videos &amp; Thumbnails in One Unified Click
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-600">
                    Stop bouncing back and forth between text editors, graphic design software, and YouTube Studio. Sign in once with Google to import your channels instantly, schedule or push 16:9 widescreen videos and 9:16 vertical Shorts directly (Public, Unlisted, or Private), update tags, and attach custom JPEG thumbnails in seconds.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-700 border-t border-slate-200/60 pt-4">
                  <span>⚡ Cuts publishing prep to &lt; 60 seconds</span>
                  <span aria-hidden="true">·</span>
                  <span>🔄 Real-time live YouTube API sync</span>
                  <span aria-hidden="true">·</span>
                  <span>🛡️ Automatic 9:16 to 16:9 aspect fallback</span>
                </div>
              </div>

              {/* Narrow Benefit 2 */}
              <div className="rounded-xl border border-slate-200 bg-white p-7 flex flex-col justify-between gap-5 shadow-sm">
                <div className="space-y-3">
                  <p className="font-mono text-xs font-semibold tabular-nums text-orange-600">
                    02. Instant AI SEO &amp; Tags
                  </p>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    High-Ranking Titles &amp; Chapters in One Click
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-600">
                    Instantly generate optimized 60-character titles, searchable description hooks, timestamped chapters, and max-character tags tailored precisely to your channel&rsquo;s niche.
                  </p>
                </div>
                <p className="text-xs text-slate-500 font-medium">
                  Eliminates guesswork and keyword research fatigue.
                </p>
              </div>

              {/* Narrow Benefit 3 */}
              <div className="rounded-xl border border-slate-200 bg-white p-7 flex flex-col justify-between gap-5 shadow-sm">
                <div className="space-y-3">
                  <p className="font-mono text-xs font-semibold tabular-nums text-orange-600">
                    03. Fast Thumbnail Studio
                  </p>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Design &amp; Push High-CTR Thumbnails
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-600">
                    Create striking widescreen or vertical thumbnails with bold typography, custom color presets, and automatic mobile safe-zone previews. Push straight to your video ID instantly.
                  </p>
                </div>
                <p className="text-xs text-slate-500 font-medium">
                  No Photoshop required; production-ready instantly.
                </p>
              </div>

              {/* Wide Benefit 4 */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-7 lg:col-span-2 flex flex-col justify-between gap-5 shadow-sm">
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-2 rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800">
                    <span>Absolute Security &amp; Control</span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 sm:text-xl">
                    Secure Manager Collaboration &amp; Browser-Local Privacy
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-600">
                    Channel managers and editors can sign in securely with their own Google accounts to verify ownership and publish. All draft data stays locally in your browser, and OAuth tokens live only in temporary memory with zero server-side credential storage.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-700 border-t border-slate-200/60 pt-4">
                  <span>👥 Built for channel owners &amp; managers</span>
                  <span aria-hidden="true">·</span>
                  <span>🔒 Memory-only OAuth tokens</span>
                  <span aria-hidden="true">·</span>
                  <span>🔑 Server-protected studio password lock</span>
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

        {/* Contact / Enquiry Form Section */}
        <section id="contact" className="relative border-t border-slate-200 bg-gradient-to-br from-blue-950 via-slate-900 to-orange-950 text-white py-20 sm:py-28 overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(249,115,22,0.15),transparent_50%)] pointer-events-none" />
          <div className="relative mx-auto max-w-[840px] px-4 sm:px-6">
            <div className="text-center space-y-3.5 mb-12">
              <div className="inline-flex items-center gap-2 rounded-full bg-blue-950/80 border border-blue-700/60 px-3.5 py-1 text-xs font-semibold text-amber-400">
                <Sparkles className="h-3.5 w-3.5 text-orange-400" />
                <span>Priority Creator Support &amp; Enquiries</span>
              </div>
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight">
                Have questions or need custom workflow onboarding?
              </h2>
              <p className="text-sm sm:text-base text-slate-300 max-w-xl mx-auto leading-relaxed">
                Leave your details below and our team will get back to you with tailored scaling advice and studio setup support.
              </p>
            </div>

            <div className="relative rounded-2xl border border-blue-800/60 bg-slate-900/90 p-6 sm:p-10 shadow-2xl overflow-hidden backdrop-blur-md">
              <div className="absolute -right-24 -top-24 h-64 w-64 rounded-full bg-orange-600/20 blur-3xl pointer-events-none" />
              
              {contactSuccess ? (
                <div className="text-center py-10 space-y-4 animate-fadeIn">
                  <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/25 border border-emerald-500/40 text-emerald-400 shadow-lg">
                    <CheckCircle2 className="h-8 w-8" />
                  </div>
                  <h3 className="font-display text-xl font-bold">Enquiry Received Successfully!</h3>
                  <p className="text-sm text-slate-300 max-w-md mx-auto leading-relaxed">
                    Thank you, <span className="font-semibold text-white">{contactName}</span>. We have securely captured your details and our team will reach out to you shortly.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setContactSuccess(false);
                      setContactName('');
                      setContactNumber('');
                      setContactEmail('');
                    }}
                    className="mt-4 rounded-xl bg-orange-600 px-6 py-3 text-xs font-semibold text-white hover:bg-orange-700 transition-all shadow-lg shadow-orange-600/30"
                  >
                    Submit Another Enquiry
                  </button>
                </div>
              ) : (
                <form onSubmit={handleContactSubmit} className="space-y-5">
                  {contactError && (
                    <div className="rounded-xl bg-orange-950/80 border border-orange-800 p-4 text-xs text-orange-300 shadow-md">
                      {contactError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-slate-200 tracking-wide">
                        Your Name <span className="text-orange-500">*</span>
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-slate-400">
                          <User className="h-4 w-4" />
                        </div>
                        <input
                          type="text"
                          required
                          value={contactName}
                          onChange={(e) => setContactName(e.target.value)}
                          placeholder="e.g. Alex Morgan"
                          className="w-full rounded-xl border border-slate-700 bg-slate-950/80 pl-10 pr-4 py-3 text-sm text-white placeholder-slate-500 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/30 focus:outline-none transition-all shadow-inner"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-slate-200 tracking-wide">
                        Phone Number <span className="text-orange-500">*</span>
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-slate-400">
                          <Phone className="h-4 w-4" />
                        </div>
                        <input
                          type="tel"
                          required
                          value={contactNumber}
                          onChange={(e) => setContactNumber(e.target.value)}
                          placeholder="e.g. +1 (555) 019-2834"
                          className="w-full rounded-xl border border-slate-700 bg-slate-950/80 pl-10 pr-4 py-3 text-sm text-white placeholder-slate-500 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/30 focus:outline-none transition-all shadow-inner"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-slate-200 tracking-wide">
                      Email Address <span className="text-orange-500">*</span>
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 flex items-center pl-3.5 pointer-events-none text-slate-400">
                        <Mail className="h-4 w-4" />
                      </div>
                      <input
                        type="email"
                        required
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        placeholder="e.g. alex@creatorstudio.example"
                        className="w-full rounded-xl border border-slate-700 bg-slate-950/80 pl-10 pr-4 py-3 text-sm text-white placeholder-slate-500 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/30 focus:outline-none transition-all shadow-inner"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={contactSubmitting}
                    className="w-full rounded-xl bg-gradient-to-r from-blue-600 to-orange-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-orange-600/30 transition-all hover:from-blue-500 hover:to-orange-500 hover:shadow-orange-600/50 disabled:opacity-50 flex items-center justify-center gap-2.5 mt-4"
                  >
                    <span>{contactSubmitting ? 'Sending Enquiry...' : 'Submit Priority Enquiry'}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>
      </main>

      <PublicFooter onNavigate={onNavigate} onLoginClick={onLoginClick} />
    </div>
  );
};
