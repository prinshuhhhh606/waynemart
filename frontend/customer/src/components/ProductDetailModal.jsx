import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Star, Heart, Plus, ShoppingBag, Store, Sparkles, Check, Share2, Zap, Eye } from 'lucide-react';
import { api, resolveMediaUrl } from '../lib/api.js';
import { DEFAULT_STALE_MS, dedupedFetch, getCacheEntry, optimizeImageUrl } from '../lib/fastCache.js';
import { ApiErrorBanner, ProductDetailSkeleton, useDelayedLoading } from './Skeleton.jsx';

export function ProductDetailModal({ productId, onClose, onAddToCart, onBuyNow, wishlistIds, onToggleWishlist }) {
  const [loading, setLoading] = useState(false);
  const [product, setProduct] = useState(null);
  const [similar, setSimilar] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [activeImage, setActiveImage] = useState(0);
  const [selectedVariant, setSelectedVariant] = useState('');
  const [justAdded, setJustAdded] = useState(false);
  const [sharedCopied, setSharedCopied] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const showSkeleton = useDelayedLoading(loading, Boolean(product), 90);

  useEffect(() => {
    if (!productId) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [productId, onClose]);

  const handleShare = async () => {
    if (!product) return;
    const shareUrl = `${window.location.origin}/?product=${product._id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: product.name, text: `Check out ${product.name} on WayneMart`, url: shareUrl });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        setSharedCopied(true);
        setTimeout(() => setSharedCopied(false), 2000);
      }
    } catch {
      // Cancelled share dialog
    }
  };

  useEffect(() => {
    if (!productId) return;
    let cancelled = false;
    const cacheKey = `product_detail:${productId}`;
    const entry = retryCount === 0 ? getCacheEntry(cacheKey, DEFAULT_STALE_MS) : null;

    setLoadError('');
    setActiveImage(0);
    if (entry?.data?.product) {
      const cachedProduct = entry.data.product;
      setProduct(cachedProduct);
      setSelectedVariant(cachedProduct.variants?.[0]?.label || cachedProduct.unitLabel);
      setSimilar(entry.data.outOfStockOrSimilarRecommendations || []);
      setReviews(entry.data.reviews || []);
      setLoading(false);
      if (entry.isFresh) return () => { cancelled = true; };
    } else {
      setProduct(null);
      setLoading(true);
    }

    dedupedFetch(cacheKey, async () => {
      const res = await api.get(`/quick-commerce/products/${productId}`);
      return res.data.data;
    })
      .then((detail) => {
        if (cancelled || !detail?.product) return;
        const p = detail.product;
        setProduct(p);
        setSelectedVariant((prev) => prev || p.variants?.[0]?.label || p.unitLabel);
        setSimilar(detail.outOfStockOrSimilarRecommendations || []);
        setReviews(detail.reviews || []);
      })
      .catch((err) => {
        if (cancelled) return;
        if (!entry?.data?.product) {
          setLoadError(err?.response?.data?.message || 'Product is currently unavailable or awaiting Admin approval.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [productId, retryCount]);

  const handleAdd = () => {
    if (!product) return;
    onAddToCart(product._id, selectedVariant);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);
  };

  return (
    <AnimatePresence>
      {productId && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto"
        >
          <motion.div
            initial={{ y: 30, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 20, opacity: 0, scale: 0.97 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-[32px] shadow-2xl border border-white/15 my-auto"
            style={{ backgroundColor: 'var(--bg-card)' }}
          >
            {showSkeleton || (loading && !product) ? (
              <ProductDetailSkeleton />
            ) : loadError || !product ? (
              <div className="p-8 sm:p-10 space-y-4">
                <ApiErrorBanner
                  message={loadError || 'This product is no longer published.'}
                  onRetry={() => setRetryCount((c) => c + 1)}
                />
                <div className="text-center">
                  <button
                    onClick={onClose}
                    className="px-5 py-2 rounded-full text-xs font-bold text-white cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-noir)' }}
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid md:grid-cols-2">
                <div className="relative p-5 flex flex-col justify-between" style={{ backgroundColor: 'var(--bg-noir)' }}>
                  <div className="flex items-center justify-between text-white">
                    <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-white/15 backdrop-blur">
                      {product.category}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleShare}
                        title="Share product"
                        className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center hover:bg-white/25 cursor-pointer"
                      >
                        {sharedCopied ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4" />}
                      </button>
                      <button
                        onClick={() => onToggleWishlist(product._id)}
                        className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center hover:bg-white/25 cursor-pointer"
                      >
                        <Heart
                          className="w-4 h-4"
                          fill={wishlistIds.includes(product._id) ? '#ef4444' : 'none'}
                          stroke={wishlistIds.includes(product._id) ? '#ef4444' : '#ffffff'}
                        />
                      </button>
                      <button
                        onClick={onClose}
                        className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center hover:bg-white/25 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <motion.img
                    key={activeImage}
                    initial={{ opacity: 0.6, scale: 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    src={optimizeImageUrl(
                      resolveMediaUrl(product.images?.[activeImage]) ||
                        'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=800&q=80',
                      840,
                      80
                    )}
                    alt={product.name}
                    width={440}
                    height={288}
                    decoding="async"
                    className="w-full h-64 sm:h-72 object-cover rounded-3xl my-4 border border-white/10"
                  />

                  {product.images?.length > 1 && (
                    <div className="flex gap-2 justify-center">
                      {product.images.map((img, i) => (
                        <button
                          key={i}
                          onClick={() => setActiveImage(i)}
                          className={`w-12 h-12 rounded-xl overflow-hidden border-2 cursor-pointer ${
                            activeImage === i ? 'border-white' : 'border-transparent opacity-60'
                          }`}
                        >
                          <img src={optimizeImageUrl(resolveMediaUrl(img), 140, 70)} alt="" width={48} height={48} loading="lazy" decoding="async" className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-5 sm:p-6 flex flex-col justify-between md:max-h-[82vh] md:overflow-y-auto">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-2" style={{ color: 'var(--text-muted)' }}>
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Store className="w-3.5 h-3.5" /> {product.store?.name}
                      </span>
                      <span className="inline-flex items-center gap-1 font-bold text-amber-600">
                        <Star className="w-3.5 h-3.5 fill-amber-500" /> {product.ratingAverage?.toFixed(1)} ({product.ratingCount})
                      </span>
                    </div>

                    <h2 className="font-editorial text-2xl sm:text-3xl font-bold leading-tight">{product.name}</h2>
                    <p className="text-xs font-semibold uppercase tracking-wider mt-1 opacity-65 flex flex-wrap items-center gap-2">
                      <span>{product.brand} • SKU {product.sku}</span>
                      {product.condition && <span className="px-2 py-0.5 rounded-full bg-black/10">{product.condition}</span>}
                      {typeof product.viewsCount === 'number' && (
                        <span className="inline-flex items-center gap-1"><Eye className="w-3 h-3" /> {product.viewsCount}</span>
                      )}
                    </p>

                    <p className="text-sm mt-3 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      {product.description}
                    </p>

                    {product.specifications && Object.keys(product.specifications).length > 0 && (
                      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] p-3 rounded-2xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                        {Object.entries(product.specifications).map(([specKey, specVal]) => (
                          <div key={specKey} className="flex justify-between gap-2 border-b border-black/5 pb-1">
                            <span className="opacity-65 capitalize">{specKey}</span>
                            <span className="font-bold truncate">{String(specVal)}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {product.variants && product.variants.length > 0 && (
                      <div className="mt-4">
                        <p className="text-xs font-bold uppercase tracking-wider mb-2 opacity-70">Select Pack / Weight</p>
                        <div className="flex flex-wrap gap-2">
                          {product.variants.map((v) => (
                            <button
                              key={v.sku}
                              onClick={() => setSelectedVariant(v.label)}
                              className="px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer"
                              style={{
                                backgroundColor: selectedVariant === v.label ? 'var(--bg-accent)' : 'var(--bg-elevated)',
                                color: selectedVariant === v.label ? 'var(--text-on-accent)' : 'var(--text-primary)',
                                borderColor: 'var(--border-subtle)',
                              }}
                            >
                              {v.label} • ₹{v.sellingPrice}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="mt-4 flex items-center justify-between p-3 rounded-2xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <div>
                        <div className="text-xl font-extrabold">
                          ₹{product.sellingPrice}{' '}
                          {product.mrp > product.sellingPrice && (
                            <span className="text-xs line-through opacity-50 font-normal">₹{product.mrp}</span>
                          )}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          Inclusive of {product.gstPercent}% GST • {product.unitLabel}
                        </div>
                      </div>
                      <span
                        className="px-3 py-1 rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: product.canPurchase === false || product.availableStock <= 0 ? '#b91c1c' : 'var(--botanical)' }}
                      >
                        {product.availabilityStatus === 'SELLER_OFFLINE'
                          ? 'Seller Offline'
                          : product.availabilityStatus === 'UNAVAILABLE'
                            ? 'Unavailable'
                          : product.availableStock > 0
                            ? `${product.availableStock} In Stock`
                            : 'Out of Stock'}
                      </span>
                    </div>

                    {reviews.length > 0 && (
                      <div className="mt-4">
                        <p className="text-xs font-bold uppercase tracking-wider mb-2 opacity-70">Verified Customer Reviews</p>
                        <div className="space-y-2">
                          {reviews.slice(0, 2).map((r) => (
                            <div key={r._id} className="p-2.5 rounded-xl text-xs" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                              <div className="flex justify-between font-bold">
                                <span>{r.customer?.name || 'Customer'}</span>
                                <span>★ {r.rating}/5</span>
                              </div>
                              {r.comment && <p className="mt-0.5 opacity-80">{r.comment}</p>}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {similar.length > 0 && (
                      <div className="mt-4">
                        <p className="text-xs font-bold uppercase tracking-wider mb-2 opacity-70 flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5" /> Pairs Well / Alternatives
                        </p>
                        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                          {similar.slice(0, 4).map((alt) => (
                            <div
                              key={alt._id}
                              className="min-w-[140px] p-2 rounded-2xl border flex items-center justify-between gap-2"
                              style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                            >
                              <div className="min-w-0">
                                <div className="text-[11px] font-bold truncate">{alt.name}</div>
                                <div className="text-[10px] opacity-70">₹{alt.sellingPrice}</div>
                              </div>
                              <button
                                onClick={() => onAddToCart(alt._id)}
                                className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-white cursor-pointer"
                                style={{ backgroundColor: 'var(--bg-accent)' }}
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      disabled={product.canPurchase === false || product.availableStock <= 0}
                      onClick={handleAdd}
                      className="w-full py-3.5 rounded-full text-sm font-bold flex items-center justify-center gap-2 text-white cursor-pointer disabled:opacity-40"
                      style={{ backgroundColor: 'var(--bg-noir)' }}
                    >
                      {justAdded ? <Check className="w-4 h-4 text-emerald-400" /> : <ShoppingBag className="w-4 h-4" />}
                      {product.availabilityStatus === 'SELLER_OFFLINE' ? 'Seller Offline' : product.availabilityStatus === 'UNAVAILABLE' ? 'Unavailable' : product.availableStock <= 0 ? 'Out of Stock' : justAdded ? 'Added!' : `Add to Cart • ₹${product.sellingPrice}`}
                    </motion.button>
                    {onBuyNow && (
                      <motion.button
                        whileTap={{ scale: 0.97 }}
                        disabled={product.canPurchase === false || product.availableStock <= 0}
                        onClick={() => onBuyNow(product, selectedVariant)}
                        className="w-full py-3.5 rounded-full text-sm font-bold flex items-center justify-center gap-2 text-white cursor-pointer disabled:opacity-40"
                        style={{ backgroundColor: 'var(--bg-accent)' }}
                      >
                        <Zap className="w-4 h-4" />
                        Buy Now Express
                      </motion.button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
