import React from 'react';
import { motion } from 'framer-motion';
import {
  Globe2,
  Cpu,
  ShieldCheck,
  Zap,
  ArrowUpRight,
  CheckCircle2,
  MapPin,
  Store,
  Bike,
  Lock,
} from 'lucide-react';
import { PortalTarget } from './AuthModal';

interface Props {
  onSwitchPortal: (portal: PortalTarget) => void;
  onJumpToCatalog: () => void;
  onOpenAuth: () => void;
}

const BENTO_ROLES: Array<{
  title: string;
  subtitle: string;
  quote: string;
  img: string;
  portal: PortalTarget;
}> = [
  {
    title: 'Get started fast',
    subtitle: 'Local Sellers & Dark Stores',
    quote: 'Onboard your store with GST/FSSAI docs, import CSV catalogs, and receive instant express orders.',
    img: 'https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/a420720ef25dc8a2fe3a9331c68ef6a9.jpg?originalWidth=916&originalHeight=600',
    portal: 'seller',
  },
  {
    title: 'Deliver with precision',
    subtitle: 'Mobile-First Rider Fleet',
    quote: 'Smart geospatial batching, acceptance countdowns, pickup/drop OTP, and live wallet settlements.',
    img: 'https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/22f0b7bb3db0778cddc07b921c57434b.jpg?originalWidth=916&originalHeight=600',
    portal: 'delivery',
  },
  {
    title: 'Raise the operational bar',
    subtitle: 'Enterprise Admin Command',
    quote: 'Monitor GMV vs Net Revenue, override dispatch queues, audit stock ledgers, and manage multi-city zones.',
    img: 'https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/f857190a577f2873635fe3e045dec233.png?originalWidth=916&originalHeight=600',
    portal: 'admin',
  },
];

const LAUNCH_CARDS = [
  {
    step: '01',
    title: 'Set GPS & browse local hubs',
    desc: 'Automatic geospatial store discovery filters serviceable hubs in seconds.',
    img: 'https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/009e0d56f84770923ca3b27f2316b73b.jpg?originalWidth=575&originalHeight=794',
  },
  {
    step: '02',
    title: 'Curate multi-store baskets',
    desc: 'Split items across grocers, bakers, and pharmacies in one seamless checkout.',
    img: 'https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/e01306d7c9407822b98b4558ae74b768.jpg?originalWidth=575&originalHeight=794',
  },
  {
    step: '03',
    title: 'Track OTP drop live',
    desc: 'Watch Socket.IO rider GPS updates and download verified GST invoices.',
    img: 'https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/c7bad325aac87c1f7954a84084796d3d.jpg?originalWidth=575&originalHeight=794',
  },
];

