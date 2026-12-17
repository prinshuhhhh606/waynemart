import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ShoppingBag, Heart, CheckCircle2, ArrowRight, Sparkles } from 'lucide-react';
import { ProductItem } from '../types';

export interface FeedbackPopupState {
  type: 'CART' | 'WISHLIST';
  product: ProductItem;
  quantity: number;
  totalCount: number;
}

interface Props {
  popup: FeedbackPopupState | null;
  onClose: () => void;
  onPrimaryAction: () => void;
}

export function ActionFeedbackPopup({ popup, onClose, onPrimaryAction }: Props) {
  useEffect(() => {
    if (!popup) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [popup, onClose]);

  return (
    <AnimatePresence>
      {popup && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ y: 24, opacity: 0, scale: 0.94 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 18, opacity: 0, scale: 0.95 }}
            transition={{ type: 'spring', damping: 24, stiffness: 330 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[30px] overflow-hidden shadow-2xl border border-white/20"
            style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-primary)' }}
          >
            {/* Header Banner */}
            <div
              className="relative px-6 py-5 text-white flex items-center gap-3.5"
              style={{
                background:
                  popup.type === 'CART'
                    ? 'linear-gradient(135deg, #161210 0%, #3a2218 65%, #15803d 140%)'
                    : 'linear-gradient(135deg, #2b090d 0%, #5a1119 75%, #9f1239 140%)',
              }}
            >
              <motion.div
                initial={{ scale: 0.5, rotate: -15 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 16 }}
                className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center shrink-0 border border-white/20"
              >
                {popup.type === 'CART' ? (
                  <ShoppingBag className="w-6 h-6 text-emerald-300" />
                ) : (
                  <Heart className="w-6 h-6 text-rose-300 fill-rose-300" />
                )}
              </motion.div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-white/80">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                  {popup.type === 'CART' ? 'WayneMart Express Bag' : 'Saved Collection'}
                </div>
                <h3 className="font-editorial text-2xl font-bold leading-tight">
                  {popup.type === 'CART' ? 'Added to Your Cart!' : 'Added to Your Wishlist!'}
                </h3>
              </div>

              <button
                onClick={onClose}
                aria-label="Close popup"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Product Preview Card */}
            <div className="p-6 space-y-5">
              <div
                className="p-3.5 rounded-2xl border flex items-center gap-3.5"
                style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
              >
                <img
                  src={
                    popup.product.images?.[0] ||
                    'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=400&q=80'
                  }
                  alt={popup.product.name}
                  className="w-16 h-16 rounded-2xl object-cover shrink-0 shadow-sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider opacity-65 truncate">
                    {popup.product.store?.name || popup.product.brand}
                  </div>
                  <div className="font-bold text-sm truncate">{popup.product.name}</div>
                  <div className="flex items-center gap-2 mt-1 text-xs">
                    <span className="font-extrabold">₹{popup.product.sellingPrice}</span>
                    {popup.type === 'CART' && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900">
                        Qty: {popup.quantity}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Updated Counter Strip */}
              <div
                className="px-4 py-2.5 rounded-2xl flex items-center justify-between text-xs font-semibold"
                style={{ backgroundColor: 'var(--bg-pill-soft)' }}
              >
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  {popup.type === 'CART' ? 'Updated Cart Items' : 'Total Saved in Wishlist'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-white font-extrabold" style={{ backgroundColor: 'var(--bg-noir)' }}>
                  {popup.totalCount}
                </span>
              </div>

              {/* Dual CTA Buttons */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="py-3 rounded-full text-xs font-bold border cursor-pointer hover:opacity-80 transition-opacity"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
                >
                  {popup.type === 'CART' ? 'Continue Shopping' : 'Continue Exploring'}
                </button>
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={() => {
                    onClose();
                    onPrimaryAction();
                  }}
                  className="py-3 rounded-full text-xs font-extrabold text-white flex items-center justify-center gap-1.5 cursor-pointer shadow-lg"
                  style={{ backgroundColor: popup.type === 'CART' ? '#15803d' : 'var(--bg-accent)' }}
                >
                  {popup.type === 'CART' ? 'View Cart' : 'View Wishlist'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </motion.button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
