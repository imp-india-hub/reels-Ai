import React from 'react';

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
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-6 py-4">
        {/* Zone 1: Single text element Brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900"
        >
          TubePilot Studio
        </button>

        {/* Zone 2: 4 concise single-line nav links */}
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

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onLoginClick}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {isUnlocked ? 'Open Studio' : 'Login'}
          </button>
        </div>
      </div>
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
      <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-6 py-10 sm:flex-row sm:items-center sm:justify-between">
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
          className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-600"
        >
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => onNavigate('privacy')}
            className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Privacy Policy
          </button>
          <button
            type="button"
            onClick={() => onNavigate('terms')}
            className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Terms of Service
          </button>
          <button
            type="button"
            onClick={onLoginClick}
            className="font-semibold text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Studio Login
          </button>
        </nav>
      </div>
    </footer>
  );
};
