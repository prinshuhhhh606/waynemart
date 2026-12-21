import React from 'react';
import { ArrowUpRight } from 'lucide-react';

export function EditorialFooter({ onSelectCategory, onScrollTop }) {
  return (
    <footer className="mt-14 border-t border-[#E2E2E7] bg-[#F0F0F5] text-[#02060C]">
      <div className="max-w-[1220px] mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-8 border-b border-[#D9DCE2]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FF5200] text-white flex items-center justify-center font-extrabold text-xl shadow-xs">
              W
            </div>
            <div>
              <div className="text-xl font-extrabold tracking-tight text-[#02060C]">WayneMart</div>
              <div className="text-xs text-[#02060C]/60">Express Quick Commerce &amp; Neighbourhood Delivery</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onScrollTop?.()}
            className="px-4 py-2 rounded-xl bg-white border border-[#E2E2E7] hover:border-[#02060C] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            Back to Top <ArrowUpRight className="w-3.5 h-3.5 text-[#FF5200]" />
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-8 text-xs">
          <div className="space-y-2.5">
            <div className="font-extrabold text-[13px] text-[#02060C]">Explore Aisles</div>
            {[
              'Fruits & Vegetables',
              'Dairy, Bread & Eggs',
              'Atta, Rice & Dal',
              'Snacks & Munchies',
              'Personal Care',
              'Health & Wellness',
            ].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  onSelectCategory?.(cat);
                  onScrollTop?.();
                }}
                className="block text-left text-[#02060C]/70 hover:text-[#FF5200] font-medium cursor-pointer transition-colors"
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            <div className="font-extrabold text-[13px] text-[#02060C]">More Categories</div>
            {[
              'Masala & Cooking Essentials',
              'Biscuits, Chocolates & Sweets',
              'Cold Drinks & Beverages',
              'Breakfast & Instant Food',
              'Cleaning & Household',
              'Home & Kitchen',
            ].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  onSelectCategory?.(cat);
                  onScrollTop?.();
                }}
                className="block text-left text-[#02060C]/70 hover:text-[#FF5200] font-medium cursor-pointer transition-colors"
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="space-y-2.5 col-span-2 md:col-span-1">
            <div className="font-extrabold text-[13px] text-[#02060C]">We deliver to</div>
            <p className="text-[#02060C]/70">Indiranagar &amp; HAL</p>
            <p className="text-[#02060C]/70">Koramangala &amp; HSR</p>
            <p className="text-[#02060C]/70">Vijay Nagar &amp; Palasia</p>
            <p className="text-[#02060C]/70">Bandra West Hub</p>
            <p className="text-[11px] text-[#02060C]/55 pt-1">Open Daily • 07:00 AM – 11:30 PM</p>
          </div>
        </div>

        <div className="pt-6 border-t border-[#D9DCE2] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#02060C]/55">
          <span>© 2026 WayneMart Quick Commerce Platform. All rights reserved.</span>
          <span>Live 10 KM Auto-Dispatch • Atomic Inventory • Verified Fulfilment</span>
        </div>
      </div>
    </footer>
  );
}
