import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Trash2, Plus, Minus, Tag, ShieldCheck, Clock, Sparkles, CreditCard, Banknote, Wallet, Bike, MapPin, Check, Edit3, Star } from 'lucide-react';
import { api, resolveMediaUrl } from '../lib/api.js';
import { optimizeImageUrl } from '../lib/fastCache.js';
import { openRazorpayCheckout } from '../lib/razorpay.js';
import { CartDrawerSkeleton, SkeletonBox } from './Skeleton.jsx';
import { RazorpayTestModal } from './RazorpayTestModal.jsx';
const AddressMapPicker = lazy(() =>
  import('./AddressMapPicker.jsx').then((m) => ({ default: m.AddressMapPicker }))
);

const EMPTY_ADDR_FORM = {
  label: 'HOME',
  recipientName: '',
  phone: '',
  houseNumber: '',
  street: '',
  area: '',
  landmark: '',
  city: '',
  state: '',
  pincode: '',
  lat: null,
  lng: null,
  isDefault: false,
};

function isDifferentLaunchedCity(bucket) {
  return String(bucket?.serviceabilityReason || '')
    .toLowerCase()
    .includes('not in the same launched quick commerce city');
}

function needsDeliveryGps(bucket) {
  return String(bucket?.serviceabilityReason || '')
    .toLowerCase()
    .includes('choose a delivery location with gps');
}

function isAddressCoverageUnavailable(bucket) {
  return isDifferentLaunchedCity(bucket) || needsDeliveryGps(bucket);
}

