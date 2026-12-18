import React, { useEffect, useState } from 'react';
import LazyVideo from './LazyVideo.jsx';
import {
  Play,
  Navigation,
  Clock,
  ArrowRight,
  Store,
  Bike,
  MessageSquareText,
  Layers,
  CreditCard,
  Radio,
  Search,
  ChevronDown,
  Zap,
  Package,
  ShieldCheck,
  Leaf,
  ShoppingCart,
  Users,
  Video,
  Image as ImageIcon,
} from 'lucide-react';

const HERO_PHRASES = [
  'express category leader',
  '11-minute dark-store',
  'artisan coffee hub',
  'neighbourhood pantry',
];

const MARQUEE_BRANDS = [
  'waynemart-atelier.in',
  'velvet-bakehouse.in',
  'care-apothecary.in',
  'coorg-roasters.in',
  'veda-a2dairy.in',
  'sahyadri-organics.in',
  'indiranagar-fresh.in',
  'koramangala-bakes.in',
];

const PLATFORM_TABS = [
  {
    id: 'storefront',
    title: 'Get a store built to sell',
    desc: 'Instant storefront with real-time stock, multi-variant packs, dynamic pricing, and mobile-first speed.',
    mp4: 'https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/754c02e12b6662ac89d12d1b72ab2ed6.mp4',
    webm: 'https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/0b657535c05e8828cf723c817de741fc.webm',
    poster: 'https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/b02da22517fcaf8e9d890e161ca6a728.webp?originalWidth=1134&originalHeight=680&width=760',
    icon: Store,
    badge: 'Storefront + Catalog',
  },
  {
    id: 'fulfillment',
    title: 'Fulfill & dispatch automatically',
    desc: 'Automated geospatial rider matching, countdown offer routing, and Socket.IO live GPS telemetry.',
    mp4: 'https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/b53487c4dc95e70fc3d3dfa9b735754c.mp4',
    webm: 'https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/45afeb4e97a6d998ebfefa8484f464d1.webm',
    poster: 'https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/1e3dbc1f6e934a8baa0cab388f225049.jpg?quality=100&originalWidth=740&originalHeight=464',
    icon: Radio,
    badge: 'Auto-Dispatch + Shipping',
  },
  {
    id: 'inventory',
    title: 'Control inventory in one place',
    desc: 'Atomic stock reservations, warehouse GRN receipts, low-stock alerts, and multi-branch transfers.',
    mp4: 'https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/39edd9df2f7ee95ade26d6ed314bfd15.mp4',
    webm: 'https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/33686ebe439d9d760c8d48636de64038.webm',
    poster: 'https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/bfbeae3284961d8d0602881269009777.jpg?originalWidth=1046&originalHeight=800',
    icon: Layers,
    badge: 'Atomic Inventory + WMS',
  },
];

const HERO_TRUST_PILLARS = [
  { icon: Zap, title: '11-Min Delivery', sub: 'Fresher. Faster.' },
  { icon: Package, title: 'Wide Assortment', sub: 'Groceries to Essentials' },
  { icon: ShieldCheck, title: 'Trusted & Safe', sub: 'Secure Payments' },
  { icon: Leaf, title: 'Sustainable', sub: 'For a Better Tomorrow' },
];

