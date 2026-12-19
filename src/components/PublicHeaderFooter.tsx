import React, { useState } from 'react';
import { ArrowRight, Mail, Menu, Search, X } from 'lucide-react';

export type PublicPageRoute = 'home' | 'privacy' | 'terms';

interface PublicHeaderProps {
  activeRoute: PublicPageRoute;
  isUnlocked: boolean;
  onNavigate: (route: PublicPageRoute, sectionId?: string) => void;
  onLoginClick: () => void;
}

export const PublicHeader: React.FC<PublicHeaderProps> = ({
  activeRoute,
  isUnlocked,
  onNavigate,
  onLoginClick,
}) => {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const handleMobileNav = (route: PublicPageRoute, sectionId?: string) => {
    setMobileNavOpen(false);
    onNavigate(route, sectionId);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-blue-100 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-2 sm:gap-8 sm:px-6 sm:py-2.5">
        {/* Zone 1: Compact Brand Logo */}
        <button
          type="button"
          onClick={() => handleMobileNav('home')}
          aria-label="TubeWave Studio Home"
          className="inline-flex shrink-0 items-center rounded-lg py-0.5 transition-transform duration-200 hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600"
        >
          <img
            src="/tubewave-logo.jpg"
            alt="TubeWave — Plan, Create, Grow"
            className="h-9 w-auto object-contain sm:h-11"
          />
        </button>

        {/* Zone 2: 5 concise single-line nav links (desktop) */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-7 text-sm font-medium text-blue-900/80 md:flex"
        >
          <button
            type="button"
            onClick={() => onNavigate('home', 'audiences')}
            className="shrink-0 whitespace-nowrap transition-colors duration-150 hover:text-orange-600"
          >
            Who It&rsquo;s For
          </button>
          <button
            type="button"
            onClick={() => onNavigate('home', 'features')}
            className="shrink-0 whitespace-nowrap transition-colors duration-150 hover:text-orange-600"
          >
            Features
          </button>
          <button
            type="button"
            onClick={() => onNavigate('home', 'plans')}
            className="shrink-0 whitespace-nowrap transition-colors duration-150 hover:text-orange-600"
          >
            Plans
          </button>
          <button
            type="button"
            onClick={() => onNavigate('home', 'oauth-scope')}
            className="shrink-0 whitespace-nowrap transition-colors duration-150 hover:text-orange-600"
          >
            Data Access
          </button>
          <button
            type="button"
            onClick={() => onNavigate('privacy')}
            className={`shrink-0 whitespace-nowrap transition-colors duration-150 hover:text-orange-600 ${
              activeRoute === 'privacy'
                ? 'font-semibold text-blue-700 underline decoration-orange-500 decoration-2 underline-offset-4'
                : ''
            }`}
          >
            Privacy
          </button>
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onLoginClick}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-blue-600/25 transition-all duration-150 hover:bg-blue-700 sm:px-5 sm:text-sm"
          >
            {!isUnlocked && <Search className="h-3.5 w-3.5" />}
            <span>{isUnlocked ? 'Open Studio' : 'Search Your Channels'}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-blue-200 bg-white text-blue-900 transition-colors hover:bg-blue-50 md:hidden"
            aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileNavOpen}
          >
            {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-blue-100 bg-white px-4 py-3 shadow-lg md:hidden"
        >
          <div className="flex flex-col gap-1 text-sm font-medium text-blue-950">
            <button
              type="button"
              onClick={() => handleMobileNav('home', 'audiences')}
              className="flex min-h-[44px] items-center rounded-xl px-3 text-left transition-colors hover:bg-blue-50 hover:text-blue-700"
            >
              Who It&rsquo;s For
            </button>
            <button
              type="button"
              onClick={() => handleMobileNav('home', 'how-it-works')}
              className="flex min-h-[44px] items-center rounded-xl px-3 text-left transition-colors hover:bg-blue-50 hover:text-blue-700"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => handleMobileNav('home', 'features')}
              className="flex min-h-[44px] items-center rounded-xl px-3 text-left transition-colors hover:bg-blue-50 hover:text-blue-700"
            >
              Features
            </button>
            <button
              type="button"
              onClick={() => handleMobileNav('home', 'plans')}
              className="flex min-h-[44px] items-center rounded-xl px-3 text-left transition-colors hover:bg-blue-50 hover:text-blue-700"
            >
              Plans
            </button>
            <button
              type="button"
              onClick={() => handleMobileNav('home', 'oauth-scope')}
              className="flex min-h-[44px] items-center rounded-xl px-3 text-left transition-colors hover:bg-blue-50 hover:text-blue-700"
            >
              Data Access
            </button>
            <button
              type="button"
              onClick={() => handleMobileNav('privacy')}
              className={`flex min-h-[44px] items-center rounded-xl px-3 text-left transition-colors hover:bg-blue-50 hover:text-blue-700 ${
                activeRoute === 'privacy' ? 'bg-blue-50 font-semibold text-blue-700' : ''
              }`}
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => handleMobileNav('terms')}
              className={`flex min-h-[44px] items-center rounded-xl px-3 text-left transition-colors hover:bg-blue-50 hover:text-blue-700 ${
                activeRoute === 'terms' ? 'bg-blue-50 font-semibold text-blue-700' : ''
              }`}
            >
              Terms of Service
            </button>
            <div className="mt-2 border-t border-blue-100 pt-2 space-y-1.5">
              {!isUnlocked && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    onLoginClick();
                  }}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 shadow-xs"
                >
                  <Search className="h-3.5 w-3.5 text-slate-500" />
                  <span>Search Channels</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => handleMobileNav('home', 'contact')}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-4 text-sm font-semibold text-white shadow-sm"
              >
                <span>Book Free Demo</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
};