export function CartDrawer({
  open,
  onClose,
  cart,
  user,
  selectedAddress,
  detectedCoords,
  onSelectAddress,
  onUserUpdated,
  onRefreshCart,
  onCheckoutComplete,
  onRequireAuth,
}) {
  const [couponInput, setCouponInput] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('RAZORPAY');
  const [deliveryType, setDeliveryType] = useState('EXPRESS');
  const [scheduledSlot, setScheduledSlot] = useState('Today 18:00 - 19:00');
  const [contactless, setContactless] = useState(false);
  const [instructions, setInstructions] = useState('');
  const [useWallet, setUseWallet] = useState(false);
  const [recurring, setRecurring] = useState('NONE');
  const [preferredVehicleType, setPreferredVehicleType] = useState('ANY');
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [editingAddressId, setEditingAddressId] = useState(null);
  const [savingAddress, setSavingAddress] = useState(false);
  const [addrForm, setAddrForm] = useState(EMPTY_ADDR_FORM);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pendingTestPayment, setPendingTestPayment] = useState(null);
  const checkoutAttemptRef = useRef({ fingerprint: '', key: '' });

  const hasBuckets = Boolean(cart && cart.storeBuckets?.length > 0);
  const minOrderBlockerBucket = cart?.storeBuckets?.find((b) => !b.meetsMinOrder);
  const unserviceableBucket = cart?.storeBuckets?.find((b) => b.isServiceable === false);
  const stockBlockerBucket = cart?.storeBuckets?.find((b) => b.allItemsInStock === false);
  const checkoutBlockers = (cart?.checkoutBlockers || []).filter((blocker) => {
    if (blocker.type !== 'STORE_UNAVAILABLE') return true;
    const bucket = cart?.storeBuckets?.find((item) => String(item.store._id) === String(blocker.storeId));
    return !bucket || !isAddressCoverageUnavailable(bucket);
  });
  const primaryBlockerMsg =
    checkoutBlockers[0]?.message ||
    (minOrderBlockerBucket
      ? `${minOrderBlockerBucket.store.name} requires a minimum order of ₹${minOrderBlockerBucket.store.minOrderValue} (add ₹${Math.max(
          0,
          (minOrderBlockerBucket.store.minOrderValue || 0) - (minOrderBlockerBucket.priceSnapshot?.itemSubtotal || 0)
        )} more).`
      : unserviceableBucket
      ? unserviceableBucket.serviceabilityReason || `${unserviceableBucket.store.name} does not deliver to your selected address.`
      : stockBlockerBucket
      ? `Some items in ${stockBlockerBucket.store.name} exceed currently available stock.`
      : '');
  const canProceedCheckout = Boolean(selectedAddress && hasBuckets && !primaryBlockerMsg);

  useEffect(() => {
    if (open && user && (!user.addresses || user.addresses.length === 0)) {
      setShowAddressForm(true);
      setEditingAddressId(null);
      setAddrForm({
        ...EMPTY_ADDR_FORM,
        recipientName: user.name || '',
        phone: user.phone || '',
      });
    }
  }, [open, user]);

  useEffect(() => {
    if (!open) return;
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
  }, [open, onClose]);

  const updateQty = async (productId, quantity, variantLabel = '') => {
    await api.patch('/cart/items', { productId, quantity, variantLabel });
    await onRefreshCart();
  };

  const applyPreferences = async (patch) => {
    await api.patch('/cart/preferences', patch);
    await onRefreshCart();
  };

  const handleSelectSavedAddress = async (addr) => {
    setError('');
    if (onSelectAddress) onSelectAddress(addr);
    const c = addr?.location?.coordinates;
    await onRefreshCart(c?.length === 2 ? c[1] : null, c?.length === 2 ? c[0] : null);
  };

  const openEditAddress = (addr, e) => {
    e.stopPropagation();
    setEditingAddressId(addr._id);
    setShowAddressForm(true);
    setError('');
    setAddrForm({
      label: addr.label || 'HOME',
      recipientName: addr.recipientName || user?.name || '',
      phone: addr.phone || user?.phone || '',
      houseNumber: addr.houseNumber || '',
      street: addr.street || addr.line1 || '',
      area: addr.area || addr.line2 || '',
      landmark: addr.landmark || '',
      city: addr.city || '',
      state: addr.state || '',
      pincode: addr.pincode || '',
      lat: addr.location?.coordinates?.length === 2 ? addr.location.coordinates[1] : null,
      lng: addr.location?.coordinates?.length === 2 ? addr.location.coordinates[0] : null,
      isDefault: Boolean(addr.isDefault),
    });
  };

  const handleDeleteAddress = async (addrId, e) => {
    e.stopPropagation();
    setError('');
    try {
      const res = await api.delete(`/customer/addresses/${addrId}`);
      const updatedList = res.data.data || [];
      if (onUserUpdated) onUserUpdated({ ...user, addresses: updatedList });
      await onRefreshCart();
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not delete address');
    }
  };

  const handleSetDefaultAddress = async (addrId, e) => {
    e.stopPropagation();
    setError('');
    try {
      const res = await api.patch(`/customer/addresses/${addrId}/default`);
      const updatedList = res.data.data || [];
      if (onUserUpdated) onUserUpdated({ ...user, addresses: updatedList });
      const chosen = updatedList.find((a) => String(a._id) === String(addrId));
      if (chosen && onSelectAddress) onSelectAddress(chosen);
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not set default address');
    }
  };

  const handleSaveNewAddress = async (e) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!addrForm.recipientName.trim() || !addrForm.phone.trim() || !addrForm.houseNumber.trim() || !addrForm.street.trim() || !addrForm.area.trim() || !addrForm.city.trim() || !addrForm.state.trim() || !/^\d{6}$/.test(addrForm.pincode.trim())) {
      setError('Please complete Full Name, 10-digit Mobile, House/Flat No., Street, Area, City, State, and 6-digit PIN code.');
      return;
    }
    setSavingAddress(true);
    setError('');
    try {
      const payload = {
        label: addrForm.label,
        recipientName: addrForm.recipientName.trim(),
        phone: addrForm.phone.trim(),
        houseNumber: addrForm.houseNumber.trim(),
        street: addrForm.street.trim(),
        area: addrForm.area.trim(),
        landmark: addrForm.landmark.trim(),
        city: addrForm.city.trim(),
        state: addrForm.state.trim(),
        pincode: addrForm.pincode.trim(),
        isDefault: Boolean(addrForm.isDefault),
        ...(addrForm.lat !== null && addrForm.lng !== null
          ? { lat: addrForm.lat, lng: addrForm.lng }
          : editingAddressId
          ? { clearCoordinates: true }
          : {}),
      };

      const res = editingAddressId
        ? await api.patch(`/customer/addresses/${editingAddressId}`, payload)
        : await api.post('/customer/addresses', payload);

      const updatedList = res.data.data || [];
      if (onUserUpdated) onUserUpdated({ ...user, addresses: updatedList });
      const chosen = editingAddressId
        ? updatedList.find((a) => String(a._id) === String(editingAddressId))
        : updatedList[updatedList.length - 1];
      if (chosen && onSelectAddress) {
        onSelectAddress(chosen);
      }
      setShowAddressForm(false);
      setEditingAddressId(null);
      setAddrForm({ ...EMPTY_ADDR_FORM, recipientName: user.name || '', phone: user.phone || '' });
      const c = chosen?.location?.coordinates;
      await onRefreshCart(c?.length === 2 ? c[1] : null, c?.length === 2 ? c[0] : null);
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not save delivery address');
    } finally {
      setSavingAddress(false);
    }
  };

  const handleCheckout = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!user.addresses || user.addresses.length === 0) {
      setShowAddressForm(true);
      setError('Please add your delivery address');
      return;
    }
    if (!selectedAddress) {
      setError('Please select a delivery address before checkout');
      return;
    }
    if (!hasBuckets) {
      setError('Your bag is empty');
      return;
    }
    if (primaryBlockerMsg) {
      setError(primaryBlockerMsg);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const fingerprint = `${user.id}|${cart?.cartId || ''}|${cart?.combinedGrandTotal || 0}|${cart?.storeCount || 0}|${selectedAddress._id}|${paymentMethod}|${deliveryType}|${useWallet}|${cart?.couponCode || ''}`;
      if (checkoutAttemptRef.current.fingerprint !== fingerprint || !checkoutAttemptRef.current.key) {
        checkoutAttemptRef.current = {
          fingerprint,
          key: `WEB-${user.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        };
      }
      const idempotencyKey = checkoutAttemptRef.current.key;
      const hasAddrGps = Array.isArray(selectedAddress.location?.coordinates) && selectedAddress.location.coordinates.length === 2;
      const hasDetectedGps = detectedCoords?.lat !== null && detectedCoords?.lat !== undefined && detectedCoords?.lng !== null && detectedCoords?.lng !== undefined;
      const res = await api.post('/orders/checkout', {
        addressId: selectedAddress._id,
        ...(!hasAddrGps && hasDetectedGps ? { checkoutGps: { lat: Number(detectedCoords.lat), lng: Number(detectedCoords.lng) } } : {}),
        paymentMethod,
        idempotencyKey,
        deliveryType,
        scheduledSlot: deliveryType === 'SCHEDULED' ? scheduledSlot || 'Today, 4 PM - 6 PM' : '',
        contactlessDelivery: contactless,
        deliveryInstructions: instructions,
        couponCode: (cart?.couponCode || '').trim(),
        useWalletBalance: useWallet,
        subscriptionFrequency: recurring,
        preferredVehicleType,
      });

      const { checkoutGroupId, orders = [], payment, razorpay } = res.data.data;

      if (paymentMethod !== 'COD' && payment && payment.amount > 0 && payment.status !== 'CAPTURED') {
        if (razorpay?.enabled && razorpay?.keyId) {
          const rzpResult = await openRazorpayCheckout({
            keyId: razorpay.keyId,
            amountRupees: payment.amount,
            gatewayOrderId: payment.gatewayOrderId,
            checkoutGroupId,
            user,
            paymentMethod,
          });
          const verifyRes = await api.post('/payments/verify', rzpResult);
          const verifiedPayment = verifyRes.data?.data || { ...payment, ...rzpResult, status: 'CAPTURED' };
          checkoutAttemptRef.current = { fingerprint: '', key: '' };
          await onRefreshCart();
          onCheckoutComplete({
            checkoutGroupId,
            orders,
            payment: verifiedPayment,
            paymentMethod,
            selectedAddress,
            paidAt: new Date().toISOString(),
          });
          onClose();
          return;
        }

        checkoutAttemptRef.current = { fingerprint: '', key: '' };
        await onRefreshCart();
        setPendingTestPayment({
          checkoutGroupId,
          orders,
          payment,
          paymentMethod,
          selectedAddress,
        });
        return;
      }

      checkoutAttemptRef.current = { fingerprint: '', key: '' };
      await onRefreshCart();
      onCheckoutComplete({
        checkoutGroupId,
        orders,
        payment,
        paymentMethod,
        selectedAddress,
        paidAt: new Date().toISOString(),
      });
      onClose();
    } catch (err) {
      const details = err?.response?.data?.details;
      const detailText = Array.isArray(details) && details.length ? details.map((d) => d.message).join(', ') : '';
      const msg = detailText || err?.response?.data?.message || 'Checkout failed';
      setError(msg);
      if (err?.response?.status && err.response.status < 500) {
        checkoutAttemptRef.current = { fingerprint: '', key: '' };
      }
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
              {error && (
                <div role="alert" className="p-3 rounded-2xl bg-red-100 text-red-800 text-xs font-semibold">
                  {error}
                </div>
              )}

              {!cart && user ? (
                <CartDrawerSkeleton />
              ) : !cart || cart.storeBuckets.length === 0 ? (
                <div className="themed-card rounded-[28px] p-10 text-center space-y-3">
                  <Sparkles className="w-10 h-10 mx-auto mb-1 opacity-50" />
                  <p className="font-bold text-base">Your WayneMart bag is empty</p>
                  <p className="text-xs opacity-70">Add fresh groceries, artisan bakery items or essentials to start.</p>
                  {!user && onRequireAuth && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onRequireAuth();
                      }}
                      className="mt-2 px-5 py-2.5 rounded-full text-xs font-extrabold text-white cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-noir)' }}
                    >
                      Sign In to View Saved Bag
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="themed-card rounded-[26px] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-7 h-7 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                          <MapPin className="w-3.5 h-3.5" />
                        </span>
                        <div>
                          <h3 className="font-bold text-sm leading-none">Delivery Address</h3>
                          <p className="text-[11px] opacity-70 mt-0.5">Choose or add where your Express Bag delivers</p>
                        </div>
                      </div>
                      {user && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAddressId(null);
                            setAddrForm({ ...EMPTY_ADDR_FORM, recipientName: user.name || '', phone: user.phone || '' });
                            setShowAddressForm((v) => !v);
                          }}
                          className="px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer"
                          style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                        >
                          {showAddressForm ? 'Close Form' : '+ Add New Address'}
                        </button>
                      )}
                    </div>

                    {user && (!user.addresses || user.addresses.length === 0) && (
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900">
                        Please add your delivery address
                      </div>
                    )}

                    {user?.addresses?.length > 0 && (
                      <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                        {user.addresses.map((addr) => {
                          const isSelected = selectedAddress?._id === addr._id;
                          return (
                            <div
                              key={addr._id}
                              onClick={() => handleSelectSavedAddress(addr)}
                              className="w-full p-2.5 rounded-2xl border text-left flex items-start justify-between gap-2 cursor-pointer transition-all"
                              style={{
                                backgroundColor: isSelected ? 'var(--bg-elevated)' : 'transparent',
                                borderColor: isSelected ? 'var(--bg-accent)' : 'var(--border-subtle)',
                                boxShadow: isSelected ? '0 0 0 1.5px var(--bg-accent)' : undefined,
                              }}
                            >
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold">
                                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-black/10">{addr.label || 'HOME'}</span>
                                  <span>{addr.recipientName || user.name}</span>
                                  {addr.phone && <span className="opacity-65 font-semibold">• {addr.phone}</span>}
                                  {addr.isDefault && (
                                    <span className="px-1.5 py-0.5 rounded-full text-[9px] bg-emerald-100 text-emerald-800">Default</span>
                                  )}
                                </div>
                                <div className="text-xs font-semibold mt-1 truncate">
                                  {addr.line1}{addr.landmark ? `, ${addr.landmark}` : ''}
                                </div>
                                <div className="text-[11px] opacity-70">
                                  {addr.city}{addr.state ? `, ${addr.state}` : ''} - {addr.pincode}
                                  {addr.location?.coordinates?.length === 2 && ' • GPS Pinned'}
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {!addr.isDefault && (
                                  <button
                                    type="button"
                                    onClick={(e) => handleSetDefaultAddress(addr._id, e)}
                                    title="Set as Default"
                                    className="p-1 rounded-full hover:bg-black/10 cursor-pointer"
                                  >
                                    <Star className="w-3.5 h-3.5 opacity-60" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => openEditAddress(addr, e)}
                                  title="Edit Address"
                                  className="p-1 rounded-full hover:bg-black/10 cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5 opacity-70" />
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleDeleteAddress(addr._id, e)}
                                  title="Delete Address"
                                  className="p-1 rounded-full hover:bg-red-100 text-red-700 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                                {isSelected && (
                                  <span
                                    className="w-5 h-5 rounded-full text-white flex items-center justify-center shrink-0"
                                    style={{ backgroundColor: 'var(--bg-accent)' }}
                                  >
                                    <Check className="w-3 h-3" />
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {showAddressForm && (
                      <form onSubmit={handleSaveNewAddress} className="p-3 rounded-2xl border space-y-2" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-bold">{editingAddressId ? 'Edit Delivery Address' : 'Add New Delivery Address'}</span>
                          <div className="flex gap-1.5">
                            {['HOME', 'WORK', 'OTHER'].map((lbl) => (
                              <button
                                key={lbl}
                                type="button"
                                onClick={() => setAddrForm({ ...addrForm, label: lbl })}
                                className="px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer"
                                style={{
                                  backgroundColor: addrForm.label === lbl ? 'var(--bg-noir)' : 'var(--bg-card)',
                                  color: addrForm.label === lbl ? '#fff' : 'var(--text-primary)',
                                }}
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            required
                            placeholder="Full Name *"
                            value={addrForm.recipientName}
                            onChange={(e) => setAddrForm({ ...addrForm, recipientName: e.target.value })}
                            className="px-3 py-1.5 rounded-xl text-xs border bg-white"
                          />
                          <input
                            required
                            placeholder="10-Digit Mobile Number *"
                            value={addrForm.phone}
                            onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
                            className="px-3 py-1.5 rounded-xl text-xs border bg-white"
                          />
                          <input
                            required
                            placeholder="House / Flat No. *"
                            value={addrForm.houseNumber}
                            onChange={(e) => setAddrForm({ ...addrForm, houseNumber: e.target.value })}
                            className="px-3 py-1.5 rounded-xl text-xs border bg-white"
                          />
                          <input
                            required
                            placeholder="Building / Street *"
                            value={addrForm.street}
                            onChange={(e) => setAddrForm({ ...addrForm, street: e.target.value })}
                            className="px-3 py-1.5 rounded-xl text-xs border bg-white"
                          />
                          <input
                            required
                            placeholder="Area / Locality *"
                            value={addrForm.area}
                            onChange={(e) => setAddrForm({ ...addrForm, area: e.target.value })}
                            className="px-3 py-1.5 rounded-xl text-xs border bg-white"
                          />
                          <input
                            placeholder="Landmark (optional)"
                            value={addrForm.landmark}
                            onChange={(e) => setAddrForm({ ...addrForm, landmark: e.target.value })}
                            className="px-3 py-1.5 rounded-xl text-xs border bg-white"
                          />
                          <input
                            required
                            placeholder="City *"
                            value={addrForm.city}
                            onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
                            className="px-3 py-1.5 rounded-xl text-xs border bg-white"
                          />
                          <input
                            required
                            placeholder="State *"
                            value={addrForm.state}
                            onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
                            className="px-3 py-1.5 rounded-xl text-xs border bg-white"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                          <input
                            required
                            maxLength={6}
                            placeholder="6-Digit PIN Code *"
                            value={addrForm.pincode}
                            onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value.replace(/\D/g, '') })}
                            className="px-3 py-1.5 rounded-xl text-xs border bg-white"
                          />
                          <label className="flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
                            <input
                              type="checkbox"
                              checked={addrForm.isDefault}
                              onChange={(e) => setAddrForm({ ...addrForm, isDefault: e.target.checked })}
                            />
                            Set as Default Address
                          </label>
                        </div>

                        <Suspense fallback={<SkeletonBox className="h-36 w-full rounded-2xl" />}>
                          <AddressMapPicker
                            compact
                            heightClass="h-36"
                            lat={addrForm.lat}
                            lng={addrForm.lng}
                            onChangeCoordinates={(nextLat, nextLng) =>
                              setAddrForm((prev) => ({ ...prev, lat: nextLat, lng: nextLng }))
                            }
                            onReverseGeocoded={(geo) =>
                              setAddrForm((prev) => ({
                                ...prev,
                                houseNumber: prev.houseNumber || geo.houseNumber || '',
                                street: prev.street || geo.street || '',
                                area: prev.area || geo.area || '',
                                city: geo.city || prev.city,
                                state: geo.state || prev.state,
                                pincode: geo.pincode || prev.pincode,
                              }))
                            }
                          />
                        </Suspense>

                        <button
                          type="submit"
                          disabled={savingAddress}
                          className="w-full py-2 rounded-full text-xs font-extrabold text-white cursor-pointer disabled:opacity-50"
                          style={{ backgroundColor: 'var(--bg-accent)' }}
                        >
                          {savingAddress ? 'Saving Address...' : editingAddressId ? 'Update Delivery Address' : 'Save & Deliver to This Address'}
                        </button>
                      </form>
                    )}

                    {!selectedAddress && user && user.addresses?.length > 0 && !showAddressForm && (
                      <p className="text-xs text-amber-800 font-semibold">
                        Please select a saved delivery address above or add a new one.
                      </p>
                    )}
                  </div>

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

                      {bucket.sellerAcceptingOrders === false && !isAddressCoverageUnavailable(bucket) && (
                        <div className="text-xs px-3 py-1.5 rounded-xl bg-amber-100 text-amber-900 font-semibold">
                          Seller is offline. Products remain visible, but checkout is unavailable right now.
                        </div>
                      )}
                      {!bucket.meetsMinOrder && (
                        <div className="text-xs px-3 py-1.5 rounded-xl bg-amber-100 text-amber-900 font-semibold">
                          Add ₹{Math.max(0, bucket.store.minOrderValue - bucket.priceSnapshot.itemSubtotal)} more to meet store minimum (₹{bucket.store.minOrderValue}).
                        </div>
                      )}
                      {bucket.isServiceable === false && (
                        <div className="text-xs px-3 py-1.5 rounded-xl bg-red-100 text-red-900 font-semibold">
                          {bucket.serviceabilityReason || `${bucket.store.name} does not deliver to this selected address.`}
                        </div>
                      )}
                      {bucket.allItemsInStock === false && (
                        <div className="text-xs px-3 py-1.5 rounded-xl bg-red-100 text-red-900 font-semibold">
                          Quantity for one or more items exceeds currently available stock.
                        </div>
                      )}
                      {bucket.allProductsAvailable === false && (
                        <div className="text-xs px-3 py-1.5 rounded-xl bg-red-100 text-red-900 font-semibold">
                          One or more products are currently unavailable.
                        </div>
                      )}

                      <div className="space-y-2.5">
                        {bucket.items.map((item) => (
                          <div key={item._id} className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 sm:gap-3">
                            <img
                              src={optimizeImageUrl(
                                resolveMediaUrl(item.product.images?.[0]) ||
                                  'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=300&q=80',
                                140,
                                75
                              )}
                              alt={item.product.name}
                              width={48}
                              height={48}
                              loading="lazy"
                              decoding="async"
                              className="w-12 h-12 rounded-xl object-cover shrink-0"
                            />
                            <div className="flex-1 min-w-[140px]">
                              <p className="text-xs font-bold truncate">{item.product.name}</p>
                              <p className="text-[11px] opacity-70">
                                {item.variantLabel || item.product.unitLabel} • ₹{item.priced.unitPrice}
                              </p>
                            </div>
                            <div className="flex items-center justify-between sm:justify-end gap-2.5 w-full sm:w-auto">
                              <div className="flex items-center gap-1.5 rounded-full px-1.5 py-1" style={{ backgroundColor: 'var(--bg-pill-soft)' }}>
                                <button
                                  onClick={() => updateQty(item.product._id, item.quantity - 1, item.variantLabel)}
                                  className="w-8 h-8 rounded-full bg-white flex items-center justify-center cursor-pointer"
                                  aria-label="Decrease quantity"
                                >
                                  {item.quantity === 1 ? <Trash2 className="w-3.5 h-3.5 text-red-600" /> : <Minus className="w-3.5 h-3.5" />}
                                </button>
                                <span className="text-xs font-extrabold px-2">{item.quantity}</span>
                                <button
                                  onClick={() => updateQty(item.product._id, item.quantity + 1, item.variantLabel)}
                                  className="w-8 h-8 rounded-full text-white flex items-center justify-center cursor-pointer"
                                  style={{ backgroundColor: 'var(--bg-accent)' }}
                                  aria-label="Increase quantity"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="text-xs font-extrabold sm:w-16 text-right">₹{item.priced.lineTotal}</div>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="pt-2.5 border-t text-xs space-y-1" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                        {cart.priceEstimateOnly && (
                          <p className="text-amber-800 font-semibold">
                            {cart.manualPincodeDelivery
                              ? 'GPS is not required for this supported pincode. Delivery fee uses the service-zone rate.'
                              : 'Delivery fee is an estimate. Pin your delivery location or enter an in-service pincode to check coverage.'}
                          </p>
                        )}
                        <div className="flex flex-wrap justify-between gap-1">
                          <span>Items Subtotal (incl. ₹{bucket.priceSnapshot.gstTotal} GST)</span>
                          <span>₹{bucket.priceSnapshot.itemSubtotal}</span>
                        </div>
                        <div className="flex flex-wrap justify-between gap-1">
                          <span>Delivery + Handling + Platform Fee</span>
                          <span>
                            ₹{bucket.priceSnapshot.deliveryFee} + ₹{bucket.priceSnapshot.handlingFee} + ₹{bucket.priceSnapshot.platformFee}
                          </span>
                        </div>
                        {bucket.priceSnapshot.couponDiscount > 0 && (
                          <div className="flex flex-wrap justify-between gap-1 text-emerald-700 font-semibold">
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

                  <div className="themed-card rounded-[26px] p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <Tag className="w-4 h-4 absolute left-3 top-3 opacity-50" />
                        <input
                          value={couponInput}
                          onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                          placeholder="Promo code (try WAYNEMART20)"
                          className="w-full pl-9 pr-3 py-2.5 rounded-full text-xs border outline-none min-h-[42px]"
                          style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                        />
                      </div>
                      <button
                        onClick={() => applyPreferences({ couponCode: couponInput })}
                        className="px-5 py-2.5 rounded-full text-xs font-bold text-white cursor-pointer min-h-[42px]"
                        style={{ backgroundColor: 'var(--bg-accent)' }}
                      >
                        Apply
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {['EXPRESS', 'SCHEDULED'].map((dt) => (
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

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold opacity-75">Repeat Order:</span>
                      {['NONE', 'WEEKLY', 'MONTHLY'].map((freq) => (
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

                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider opacity-70 mb-1.5 flex items-center gap-1.5">
                        <Bike className="w-3.5 h-3.5" /> Preferred Delivery Vehicle
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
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
                            onClick={() => setPreferredVehicleType(veh.id)}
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

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-1">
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
                            onClick={() => setPaymentMethod(pm.id)}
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
              <div className="p-4 sm:p-5 safe-pb border-t space-y-2.5" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}>
                {(error || primaryBlockerMsg) && (
                  <div
                    role="alert"
                    className="px-3 py-2 rounded-xl text-xs font-bold bg-amber-50 border border-amber-200 text-amber-900"
                  >
                    {error || primaryBlockerMsg}
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate">
                    Deliver to:{' '}
                    <strong>
                      {selectedAddress
                        ? `${selectedAddress.label ? `${selectedAddress.label} — ` : ''}${selectedAddress.line1}, ${selectedAddress.city} (${selectedAddress.pincode})`
                        : user && !user.addresses?.length
                        ? 'Please add your delivery address'
                        : 'Select a saved address'}
                    </strong>
                  </span>
                  <span className="text-emerald-700 font-bold shrink-0">Saved ₹{cart.combinedSavings}</span>
                </div>
                <motion.button
                  whileTap={{ scale: 0.98 }}
                  disabled={loading || !canProceedCheckout}
                  onClick={handleCheckout}
                  className="w-full min-h-[48px] py-3.5 rounded-full text-xs sm:text-sm font-extrabold text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: 'var(--bg-noir)' }}
                >
                  {loading
                    ? 'Processing Secure Checkout...'
                    : !selectedAddress
                    ? user && !user.addresses?.length
                      ? 'Please add your delivery address'
                      : 'Select Delivery Address to Pay'
                    : minOrderBlockerBucket
                    ? `Add ₹${Math.max(
                        0,
                        (minOrderBlockerBucket.store.minOrderValue || 0) -
                          (minOrderBlockerBucket.priceSnapshot?.itemSubtotal || 0)
                      )} More for Store Minimum`
                    : unserviceableBucket
                    ? needsDeliveryGps(unserviceableBucket)
                      ? 'Pin your delivery location'
                      : isDifferentLaunchedCity(unserviceableBucket)
                        ? 'Store does not deliver to this city'
                        : 'Outside Store Delivery Radius'
                    : stockBlockerBucket
                    ? 'Adjust Out-of-Stock Items'
                    : `Pay ₹${cart.combinedGrandTotal} • Place ${cart.storeCount} Order(s)`}
                </motion.button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}

      <RazorpayTestModal
        open={Boolean(pendingTestPayment)}
        payment={pendingTestPayment?.payment}
        checkoutGroupId={pendingTestPayment?.checkoutGroupId}
        preferredMethod={pendingTestPayment?.paymentMethod}
        user={user}
        onConfirmTestSuccess={async ({ gatewayOrderId, gatewayPaymentId, signature }) => {
          const verifyRes = await api.post('/payments/verify', {
            gatewayOrderId,
            gatewayPaymentId,
            signature,
          });
          const verifiedPayment = verifyRes.data?.data || {
            ...(pendingTestPayment?.payment || {}),
            gatewayOrderId,
            gatewayPaymentId,
            status: 'CAPTURED',
          };
          const receipt = {
            checkoutGroupId: pendingTestPayment.checkoutGroupId,
            orders: pendingTestPayment.orders,
            payment: verifiedPayment,
            paymentMethod: pendingTestPayment.paymentMethod,
            selectedAddress: pendingTestPayment.selectedAddress,
            paidAt: new Date().toISOString(),
          };
          setPendingTestPayment(null);
          await onRefreshCart();
          onCheckoutComplete(receipt);
          onClose();
        }}
        onCancel={() => {
          setPendingTestPayment(null);
          setError('Payment cancelled before completion. Your order is saved in Orders with pending payment.');
        }}
      />
    </AnimatePresence>
  );
}
