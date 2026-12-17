import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Trash2, Plus, Minus, Tag, ShieldCheck, Clock, Sparkles, CreditCard, Banknote, Wallet, Bike } from 'lucide-react';
import { api } from '../lib/api';
import { Address, CartData, UserProfile } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  cart: CartData | null;
  user: UserProfile | null;
  selectedAddress: Address | null;
  onRefreshCart: () => Promise<void>;
  onCheckoutComplete: (checkoutGroupId: string) => void;
  onRequireAuth: () => void;
}

export function CartDrawer({ open, onClose, cart, user, selectedAddress, onRefreshCart, onCheckoutComplete, onRequireAuth }: Props) {
  const [couponInput, setCouponInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'RAZORPAY' | 'UPI' | 'CARD' | 'COD'>('RAZORPAY');
  const [deliveryType, setDeliveryType] = useState<'EXPRESS' | 'SCHEDULED'>('EXPRESS');
  const [scheduledSlot, setScheduledSlot] = useState('Today 18:00 - 19:00');
  const [contactless, setContactless] = useState(false);
  const [instructions, setInstructions] = useState('');
  const [useWallet, setUseWallet] = useState(false);
  const [recurring, setRecurring] = useState<'NONE' | 'WEEKLY' | 'MONTHLY'>('NONE');
  const [preferredVehicleType, setPreferredVehicleType] = useState<'ANY' | 'EV_SCOOTER' | 'BIKE' | 'CYCLE' | 'MINI_VAN'>('ANY');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  const updateQty = async (productId: string, quantity: number, variantLabel = '') => {
    await api.patch('/cart/items', { productId, quantity, variantLabel });
    await onRefreshCart();
  };

  const applyPreferences = async (patch: Record<string, unknown>) => {
    await api.patch('/cart/preferences', patch);
    await onRefreshCart();
  };

  const handleCheckout = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!selectedAddress) {
      setError('Please add or select a delivery address first');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const idempotencyKey = `WEB-${user.id}-${Date.now()}`;
      const res = await api.post('/orders/checkout', {
        addressId: selectedAddress._id,
        customAddress: selectedAddress,
        paymentMethod,
        idempotencyKey,
        deliveryType,
        scheduledSlot: deliveryType === 'SCHEDULED' ? scheduledSlot : '',
        contactlessDelivery: contactless,
        deliveryInstructions: instructions,
        couponCode: cart?.couponCode || couponInput,
        useWalletBalance: useWallet,
        subscriptionFrequency: recurring,
        preferredVehicleType,
      });

      const { checkoutGroupId, payment } = res.data.data;

      // Complete Razorpay/UPI/Card test verification step if online payment > 0
      if (paymentMethod !== 'COD' && payment && payment.amount > 0 && payment.status !== 'CAPTURED') {
        await api.post('/payments/verify', {
          gatewayOrderId: payment.gatewayOrderId,
          gatewayPaymentId: `pay_swy_${Date.now()}`,
          signature: 'DEV_VERIFIED_SIGNATURE',
        });
      }

      await onRefreshCart();
      onCheckoutComplete(checkoutGroupId);
      onClose();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Checkout failed';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-sm"
        >
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl h-full flex flex-col shadow-2xl"
            style={{ backgroundColor: 'var(--bg-canvas)' }}
          >
            {/* Header */}
            <div className="p-5 flex items-center justify-between text-white" style={{ backgroundColor: 'var(--bg-nav)' }}>
              <div>
                <h2 className="font-editorial text-2xl font-bold">Multi-Store Express Bag</h2>
                <p className="text-xs opacity-80">
                  {cart?.storeCount || 0} store(s) • {cart?.totalItemsCount || 0} item(s) • Auto-split checkout
                </p>
              </div>
              <button onClick={onClose} className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center hover:bg-white/25 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {error && <div className="p-3 rounded-2xl bg-red-100 text-red-800 text-xs font-semibold">{error}</div>}

              {!cart || cart.storeBuckets.length === 0 ? (
                <div className="themed-card rounded-[28px] p-10 text-center">
                  <Sparkles className="w-10 h-10 mx-auto mb-3 opacity-50" />
                  <p className="font-bold text-base">Your WayneMart bag is empty</p>
                  <p className="text-xs mt-1 opacity-70">Add fresh groceries, artisan bakery items or essentials to start.</p>
                </div>
              ) : (
                <>
                  {/* Store-wise buckets */}
                  {cart.storeBuckets.map((bucket) => (
                    <div key={bucket.store._id} className="themed-card rounded-[26px] p-4 space-y-3">
                      <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                        <div>
                          <h3 className="font-bold text-sm">{bucket.store.name}</h3>
                          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            ETA {bucket.store.deliveryTimeMinutes} mins • Min order ₹{bucket.store.minOrderValue}
                          </p>
                        </div>
                        <span
                          className="px-2.5 py-1 rounded-full text-[10px] font-bold text-white"
                          style={{ backgroundColor: bucket.freeDeliveryEligible ? 'var(--botanical)' : 'var(--bg-accent)' }}
                        >
                          {bucket.freeDeliveryEligible ? 'FREE DELIVERY' : `Add ₹${bucket.freeDeliveryRemaining} for Free Delivery`}
                        </span>
                      </div>

                      {!bucket.meetsMinOrder && (
                        <div className="text-xs px-3 py-1.5 rounded-xl bg-amber-100 text-amber-900 font-semibold">
                          Add ₹{Math.max(0, bucket.store.minOrderValue - bucket.priceSnapshot.itemSubtotal)} more to meet store minimum.
                        </div>
                      )}

                      <div className="space-y-2.5">
                        {bucket.items.map((item) => (
                          <div key={item._id} className="flex items-center gap-3">
                            <img
                              src={item.product.images?.[0] || 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=300&q=80'}
                              alt={item.product.name}
                              className="w-12 h-12 rounded-xl object-cover shrink-0"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-bold truncate">{item.product.name}</p>
                              <p className="text-[11px] opacity-70">
                                {item.variantLabel || item.product.unitLabel} • ₹{item.priced.unitPrice}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 rounded-full px-2 py-1" style={{ backgroundColor: 'var(--bg-pill-soft)' }}>
                              <button
                                onClick={() => updateQty(item.product._id, item.quantity - 1, item.variantLabel)}
                                className="w-6 h-6 rounded-full bg-white flex items-center justify-center cursor-pointer"
                              >
                                {item.quantity === 1 ? <Trash2 className="w-3 h-3 text-red-600" /> : <Minus className="w-3 h-3" />}
                              </button>
                              <span className="text-xs font-extrabold px-1.5">{item.quantity}</span>
                              <button
                                onClick={() => updateQty(item.product._id, item.quantity + 1, item.variantLabel)}
                                className="w-6 h-6 rounded-full text-white flex items-center justify-center cursor-pointer"
                                style={{ backgroundColor: 'var(--bg-accent)' }}
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                            <div className="text-xs font-extrabold w-14 text-right">₹{item.priced.lineTotal}</div>
                          </div>
                        ))}
                      </div>

                      {/* Store Sub-order Charges Breakdown */}
                      <div className="pt-2.5 border-t text-xs space-y-1" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                        <div className="flex justify-between">
                          <span>Items Subtotal (incl. ₹{bucket.priceSnapshot.gstTotal} GST)</span>
                          <span>₹{bucket.priceSnapshot.itemSubtotal}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Delivery + Handling + Platform Fee</span>
                          <span>
                            ₹{bucket.priceSnapshot.deliveryFee} + ₹{bucket.priceSnapshot.handlingFee} + ₹{bucket.priceSnapshot.platformFee}
                          </span>
                        </div>
                        {bucket.priceSnapshot.couponDiscount > 0 && (
                          <div className="flex justify-between text-emerald-700 font-semibold">
                            <span>Coupon ({bucket.priceSnapshot.couponCode})</span>
                            <span>-₹{bucket.priceSnapshot.couponDiscount}</span>
                          </div>
                        )}
                        <div className="flex justify-between font-extrabold text-sm pt-1" style={{ color: 'var(--text-primary)' }}>
                          <span>Store Payable</span>
                          <span>₹{bucket.priceSnapshot.grandTotal}</span>
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* Coupon & Delivery Controls */}
                  <div className="themed-card rounded-[26px] p-4 space-y-3">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Tag className="w-4 h-4 absolute left-3 top-2.5 opacity-50" />
                        <input
                          value={couponInput}
                          onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                          placeholder="Promo code (try WAYNEMART20 or EXPRESS50)"
                          className="w-full pl-9 pr-3 py-2 rounded-full text-xs border outline-none"
                          style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                        />
                      </div>
                      <button
                        onClick={() => applyPreferences({ couponCode: couponInput })}
                        className="px-4 py-2 rounded-full text-xs font-bold text-white cursor-pointer"
                        style={{ backgroundColor: 'var(--bg-accent)' }}
                      >
                        Apply
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {(['EXPRESS', 'SCHEDULED'] as const).map((dt) => (
                        <button
                          key={dt}
                          onClick={() => {
                            setDeliveryType(dt);
                            applyPreferences({ deliveryType: dt, scheduledSlot });
                          }}
                          className="p-2.5 rounded-2xl border text-left text-xs font-bold cursor-pointer"
                          style={{
                            backgroundColor: deliveryType === dt ? 'var(--bg-accent)' : 'var(--bg-elevated)',
                            color: deliveryType === dt ? '#fff' : 'var(--text-primary)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <div className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5" /> {dt === 'EXPRESS' ? 'Express 10-18m' : 'Scheduled Slot'}
                          </div>
                        </button>
                      ))}
                    </div>

                    {deliveryType === 'SCHEDULED' && (
                      <select
                        value={scheduledSlot}
                        onChange={(e) => setScheduledSlot(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl text-xs border"
                        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                      >
                        <option>Today 18:00 - 19:00</option>
                        <option>Today 20:00 - 21:00</option>
                        <option>Tomorrow 08:00 - 09:00</option>
                      </select>
                    )}

                    <div className="flex flex-wrap gap-3 text-xs">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={contactless} onChange={(e) => setContactless(e.target.checked)} />
                        Contactless delivery
                      </label>
                      {user && user.walletBalance > 0 && (
                        <label className="flex items-center gap-1.5 cursor-pointer font-semibold">
                          <input
                            type="checkbox"
                            checked={useWallet}
                            onChange={(e) => {
                              setUseWallet(e.target.checked);
                              applyPreferences({ useWalletBalance: e.target.checked });
                            }}
                          />
                          Use Wallet (₹{user.walletBalance})
                        </label>
                      )}
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold opacity-75">Repeat Order:</span>
                      {(['NONE', 'WEEKLY', 'MONTHLY'] as const).map((freq) => (
                        <button
                          key={freq}
                          onClick={() => setRecurring(freq)}
                          className="px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer"
                          style={{
                            backgroundColor: recurring === freq ? 'var(--bg-accent)' : 'transparent',
                            color: recurring === freq ? '#fff' : 'var(--text-primary)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          {freq === 'NONE' ? 'One-time' : freq}
                        </button>
                      ))}
                    </div>

                    <input
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="Delivery instructions or gate landmark..."
                      className="w-full px-3.5 py-2 rounded-xl text-xs border outline-none"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    />

                    {/* Preferred Vehicle Type for 10 KM Rider Dispatch */}
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider opacity-70 mb-1.5 flex items-center gap-1.5">
                        <Bike className="w-3.5 h-3.5" /> Preferred Delivery Vehicle
                      </div>
                      <div className="grid grid-cols-5 gap-1.5">
                        {[
                          { id: 'ANY', label: 'Fastest' },
                          { id: 'EV_SCOOTER', label: 'EV' },
                          { id: 'BIKE', label: 'Bike' },
                          { id: 'CYCLE', label: 'Cycle' },
                          { id: 'MINI_VAN', label: 'Van' },
                        ].map((veh) => (
                          <button
                            key={veh.id}
                            type="button"
                            onClick={() => setPreferredVehicleType(veh.id as typeof preferredVehicleType)}
                            className="py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer"
                            style={{
                              backgroundColor: preferredVehicleType === veh.id ? 'var(--bg-accent)' : 'var(--bg-elevated)',
                              color: preferredVehicleType === veh.id ? '#fff' : 'var(--text-primary)',
                              borderColor: 'var(--border-subtle)',
                            }}
                          >
                            {veh.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Payment Method Selector */}
                    <div className="grid grid-cols-4 gap-1.5 pt-1">
                      {[
                        { id: 'RAZORPAY', label: 'Razorpay', icon: ShieldCheck },
                        { id: 'UPI', label: 'UPI', icon: Wallet },
                        { id: 'CARD', label: 'Card', icon: CreditCard },
                        { id: 'COD', label: 'COD', icon: Banknote },
                      ].map((pm) => {
                        const Icon = pm.icon;
                        return (
                          <button
                            key={pm.id}
                            onClick={() => setPaymentMethod(pm.id as typeof paymentMethod)}
                            className="py-2 rounded-xl border text-[11px] font-bold flex flex-col items-center gap-1 cursor-pointer"
                            style={{
                              backgroundColor: paymentMethod === pm.id ? 'var(--bg-noir)' : 'var(--bg-elevated)',
                              color: paymentMethod === pm.id ? '#fff' : 'var(--text-primary)',
                              borderColor: 'var(--border-subtle)',
                            }}
                          >
                            <Icon className="w-3.5 h-3.5" />
                            {pm.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>

            {cart && cart.storeBuckets.length > 0 && (
              <div className="p-5 border-t" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center justify-between mb-3 text-xs">
                  <span>Deliver to: <strong>{selectedAddress?.line1 || 'Select Address'}</strong></span>
                  <span className="text-emerald-700 font-bold">Saved ₹{cart.combinedSavings}</span>
                </div>
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  disabled={loading}
                  onClick={handleCheckout}
                  className="w-full py-4 rounded-full text-sm font-extrabold text-white flex items-center justify-center gap-2 cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-noir)' }}
                >
                  {loading ? 'Processing Secure Checkout...' : `Pay ₹${cart.combinedGrandTotal} • Place ${cart.storeCount} Order(s)`}
                </motion.button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
