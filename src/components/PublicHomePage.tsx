import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Film,
  Globe,
  Image as ImageIcon,
  Layers,
  Mail,
  MapPin,
  Megaphone,
  Phone,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  UploadCloud,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  PublicFooter,
  PublicHeader,
  type PublicPageRoute,
} from './PublicHeaderFooter';
import heroCreatorStudioImg from '../assets/images/hero_creator_studio_1795951452402.jpg';
import thumbLongFormImg from '../assets/images/thumb_bg_studio_1795938059963.jpg';
import thumbShortsImg from '../assets/images/thumb_bg_ai_workflow_1795938061230.jpg';
import { safeFetchJson } from '../lib/api';

interface PublicHomePageProps {
  isUnlocked: boolean;
  onNavigate: (route: PublicPageRoute, sectionId?: string) => void;
  onLoginClick: () => void;
}

type FormatKey = 'long' | 'short';

const FORMAT_SAMPLES: Record<
  FormatKey,
  {
    label: string;
    ratio: string;
    fileLabel: string;
    title: string;
    titleChars: string;
    tags: string;
    tagChars: string;
    thumbnailSpec: string;
    extraLine: string;
    visibility: string;
    image: string;
  }
> = {
  long: {
    label: '16:9 Long-Form',
    ratio: '16:9 Widescreen',
    fileLabel: 'studio_tour_4k_final.mp4',
    title: 'My 2026 Home Studio Setup Under $1,000 (Full Breakdown)',
    titleChars: '55 / 100 chars',
    tags: 'home studio setup, youtube gear 2026, budget desk setup, creator audio, lighting guide',
    tagChars: '472 / 500 chars',
    thumbnailSpec: '1280×720 JPEG · 184 KB · Direct API upload',
    extraLine: '6 timestamped chapters + pinned affiliate links attached',
    visibility: 'Public · Scheduled 6:00 PM',
    image: thumbLongFormImg,
  },
  short: {
    label: '9:16 Shorts',
    ratio: '9:16 Vertical',
    fileLabel: 'mic_hack_short_60fps.mp4',
    title: 'Stop Making This 1 Mic Mistake on YouTube #Shorts',
    titleChars: '49 / 100 chars',
    tags: '#Shorts, youtube audio tip, usb mic hack, creator tips, fast editing',
    tagChars: '318 / 500 chars',
    thumbnailSpec: 'Vertical cover · Auto 16:9 fallback enabled',
    extraLine: '#Shorts rule verified · 3-second retention hook caption',
    visibility: 'Public · Instant push',
    image: thumbShortsImg,
  },
};

const WORKFLOW_STEPS = [
  {
    number: '01',
    title: 'Connect your channel',
    detail:
      'Sign in once with Google OAuth to import every YouTube channel you own or manage—no passwords shared.',
    accent: 'bg-blue-600 text-white',
  },
  {
    number: '02',
    title: 'Auto-build SEO & thumbnail',
    detail:
      'Generate ranked titles, timestamped chapters, tags, and a compressed JPEG thumbnail sized for 16:9 or 9:16.',
    accent: 'bg-yellow-400 text-blue-950',
  },
  {
    number: '03',
    title: 'Publish in one click',
    detail:
      'Push your video, description, tags, visibility, and thumbnail straight to YouTube Data API v3 in under a minute.',
    accent: 'bg-orange-500 text-white',
  },
];

const COMPARISONS = [
  {
    index: '01.',
    title: 'Upload prep time',
    before: '30–60 minutes jumping across docs, keyword tools, Canva, and YouTube Studio.',
    after: 'One unified screen sends video, metadata, and JPEG thumbnail in under 60 seconds.',
  },
  {
    index: '02.',
    title: 'Shorts vs. widescreen rules',
    before: 'Copy-pasting templates breaks title limits, drops #Shorts tags, or clips thumbnails.',
    after: 'Switch between 16:9 and 9:16 modes with tailored hooks, chapters, and safe zones.',
  },
  {
    index: '03.',
    title: 'Thumbnail upload errors',
    before: 'Oversized PNGs and aspect ratio mismatches stall launches right before posting.',
    after: 'Browser JPEG compression with automatic 9:16 to 16:9 fallback if YouTube rejects vertical.',
  },
  {
    index: '04.',
    title: 'Managing multiple channels',
    before: 'Rushed uploads paste the wrong sponsor links, tone, or hashtags on client channels.',
    after: 'Isolated brand voice, keyword pillars, and default description links per channel.',
  },
];

const PLANS = [
  {
    name: 'Solo Creator',
    audience: '1 YouTube Channel',
    headline: 'For independent YouTubers shipping weekly videos and Shorts.',
    cta: 'Request Solo Access',
    featured: false,
    pricing: {
      INR: {
        monthly: '₹499',
        yearly: '₹399',
        yearlyNote: 'Billed ₹4,788 / year · 2 months free',
        monthlyNote: 'Founders offer: ₹299 first month',
      },
      USD: {
        monthly: '$9',
        yearly: '$7',
        yearlyNote: 'Billed $84 / year · 2 months free',
        monthlyNote: 'Founders offer: $5 first month',
      },
    },
    points: [
      'Direct 1-click upload for 16:9 & 9:16 Shorts',
      'AI titles, descriptions, chapters & 500-char tags',
      'Built-in 1280×720 JPEG thumbnail composer',
      'Memory-only Google OAuth token protection',
    ],
  },
  {
    name: 'Growth Channel',
    audience: 'Up to 5 Channels · Most Popular',
    headline: 'For daily creators, faceless brands, and expanding channels.',
    cta: 'Book Growth Demo',
    featured: true,
    pricing: {
      INR: {
        monthly: '₹1,299',
        yearly: '₹999',
        yearlyNote: 'Billed ₹11,988 / year · Save ₹3,600',
        monthlyNote: 'Best value for daily uploaders',
      },
      USD: {
        monthly: '$24',
        yearly: '$19',
        yearlyNote: 'Billed $228 / year · Save $60',
        monthlyNote: 'Best value for daily uploaders',
      },
    },
    points: [
      'Everything in Solo Creator included',
      'Instant multi-channel switcher with isolated presets',
      'Saved affiliate, sponsor & newsletter link blocks',
      'Auto 9:16 to 16:9 thumbnail ratio fallback',
      '1-on-1 live onboarding & channel setup call',
    ],
  },
  {
    name: 'Agency / Network',
    audience: 'Unlimited Channels · or Custom',
    headline: 'For YouTube agencies, channel managers, and editing teams.',
    cta: 'Start Free Demo',
    featured: false,
    pricing: {
      INR: {
        monthly: '₹2,999',
        yearly: '₹2,399',
        yearlyNote: 'Billed ₹28,788 / year · Custom enterprise available',
        monthlyNote: 'Custom volume plans available',
      },
      USD: {
        monthly: '$59',
        yearly: '$47',
        yearlyNote: 'Billed $564 / year · Custom enterprise available',
        monthlyNote: 'Custom volume plans available',
      },
    },
    points: [
      'Everything in Growth Channel included',
      'Editors verify with their own Google accounts',
      'Centralized workspace password protection',
      'Priority support from the DMN Group team',
    ],
  },
];

type AudienceKey = 'solo' | 'shorts' | 'agency' | 'educators';

