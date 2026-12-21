import React from 'react';
import { CheckCircle2 } from 'lucide-react';

const LAUNCH_CARDS = [
  {
    step: '01',
    title: 'Set GPS & browse local hubs',
    desc: 'Automatic geospatial store discovery filters serviceable hubs in seconds.',
    img: 'https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/009e0d56f84770923ca3b27f2316b73b.jpg?originalWidth=480&originalHeight=660&format=webp',
  },
  {
    step: '02',
    title: 'Curate multi-store baskets',
    desc: 'Split items across grocers, bakers, and pharmacies in one seamless checkout.',
    img: 'https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/e01306d7c9407822b98b4558ae74b768.jpg?originalWidth=480&originalHeight=660&format=webp',
  },
  {
    step: '03',
    title: 'Track OTP drop live',
    desc: 'Watch Socket.IO rider GPS updates and download verified GST invoices.',
    img: 'https://shopify-assets.shopifycdn.com/b/shopify-brochure2-assets/c7bad325aac87c1f7954a84084796d3d.jpg?originalWidth=480&originalHeight=660&format=webp',
  },
];

export function ShopifyLowerSections({ onJumpToCatalog, onOpenAuth }) {
  return (
    <div className="space-y-8 pt-4">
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
              Sign In
            </button>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-5">
          {LAUNCH_CARDS.map((c) => (
            <div key={c.step} className="rounded-[26px] overflow-hidden border border-white/15 bg-white/5 flex flex-col">
              <div className="relative h-56">
                <img src={c.img} alt={c.title} width={480} height={660} loading="lazy" decoding="async" className="w-full h-full object-cover" />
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
