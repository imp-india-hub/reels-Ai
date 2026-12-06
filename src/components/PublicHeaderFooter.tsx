import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';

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
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-2 sm:gap-8 sm:px-6 sm:py-2.5">
        {/* Zone 1: Compact Brand Logo */}
        <button
          type="button"
          onClick={() => handleMobileNav('home')}
          aria-label="TubePilot Studio Home"
          className="inline-flex items-center rounded-lg py-0.5 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600"
        >
          <img
            src="/logo.png"
            alt="TubePilot — Plan, Create, Grow"
            className="h-9 w-auto object-contain sm:h-11"
          />
        </button>

        {/* Zone 2: 4 concise single-line nav links (desktop) */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          <button
            type="button"
            onClick={() => onNavigate('home', 'challenges')}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Challenges
          </button>
          <button
            type="button"
            onClick={() => onNavigate('home', 'benefits')}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Benefits
          </button>
          <button
            type="button"
            onClick={() => onNavigate('home', 'oauth-scope')}
            className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            Data Access
          </button>
          <button
            type="button"
            onClick={() => onNavigate('privacy')}
            className={`hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 ${
              activeRoute === 'privacy' ? 'text-slate-900 underline' : ''
            }`}
          >
            Privacy Policy
          </button>
        </nav>

        {/* Zone 3: 1 primary action (+ mobile menu toggle) */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onLoginClick}
            className="min-h-[40px] rounded-xl bg-blue-600 px-4.5 py-2 text-xs font-semibold text-white shadow-md shadow-blue-600/30 transition-all hover:bg-blue-700 whitespace-nowrap shrink-0"
          >
            {isUnlocked ? 'Open Studio' : 'Login'}
          </button>
          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 md:hidden"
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
          className="border-t border-slate-200 bg-white px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            <button
              type="button"
              onClick={() => handleMobileNav('home', 'challenges')}
              className="flex min-h-[44px] items-center rounded-lg px-3 text-left hover:bg-slate-50 hover:text-slate-900"
            >
              Challenges
            </button>
            <button
              type="button"
              onClick={() => handleMobileNav('home', 'benefits')}
              className="flex min-h-[44px] items-center rounded-lg px-3 text-left hover:bg-slate-50 hover:text-slate-900"
            >
              Benefits
            </button>
            <button
              type="button"
              onClick={() => handleMobileNav('home', 'oauth-scope')}
              className="flex min-h-[44px] items-center rounded-lg px-3 text-left hover:bg-slate-50 hover:text-slate-900"
            >
              Data Access
            </button>
            <button
              type="button"
              onClick={() => handleMobileNav('privacy')}
              className={`flex min-h-[44px] items-center rounded-lg px-3 text-left hover:bg-slate-50 hover:text-slate-900 ${
                activeRoute === 'privacy' ? 'bg-slate-50 font-semibold text-slate-900' : ''
              }`}
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => handleMobileNav('terms')}
              className={`flex min-h-[44px] items-center rounded-lg px-3 text-left hover:bg-slate-50 hover:text-slate-900 ${
                activeRoute === 'terms' ? 'bg-slate-50 font-semibold text-slate-900' : ''
              }`}
            >
              Terms of Service
            </button>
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
    <footer className="border-t border-slate-200 bg-gradient-to-b from-slate-900 to-slate-950 text-white">
      <div className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:py-16">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-12 lg:items-center">
          <div className="space-y-3 lg:col-span-6">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('home')}
                aria-label="TubePilot Studio Home"
                className="inline-flex items-center rounded-xl bg-white px-2.5 py-1 shadow-sm transition-transform hover:scale-[1.02]"
              >
                <img
                  src="/logo.png"
                  alt="TubePilot — Plan, Create, Grow"
                  className="h-8 w-auto object-contain sm:h-9"
                />
              </button>
              <span className="text-xs text-slate-300 font-medium">
                · A Brand from the DMN Group, India
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-md">
              The premier YouTube channel management agent supporting multi-channel switching, live YouTube search &amp; video import, AI SEO tags, and direct video &amp; thumbnail publishing.
            </p>
            <div>
              <span className="inline-flex items-center gap-2 rounded-xl bg-slate-800/90 border border-slate-700 px-3.5 py-2 text-xs text-slate-300 font-mono shadow-inner">
                <span>Support:</span>
                <a
                  href="mailto:impressionschoolsindia@gmail.com"
                  className="text-orange-400 hover:text-orange-300 font-semibold underline underline-offset-2"
                >
                  impressionschoolsindia@gmail.com
                </a>
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:items-end justify-center space-y-4 lg:col-span-6">
            <nav
              aria-label="Footer navigation"
              className="flex flex-wrap items-center gap-2.5 sm:gap-3 text-xs font-medium text-slate-300"
            >
              <button
                type="button"
                onClick={() => onNavigate('home')}
                className="rounded-xl bg-slate-800/60 border border-slate-700/80 px-4 py-2.5 hover:bg-slate-800 hover:text-white transition-all shadow-sm"
              >
                Home
              </button>
              <button
                type="button"
                onClick={() => onNavigate('privacy')}
                className="rounded-xl bg-slate-800/60 border border-slate-700/80 px-4 py-2.5 hover:bg-slate-800 hover:text-white transition-all shadow-sm"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => onNavigate('terms')}
                className="rounded-xl bg-slate-800/60 border border-slate-700/80 px-4 py-2.5 hover:bg-slate-800 hover:text-white transition-all shadow-sm"
              >
                Terms of Service
              </button>
              <button
                type="button"
                onClick={onLoginClick}
                className="rounded-xl bg-blue-600 px-4.5 py-2.5 font-semibold text-white hover:bg-blue-700 transition-all shadow-lg shadow-blue-600/30"
              >
                Studio Login
              </button>
            </nav>
            <p className="text-[11px] text-slate-400">
              &copy; {new Date().getFullYear()} TubePilot Studio. All rights reserved.
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
};