export function ShopifyLowerSections({ onSwitchPortal, onJumpToCatalog, onOpenAuth }: Props) {
  return (
    <div className="space-y-8 pt-4">
      {/* SECTION 5: Multi-City Zones & Live Orders Strip (Shopify "Grow around the world") */}
      <section className="rounded-[34px] overflow-hidden relative text-white shadow-2xl border border-white/15 bg-black">
        <img
          src="https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/a6899266ed2cbd8bc42cdba617224792.jpg?originalWidth=1046&originalHeight=800"
          alt="Multi-city commerce"
          className="absolute inset-0 w-full h-full object-cover opacity-40"
        />
        <div className="relative z-10 p-6 sm:p-10 grid lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-6 space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-white/15">
              <Globe2 className="w-3.5 h-3.5 text-emerald-300" /> Multi-City Geofenced Clusters
            </span>
            <h2 className="font-editorial text-3xl sm:text-5xl font-bold leading-tight">
              Deliver across every neighbourhood
            </h2>
            <p className="text-xs sm:text-sm text-white/80 max-w-lg leading-relaxed">
              Zone-aware delivery fees, peak-hour pricing multipliers, and instant rider allocation across Indiranagar, Koramangala, HSR, and Bandra hubs.
            </p>
          </div>

          <div className="lg:col-span-6 flex flex-wrap gap-2.5 justify-start lg:justify-end">
            {[
              { city: 'Indiranagar 100ft', amt: '₹483', eta: '11 mins' },
              { city: 'Koramangala 4th Blk', amt: '₹640', eta: '14 mins' },
              { city: 'HSR Sector 2', amt: '₹329', eta: '12 mins' },
              { city: 'Bandra West Hub', amt: '₹899', eta: '10 mins' },
            ].map((pill, i) => (
              <motion.div
                key={pill.city}
                initial={{ opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08 }}
                className="px-4 py-2.5 rounded-2xl bg-black/65 backdrop-blur border border-white/20 text-xs flex items-center gap-2.5"
              >
                <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                <div>
                  <div className="font-bold">{pill.city}</div>
                  <div className="text-[11px] text-white/70">Order {pill.amt} • {pill.eta}</div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 6: 3-Column Bento Grid ("For anyone from entrepreneurs to enterprise") */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-editorial text-3xl sm:text-4xl font-bold">
              For shoppers, local sellers & enterprise fleets
            </h2>
            <p className="text-xs sm:text-sm mt-1" style={{ color: 'var(--text-muted)' }}>
              Four separate React + TypeScript portals connected live on one unified localhost.
            </p>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-5">
          {BENTO_ROLES.map((card, i) => (
            <motion.div
              key={card.title}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.08 }}
              whileHover={{ y: -4 }}
              onClick={() => onSwitchPortal(card.portal)}
              className="themed-card rounded-[28px] overflow-hidden cursor-pointer flex flex-col justify-between group"
            >
              <div className="relative h-52 overflow-hidden">
                <img
                  src={card.img}
                  alt={card.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <span className="absolute top-3 left-3 px-3 py-1 rounded-full text-[10px] font-bold bg-black/75 text-white backdrop-blur">
                  {card.subtitle}
                </span>
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-bold text-lg">{card.title}</h3>
                  <p className="text-xs mt-1.5 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {card.quote}
                  </p>
                </div>
                <div className="mt-4 text-xs font-extrabold flex items-center gap-1" style={{ color: 'var(--bg-accent)' }}>
                  Launch {card.portal} workspace <ArrowUpRight className="w-3.5 h-3.5" />
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* SECTION 7 & 8: Rounded Dark Botanical/Espresso AI & Checkout Curve (Shopify Sections 7–11) */}
      <section
        className="rounded-[38px] p-6 sm:p-10 text-white shadow-2xl space-y-8 overflow-hidden relative"
        style={{ background: 'linear-gradient(155deg, var(--bg-noir) 0%, #09261b 55%, var(--bg-nav) 100%)' }}
      >
        <div className="grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-400/20 text-emerald-300 border border-emerald-400/30">
              <Cpu className="w-3.5 h-3.5" /> WayneMart Ops & Checkout Engine
            </span>
            <h2 className="font-editorial text-3xl sm:text-5xl font-bold leading-tight">
              The fastest multi-store quick checkout
            </h2>
            <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
              Every checkout validates live inventory atomically so stock never oversells, splits orders store-wise, verifies Razorpay HMAC signatures, and auto-dispatches the nearest rider.
            </p>

            <div className="grid grid-cols-3 gap-3 pt-2">
              {[
                { num: '11m', label: 'Avg Express ETA' },
                { num: '100%', label: 'Atomic Stock Lock' },
                { num: '0%', label: 'Duplicate Charges' },
              ].map((stat) => (
                <div key={stat.label} className="p-3.5 rounded-2xl bg-white/10 border border-white/15">
                  <div className="text-2xl sm:text-3xl font-extrabold text-emerald-300">{stat.num}</div>
                  <div className="text-[11px] text-white/75 mt-0.5">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-[28px] overflow-hidden border border-white/15 bg-black/40 p-3 shadow-2xl">
              <video
                autoPlay
                loop
                muted
                playsInline
                preload="metadata"
                poster="https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/edecfcf93c7ea58e8b257bfb6ee8a1ff.png?originalWidth=1394&originalHeight=1338"
                className="w-full h-72 object-cover rounded-[22px]"
              >
                <source src="https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/d74c631ce9e1ade89bf595c486f5d502.webm" type="video/webm" />
                <source src="https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/0ffe48edaea0731ab1eebcd01d717886.mp4" type="video/mp4" />
              </video>
              <div className="flex flex-wrap items-center justify-between gap-2 px-2 pt-3 text-xs text-white/85">
                <span className="flex items-center gap-1.5 font-semibold"><Lock className="w-3.5 h-3.5 text-emerald-300" /> Razorpay • UPI • Card • COD</span>
                <span className="flex items-center gap-1.5 font-semibold"><ShieldCheck className="w-3.5 h-3.5 text-emerald-300" /> Immutable Financial Ledger</span>
              </div>
            </div>
          </div>
        </div>

        {/* Scale Metrics Strip (Shopify Section 12 style) */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-white/15">
          {[
            { big: '11 MIN', label: 'Rapid fulfilment from staged dark stores' },
            { big: '7 AISLES', label: 'Groceries to licensed OTC wellness' },
            { big: '4 PANELS', label: 'Customer, Seller, Rider & Admin live sync' },
            { big: '99.98%', label: 'Rock steady & atomic MongoDB backed' },
          ].map((m) => (
            <div key={m.big} className="p-4 rounded-2xl bg-white/5 border border-white/10">
              <div className="text-2xl sm:text-3xl font-extrabold tracking-tight">{m.big}</div>
              <div className="text-xs text-white/70 mt-1">{m.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION 9: Shopify Section 13 ("Build fast on WayneMart" — 01 / 02 / 03 Portrait Showcase) */}
      <section className="rounded-[34px] p-6 sm:p-10 text-white shadow-2xl space-y-6" style={{ backgroundColor: 'var(--bg-noir)' }}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-editorial text-3xl sm:text-5xl font-bold">Start ordering or selling fast</h2>
            <p className="text-xs sm:text-sm text-white/75 mt-1">Three simple steps from storefront browse to doorstep OTP drop.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={onJumpToCatalog} className="px-5 py-2.5 rounded-full text-xs font-extrabold bg-white text-black cursor-pointer">
              Shop Catalog
            </button>
            <button onClick={onOpenAuth} className="px-5 py-2.5 rounded-full text-xs font-bold bg-white/15 hover:bg-white/25 cursor-pointer">
              Sign In / Register
            </button>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-5">
          {LAUNCH_CARDS.map((c) => (
            <div key={c.step} className="rounded-[26px] overflow-hidden border border-white/15 bg-white/5 flex flex-col">
              <div className="relative h-56">
                <img src={c.img} alt={c.title} className="w-full h-full object-cover" />
                <span className="absolute top-3 left-3 px-3 py-1 rounded-full text-xs font-extrabold bg-black/75 backdrop-blur">
                  {c.step}
                </span>
              </div>
              <div className="p-4">
                <div className="font-bold text-sm flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" /> {c.title}
                </div>
                <p className="text-xs text-white/70 mt-1">{c.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