interface PublicFooterProps {
  onNavigate: (route: PublicPageRoute, sectionId?: string) => void;
  onLoginClick: () => void;
}

export const PublicFooter: React.FC<PublicFooterProps> = ({
  onNavigate,
  onLoginClick,
}) => {
  return (
    <footer className="relative overflow-hidden bg-gradient-to-br from-blue-900 via-blue-800 to-blue-950 text-white">
      {/* Vibrant Yellow-Orange-Blue top hairline */}
      <div
        aria-hidden="true"
        className="h-1 w-full bg-gradient-to-r from-blue-400 via-yellow-400 to-orange-500"
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-orange-500/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-yellow-400/10 blur-3xl"
      />

      <div className="relative mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:py-16">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
          {/* Brand Column */}
          <div className="space-y-4 lg:col-span-6">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('home')}
                aria-label="TubeWave Studio Home"
                className="inline-flex items-center rounded-xl bg-white px-2.5 py-1.5 shadow-md transition-transform duration-150 hover:scale-[1.02]"
              >
                <img
                  src="/tubewave-logo.jpg"
                  alt="TubeWave — Plan, Create, Grow"
                  className="h-8 w-auto object-contain sm:h-9"
                />
              </button>
              <span className="text-xs font-medium text-amber-200 sm:text-sm">
                · A Brand from the DMN Group, India
              </span>
            </div>

            <p className="max-w-md text-xs leading-relaxed text-blue-100/90 sm:text-sm">
              Built for YouTubers, editors, and agencies to write SEO metadata, craft custom thumbnails, and upload 16:9 videos and 9:16 Shorts straight to YouTube in one click.
            </p>

            <a
              href="mailto:impressionschoolsindia@gmail.com"
              className="inline-flex items-center gap-2 rounded-xl border border-blue-600/70 bg-blue-950/50 px-3.5 py-2.5 text-xs font-medium text-blue-100 transition-colors hover:border-amber-300/70 hover:text-white"
            >
              <Mail className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              <span className="text-blue-200">Support:</span>
              <span className="font-mono font-semibold text-amber-300 underline decoration-amber-400/60 underline-offset-2">
                impressionschoolsindia@gmail.com
              </span>
            </a>
          </div>

          {/* Mobile-Friendly Navigation & Actions Column */}
          <div className="space-y-5 lg:col-span-6 lg:flex lg:flex-col lg:items-end">
            <nav
              aria-label="Footer navigation"
              className="grid grid-cols-2 gap-2.5 text-xs font-medium sm:flex sm:flex-wrap sm:items-center sm:justify-start lg:justify-end"
            >
              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="flex min-h-[42px] items-center justify-center rounded-xl border border-blue-600/60 bg-blue-800/60 px-4 py-2 text-blue-50 transition-colors hover:border-amber-300/70 hover:bg-blue-700/70 hover:text-white"
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => onNavigate('home', 'how-it-works')}
                className="flex min-h-[42px] items-center justify-center rounded-xl border border-blue-600/60 bg-blue-800/60 px-4 py-2 text-blue-50 transition-colors hover:border-amber-300/70 hover:bg-blue-700/70 hover:text-white"
              >
                How It Works
              </button>
              <button
                type="button"
                onClick={() => onNavigate('home', 'plans')}
                className="flex min-h-[42px] items-center justify-center rounded-xl border border-blue-600/60 bg-blue-800/60 px-4 py-2 text-blue-50 transition-colors hover:border-amber-300/70 hover:bg-blue-700/70 hover:text-white"
              >
                Plans
              </button>
              <button
                type="button"
                onClick={() => onNavigate('privacy')}
                className="flex min-h-[42px] items-center justify-center rounded-xl border border-blue-600/60 bg-blue-800/60 px-4 py-2 text-blue-50 transition-colors hover:border-amber-300/70 hover:bg-blue-700/70 hover:text-white"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => onNavigate('terms')}
                className="col-span-2 flex min-h-[42px] items-center justify-center rounded-xl border border-blue-600/60 bg-blue-800/60 px-4 py-2 text-blue-50 transition-colors hover:border-amber-300/70 hover:bg-blue-700/70 hover:text-white sm:col-span-1"
              >
                Terms of Service
              </button>
            </nav>

            <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
              <button
                type="button"
                onClick={() => onNavigate('home', 'contact')}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-2.5 text-xs font-semibold text-white shadow-md shadow-orange-600/30 transition-all duration-150 hover:from-orange-400 hover:to-orange-500"
              >
                <span>Book Free Demo</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onLoginClick}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-yellow-400 px-5 py-2.5 text-xs font-bold text-blue-950 shadow-md transition-colors duration-150 hover:bg-yellow-300"
              >
                Search Your Channels
              </button>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-2 border-t border-blue-700/70 pt-6 text-[11px] text-blue-200/85 sm:flex-row sm:items-center">
          <p>&copy; {new Date().getFullYear()} TubeWave Studio · DMN Group, India. All rights reserved.</p>
          <p>Uses official Google OAuth &amp; YouTube Data API v3.</p>
        </div>
      </div>
    </footer>
  );
};