export function FullscreenVideoHero({
  coordsLabel,
  onDetectGps,
  featuredStore,
  stores,
  cart,
  onJumpToCatalog,
  onOpenCart,
  onOpenAuth,
}) {
  const [phraseIdx, setPhraseIdx] = useState(0);
  const [mountHeroVideo, setMountHeroVideo] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setPhraseIdx((p) => (p + 1) % HERO_PHRASES.length), 2800);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const conn = typeof navigator !== 'undefined' ? navigator.connection : null;
    if (conn?.saveData || conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g') {
      return;
    }
    let cancelled = false;
    let idleId = null;
    let timerId = null;

    const activate = () => {
      if (!cancelled) setMountHeroVideo(true);
    };

    const scheduleIdle = () => {
      if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
        idleId = window.requestIdleCallback(() => {
          timerId = setTimeout(activate, 2800);
        }, { timeout: 4200 });
      } else {
        timerId = setTimeout(activate, 3400);
      }
    };

    if (document.readyState === 'complete') {
      scheduleIdle();
    } else {
      window.addEventListener('load', scheduleIdle, { once: true });
    }

    const onInteract = () => {
      setTimeout(activate, 400);
    };
    window.addEventListener('pointerdown', onInteract, { once: true, passive: true });
    window.addEventListener('scroll', onInteract, { once: true, passive: true });

    return () => {
      cancelled = true;
      if (idleId && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleId);
      }
      if (timerId) clearTimeout(timerId);
      window.removeEventListener('load', scheduleIdle);
      window.removeEventListener('pointerdown', onInteract);
      window.removeEventListener('scroll', onInteract);
    };
  }, []);

  return (
    <section className="relative w-full min-h-[560px] sm:min-h-[650px] lg:min-h-[84vh] flex flex-col justify-between overflow-hidden text-white bg-[#130e0b]">
      <img
        src="https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=960&fm=webp&q=68"
        alt="Fresh Express Groceries"
        width={1280}
        height={720}
        fetchPriority="high"
        loading="eager"
        decoding="sync"
        className="absolute inset-0 w-full h-full object-cover scale-[1.02]"
      />
      {mountHeroVideo && (
        <video
          autoPlay
          loop
          muted
          playsInline
          preload="none"
          aria-hidden="true"
          poster="https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=960&fm=webp&q=68"
          className="absolute inset-0 w-full h-full object-cover scale-[1.01]"
        >
          <source src="https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/0c44df54c2ebe171f411d1e0450417fa.mp4" type="video/mp4" />
          <source src="https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/4ea4c67da04aea216ee972ec1b9bfb08.mp4" type="video/mp4" />
          <source src="https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/1449ae67a38590aa25a88fe1f3adfeed.mp4" type="video/mp4" />
        </video>
      )}

      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(95deg, rgba(16,12,10,0.88) 0%, rgba(22,16,13,0.68) 46%, rgba(16,12,10,0.28) 100%), linear-gradient(180deg, rgba(12,9,8,0.62) 0%, transparent 28%, rgba(12,9,8,0.72) 100%)',
        }}
      />

      <div className="h-20 sm:h-28 shrink-0" />

      <div className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 grid lg:grid-cols-12 gap-8 items-center my-auto">
        <div className="lg:col-span-9 space-y-5 min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="px-3.5 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-[#0f291c]/80 backdrop-blur-md border border-emerald-400/30 inline-flex items-center gap-1.5 max-w-full">
              <Zap className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> WAYNEMART INDIA QUICK COMMERCE
            </span>
            <button
              onClick={onDetectGps}
              className="px-3.5 py-2 min-h-[40px] rounded-full text-xs font-semibold bg-black/50 hover:bg-black/70 backdrop-blur-md border border-white/25 inline-flex items-center gap-1.5 cursor-pointer max-w-full"
            >
              <Navigation className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> <span className="truncate">{coordsLabel}</span>
            </button>
          </div>

          <div>
            <h1 className="fluid-hero-heading font-extrabold tracking-tight drop-shadow-lg">
              Be the next
              <span className="block h-[1.22em] overflow-hidden text-[#34d399] font-editorial italic font-bold">
                <span key={phraseIdx} className="block wm-phrase-in">
                  {HERO_PHRASES[phraseIdx]}
                </span>
              </span>
            </h1>

            <p className="text-sm sm:text-base text-white/90 max-w-xl mt-3 leading-relaxed drop-shadow">
              Dream big and order fast on WayneMart. Multi-store 11-minute grocery, artisan coffee &amp; essential delivery powered by atomic stock &amp; real-time dispatch.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 max-w-3xl">
            {HERO_TRUST_PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full border border-white/35 bg-black/35 backdrop-blur flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold leading-tight truncate">{item.title}</div>
                    <div className="text-[10px] text-white/75 truncate">{item.sub}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="h-8 shrink-0" />
    </section>
  );
}

