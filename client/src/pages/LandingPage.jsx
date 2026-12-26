import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, Pause, ArrowRight, Check, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import LogoMark from '../components/LogoMark';

const SHOWCASE_ADS = [
  {
    id: 'lumiere-serum',
    brand: 'Lumière Skin',
    title: 'Morning vitamin C routine',
    type: 'video',
    ratio: '9:16',
    duration: '0:08',
    durationSeconds: 8,
    prompt:
      'Sunlit bathroom unboxing of a frosted-glass vitamin C serum dropper bottle. Handheld smartphone framing with a 2-second hook on glowing skin, slow texture close-up, and natural warm morning voiceover.',
    image:
      'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=720&h=1280&q=85',
  },
  {
    id: 'kanso-matcha',
    brand: 'Kanso Tea',
    title: 'Iced oat matcha pour',
    type: 'video',
    ratio: '9:16',
    duration: '0:12',
    durationSeconds: 12,
    prompt:
      'Handheld kitchen reel pouring vibrant ceremonial matcha over iced oat milk in a clear glass tumbler. Crisp ice-clinking ambient audio, warm morning window shadows, cozy creator pacing.',
    image:
      'https://images.unsplash.com/photo-1515823064-d6e0c04616a7?auto=format&fit=crop&w=720&h=1280&q=85',
  },
  {
    id: 'sable-watch',
    brand: 'Sable Goods',
    title: 'Desk flat-lay drop',
    type: 'image',
    ratio: '9:16',
    duration: 'Still',
    durationSeconds: null,
    prompt:
      'Minimalist editorial smartphone photograph of a sleek everyday wristwatch on a clean neutral surface with soft natural directional light. Crisp composition ready for Instagram Stories.',
    image:
      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=720&h=1280&q=85',
  },
  {
    id: 'velour-lip',
    brand: 'Maison Velour',
    title: 'Golden-hour shade check',
    type: 'video',
    ratio: '9:16',
    duration: '0:10',
    durationSeconds: 10,
    prompt:
      'Candid golden-hour vanity shot showcasing luxury cosmetics packaging and smooth swatch reveal. Fast TikTok-native jump cuts, honest creator tone, and warm ambient room audio.',
    image:
      'https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=720&h=1280&q=85',
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Upload your product',
    description:
      'Drop in a clear photo from your camera roll or describe the shot in plain words. Packaging and colors stay true.',
  },
  {
    step: '02',
    title: 'Choose a creator hook',
    description:
      'Switch between video or still ads, pick 9:16, 16:9, or 1:1, and dial in pacing from three to fifteen seconds.',
  },
  {
    step: '03',
    title: 'Export for TikTok & Reels',
    description:
      'Download finished clips with natural sound and clean stills ready to publish across your paid social channels.',
  },
];

const PRICING_TIERS = [
  {
    name: 'Starter',
    price: '$0',
    cadence: 'forever',
    credits: '10 credits',
    description: 'Try the studio and publish your first test creatives.',
    features: ['2 short video ads or 10 stills', '9:16, 16:9, and 1:1 formats', 'Full download rights'],
    cta: 'Start creating',
    featured: false,
  },
  {
    name: 'Creator',
    price: '$29',
    cadence: 'per month',
    credits: '120 credits',
    description: 'Built for solo founders and lean growth teams shipping weekly.',
    features: ['Up to 24 video ads per month', 'Product photo matching', 'Automatic refunds on failed renders'],
    cta: 'Start creating',
    featured: true,
  },
  {
    name: 'Studio',
    price: '$79',
    cadence: 'per month',
    credits: '400 credits',
    description: 'High-volume creative testing for brands and agencies.',
    features: ['Up to 80 video ads per month', 'Priority rendering queue', 'Dedicated workspace history'],
    cta: 'Start creating',
    featured: false,
  },
];

