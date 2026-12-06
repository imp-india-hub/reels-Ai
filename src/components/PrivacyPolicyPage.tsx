import React from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import {
  PublicFooter,
  PublicHeader,
  type PublicPageRoute,
} from './PublicHeaderFooter';

interface PrivacyPolicyPageProps {
  mode: 'privacy' | 'terms';
  isUnlocked: boolean;
  onNavigate: (route: PublicPageRoute, sectionId?: string) => void;
  onLoginClick: () => void;
}

export const PrivacyPolicyPage: React.FC<PrivacyPolicyPageProps> = ({
  mode,
  isUnlocked,
  onNavigate,
  onLoginClick,
}) => {
  const isTerms = mode === 'terms';

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <PublicHeader
        activeRoute={mode}
        isUnlocked={isUnlocked}
        onNavigate={onNavigate}
        onLoginClick={onLoginClick}
      />

      <main className="mx-auto w-full max-w-[920px] flex-1 px-4 py-8 sm:px-6 sm:py-16">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 sm:mb-8">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex min-h-[40px] items-center gap-2 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </button>

          <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => onNavigate('privacy')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                !isTerms
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => onNavigate('terms')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isTerms
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Terms of Service
            </button>
          </div>
        </div>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-10 space-y-8">
          <header className="border-b border-slate-200 pb-6 space-y-2">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <img
                src="/favicon-64x64.png"
                alt="TubePilot"
                className="h-5 w-5 rounded-sm object-contain"
              />
              <span className="font-medium text-slate-700">TubePilot Studio</span>
              <span aria-hidden="true">·</span>
              <span>Last updated November 29, 2026</span>
            </div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              {isTerms ? 'Terms of Service' : 'Privacy Policy'}
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
              {isTerms
                ? 'Rules and responsibilities for using TubePilot Studio to manage YouTube channels, draft video metadata, and publish content via official YouTube APIs.'
                : 'How TubePilot Studio accesses, uses, protects, and handles Google and YouTube user data in compliance with the Google API Services User Data Policy.'}
            </p>
          </header>

          {!isTerms ? (
            <div className="space-y-8 text-sm leading-relaxed text-slate-700">
              <section className="space-y-2">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  1. Overview &amp; Operator Information
                </h2>
                <p>
                  TubePilot Studio (&ldquo;the Application&rdquo;) is a creator workflow tool for preparing, optimizing, and publishing YouTube videos (16:9 long-form and 9:16 Shorts) directly to YouTube channels authorized by the signed-in creator. For privacy inquiries or data requests, contact{' '}
                  <a
                    href="mailto:impressionschoolsindia@gmail.com"
                    className="font-medium text-slate-900 underline underline-offset-4"
                  >
                    impressionschoolsindia@gmail.com
                  </a>
                  .
                </p>
              </section>

              <section className="space-y-3">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  2. Google &amp; YouTube Data We Access
                </h2>
                <p>
                  When you sign in with Google via Firebase Authentication and grant YouTube OAuth permissions, the Application accesses only the data required to perform user-initiated actions:
                </p>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    <span className="font-semibold text-slate-900">Account Identity:</span> Your display name and email address from Google Sign-In to indicate which Google account is authorized in the workspace sidebar.
                  </li>
                  <li>
                    <span className="font-semibold text-slate-900">
                      YouTube Manage Scope (
                      <code className="font-mono text-xs text-slate-900">
                        https://www.googleapis.com/auth/youtube
                      </code>
                      ):
                    </span>{' '}
                    Used strictly to read your owned YouTube channels, import recent video metadata into your workspace, update video titles, descriptions, tags, and privacy status when requested by you, and upload custom JPEG thumbnails to your videos.
                  </li>
                  <li>
                    <span className="font-semibold text-slate-900">
                      YouTube Upload Scope (
                      <code className="font-mono text-xs text-slate-900">
                        https://www.googleapis.com/auth/youtube.upload
                      </code>
                      ):
                    </span>{' '}
                    Used strictly to upload video files (16:9 or 9:16 Shorts) and attach thumbnails directly to the YouTube channel you select.
                  </li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  3. How Your Data Is Stored &amp; Protected
                </h2>
                <ul className="list-disc space-y-2 pl-5">
                  <li>
                    <span className="font-semibold text-slate-900">No Google Passwords Stored:</span> Authentication happens exclusively through official Google OAuth and YouTube Data API v3. TubePilot Studio never sees, collects, or stores your Google account password.
                  </li>
                  <li>
                    <span className="font-semibold text-slate-900">In-Memory OAuth Tokens:</span> Your Google/YouTube OAuth access token is kept strictly in your browser&rsquo;s active JavaScript memory and is never persisted in <code className="font-mono text-xs">localStorage</code>, <code className="font-mono text-xs">sessionStorage</code>, or server databases. Signing out or closing the browser tab clears the token immediately.
                  </li>
                  <li>
                    <span className="font-semibold text-slate-900">Local Browser Drafts:</span> Channel presets, video drafts, tags, and thumbnail designs you work on are saved locally in your browser (<code className="font-mono text-xs">localStorage</code>) so you maintain control over your drafts.
                  </li>
                  <li>
                    <span className="font-semibold text-slate-900">AI Metadata Assistance:</span> When you explicitly run AI title/SEO generation or the Page Agent, only the topic brief, channel niche context, and draft fields you provide are sent over HTTPS to the backend AI service to generate suggestions. We do not send your OAuth credentials to AI models.
                  </li>
                </ul>
              </section>

              <section className="rounded-xl border border-blue-200 bg-blue-50/50 p-5 space-y-2">
                <div className="flex items-center gap-2 text-blue-950">
                  <ShieldCheck className="h-4 w-4 text-blue-700" />
                  <h2 className="font-display text-base font-bold">
                    4. Google API Services User Data Policy (Limited Use)
                  </h2>
                </div>
                <p className="text-sm text-slate-700">
                  TubePilot Studio&rsquo;s use and transfer to any other app of information received from Google APIs will adhere to the{' '}
                  <a
                    href="https://developers.google.com/terms/api-services-user-data-policy"
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-slate-900 underline underline-offset-4"
                  >
                    Google API Services User Data Policy
                  </a>
                  , including the Limited Use requirements. Specifically:
                </p>
                <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700">
                  <li>We never sell Google or YouTube user data.</li>
                  <li>We never use YouTube API data for targeted advertising, profiling, or data brokerage.</li>
                  <li>We never transfer your YouTube data to third parties except as necessary to perform the user-requested upload or metadata update directly with YouTube APIs.</li>
                </ul>
              </section>

              <section className="space-y-2">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  5. Revoking Access &amp; Deleting Local Data
                </h2>
                <p>
                  You may disconnect your account at any time inside the Application using the Sign Out button, clear your browser&rsquo;s site storage to remove local drafts, and revoke TubePilot Studio&rsquo;s access completely from your{' '}
                  <a
                    href="https://myaccount.google.com/permissions"
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-slate-900 underline underline-offset-4"
                  >
                    Google Account Third-Party Permissions
                  </a>{' '}
                  page. You may also request assistance by emailing{' '}
                  <a
                    href="mailto:impressionschoolsindia@gmail.com"
                    className="font-medium text-slate-900 underline underline-offset-4"
                  >
                    impressionschoolsindia@gmail.com
                  </a>
                  .
                </p>
              </section>
            </div>
          ) : (
            <div className="space-y-8 text-sm leading-relaxed text-slate-700">
              <section className="space-y-2">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  1. Acceptance of Terms
                </h2>
                <p>
                  By accessing or using TubePilot Studio, you agree to comply with these Terms of Service as well as the{' '}
                  <a
                    href="https://www.youtube.com/t/terms"
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-slate-900 underline underline-offset-4"
                  >
                    YouTube Terms of Service
                  </a>{' '}
                  and Google Privacy Policy.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  2. Authorized Channel Use
                </h2>
                <p>
                  You are responsible for all videos, thumbnails, descriptions, tags, and comments published through your authorized YouTube accounts. You must own or hold valid rights to all media uploaded through TubePilot Studio.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  3. YouTube API Quotas &amp; Eligibility
                </h2>
                <p>
                  Direct uploads, metadata edits, and custom thumbnails depend on your YouTube channel&rsquo;s feature eligibility (such as Intermediate Features verification for custom thumbnails) and YouTube API availability.
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  4. Contact
                </h2>
                <p>
                  Questions regarding these Terms may be directed to{' '}
                  <a
                    href="mailto:impressionschoolsindia@gmail.com"
                    className="font-medium text-slate-900 underline underline-offset-4"
                  >
                    impressionschoolsindia@gmail.com
                  </a>
                  .
                </p>
              </section>
            </div>
          )}
        </article>
      </main>

      <PublicFooter onNavigate={onNavigate} onLoginClick={onLoginClick} />
    </div>
  );
};