export function ShopifyHeroSection({
  stores,
  searchQuery,
  onSearchChange,
  onJumpToCatalog,
  onSwitchPortal,
}) {
  const [activeTabIdx, setActiveTabIdx] = useState(0);
  const currentTab = PLATFORM_TABS[activeTabIdx];

  return (
    <div className="space-y-8">
      <section className="themed-card rounded-[28px] py-5 overflow-hidden space-y-3">
        <div className="px-6 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs sm:text-sm font-bold" style={{ color: 'var(--text-muted)' }}>
            Order everywhere you crave. Local dark stores, artisan bakehouses, and licensed wellness hubs.
          </p>
          <span className="text-[11px] font-extrabold uppercase tracking-wider px-3 py-1 rounded-full" style={{ backgroundColor: 'var(--bg-pill-soft)' }}>
            {stores.length} Active Local Partners
          </span>
        </div>
        <div className="overflow-hidden border-y py-3" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="animate-marquee gap-8 items-center text-sm font-extrabold tracking-wide opacity-75">
            {[...MARQUEE_BRANDS, ...MARQUEE_BRANDS].map((brand, idx) => (
              <span key={idx} className="whitespace-nowrap px-4 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--botanical)' }} />
                {brand}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="grid lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-6 themed-surface rounded-[28px] sm:rounded-[30px] p-5 sm:p-8 flex flex-col justify-between space-y-5 min-w-0">
          <div>
            <span
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold text-white mb-3"
              style={{ backgroundColor: 'var(--bg-accent)' }}
            >
              <MessageSquareText className="w-3.5 h-3.5" /> Conversational Quick Search
            </span>
            <h2 className="font-editorial text-3xl sm:text-4xl font-bold leading-tight">
              Your cravings have entered the chat
            </h2>
            <p className="text-xs sm:text-sm mt-2 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Type natural phrases like &ldquo;snacks under 100&rdquo;, &ldquo;cold brew&rdquo;, or &ldquo;organic avocado&rdquo; — our catalog filters live across nearby dark stores.
            </p>
          </div>

          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-4 top-3.5 opacity-55" />
              <input
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Ask WayneMart: e.g. 'snacks under 100' or 'croissant'..."
                className="w-full pl-11 pr-4 py-3 rounded-full text-sm border outline-none shadow-sm"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {['snacks under 100', 'cold brew', 'croissant', 'milk', 'serum'].map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => {
                    onSearchChange(prompt);
                    onJumpToCatalog();
                  }}
                  className="px-3 py-1.5 rounded-full text-[11px] font-bold border hover:opacity-85 cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
                >
                  “{prompt}”
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-[30px] overflow-hidden relative min-h-[280px] shadow-xl border border-white/15 bg-black">
          <LazyVideo
            poster="https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/59ee2f1c4ee7318b33100d4bf6685cca.png?originalWidth=960&originalHeight=800&format=webp"
            className="w-full h-full object-cover"
            sources={[
              { src: 'https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/297a585daeef11b9368ee3f8f06c6ffd.webm', type: 'video/webm' },
              { src: 'https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/66fdd68b91e6376507fbea99e7fc153f.mp4', type: 'video/mp4' },
            ]}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent flex items-end p-5">
            <div className="text-white flex items-center justify-between w-full">
              <div>
                <div className="text-[11px] uppercase tracking-widest opacity-80">Instant Agentic Storefronts</div>
                <div className="font-bold text-sm">Discover • Add to Bag • Checkout in Seconds</div>
              </div>
              <span className="w-9 h-9 rounded-full bg-white/20 backdrop-blur flex items-center justify-center">
                <Play className="w-4 h-4 fill-white" />
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-[28px] sm:rounded-[34px] p-5 sm:p-8 text-white shadow-2xl space-y-6" style={{ backgroundColor: 'var(--bg-noir)' }}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-[11px] uppercase tracking-widest text-emerald-300 font-bold">
              Unified Express Commerce
            </span>
            <h2 className="font-editorial text-3xl sm:text-5xl font-bold mt-1 leading-tight">
              Show up everywhere. Without going anywhere.
            </h2>
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-5 space-y-3">
            {PLATFORM_TABS.map((t, idx) => {
              const Icon = t.icon;
              const active = idx === activeTabIdx;
              return (
                <button
                  key={t.id}
                  onClick={() => setActiveTabIdx(idx)}
                  className="w-full text-left p-4 rounded-3xl border transition-all cursor-pointer"
                  style={{
                    backgroundColor: active ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.03)',
                    borderColor: active ? 'rgba(110, 231, 183, 0.55)' : 'rgba(255,255,255,0.1)',
                  }}
                >
                  <div className="flex items-center gap-2.5 font-bold text-sm">
                    <Icon className="w-4 h-4 text-emerald-300" />
                    {t.title}
                  </div>
                  <p className="text-xs text-white/70 mt-1.5 leading-relaxed">{t.desc}</p>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7">
            <div
              key={currentTab.id}
              className="wm-fade-up rounded-[28px] overflow-hidden border border-white/15 relative bg-black aspect-[16/10]"
            >
              <LazyVideo
                key={currentTab.mp4}
                poster={currentTab.poster}
                className="w-full h-full object-cover"
                sources={[
                  { src: currentTab.webm, type: 'video/webm' },
                  { src: currentTab.mp4, type: 'video/mp4' },
                ]}
              />
              <div className="absolute top-4 left-4 px-3 py-1 rounded-full text-[11px] font-bold bg-black/70 backdrop-blur border border-white/20 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-emerald-300" /> {currentTab.badge}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
