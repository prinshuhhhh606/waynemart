import React from 'react';
import { ArrowRight, Navigation, Zap } from 'lucide-react';
import heroQuickCommerceImg from '../assets/blinkit-hero-quickcommerce.jpg';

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

export function FullscreenVideoHero({
  coordsLabel,
  onDetectGps,
  onJumpToCatalog,
}) {
  return (
    <section
      aria-label="Quick Commerce Hero Banner"
      className="relative w-full rounded-[24px] sm:rounded-[30px] overflow-hidden text-white shadow-2xl border border-emerald-950/20"
      style={{ backgroundColor: '#0c582b' }}
    >
      <img
        src={heroQuickCommerceImg}
        alt="Fresh quick commerce groceries and daily essentials"
        width={1280}
        height={720}
        fetchPriority="high"
        loading="eager"
        decoding="sync"
        className="hidden sm:block absolute inset-0 w-full h-full object-cover object-right"
      />
      <div
        className="hidden sm:block absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(95deg, #0b5128 0%, rgba(11, 81, 40, 0.96) 40%, rgba(11, 81, 40, 0.45) 66%, transparent 90%)',
        }}
      />

      <div className="relative z-10 px-5 sm:px-10 py-6 sm:py-10 lg:py-12 grid sm:grid-cols-12 items-center gap-5 min-h-0 sm:min-h-[300px] lg:min-h-[340px]">
        <div className="sm:col-span-7 lg:col-span-6 space-y-3.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-white/15 border border-white/20 backdrop-blur-sm">
              <Zap className="w-3.5 h-3.5 text-lime-300 shrink-0" /> 11-Minute Quick Delivery
            </span>
            <button
              type="button"
              onClick={onDetectGps}
              className="px-3 py-1 rounded-full text-[11px] font-semibold bg-black/25 hover:bg-black/40 border border-white/25 inline-flex items-center gap-1.5 cursor-pointer max-w-full"
            >
              <Navigation className="w-3 h-3 text-lime-300 shrink-0" />
              <span className="truncate">{coordsLabel}</span>
            </button>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-[3rem] font-extrabold tracking-tight leading-[1.08] drop-shadow-sm">
            Stock up on fresh groceries &amp; daily essentials
          </h1>

          <p className="text-xs sm:text-sm text-white/90 max-w-md leading-relaxed">
            Vegetables, fruits, milk, bakery &amp; everyday pantry staples delivered in minutes from nearby verified stores.
          </p>

          <div className="pt-1">
            <button
              type="button"
              onClick={onJumpToCatalog}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-[#0b4f26] hover:bg-lime-100 text-xs sm:text-sm font-extrabold shadow-lg transition-colors cursor-pointer"
            >
              <span>Shop Now</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="sm:hidden relative h-44 w-full overflow-hidden">
        <img
          src={heroQuickCommerceImg}
          alt="Fresh quick commerce groceries"
          width={640}
          height={360}
          fetchPriority="high"
          loading="eager"
          decoding="sync"
          className="w-full h-full object-cover object-[75%_center]"
        />
        <div
          className="absolute inset-x-0 top-0 h-10 pointer-events-none"
          style={{ background: 'linear-gradient(180deg, #0c582b 0%, transparent 100%)' }}
        />
      </div>
    </section>
  );
}

export function ShopifyHeroSection({ stores }) {
  return (
    <div className="space-y-8">
      <section className="themed-card rounded-[28px] py-5 overflow-hidden space-y-3">
        <div className="px-6 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs sm:text-sm font-bold" style={{ color: 'var(--text-muted)' }}>
            Order everywhere you crave. Local grocery hubs, artisan bakehouses, and licensed wellness stores.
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
    </div>
  );
}