const AUDIENCE_SEGMENTS: Array<{
  key: AudienceKey;
  shortLabel: string;
  title: string;
  audienceTag: string;
  challenge: string;
  solution: string;
  outcomes: string[];
  recommendedPlan: string;
}> = [
  {
    key: 'solo',
    shortLabel: 'Solo Creators',
    title: 'YouTubers & Weekly Vloggers',
    audienceTag: '1–2 Channels · Long-Form & Shorts',
    challenge:
      'Editing takes hours, then upload day stalls writing descriptions, chapters, 500-char tags, and resizing thumbnails.',
    solution:
      'Generate ranked titles, timestamped chapters, tags, and a 1280×720 JPEG cover on one screen and upload directly to YouTube.',
    outcomes: [
      'AI titles, descriptions & 500-char keyword tags in seconds',
      'Live Channel SEO Audit refreshes About bio & channel keywords',
      'Timezone scheduling, auto-playlist & engagement comment ready',
    ],
    recommendedPlan: 'Solo Creator Track',
  },
  {
    key: 'shorts',
    shortLabel: 'Shorts & Faceless',
    title: 'Daily Shorts & Faceless Channels',
    audienceTag: 'High-Volume 9:16 Publishing',
    challenge:
      'Daily Shorts workflows break when templates drop #Shorts rules, miss peak viewer timezones, or hit vertical thumbnail upload errors.',
    solution:
      'Switch to 9:16 mode with fast retention hooks, automatic 9:16 to 16:9 thumbnail fallback, and exact audience timezone presets.',
    outcomes: [
      '9:16 vertical mode with auto #Shorts SEO formatting',
      'Automatic 16:9 JPEG fallback if YouTube rejects vertical covers',
      'Quick schedule presets (+2h, Tomorrow 6 PM, Next Sat 11 AM)',
    ],
    recommendedPlan: 'Growth Channel Track (Shorts & Daily)',
  },
  {
    key: 'agency',
    shortLabel: 'Agencies & Teams',
    title: 'YouTube Agencies & Channel Managers',
    audienceTag: 'Multiple Client & Brand Channels',
    challenge:
      'Sharing master Google passwords is risky, and switching client channels leads to mixed sponsor links, wrong voices, or missed playlists.',
    solution:
      'Manage Self-Owned and Brand/Managed channels via official Google OAuth with isolated brand voices, default sponsor footers, and team access.',
    outcomes: [
      'Editors & managers connect with their own Google accounts',
      'Separate brand tone, keyword pillars & sponsor links per channel',
      'Audit and update client channel SEO descriptions & country targeting',
    ],
    recommendedPlan: 'Agency / Network Track',
  },
  {
    key: 'educators',
    shortLabel: 'Educators & Brands',
    title: 'Coaches, Schools, Podcasters & Businesses',
    audienceTag: 'Course Creators & B2B Video Teams',
    challenge:
      'Great lessons and product demos go unfound in YouTube search because channel keywords, playlists, language tags, and titles are unoptimized.',
    solution:
      'Audit your channel profile for search intent, organize uploads straight into course playlists, and schedule launches across global student timezones.',
    outcomes: [
      'Auto-add uploaded videos to playlists during publishing',
      'Set default channel language & country targeting via live SEO audit',
      'Post pinned-ready CTAs and lead links under every video',
    ],
    recommendedPlan: 'Growth Channel Track (Educators & Brands)',
  },
];

const FAQS = [
  {
    q: 'How does timezone-aware scheduling work on YouTube uploads?',
    a: 'Pick your exact local or audience IANA timezone with quick presets (+2h, Tomorrow 6 PM, Next Sat 11 AM). TubeWave converts your release time to exact UTC for YouTube’s Scheduled visibility, auto-adds the video to your playlist, and prepares an engagement comment.',
  },
  {
    q: 'What happens if YouTube rejects a vertical 9:16 Shorts thumbnail?',
    a: 'TubeWave automatically switches to a 16:9 JPEG thumbnail fallback when YouTube rejects a vertical cover (HTTP 400). Your Short still uploads cleanly with #Shorts rules and your custom cover attached.',
  },
  {
    q: 'How does the 7-day trial onboarding and activation work?',
    a: 'Submit your Name, Phone Number, and Email in the demo form above—no credit card needed. Our team gives you a 15-minute live channel walkthrough, activates your workspace, and shares clear Solo, Growth, or Agency pricing.',
  },
  {
    q: 'Can TubeWave audit and update my existing YouTube channel SEO?',
    a: 'Yes. Open Channel Settings to fetch live metadata, run an AI SEO audit on your About bio, 500-char channel keywords, default language, and country, then apply and push updates straight to YouTube.',
  },
  {
    q: 'Is my channel safe—and can editors work without my password?',
    a: 'Yes. Invite editors or agencies as Manager or Editor in YouTube Studio Permissions or Brand Accounts so each person signs in via their own Google OAuth login. Tokens remain strictly in browser memory.',
  },
  {
    q: 'Can I manage both Shorts (9:16) and long-form (16:9) channels?',
    a: 'Yes. Both formats are supported natively with tailored titles, timestamped chapters, 500-char tags, isolated brand voices per channel, and browser-rendered JPEG thumbnails.',
  },
];

const ECOSYSTEM_PRODUCTS = [
  {
    number: '01',
    name: 'Grank',
    subtitle: 'Google Business Profile Automation',
    description:
      'Automate updates, visibility, and local trust on your Google Business Profile—helping customers find, choose, and engage with your business effortlessly.',
    points: [
      'Automated Google Business updates',
      'Stronger local search visibility',
      'Built to grow customer trust',
    ],
    cta: 'Enquire About Grank',
    planLabel: 'Grank — Google Business Automation',
    icon: MapPin,
    accentBg: 'bg-blue-600 text-white',
    accentBorder: 'hover:border-blue-400',
    accentText: 'text-blue-700',
    checkColor: 'text-blue-600',
  },
  {
    number: '02',
    name: 'Page Booster',
    subtitle: 'Facebook & Instagram Automation',
    description:
      'Evaluate, create, schedule, post, and automate engaging content across Facebook and Instagram from one connected workflow.',
    points: [
      'Evaluate & create post ideas faster',
      'Schedule & publish on auto-pilot',
      'Facebook & Instagram in one place',
    ],
    cta: 'Enquire About Page Booster',
    planLabel: 'Page Booster — Facebook & Instagram',
    icon: Share2,
    accentBg: 'bg-orange-500 text-white',
    accentBorder: 'hover:border-orange-400',
    accentText: 'text-orange-600',
    checkColor: 'text-orange-500',
  },
  {
    number: '03',
    name: 'NFC Reviews',
    subtitle: 'Review Management Systems',
    description:
      'Smart NFC review management systems that make it effortless to collect real reviews, build lasting trust, and manage your brand reputation.',
    points: [
      'Instant tap-to-review NFC setup',
      'Collect & manage customer reviews',
      'Build credible social proof & trust',
    ],
    cta: 'Enquire About NFC Reviews',
    planLabel: 'NFC Reviews Management System',
    icon: Star,
    accentBg: 'bg-yellow-400 text-blue-950',
    accentBorder: 'hover:border-amber-400',
    accentText: 'text-amber-700',
    checkColor: 'text-amber-600',
  },
  {
    number: '04',
    name: 'Reels Generator',
    subtitle: 'Viral Reels in Seconds — One Line',
    description:
      'Create scroll-stopping, viral-ready Reels in seconds just by typing one simple line—no heavy editing or complex timeline work needed.',
    points: [
      'Generate viral Reels in seconds',
      'Works from just one short line',
      'Ready for Instagram & YouTube Shorts',
    ],
    cta: 'Enquire About Reels Generator',
    planLabel: 'Reels Generator (One-Line Viral Reels)',
    icon: Film,
    accentBg: 'bg-blue-700 text-white',
    accentBorder: 'hover:border-blue-400',
    accentText: 'text-blue-700',
    checkColor: 'text-blue-600',
  },
  {
    number: '05',
    name: 'Meta Ads Automator',
    subtitle: 'Zero-Experience Ad Management',
    description:
      'Create, launch, and manage Facebook and Instagram ad campaigns smoothly—designed so anyone can run effective ads with no experience needed.',
    points: [
      'No ads experience required to start',
      'Create & manage campaigns easily',
      'Automate Facebook & Instagram ads',
    ],
    cta: 'Enquire About Meta Ads Automator',
    planLabel: 'Meta Ads Automator',
    icon: Megaphone,
    accentBg: 'bg-orange-600 text-white',
    accentBorder: 'hover:border-orange-400',
    accentText: 'text-orange-600',
    checkColor: 'text-orange-500',
  },
];

