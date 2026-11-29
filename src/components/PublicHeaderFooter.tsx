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
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-3.5 sm:gap-8 sm:px-6 sm:py-4">
        {/* Zone 1: Single text element Brand wordmark */}
        <button
          type="button"
          onClick={() => handleMobileNav('home')}
          className="font-display text-base font-extrabold tracking-tight text-slate-900 sm:text-lg whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900"
        >
          TubePilot Studio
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
            className="min-h-[40px] rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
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
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1">
          <p className="font-display text-sm font-bold text-slate-900">
            TubePilot Studio
          </p>
          <p className="text-xs text-slate-500">
            YouTube Channel &amp; Video Publishing Workspace · Contact: impressionschoolsindia@gmail.com
          </p>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center gap-5 text-xs font-medium text-slate-600 sm:gap-6"
        >
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="min-h-[36px] hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => onNavigate('privacy')}
            className="min-h-[36px] hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => onNavigate('terms')}
            className="min-h-[36px] hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Terms of Service
          </button>
          <button
            type="button"
            onClick={onLoginClick}
            className="min-h-[36px] font-semibold text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Studio Login
          </button>
        </nav>
      </div>
    </footer>
  );
};