export default function LandingPage() {
  const navigate = useNavigate();
  const { enableDemoMode, isAuthenticated, clerkEnabled } = useApp();
  const [selectedAd, setSelectedAd] = useState(null);
  const [isPlayingPreview, setIsPlayingPreview] = useState(true);
  const [videoFailed, setVideoFailed] = useState(false);

  // Close showcase modal cleanly on Escape and lock background scroll while open.
  useEffect(() => {
    if (!selectedAd) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setSelectedAd(null);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedAd]);

  const openAdPreview = (ad) => {
    setVideoFailed(false);
    setIsPlayingPreview(true);
    setSelectedAd(ad);
  };

  const handleStart = ({ prompt = '', type = '', aspectRatio = '', duration = '' } = {}) => {
    if (!isAuthenticated) {
      enableDemoMode();
    }
    const params = new URLSearchParams();
    if (prompt) params.set('prompt', prompt);
    if (type) params.set('type', type);
    if (aspectRatio) params.set('aspectRatio', aspectRatio);
    if (duration) params.set('duration', String(duration));
    const query = params.toString();
    navigate(query ? `/dashboard?${query}` : '/dashboard');
  };

  return (
    <div className="relative">
      {/* Centered Glass Hero */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-20 sm:px-6 lg:pt-28 lg:pb-20">
        <div className="mx-auto max-w-3xl text-center">
          <h1 className="font-display text-[2.6rem] font-semibold leading-[1.06] tracking-tight text-[#F4F4F5] sm:text-6xl lg:text-[4.25rem]">
            Make product ads that look filmed on a phone.
          </h1>

          <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-[#A1A1AA] sm:text-[1.125rem]">
            Drop a product photo, pick a style, and get ready-to-post vertical video ads in seconds.
          </p>

          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => handleStart()}
              className="btn-primary inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full px-7 py-3 text-[14px] font-semibold"
            >
              Start creating
              <ArrowRight className="h-4 w-4" />
            </button>

            <a
              href="#examples"
              className="glass-button inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full px-6 py-3 text-[14px] font-medium"
            >
              See examples
            </a>
          </div>
        </div>
      </section>

      {/* Interactive Product Showcase — Right Below the Fold */}
      <section id="examples" className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
        <div className="glass rounded-[28px] p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between px-1">
            <p className="text-[12px] font-medium text-zinc-400">
              Made in AdPulse
            </p>
            <p className="text-[12px] text-zinc-500">
              Click any card to preview
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {SHOWCASE_ADS.map((ad) => (
              <button
                key={ad.id}
                type="button"
                onClick={() => openAdPreview(ad)}
                aria-label={`Preview ${ad.brand} — ${ad.title}`}
                className="group relative aspect-[9/16] cursor-pointer overflow-hidden rounded-2xl border border-white/[0.09] bg-zinc-950 text-left transition duration-300 hover:-translate-y-1 hover:border-white/[0.22] focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
              >
                <img
                  src={ad.image}
                  alt={`${ad.brand} — ${ad.title}`}
                  className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                  loading="eager"
                />

                {/* Soft legibility vignette */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-black/25" />

                {/* Top pill badges */}
                <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
                  <span className="rounded-full border border-white/15 bg-black/45 px-2.5 py-0.5 text-[11px] font-medium text-zinc-100 backdrop-blur-md">
                    {ad.ratio}
                  </span>
                  <span className="rounded-full border border-white/15 bg-black/45 px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-zinc-100 backdrop-blur-md">
                    {ad.duration}
                  </span>
                </div>

                {/* Center frosted play control for video cards */}
                {ad.type === 'video' && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/25 bg-black/35 text-white backdrop-blur-xl transition duration-300 group-hover:scale-110 group-hover:bg-white group-hover:text-zinc-950">
                      <Play className="h-4 w-4 fill-current translate-x-[1px]" />
                    </span>
                  </div>
                )}

                {/* Bottom product info */}
                <div className="absolute inset-x-3 bottom-3">
                  <p className="text-[11px] font-medium text-zinc-300/90">{ad.brand}</p>
                  <p className="mt-0.5 text-[13px] font-semibold leading-snug text-white">
                    {ad.title}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Clean 3-Step Strip */}
      <section className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
        <div className="mb-10 max-w-lg">
          <h2 className="font-display text-3xl font-semibold tracking-tight text-[#F4F4F5] sm:text-4xl">
            From product photo to post-ready ad.
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {HOW_IT_WORKS.map((item) => (
            <div key={item.step} className="glass rounded-3xl p-6 sm:p-7">
              <span className="text-[12px] font-medium tabular-nums text-zinc-500">
                {item.step}
              </span>
              <h3 className="mt-4 text-[17px] font-semibold tracking-tight text-white">
                {item.title}
              </h3>
              <p className="mt-2 text-[14px] leading-relaxed text-[#A1A1AA]">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
        <div className="mb-10 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-display text-3xl font-semibold tracking-tight text-[#F4F4F5] sm:text-4xl">
              Simple credit pricing.
            </h2>
            <p className="mt-2 text-[15px] text-[#A1A1AA]">
              5 credits per video ad. 1 credit per still. Failed renders are always refunded.
            </p>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {PRICING_TIERS.map((tier) => (
            <div
              key={tier.name}
              className={`flex flex-col justify-between rounded-3xl p-7 ${
                tier.featured
                  ? 'glass-strong border-white/[0.18]'
                  : 'glass'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-[16px] font-semibold text-white">{tier.name}</h3>
                  <span className="rounded-full border border-white/[0.10] bg-white/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-zinc-300">
                    {tier.credits}
                  </span>
                </div>

                <div className="mt-5 flex items-baseline gap-2">
                  <span className="font-display text-4xl font-semibold tracking-tight text-white">
                    {tier.price}
                  </span>
                  <span className="text-[13px] text-zinc-500">{tier.cadence}</span>
                </div>

                <p className="mt-3 text-[13px] leading-relaxed text-[#A1A1AA]">
                  {tier.description}
                </p>

                <ul className="mt-6 space-y-2.5 border-t border-white/[0.07] pt-6">
                  {tier.features.map((feat) => (
                    <li key={feat} className="flex items-center gap-2.5 text-[13px] text-zinc-300">
                      <Check className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => (clerkEnabled && !isAuthenticated && tier.name !== 'Starter' ? navigate('/sign-up') : handleStart())}
                className={`mt-8 w-full rounded-full py-2.5 text-[13px] font-semibold transition ${
                  tier.featured ? 'btn-primary' : 'glass-button'
                }`}
              >
                {tier.cta}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Quiet Closing Footer */}
      <footer className="border-t border-white/[0.07]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-10 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2.5">
            <LogoMark className="h-6 w-6" />
            <span className="text-[14px] font-semibold text-white">AdPulse</span>
          </div>
          <p className="text-[12px] text-zinc-500">
            Product ads made fast. © {new Date().getFullYear()} AdPulse.
          </p>
        </div>
      </footer>

      {/* Showcase Preview Modal */}
      {selectedAd && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${selectedAd.brand} — ${selectedAd.title}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
          onClick={() => setSelectedAd(null)}
        >
          <div
            className="relative grid w-full max-w-3xl overflow-hidden rounded-3xl border border-white/10 bg-white/[0.06] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12),0_32px_80px_-20px_rgba(0,0,0,0.85)] backdrop-blur-2xl md:grid-cols-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedAd(null)}
              aria-label="Close preview"
              className="absolute right-4 top-4 z-20 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-black/50 text-zinc-200 backdrop-blur-xl transition hover:bg-black/75 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Vertical 9:16 Preview Stage */}
            <div className="relative aspect-[9/16] max-h-[75vh] w-full overflow-hidden bg-zinc-950">
              {selectedAd.type === 'video' && selectedAd.videoUrl && !videoFailed ? (
                <video
                  src={selectedAd.videoUrl}
                  poster={selectedAd.image}
                  controls
                  autoPlay
                  loop
                  muted
                  playsInline
                  onError={() => setVideoFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <>
                  <img
                    src={selectedAd.image}
                    alt={`${selectedAd.brand} — ${selectedAd.title}`}
                    className={`h-full w-full object-cover ${
                      selectedAd.type === 'video'
                        ? `animate-kenburns ${isPlayingPreview ? '' : 'animate-kenburns-paused'}`
                        : ''
                    }`}
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/25" />

                  {selectedAd.type === 'video' && (
                    <>
                      {/* Play / Pause Toggle */}
                      <button
                        type="button"
                        onClick={() => setIsPlayingPreview((prev) => !prev)}
                        aria-label={isPlayingPreview ? 'Pause preview' : 'Play preview'}
                        className="absolute bottom-5 left-4 z-10 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-black/45 px-3 py-1.5 text-[11px] font-medium text-white backdrop-blur-xl transition hover:bg-black/70"
                      >
                        {isPlayingPreview ? (
                          <>
                            <Pause className="h-3 w-3 fill-current" />
                            Playing preview
                          </>
                        ) : (
                          <>
                            <Play className="h-3 w-3 fill-current" />
                            Paused
                          </>
                        )}
                      </button>

                      {/* Animated looping timeline bar */}
                      <div className="pointer-events-none absolute inset-x-4 bottom-2.5 h-1 overflow-hidden rounded-full bg-white/20">
                        <div
                          className="h-full w-full bg-white animate-preview-progress"
                          style={{
                            animationDuration: `${selectedAd.durationSeconds || 8}s`,
                            animationPlayState: isPlayingPreview ? 'running' : 'paused',
                          }}
                        />
                      </div>
                    </>
                  )}
                </>
              )}
            </div>

            {/* Ad Details & Studio Shortcut */}
            <div className="flex flex-col justify-between p-6 sm:p-8 bg-zinc-950/60">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12px] font-medium text-zinc-300">
                    {selectedAd.brand}
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-zinc-200">
                    {selectedAd.ratio}
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-zinc-200">
                    {selectedAd.duration}
                  </span>
                </div>

                <h3 className="mt-3 font-display text-2xl font-semibold tracking-tight text-white">
                  {selectedAd.title}
                </h3>

                <div className="mt-6">
                  <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    Prompt used
                  </p>
                  <p className="rounded-2xl border border-white/[0.08] bg-white/[0.04] p-4 text-[13px] leading-relaxed text-zinc-200">
                    {selectedAd.prompt}
                  </p>
                </div>
              </div>

              <div className="mt-8 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const ad = selectedAd;
                    setSelectedAd(null);
                    handleStart({
                      prompt: ad.prompt,
                      type: ad.type,
                      aspectRatio: ad.ratio,
                      duration: ad.durationSeconds || '',
                    });
                  }}
                  className="btn-primary inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full py-3 text-[13px] font-semibold"
                >
                  Use this prompt in Studio
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedAd(null)}
                  className="glass-button w-full cursor-pointer rounded-full py-2.5 text-[13px] font-medium"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
