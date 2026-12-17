import React from 'react';
import { motion } from 'framer-motion';
import { Leaf, Clock, Heart, PackageCheck, ArrowUpRight, Sparkles, ShieldCheck, Bike, Store } from 'lucide-react';
import { PortalTarget } from './AuthModal';

interface Props {
  onSwitchPortal: (portal: PortalTarget) => void;
  onSelectCategory?: (category: string) => void;
  onScrollTop?: () => void;
}

const STEPS = [
  {
    num: '01',
    title: 'DETECT LOCATION',
    desc: 'Pin your doorstep GPS to unlock local dark stores & artisan bakers within minutes.',
    img: 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=500&q=80',
  },
  {
    num: '02',
    title: 'CURATE BASKET',
    desc: 'Mix organic produce, cold brews, bakery & OTC wellness across multiple stores cleanly.',
    img: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=500&q=80',
  },
  {
    num: '03',
    title: 'EXPRESS PACKING',
    desc: 'Stores pack fresh to order while our dispatch engine locks the nearest EV rider.',
    img: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=500&q=80',
  },
  {
    num: '04',
    title: 'DOORSTEP OTP DROP',
    desc: 'Track live rider telemetry on Socket.IO and verify secure delivery via instant OTP.',
    img: 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=500&q=80',
  },
];

const PILLARS = [
  { icon: Leaf, title: '100% Farm-Fresh', sub: 'Cold-chain & daily harvest' },
  { icon: Clock, title: '11-Min Dispatch', sub: 'Automated nearest-rider AI' },
  { icon: Heart, title: 'Curated Hubs', sub: 'Local artisans & pharmacies' },
  { icon: PackageCheck, title: 'Verified Drop', sub: 'Contactless & OTP protected' },
];