export const PublicHomePage: React.FC<PublicHomePageProps> = ({
  isUnlocked,
  onNavigate,
  onLoginClick,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [selectedAudience, setSelectedAudience] = useState<AudienceKey>('solo');
  const [previewFormat, setPreviewFormat] = useState<FormatKey>('long');
  const [publishStage, setPublishStage] = useState<0 | 1 | 2 | 3>(0);
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [currency, setCurrency] = useState<'INR' | 'USD'>('INR');

  const [contactName, setContactName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactSuccess, setContactSuccess] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  const nameInputRef = useRef<HTMLInputElement>(null);
  const timerIdsRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timerIdsRef.current.forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const scrollToContact = (planName?: string) => {
    if (planName) {
      setSelectedPlan(planName);
    }
    const target = document.getElementById('contact');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.setTimeout(() => {
        nameInputRef.current?.focus({ preventScroll: true });
      }, 450);
    }
  };

  const runPreviewPublish = () => {
    timerIdsRef.current.forEach((id) => window.clearTimeout(id));
    timerIdsRef.current = [];
    setPublishStage(1);
    const t1 = window.setTimeout(() => setPublishStage(2), 420);
    const t2 = window.setTimeout(() => setPublishStage(3), 900);
    timerIdsRef.current = [t1, t2];
  };

  const handleFormatSwitch = (fmt: FormatKey) => {
    timerIdsRef.current.forEach((id) => window.clearTimeout(id));
    timerIdsRef.current = [];
    setPreviewFormat(fmt);
    setPublishStage(0);
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = contactName.trim();
    const trimmedNumber = contactNumber.trim();
    const trimmedEmail = contactEmail.trim();

    if (!trimmedName || !trimmedNumber || !trimmedEmail) {
      setContactError('Please fill in your Name, Phone Number, and Email.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setContactError('Please enter a valid email address.');
      return;
    }

    setContactSubmitting(true);
    setContactError(null);
    try {
      await safeFetchJson('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          number: trimmedNumber,
          email: trimmedEmail,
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

  const sample = FORMAT_SAMPLES[previewFormat];

  return (
    <div className="flex min-h-screen flex-col bg-white text-blue-950">
      <PublicHeader
        activeRoute="home"
        isUnlocked={isUnlocked}
        onNavigate={onNavigate}
        onLoginClick={onLoginClick}
      />

      <main className="flex-1">
        {/* 1. HERO SECTION — Direct YouTuber Sales Proposition */}
        <section className="relative overflow-hidden border-b border-blue-100 bg-gradient-to-b from-blue-50/80 via-white to-amber-50/40">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-32 -top-24 h-96 w-96 rounded-full bg-yellow-300/20 blur-3xl animate-pulse-glow"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-32 bottom-0 h-80 w-80 rounded-full bg-blue-400/15 blur-3xl"
          />

          <div className="relative mx-auto max-w-[1200px] px-4 pt-5 pb-10 sm:px-6 sm:pt-7 sm:pb-12 lg:pt-8 lg:pb-14">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
              {/* Left Copy & CTAs */}
              <div className="animate-fade-up flex flex-col gap-6 lg:col-span-6">
                <p className="text-xs font-semibold tracking-wide text-orange-600">
                  For YouTubers, Shorts Creators, Educators &amp; Agencies
                </p>

                <h1
                  className="font-display font-extrabold tracking-tight text-blue-950"
                  style={{
                    fontSize: 'clamp(2.25rem, 4.2vw, 3.5rem)',
                    lineHeight: 1.07,
                    textWrap: 'balance',
                  }}
                >
                  Upload and manage YouTube in{' '}
                  <span className="animate-gradient-text bg-gradient-to-r from-blue-600 via-orange-500 to-amber-400 bg-clip-text text-transparent">
                    one click.
                  </span>
                </h1>

                <p className="max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                  Built for solo creators, daily Shorts channels, business educators, and multi-channel agencies. Import your channels, audit live channel SEO, schedule uploads across timezones, export 16:9 or 9:16 thumbnails, and publish straight to YouTube from one screen.
                </p>

                {/* Quick Customer Segment Jumps */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-medium text-slate-600">
                  <span className="font-semibold text-blue-950">Built for:</span>
                  {AUDIENCE_SEGMENTS.map((seg, idx) => (
                    <React.Fragment key={seg.key}>
                      {idx > 0 && <span aria-hidden="true" className="text-slate-300">·</span>}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAudience(seg.key);
                          onNavigate('home', 'audiences');
                        }}
                        className="text-blue-700 underline decoration-blue-200 underline-offset-4 transition-colors hover:text-orange-600 hover:decoration-orange-400"
                      >
                        {seg.shortLabel}
                      </button>
                    </React.Fragment>
                  ))}
                </div>

                {/* Primary & Secondary CTAs */}
                <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={() => scrollToContact()}
                    className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-orange-500/30 transition-all duration-150 hover:from-orange-400 hover:to-orange-500 hover:shadow-orange-500/40 active:scale-[0.99]"
                  >
                    <span>Book Free Demo</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onLoginClick}
                    className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border-2 border-blue-600 bg-white px-6 py-3.5 text-sm font-semibold text-blue-700 transition-colors duration-150 hover:bg-blue-50"
                  >
                    {!isUnlocked && <Search className="h-4 w-4 text-blue-600" />}
                    <span>{isUnlocked ? 'Open Studio' : 'Search Your Channels'}</span>
                  </button>
                </div>
              </div>

              {/* Right Focal Visual */}
              <div className="animate-fade-up-delay lg:col-span-6">
                <div className="animate-float overflow-hidden rounded-2xl border border-blue-200/80 bg-white shadow-2xl shadow-blue-900/10">
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-blue-900">
                    {!heroImgFailed ? (
                      <img
                        src={heroCreatorStudioImg}
                        alt="YouTube creator workstation editing video timeline and managing uploads"
                        referrerPolicy="no-referrer"
                        onError={() => setHeroImgFailed(true)}
                        className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-blue-800 via-blue-700 to-orange-500 p-8 text-center text-white">
                        <img
                          src="/tubewave-logo.jpg"
                          alt="TubeWave — Plan, Create, Grow"
                          className="h-12 w-auto rounded-xl bg-white px-3 py-1.5 object-contain shadow-md"
                        />
                        <p className="max-w-xs text-xs text-blue-100">
                          One-click 9:16 Shorts &amp; 16:9 YouTube publishing workspace
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Clean docked action bar below photo (never occluding photo focal area) */}
                  <div className="flex flex-col gap-3 border-t border-blue-100 bg-white px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-blue-950">
                        Title · Tags · Chapters · 1280×720 JPEG Thumb
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                        All bundled and verified before hitting YouTube
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('home', 'how-it-works')}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-yellow-400 px-3.5 py-2 text-xs font-bold text-blue-950 transition-colors duration-150 hover:bg-yellow-300"
                    >
                      <Play className="h-3 w-3 fill-blue-950" />
                      <span>Try Live Preview</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* 4-Column Proof / Value Strip */}
            <div className="mt-14 grid grid-cols-2 gap-6 border-t border-blue-100 pt-8 lg:grid-cols-4">
              <div className="space-y-1">
                <p className="font-display text-2xl font-extrabold tabular-nums text-blue-700 sm:text-3xl">
                  &lt; 60s
                </p>
                <p className="text-xs font-semibold text-blue-950">
                  Final cut to live upload
                </p>
                <p className="text-xs leading-relaxed text-slate-500">
                  Title, chapters, tags &amp; thumbnail sent in one pass.
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-display text-2xl font-extrabold tabular-nums text-orange-600 sm:text-3xl">
                  4+ hrs
                </p>
                <p className="text-xs font-semibold text-blue-950">
                  Saved every week per channel
                </p>
                <p className="text-xs leading-relaxed text-slate-500">
                  Replaces hopping across 5 separate creator tools.
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-display text-2xl font-extrabold tabular-nums text-blue-700 sm:text-3xl">
                  16:9 &amp; 9:16
                </p>
                <p className="text-xs font-semibold text-blue-950">
                  Widescreen &amp; Shorts native
                </p>
                <p className="text-xs leading-relaxed text-slate-500">
                  Built-in auto fallback when vertical covers reject.
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-display text-2xl font-extrabold tabular-nums text-amber-600 sm:text-3xl">
                  2 Scopes
                </p>
                <p className="text-xs font-semibold text-blue-950">
                  Verified Google OAuth only
                </p>
                <p className="text-xs leading-relaxed text-slate-500">
                  Tokens stay in temporary browser memory only.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 2. TARGETED CUSTOMERS — Built for Every YouTube Team */}
        <section
          id="audiences"
          className="scroll-mt-16 border-b border-blue-100 bg-white"
        >
          <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:py-20">
            <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
              <div className="max-w-2xl space-y-3">
                <p className="text-xs font-semibold tracking-wide text-orange-600">
                  Built for Every YouTube Workflow
                </p>
                <h2
                  className="font-display text-2xl font-extrabold tracking-tight text-blue-950 sm:text-4xl"
                  style={{ textWrap: 'balance' }}
                >
                  One studio tailored to your channel stage and team size
                </h2>
                <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
                  Select your profile below or compare all four creator tracks to see how TubeWave fits your publishing routine.
                </p>
              </div>

              {/* Interactive Customer Segmented Filter */}
              <div
                role="tablist"
                aria-label="Filter customer workflow"
                className="inline-flex flex-wrap gap-1 rounded-xl border border-blue-200 bg-blue-50/70 p-1 self-start lg:self-auto"
              >
                {AUDIENCE_SEGMENTS.map((seg) => {
                  const active = selectedAudience === seg.key;
                  return (
                    <button
                      key={seg.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedAudience(seg.key)}
                      className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors duration-150 ${
                        active
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'text-blue-900 hover:bg-white'
                      }`}
                    >
                      {seg.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive Spotlight Summary for Selected Customer */}
            {(() => {
              const activeSeg =
                AUDIENCE_SEGMENTS.find((s) => s.key === selectedAudience) ||
                AUDIENCE_SEGMENTS[0];
              return (
                <div className="mt-8 rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50/80 via-white to-amber-50/60 p-6 sm:p-8">
                  <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
                    <div className="space-y-2.5 lg:col-span-7">
                      <p className="text-xs font-semibold text-blue-700">
                        {activeSeg.audienceTag}
                      </p>
                      <h3 className="font-display text-xl font-extrabold text-blue-950 sm:text-2xl">
                        {activeSeg.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-slate-600">
                        <span className="font-semibold text-slate-800">What slows you down: </span>
                        {activeSeg.challenge}
                      </p>
                      <p className="text-sm leading-relaxed text-blue-950">
                        <span className="font-semibold text-blue-700">How TubeWave solves it: </span>
                        {activeSeg.solution}
                      </p>
                    </div>
                    <div className="space-y-3 lg:col-span-5">
                      <ul className="space-y-2 text-xs text-blue-950 sm:text-sm">
                        {activeSeg.outcomes.map((out) => (
                          <li key={out} className="flex items-start gap-2">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
                            <span>{out}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => scrollToContact(activeSeg.recommendedPlan)}
                          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 py-2.5 text-xs font-bold text-white shadow-sm transition-colors hover:bg-orange-600"
                        >
                          <span>Book Demo for {activeSeg.shortLabel}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* All 4 Targeted Customer Cards (Visible in Semantic HTML for Visitors & Search Engines) */}
            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
              {AUDIENCE_SEGMENTS.map((seg) => {
                const isSelected = selectedAudience === seg.key;
                return (
                  <article
                    key={seg.key}
                    className={`flex flex-col justify-between gap-4 rounded-2xl border p-6 transition-colors duration-150 ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/35'
                        : 'border-blue-100 bg-white hover:border-blue-200'
                    }`}
                  >
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-slate-500">
                        {seg.shortLabel} · {seg.audienceTag}
                      </p>
                      <h3 className="font-display text-lg font-bold text-blue-950">
                        {seg.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-slate-600">
                        {seg.solution}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-blue-100 pt-3">
                      <button
                        type="button"
                        onClick={() => setSelectedAudience(seg.key)}
                        className="text-xs font-semibold text-blue-700 hover:text-orange-600"
                      >
                        {isSelected ? 'Selected track' : 'Inspect workflow'}
                      </button>
                      <button
                        type="button"
                        onClick={() => scrollToContact(seg.recommendedPlan)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-orange-600 hover:text-orange-700"
                      >
                        <span>Request access</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 3. HOW IT WORKS + INTERACTIVE 1-CLICK PUBLISH PREVIEW */}
        <section id="how-it-works" className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:py-22">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold tracking-wide text-blue-700">
                How It Works
              </p>
              <h2
                className="font-display text-2xl font-extrabold tracking-tight text-blue-950 sm:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                From exported video to live on YouTube in three steps
              </h2>
            </div>
            <button
              type="button"
              onClick={() => scrollToContact()}
              className="inline-flex shrink-0 items-center gap-1.5 self-start text-sm font-semibold text-orange-600 transition-colors hover:text-orange-700 lg:self-auto"
            >
              <span>Book a 1-on-1 channel walkthrough</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {/* 3 Editorial Steps */}
          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {WORKFLOW_STEPS.map((step) => (
              <div
                key={step.number}
                className="rounded-2xl border border-blue-100 bg-blue-50/35 p-6 transition-all duration-200 hover:-translate-y-1 hover:border-orange-300 hover:bg-white hover:shadow-lg hover:shadow-blue-900/5"
              >
                <span
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-xl font-mono text-xs font-bold tabular-nums ${step.accent}`}
                >
                  {step.number}
                </span>
                <h3 className="mt-4 font-display text-lg font-bold text-blue-950">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {step.detail}
                </p>
              </div>
            ))}
          </div>

          {/* Interactive 1-Click Upload Simulator */}
          <div className="mt-10 overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-xl shadow-blue-900/5">
            <div className="flex flex-col justify-between gap-4 border-b border-blue-100 bg-blue-50/70 px-5 py-4 sm:flex-row sm:items-center sm:px-7">
              <div>
                <p className="text-xs font-bold text-blue-950">
                  Interactive 1-Click Upload Preview
                </p>
                <p className="text-[11px] text-slate-600">
                  Switch formats and test how TubeWave bundles your release (sample preview)
                </p>
              </div>
              <div
                role="tablist"
                aria-label="Video format selector"
                className="inline-flex rounded-xl border border-blue-200 bg-white p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewFormat === 'long'}
                  onClick={() => handleFormatSwitch('long')}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                    previewFormat === 'long'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-blue-900 hover:bg-blue-50'
                  }`}
                >
                  16:9 Long-Form
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={previewFormat === 'short'}
                  onClick={() => handleFormatSwitch('short')}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors duration-150 ${
                    previewFormat === 'short'
                      ? 'bg-orange-500 text-white shadow-xs'
                      : 'text-blue-900 hover:bg-amber-50'
                  }`}
                >
                  9:16 Shorts
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 p-5 sm:p-7 lg:grid-cols-12 lg:items-center">
              {/* Preview Thumbnail */}
              <div className="lg:col-span-5">
                <div className="overflow-hidden rounded-xl border border-blue-100 bg-blue-900">
                  <div
                    className={`relative mx-auto overflow-hidden transition-all duration-300 ${
                      previewFormat === 'short' ? 'aspect-[9/12] max-w-[230px]' : 'aspect-video w-full'
                    }`}
                  >
                    <img
                      src={sample.image}
                      alt={`${sample.label} thumbnail preview`}
                      className="h-full w-full object-cover"
                    />
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                  <span className="font-mono font-medium text-blue-900">{sample.fileLabel}</span>
                  <span className="font-semibold text-orange-600">{sample.ratio}</span>
                </div>
              </div>

              {/* Metadata & 1-Click Trigger */}
              <div className="space-y-4 lg:col-span-7">
                <div className="space-y-1 border-b border-blue-100 pb-3">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-blue-700">
                    <span>SEO Title</span>
                    <span className="font-mono tabular-nums text-slate-500">{sample.titleChars}</span>
                  </div>
                  <p className="font-display text-base font-bold text-blue-950">
                    {sample.title}
                  </p>
                </div>

                <div className="space-y-1 border-b border-blue-100 pb-3">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-blue-700">
                    <span>Keyword Tags</span>
                    <span className="font-mono tabular-nums text-slate-500">{sample.tagChars}</span>
                  </div>
                  <p className="font-mono text-xs leading-relaxed text-slate-600">
                    {sample.tags}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                  <div className="rounded-xl bg-amber-50/70 px-3.5 py-2.5 text-blue-950">
                    <span className="block text-[11px] font-semibold text-orange-600">
                      Thumbnail Export
                    </span>
                    <span className="mt-0.5 block font-medium">{sample.thumbnailSpec}</span>
                  </div>
                  <div className="rounded-xl bg-blue-50/70 px-3.5 py-2.5 text-blue-950">
                    <span className="block text-[11px] font-semibold text-blue-700">
                      Release Setting
                    </span>
                    <span className="mt-0.5 block font-medium">{sample.visibility}</span>
                  </div>
                </div>

                <p className="text-xs text-slate-600">{sample.extraLine}</p>

                {/* Live simulated progress steps */}
                {publishStage > 0 && (
                  <div className="grid grid-cols-1 gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs sm:grid-cols-3">
                    <div className="flex items-center gap-1.5 font-medium text-blue-950">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-600" />
                      <span>SEO &amp; tags packed</span>
                    </div>
                    <div
                      className={`flex items-center gap-1.5 font-medium transition-opacity duration-200 ${
                        publishStage >= 2 ? 'text-blue-950 opacity-100' : 'text-slate-400 opacity-50'
                      }`}
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-orange-500" />
                      <span>JPEG thumb compressed</span>
                    </div>
                    <div
                      className={`flex items-center gap-1.5 font-medium transition-opacity duration-200 ${
                        publishStage >= 3 ? 'text-blue-950 opacity-100' : 'text-slate-400 opacity-50'
                      }`}
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-amber-600" />
                      <span>Ready on YouTube</span>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {publishStage < 3 ? (
                    <button
                      type="button"
                      onClick={runPreviewPublish}
                      disabled={publishStage === 1 || publishStage === 2}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-orange-500/25 transition-all duration-150 hover:from-orange-400 hover:to-orange-500 disabled:opacity-70 sm:text-sm"
                    >
                      <UploadCloud className="h-4 w-4" />
                      <span>
                        {publishStage === 0
                          ? `Test 1-Click Publish (${previewFormat === 'short' ? 'Short' : '16:9'})`
                          : 'Bundling & Pushing...'}
                      </span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => scrollToContact()}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-600/25 transition-colors hover:bg-blue-700 sm:text-sm"
                      >
                        <span>Get This on Your Channel</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPublishStage(0)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-blue-200 px-4 py-2.5 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Replay</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. CORE CAPABILITIES — Asymmetric Bento Grid */}
        <section id="features" className="border-y border-blue-100 bg-amber-50/35">
          <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:py-22">
            <div className="max-w-3xl space-y-3">
              <p className="text-xs font-semibold tracking-wide text-orange-600">
                Everything Inside TubeWave Studio
              </p>
              <h2
                className="font-display text-2xl font-extrabold tracking-tight text-blue-950 sm:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                Replace five open tabs with one fast YouTube workspace
              </h2>
              <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
                Video publishing, timezone scheduling, live channel SEO audits, AI metadata, and custom thumbnails live in the same browser studio.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Wide Card 1 */}
              <div className="flex flex-col justify-between gap-6 rounded-2xl border border-blue-200/80 bg-white p-7 transition-all duration-200 hover:-translate-y-1 hover:shadow-xl hover:shadow-blue-900/5 lg:col-span-2">
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-2 text-xs font-bold text-blue-700">
                    <Clock className="h-4 w-4 text-orange-500" />
                    <span>01. Direct Upload, Timezone Scheduling &amp; Playlists</span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-blue-950 sm:text-2xl">
                    Push videos, playlists, comments, and thumbnails in one pass
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-600">
                    Publish 16:9 widescreen uploads or 9:16 vertical Shorts as Public, Unlisted, Private, or Scheduled in your exact audience timezone. Auto-add releases to a playlist, attach your JPEG thumbnail, and post an engagement comment ready to pin.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-blue-100 pt-4 text-xs font-semibold text-blue-900">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-orange-500" />
                    Timezone-safe scheduling
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-blue-600" />
                    Auto-add to playlist
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <UploadCloud className="h-3.5 w-3.5 text-amber-600" />
                    Auto 9:16 → 16:9 fallback
                  </span>
                </div>
              </div>

              {/* Narrow Card 2 */}
              <div className="flex flex-col justify-between gap-6 rounded-2xl border border-amber-200/90 bg-gradient-to-b from-amber-50 to-white p-7 transition-all duration-200 hover:-translate-y-1 hover:shadow-xl hover:shadow-orange-900/5">
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-2 text-xs font-bold text-orange-600">
                    <Globe className="h-4 w-4" />
                    <span>02. Live Channel SEO Audit</span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-blue-950">
                    Audit &amp; update live channel SEO
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-600">
                    Fetch your live YouTube About description, channel keywords, language, and country targeting—score SEO health with AI, apply the rewrite, and publish live to YouTube.
                  </p>
                </div>
                <p className="border-t border-amber-200/70 pt-4 text-xs font-semibold text-blue-900">
                  Keep older channels search-ready without guesswork.
                </p>
              </div>

              {/* Narrow Card 3 */}
              <div className="flex flex-col justify-between gap-6 rounded-2xl border border-orange-200/90 bg-gradient-to-b from-orange-50/70 to-white p-7 transition-all duration-200 hover:-translate-y-1 hover:shadow-xl hover:shadow-orange-900/5">
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-2 text-xs font-bold text-orange-600">
                    <ImageIcon className="h-4 w-4" />
                    <span>03. AI SEO &amp; Thumbnail Studio</span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-blue-950">
                    Ranked metadata &amp; JPEG covers
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-600">
                    Write 60-char titles, timestamped chapters, and 500-char keyword tags alongside bold 1280×720 or 9:16 thumbnails exported cleanly as JPEGs.
                  </p>
                </div>
                <p className="border-t border-orange-200/70 pt-4 text-xs font-semibold text-blue-900">
                  Skip separate design &amp; keyword tabs on upload day.
                </p>
              </div>

              {/* Wide Card 4 */}
              <div className="flex flex-col justify-between gap-6 rounded-2xl border border-blue-200/80 bg-white p-7 transition-all duration-200 hover:-translate-y-1 hover:shadow-xl hover:shadow-blue-900/5 lg:col-span-2">
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-2 text-xs font-bold text-blue-700">
                    <Users className="h-4 w-4 text-blue-600" />
                    <span>04. Multi-Channel &amp; Team Control</span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-blue-950 sm:text-2xl">
                    Switch channels in seconds without mixing brand links
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-600">
                    Keep personal and client channels neatly separated with their own voice, keywords, and sponsor links. Everyone on your team signs in safely with their own Google account—no shared passwords needed.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-blue-100 pt-4 text-xs font-semibold text-blue-900">
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-blue-600" />
                    Easy team &amp; client access
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-orange-500" />
                    Safe, password-free sign-in
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <RefreshCw className="h-3.5 w-3.5 text-blue-600" />
                    Always up to date
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. BEFORE VS AFTER COMPARISON */}
        <section id="challenges" className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:py-20">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-semibold tracking-wide text-blue-700">
              Why Creators &amp; Agencies Switch
            </p>
            <h2
              className="font-display text-2xl font-extrabold tracking-tight text-blue-950 sm:text-3xl"
              style={{ textWrap: 'balance' }}
            >
              The old manual upload grind vs. TubeWave Studio
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2">
            {COMPARISONS.map((item) => (
              <div
                key={item.index}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-blue-100 bg-white p-6 transition-all duration-200 hover:border-amber-300 hover:shadow-md"
              >
                <div className="flex items-baseline gap-2.5">
                  <span className="font-mono text-xs font-bold tabular-nums text-orange-600">
                    {item.index}
                  </span>
                  <h3 className="font-display text-base font-bold text-blue-950">
                    {item.title}
                  </h3>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-slate-50 p-3.5">
                    <p className="text-[11px] font-bold tracking-wide text-slate-500 uppercase">
                      Manual Way
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {item.before}
                    </p>
                  </div>
                  <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3.5">
                    <p className="text-[11px] font-bold tracking-wide text-blue-700 uppercase">
                      With TubeWave
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-blue-950">
                      {item.after}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 5. PLANS / PACKAGES SECTION */}
        <section id="plans" className="scroll-mt-16 border-y border-blue-100 bg-gradient-to-b from-blue-50/60 to-white">
          <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:py-22">
            <div className="mx-auto max-w-2xl space-y-3 text-center">
              <p className="text-xs font-semibold tracking-wide text-orange-600">
                Creator, Educator &amp; Agency Pricing
              </p>
              <h2
                className="font-display text-2xl font-extrabold tracking-tight text-blue-950 sm:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                Simple plans for every YouTube channel
              </h2>
              <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
                Start with a free live demo and 7-day trial onboarding. Switch billing or currency below.
              </p>

              {/* Billing Cycle & Currency Toggles */}
              <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
                <div
                  role="group"
                  aria-label="Billing cycle"
                  className="inline-flex rounded-xl border border-blue-200 bg-white p-1 shadow-xs"
                >
                  <button
                    type="button"
                    aria-pressed={billingCycle === 'monthly'}
                    onClick={() => setBillingCycle('monthly')}
                    className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors duration-150 ${
                      billingCycle === 'monthly'
                        ? 'bg-blue-600 text-white'
                        : 'text-blue-900 hover:bg-blue-50'
                    }`}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    aria-pressed={billingCycle === 'yearly'}
                    onClick={() => setBillingCycle('yearly')}
                    className={`rounded-lg px-4 py-2 text-xs font-bold transition-colors duration-150 ${
                      billingCycle === 'yearly'
                        ? 'bg-orange-500 text-white'
                        : 'text-blue-900 hover:bg-amber-50'
                    }`}
                  >
                    Yearly · Save 20%
                  </button>
                </div>

                <div
                  role="group"
                  aria-label="Currency selector"
                  className="inline-flex rounded-xl border border-blue-200 bg-white p-1 shadow-xs"
                >
                  <button
                    type="button"
                    aria-pressed={currency === 'INR'}
                    onClick={() => setCurrency('INR')}
                    className={`rounded-lg px-3.5 py-2 font-mono text-xs font-bold transition-colors duration-150 ${
                      currency === 'INR'
                        ? 'bg-yellow-400 text-blue-950'
                        : 'text-blue-900 hover:bg-blue-50'
                    }`}
                  >
                    ₹ INR
                  </button>
                  <button
                    type="button"
                    aria-pressed={currency === 'USD'}
                    onClick={() => setCurrency('USD')}
                    className={`rounded-lg px-3.5 py-2 font-mono text-xs font-bold transition-colors duration-150 ${
                      currency === 'USD'
                        ? 'bg-yellow-400 text-blue-950'
                        : 'text-blue-900 hover:bg-blue-50'
                    }`}
                  >
                    $ USD
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-stretch">
              {PLANS.map((plan) => {
                const activePricing = plan.pricing[currency];
                const displayPrice =
                  billingCycle === 'yearly' ? activePricing.yearly : activePricing.monthly;
                const priceSubNote =
                  billingCycle === 'yearly'
                    ? activePricing.yearlyNote
                    : activePricing.monthlyNote;
                const planLabelForForm = `${plan.name} (${displayPrice}/mo ${
                  billingCycle === 'yearly' ? 'yearly' : 'monthly'
                })`;

                return (
                  <div
                    key={plan.name}
                    className={`flex flex-col justify-between rounded-2xl p-7 transition-all duration-200 hover:-translate-y-1 ${
                      plan.featured
                        ? 'border-2 border-yellow-400 bg-gradient-to-b from-blue-800 to-blue-900 text-white shadow-2xl shadow-blue-900/20'
                        : 'border border-blue-200/80 bg-white text-blue-950 shadow-sm hover:border-orange-300 hover:shadow-lg'
                    }`}
                  >
                    <div className="space-y-4">
                      <p
                        className={`font-mono text-xs font-semibold ${
                          plan.featured ? 'text-yellow-300' : 'text-orange-600'
                        }`}
                      >
                        {plan.audience}
                      </p>
                      <h3 className="font-display text-2xl font-extrabold tracking-tight">
                        {plan.name}
                      </h3>

                      {/* Price Display */}
                      <div className="pt-1">
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-display text-4xl font-extrabold tracking-tight tabular-nums">
                            {displayPrice}
                          </span>
                          <span
                            className={`text-sm font-medium ${
                              plan.featured ? 'text-blue-200' : 'text-slate-500'
                            }`}
                          >
                            / month
                          </span>
                        </div>
                        <p
                          className={`mt-1 text-xs font-medium tabular-nums ${
                            plan.featured ? 'text-amber-300' : 'text-blue-700'
                          }`}
                        >
                          {priceSubNote}
                        </p>
                      </div>

                      <p
                        className={`text-sm leading-relaxed ${
                          plan.featured ? 'text-blue-100' : 'text-slate-600'
                        }`}
                      >
                        {plan.headline}
                      </p>

                      <ul
                        className={`space-y-3 border-t pt-5 text-sm ${
                          plan.featured
                            ? 'border-blue-700 text-blue-50'
                            : 'border-blue-100 text-slate-700'
                        }`}
                      >
                        {plan.points.map((point) => (
                          <li key={point} className="flex items-start gap-2.5">
                            <Check
                              className={`mt-0.5 h-4 w-4 shrink-0 ${
                                plan.featured ? 'text-yellow-400' : 'text-blue-600'
                              }`}
                            />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => scrollToContact(planLabelForForm)}
                      className={`mt-8 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition-all duration-150 ${
                        plan.featured
                          ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-lg shadow-orange-600/30 hover:from-orange-400 hover:to-orange-500'
                          : 'border-2 border-blue-600 bg-white text-blue-700 hover:bg-blue-600 hover:text-white'
                      }`}
                    >
                      <span>{plan.cta}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>

            <p className="mt-6 text-center text-xs font-medium text-slate-500">
              7-day free trial onboarding · No credit card required to book a demo · Cancel anytime.
            </p>
          </div>
        </section>

        {/* 6. MID-PAGE CONVERSION CTA BANNER (Pure Blue → Orange with Yellow CTA) */}
        <section className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:py-16">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-700 via-blue-600 to-orange-500 px-6 py-10 text-white shadow-2xl shadow-blue-900/15 sm:px-12 sm:py-14">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-yellow-300/25 blur-3xl"
            />
            <div className="relative flex flex-col justify-between gap-8 lg:flex-row lg:items-center">
              <div className="max-w-2xl space-y-3">
                <p className="text-xs font-bold tracking-wide text-yellow-300">
                  Built to replace five separate creator tabs
                </p>
                <h2
                  className="font-display text-2xl font-extrabold tracking-tight sm:text-4xl"
                  style={{ textWrap: 'balance' }}
                >
                  Publish your next YouTube video in under 60 seconds.
                </h2>
                <p className="text-sm leading-relaxed text-blue-50 sm:text-base">
                  Schedule a free live setup call for your channel, or sign in with Google directly into TubeWave Studio.
                </p>
              </div>
              <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => scrollToContact()}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-yellow-400 px-6 py-3.5 text-sm font-extrabold text-blue-950 shadow-lg transition-colors duration-150 hover:bg-yellow-300"
                >
                  <span>Book Free Setup Call</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={onLoginClick}
                  className="inline-flex min-h-[48px] items-center justify-center whitespace-nowrap rounded-xl border border-white/40 bg-white/15 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur-xs transition-colors duration-150 hover:bg-white/25"
                >
                  {isUnlocked ? 'Open Studio' : 'Search Your Channels'}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 7. AGENCY & OAUTH VERIFICATION NOTE (Compact) */}
        <section id="team-access" className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:py-12">
          <div className="rounded-2xl border border-blue-200 bg-blue-50/40 p-5 sm:p-7">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-2xl space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-blue-900">
                  <Users className="h-4 w-4 shrink-0 text-blue-600" />
                  <span>Agency &amp; OAuth Verification Note — Team Access Without Sharing Passwords</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
                  Channel owners keep full account control: invite editors, managers, or agencies as <span className="font-semibold text-blue-950">Manager</span> or <span className="font-semibold text-blue-950">Editor</span> inside YouTube Studio Permissions or Google Brand Accounts. Each team member signs in with their own Google OAuth account—never your Google password or 2FA codes—and access can be revoked anytime in YouTube Studio or Google Security settings.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-blue-800">
                <span>Own Google Login per Member</span>
                <span aria-hidden="true" className="text-blue-300">·</span>
                <span>Zero Password Sharing</span>
                <span aria-hidden="true" className="text-blue-300">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('privacy')}
                  className="font-semibold text-blue-700 underline decoration-blue-300 underline-offset-4 transition-colors hover:text-orange-600 hover:decoration-orange-400"
                >
                  Privacy Policy
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 7.5. OUR PRODUCTS — Performance Marketing Ecosystem */}
        <section
          id="products"
          className="scroll-mt-16 border-t border-blue-100 bg-gradient-to-b from-blue-50/50 via-white to-amber-50/35"
        >
          <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:py-20">
            <div className="max-w-3xl space-y-3">
              <p className="text-xs font-semibold tracking-wide text-orange-600">
                Our Products Making differences
              </p>
              <h2
                className="font-display text-2xl font-extrabold tracking-tight text-blue-950 sm:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                An Ecosystem of Performance marketing & Brand Managements
              </h2>
              <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
                Alongside TubeWave Studio, our connected suite of growth and automation products helps businesses boost visibility, automate social publishing, and build lasting customer trust.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {ECOSYSTEM_PRODUCTS.map((product) => {
                const Icon = product.icon;
                return (
                  <article
                    key={product.name}
                    className={`flex flex-col justify-between rounded-2xl border border-blue-100 bg-white p-6 shadow-xs transition-all duration-200 hover:-translate-y-1 hover:shadow-xl hover:shadow-blue-900/5 sm:p-7 ${product.accentBorder}`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span
                          className={`inline-flex h-11 w-11 items-center justify-center rounded-xl shadow-xs ${product.accentBg}`}
                        >
                          <Icon className="h-5 w-5" />
                        </span>
                        <span className="font-mono text-xs font-bold tabular-nums text-slate-400">
                          {product.number}
                        </span>
                      </div>

                      <div className="space-y-1">
                        <h3 className="font-display text-xl font-extrabold text-blue-950">
                          {product.name}
                        </h3>
                        <p className={`text-xs font-semibold ${product.accentText}`}>
                          {product.subtitle}
                        </p>
                      </div>

                      <p className="text-sm leading-relaxed text-slate-600">
                        {product.description}
                      </p>

                      <ul className="space-y-2 border-t border-blue-100 pt-4 text-xs font-medium text-blue-950 sm:text-sm">
                        {product.points.map((point) => (
                          <li key={point} className="flex items-start gap-2">
                            <CheckCircle2
                              className={`mt-0.5 h-4 w-4 shrink-0 ${product.checkColor}`}
                            />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => scrollToContact(product.planLabel)}
                      className="mt-6 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border-2 border-blue-600 bg-white px-4 py-2.5 text-xs font-bold text-blue-700 transition-colors duration-150 hover:bg-blue-600 hover:text-white"
                    >
                      <span>{product.cta}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </article>
                );
              })}

              {/* 6th Balanced Ecosystem Bundle Card */}
              <article className="flex flex-col justify-between rounded-2xl border border-blue-700 bg-gradient-to-br from-blue-900 via-blue-800 to-blue-950 p-6 text-white shadow-xl shadow-blue-900/15 sm:p-7">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-yellow-400 text-blue-950 shadow-xs">
                      <Sparkles className="h-5 w-5" />
                    </span>
                    <span className="font-mono text-xs font-bold text-amber-300">
                      ALL-IN-ONE
                    </span>
                  </div>

                  <div className="space-y-1">
                    <h3 className="font-display text-xl font-extrabold text-white">
                      Full Growth Ecosystem
                    </h3>
                    <p className="text-xs font-semibold text-amber-300">
                      TubeWave + All 5 Products Together
                    </p>
                  </div>

                  <p className="text-sm leading-relaxed text-blue-100">
                    Get a personalized walkthrough of our complete digital marketing suite—from YouTube and Reels automation to Google Business, NFC Reviews, and Meta Ads.
                  </p>

                  <ul className="space-y-2 border-t border-blue-700/80 pt-4 text-xs font-medium text-blue-50 sm:text-sm">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-yellow-400" />
                      <span>Tailored bundle pricing for brands &amp; agencies</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-yellow-400" />
                      <span>Guided setup &amp; onboarding included</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-yellow-400" />
                      <span>Zero technical experience needed</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => scrollToContact('Full Ecosystem Suite (All Products)')}
                  className="mt-6 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-yellow-400 px-4 py-2.5 text-xs font-extrabold text-blue-950 shadow-md transition-colors duration-150 hover:bg-yellow-300"
                >
                  <span>Book Full Suite Demo</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </article>
            </div>
          </div>
        </section>

        {/* 8. PRIORITY DEMO & ENQUIRY FORM (Strictly Name, Number, Email ONLY — Pure Blue/Orange/Yellow) */}
        <section
          id="contact"
          className="relative mt-8 scroll-mt-16 overflow-hidden bg-gradient-to-br from-blue-800 via-blue-700 to-orange-600 py-12 text-white sm:py-20 lg:py-24"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-28 top-0 h-96 w-96 rounded-full bg-yellow-400/20 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-orange-400/20 blur-3xl"
          />

          <div className="relative mx-auto max-w-[1100px] px-4 sm:px-6">
            <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:items-center lg:gap-10">
              {/* Left Conversion Pitch (second on mobile, left on desktop) */}
              <div className="order-2 space-y-5 lg:order-1 lg:col-span-5">
                <p className="text-xs font-bold tracking-wide text-yellow-300">
                  Request Demo &amp; Pricing
                </p>
                <h2
                  className="font-display text-2xl font-extrabold tracking-tight sm:text-4xl"
                  style={{ textWrap: 'balance' }}
                >
                  Get TubeWave Studio for your YouTube channel
                </h2>
                <p className="text-sm leading-relaxed text-blue-50 sm:text-base">
                  Share your contact details and our team will reach out with a tailored demo, pricing, and instant studio onboarding.
                </p>

                <ul className="space-y-3 pt-2 text-sm text-white">
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-yellow-300" />
                    <span>15-minute live walkthrough built around your upload schedule</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-yellow-300" />
                    <span>Clear creator or multi-channel agency pricing upfront</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-yellow-300" />
                    <span>Direct setup support from the DMN Group, India team</span>
                  </li>
                </ul>

                <p className="pt-2 text-xs text-blue-100">
                  Prefer email? Write directly to{' '}
                  <a
                    href="mailto:impressionschoolsindia@gmail.com"
                    className="font-mono font-semibold text-yellow-300 underline underline-offset-2 hover:text-yellow-200"
                  >
                    impressionschoolsindia@gmail.com
                  </a>
                </p>
              </div>

              {/* High-Contrast White Form Card (first on mobile, right on desktop) */}
              <div className="order-1 w-full rounded-2xl border border-amber-200/70 bg-white p-5 text-blue-950 shadow-2xl shadow-blue-950/25 sm:p-9 lg:order-2 lg:col-span-7">
                {contactSuccess ? (
                  <div className="space-y-4 py-8 text-center">
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-orange-600">
                      <CheckCircle2 className="h-8 w-8" />
                    </div>
                    <h3 className="font-display text-2xl font-extrabold text-blue-950">
                      Enquiry Received
                    </h3>
                    <p className="mx-auto max-w-md text-sm leading-relaxed text-slate-600">
                      Thank you, <span className="font-bold text-blue-950">{contactName}</span>. Our onboarding team has received your details and will reach out shortly.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setContactSuccess(false);
                        setContactName('');
                        setContactNumber('');
                        setContactEmail('');
                      }}
                      className="mt-2 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-blue-600 px-6 py-2.5 text-xs font-bold text-white transition-colors hover:bg-blue-700"
                    >
                      Submit Another Enquiry
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleContactSubmit} className="space-y-5" noValidate>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 pb-4">
                      <div>
                        <h3 className="font-display text-lg font-extrabold text-blue-950">
                          Book Your Free Demo
                        </h3>
                        <p className="text-xs text-slate-500">
                          Takes 20 seconds · Just 3 fields
                        </p>
                      </div>
                      {selectedPlan && (
                        <div className="inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-blue-950">
                          <span>Selected: {selectedPlan}</span>
                          <button
                            type="button"
                            onClick={() => setSelectedPlan(null)}
                            aria-label="Clear selected plan"
                            className="text-orange-600 hover:text-orange-800"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {contactError && (
                      <div
                        role="alert"
                        className="rounded-xl border border-orange-300 bg-orange-50 px-4 py-3 text-xs font-medium text-orange-800"
                      >
                        {contactError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="contact-name"
                          className="block text-xs font-bold text-blue-950"
                        >
                          Name <span className="text-orange-600">*</span>
                        </label>
                        <div className="relative">
                          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-blue-500">
                            <User className="h-4 w-4" />
                          </div>
                          <input
                            ref={nameInputRef}
                            id="contact-name"
                            type="text"
                            required
                            autoComplete="name"
                            value={contactName}
                            onChange={(e) => setContactName(e.target.value)}
                            placeholder="e.g. Aarav Sharma"
                            className="w-full rounded-xl border border-blue-200 bg-blue-50/40 py-3 pr-4 pl-10 text-sm text-blue-950 placeholder-slate-400 transition-colors focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="contact-number"
                          className="block text-xs font-bold text-blue-950"
                        >
                          Number <span className="text-orange-600">*</span>
                        </label>
                        <div className="relative">
                          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-blue-500">
                            <Phone className="h-4 w-4" />
                          </div>
                          <input
                            id="contact-number"
                            type="tel"
                            required
                            autoComplete="tel"
                            value={contactNumber}
                            onChange={(e) => setContactNumber(e.target.value)}
                            placeholder="e.g. +91 98765 43210"
                            className="w-full rounded-xl border border-blue-200 bg-blue-50/40 py-3 pr-4 pl-10 text-sm text-blue-950 placeholder-slate-400 transition-colors focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="contact-email"
                        className="block text-xs font-bold text-blue-950"
                      >
                        Email <span className="text-orange-600">*</span>
                      </label>
                      <div className="relative">
                        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-blue-500">
                          <Mail className="h-4 w-4" />
                        </div>
                        <input
                          id="contact-email"
                          type="email"
                          required
                          autoComplete="email"
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          placeholder="e.g. creator@yourchannel.com"
                          className="w-full rounded-xl border border-blue-200 bg-blue-50/40 py-3 pr-4 pl-10 text-sm text-blue-950 placeholder-slate-400 transition-colors focus:border-blue-600 focus:bg-white focus:ring-2 focus:ring-blue-600/20 focus:outline-none"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={contactSubmitting}
                      className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 via-orange-600 to-blue-600 px-6 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-orange-500/25 transition-all duration-150 hover:opacity-95 disabled:opacity-60"
                    >
                      <span>
                        {contactSubmitting ? 'Sending Enquiry...' : 'Request Free Demo Now'}
                      </span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 9. CREATOR FAQ — Always-Visible Concise Answers */}
        <section id="faq" className="mx-auto max-w-[1100px] px-4 py-14 sm:px-6 lg:py-20">
          <div className="mx-auto max-w-2xl space-y-2 text-center">
            <p className="text-xs font-semibold tracking-wide text-blue-700">
              Common Questions
            </p>
            <h2
              className="font-display text-2xl font-extrabold tracking-tight text-blue-950 sm:text-3xl"
              style={{ textWrap: 'balance' }}
            >
              Clear answers on scheduling, Shorts fallback, SEO &amp; onboarding
            </h2>
          </div>

          <dl className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2">
            {FAQS.map((item) => (
              <div
                key={item.q}
                className="rounded-2xl border border-blue-100 bg-white p-6 transition-colors duration-150 hover:border-blue-200"
              >
                <dt className="font-display text-base font-bold text-blue-950">
                  {item.q}
                </dt>
                <dd className="mt-2.5 text-sm leading-relaxed text-slate-600">
                  {item.a}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <PublicFooter onNavigate={onNavigate} onLoginClick={onLoginClick} />
    </div>
  );
};