export function EditorialFooter({ onSwitchPortal, onSelectCategory, onScrollTop }: Props) {
  return (
    <footer className="mt-12 space-y-10">
      {/* 1. Dark Espresso / Burgundy Manifesto Banner with Floating Tilted Pills (from Reference 1) */}
      <motion.section
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.55 }}
        className="relative rounded-[34px] px-6 py-12 sm:py-16 text-center text-white overflow-hidden shadow-2xl"
        style={{ backgroundColor: 'var(--bg-nav)' }}
      >
        <div
          className="hidden sm:inline-block absolute left-8 top-7 -rotate-12 px-4 py-1 rounded-full text-[11px] font-bold tracking-widest uppercase border border-white/30 text-white/85"
        >
          FRESH
        </div>
        <div
          className="hidden sm:inline-block absolute left-10 bottom-7 rotate-6 px-4 py-1 rounded-full text-[11px] font-bold tracking-widest uppercase border border-white/30 text-white/85"
        >
          11 MINUTES
        </div>
        <div
          className="hidden sm:inline-block absolute right-8 top-7 rotate-12 px-4 py-1 rounded-full text-[11px] font-bold tracking-widest uppercase border border-white/30 text-white/85"
        >
          ORGANIC
        </div>
        <div
          className="hidden sm:inline-block absolute right-10 bottom-7 -rotate-6 px-4 py-1 rounded-full text-[11px] font-bold tracking-widest uppercase border border-white/30 text-white/85"
        >
          ARTISANAL
        </div>

        <Heart className="w-5 h-5 mx-auto mb-3 opacity-80" />
        <h2 className="font-editorial text-2xl sm:text-4xl font-bold max-w-2xl mx-auto leading-tight tracking-wide uppercase">
          Some everyday cravings deserve craft — and never have to wait.
        </h2>
        <p className="text-xs sm:text-sm opacity-75 mt-2.5 max-w-lg mx-auto">
          From dawn A2 milk & sourdough loaves to midnight cold brews and essentials, WayneMart connects neighbourhood stores in real time.
        </p>
      </motion.section>

      {/* 2. Four-Step Numbered Editorial Showcase (01 / 02 / 03 / 04 from Reference 1) */}
      <section className="space-y-4">
        <div className="flex items-center gap-3">
          <span
            className="w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0"
            style={{ backgroundColor: 'var(--bg-accent)' }}
          >
            <Sparkles className="w-4 h-4" />
          </span>
          <h3 className="font-editorial text-2xl sm:text-3xl font-bold uppercase tracking-wide">
            Effortless in Four Steps
          </h3>
          <div className="flex-1 h-px" style={{ backgroundColor: 'var(--border-subtle)' }} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-2">
          {STEPS.map((st, idx) => (
            <motion.div
              key={st.num}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: idx * 0.08 }}
              whileHover={{ y: -4 }}
              className="relative group"
            >
              <div className="relative rounded-[24px] overflow-hidden shadow-md">
                <img
                  src={st.img}
                  alt={st.title}
                  className="w-full h-40 object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <span
                  className="absolute top-3 left-3 w-9 h-9 rounded-full flex items-center justify-center text-xs font-extrabold text-white shadow-lg border border-white/25"
                  style={{ backgroundColor: 'var(--bg-accent)' }}
                >
                  {st.num}
                </span>
              </div>
              <h4 className="font-extrabold text-xs tracking-wider uppercase mt-3">{st.title}</h4>
              <p className="text-[11px] leading-relaxed mt-1" style={{ color: 'var(--text-muted)' }}>
                {st.desc}
              </p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* 3. Signature Grid-Line Framed Editorial Footer (modeled directly on pin_footer.jpg) */}
      <section
        className="rounded-[32px] overflow-hidden border shadow-2xl"
        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
      >
        {/* Upper Bento Row: Giant Stacked Wordmark Left + 4 Hairline-Divided Pillar Cells Right */}
        <div className="grid lg:grid-cols-12 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <div
            className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between border-b lg:border-b-0 lg:border-r"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="font-extrabold tracking-tight leading-[0.86] uppercase text-4xl sm:text-5xl xl:text-[54px]" style={{ color: 'var(--bg-accent)' }}>
              WAYNEMART
              <br />
              FRESH TODAY
            </div>
            <p className="text-xs mt-4 max-w-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Multi-vendor, multi-city quick commerce engineered for neighbourhood speed, transparent farm-to-door pricing, and verified fulfilment.
            </p>
          </div>

          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4">
            {PILLARS.map((pil, idx) => {
              const Icon = pil.icon;
              return (
                <div
                  key={pil.title}
                  className={`p-5 flex flex-col items-center justify-center text-center gap-3 ${
                    idx < 3 ? 'border-b sm:border-b-0 sm:border-r' : ''
                  }`}
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div
                    className="w-12 h-12 rounded-full border flex items-center justify-center"
                    style={{ borderColor: 'var(--bg-accent)', color: 'var(--bg-accent)', backgroundColor: 'var(--bg-card)' }}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wide">{pil.title}</div>
                    <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {pil.sub}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Middle Navigation & Portals Row */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 p-6 sm:p-8 text-xs border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="space-y-2">
            <div className="font-extrabold uppercase tracking-wider text-[11px]" style={{ color: 'var(--bg-accent)' }}>
              Quick Aisles
            </div>
            {['Groceries', 'Fruits & Vegetables', 'Dairy & Bakery', 'Snacks & Beverages', 'Personal Care', 'Medicines'].map((cat) => (
              <button
                key={cat}
                onClick={() => {
                  onSelectCategory?.(cat);
                  onScrollTop?.();
                }}
                className="block text-left opacity-80 hover:opacity-100 hover:underline cursor-pointer"
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <div className="font-extrabold uppercase tracking-wider text-[11px]" style={{ color: 'var(--bg-accent)' }}>
              Platform Portals
            </div>
            {[
              { id: 'customer' as const, label: 'Customer Storefront', icon: Sparkles },
              { id: 'seller' as const, label: 'Seller & Dark-Store Hub', icon: Store },
              { id: 'delivery' as const, label: 'Delivery Partner App', icon: Bike },
              { id: 'admin' as const, label: 'Enterprise Admin Console', icon: ShieldCheck },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onSwitchPortal(item.id);
                    onScrollTop?.();
                  }}
                  className="flex items-center gap-1.5 opacity-80 hover:opacity-100 hover:underline cursor-pointer"
                >
                  <Icon className="w-3.5 h-3.5" /> {item.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-2">
            <div className="font-extrabold uppercase tracking-wider text-[11px]" style={{ color: 'var(--bg-accent)' }}>
              Service Clusters
            </div>
            <p className="opacity-80">Indiranagar 100ft Cluster (560038)</p>
            <p className="opacity-80">Koramangala & HSR Cluster (560034)</p>
            <p className="opacity-80">Bandra West Hub • Express Zone</p>
            <p className="opacity-70 text-[11px] pt-1">Open Daily • 07:00 AM – 11:30 PM</p>
          </div>

          <div className="space-y-3">
            <div className="font-extrabold uppercase tracking-wider text-[11px]" style={{ color: 'var(--bg-accent)' }}>
              Direct Concierge
            </div>
            <p className="opacity-80 leading-relaxed">
              Live order support, instant GST invoices, and 24/7 dispatch escalation.
            </p>
            <button
              onClick={() => onScrollTop?.()}
              className="px-4 py-2 rounded-full text-xs font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: 'var(--bg-noir)' }}
            >
              Back to Top <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Bottom Copyright Strip */}
        <div className="px-6 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          <span>© 2026 WayneMart Quick Commerce Enterprise Platform. All rights reserved.</span>
          <span>Real-time Dispatch • Socket.IO Telemetry • Mocha & Velvet Editions</span>
        </div>
      </section>
    </footer>
  );
}
