import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  MapPin,
  PackageCheck,
  RefreshCw,
  FileText,
  XCircle,
  Star,
  Truck,
  CheckCircle2,
  Clock,
  Navigation,
  KeyRound,
} from 'lucide-react';
import { api, API_BASE, resolveMediaUrl } from '../lib/api.js';
import {
  acquireCustomerSocket,
  releaseCustomerSocket,
  subscribeCustomerOrder,
  unsubscribeCustomerOrder,
} from '../lib/socket.js';
import { DEFAULT_STALE_MS, dedupedFetch, getCacheEntry } from '../lib/fastCache.js';
import { ApiErrorBanner, OrdersListSkeleton, useDelayedLoading } from './Skeleton.jsx';
const LiveTrackingModal = lazy(() =>
  import('./LiveTrackingModal.jsx').then((m) => ({ default: m.LiveTrackingModal }))
);

const STATUS_STEPS = ['PLACED', 'ACCEPTED', 'PREPARING', 'PACKED', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED'];

export function OrdersView({ onRefreshCart, onOpenCart }) {
  const initialOrdersEntry = useMemo(() => getCacheEntry('orders:my', DEFAULT_STALE_MS), []);
  const [orders, setOrders] = useState(() => initialOrdersEntry?.data || []);
  const [loading, setLoading] = useState(() => !initialOrdersEntry?.data);
  const [loadError, setLoadError] = useState('');
  const [ratingOrder, setRatingOrder] = useState(null);
  const [storeRating, setStoreRating] = useState(5);
  const [deliveryRating, setDeliveryRating] = useState(5);
  const [comment, setComment] = useState('');
  const [liveCoords, setLiveCoords] = useState({});
  const [feedback, setFeedback] = useState('');
  const [trackingOrderId, setTrackingOrderId] = useState(null);
  const ordersAbortRef = useRef(null);
  const showSkeleton = useDelayedLoading(loading, orders.length > 0, 120);

  useEffect(() => {
    if (!ratingOrder) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setRatingOrder(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ratingOrder]);

  const fetchOrders = useCallback(async (forceRefresh = false) => {
    ordersAbortRef.current?.abort();
    const controller = new AbortController();
    ordersAbortRef.current = controller;

    const entry = !forceRefresh ? getCacheEntry('orders:my', DEFAULT_STALE_MS) : null;
    if (entry?.data) {
      setOrders(entry.data);
      setLoading(false);
      setLoadError('');
      if (entry.isFresh) return;
    } else if (orders.length === 0) {
      setLoading(true);
    }
    setLoadError('');
    try {
      const list = await dedupedFetch('orders:my', async () => {
        const res = await api.get('/orders', { signal: controller.signal });
        return res.data.data || [];
      });
      if (!controller.signal.aborted) {
        setOrders(list);
      }
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
      if (!entry?.data && orders.length === 0) {
        setLoadError(err?.response?.data?.message || 'Unable to load your orders right now.');
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [orders.length]);

  useEffect(() => {
    fetchOrders();
    return () => ordersAbortRef.current?.abort();
  }, []);

  const activeOrderIdsKey = useMemo(
    () =>
      orders
        .filter((o) => !['DELIVERED', 'CANCELLED', 'REJECTED', 'REFUNDED'].includes(o.status))
        .map((o) => o._id)
        .sort()
        .join(','),
    [orders]
  );

  useEffect(() => {
    const token = localStorage.getItem('waynemart_customer_token');
    if (!token || !activeOrderIdsKey) return undefined;

    const ids = activeOrderIdsKey.split(',').filter(Boolean);
    const socket = acquireCustomerSocket(token);
    if (!socket) return undefined;
    const onStatus = () => fetchOrders(true);
    const onAssigned = () => fetchOrders(true);
    const onLocation = (payload) => {
      if (!payload?.orderId) return;
      if (Array.isArray(payload.coordinates) && payload.coordinates.length === 2) {
        setLiveCoords((prev) => ({ ...prev, [payload.orderId]: payload.coordinates }));
      }
      setOrders((prev) =>
        prev.map((o) =>
          String(o._id) === String(payload.orderId)
            ? {
                ...o,
                status: payload.status || o.status,
                estimatedMinutes: payload.estimatedMinutes ?? o.estimatedMinutes,
                trackingMeta: payload.trackingMeta ? { ...(o.trackingMeta || {}), ...payload.trackingMeta } : o.trackingMeta,
              }
            : o
        )
      );
    };
    socket.on('order:status_updated', onStatus);
    socket.on('order:delivery_assigned', onAssigned);
    socket.on('delivery:location_update', onLocation);
    ids.forEach((orderId) => subscribeCustomerOrder(socket, orderId));

    return () => {
      ids.forEach((orderId) => unsubscribeCustomerOrder(socket, orderId));
      socket.off('order:status_updated', onStatus);
      socket.off('order:delivery_assigned', onAssigned);
      socket.off('delivery:location_update', onLocation);
      releaseCustomerSocket(socket);
    };
  }, [activeOrderIdsKey]);

  const handleCancelOrder = async (orderId, itemId) => {
    try {
      await api.post(`/orders/${orderId}/cancel`, {
        itemIds: itemId ? [itemId] : [],
        reason: itemId ? 'Partial item cancellation by customer' : 'Customer requested cancellation',
      });
      setFeedback('Cancellation & eligible refund processed.');
      await fetchOrders();
    } catch (err) {
      const msg = err?.response?.data?.message || 'Unable to cancel';
      setFeedback(msg);
    }
  };

  const handleReorder = async (orderId) => {
    try {
      const res = await api.post(`/orders/${orderId}/reorder`);
      setFeedback(res.data.message);
      await onRefreshCart();
      onOpenCart();
    } catch (err) {
      setFeedback(err?.response?.data?.message || 'Unable to reorder items right now');
    }
  };

  const handleSubstitution = async (orderId, itemId, approved) => {
    try {
      await api.post(`/orders/${orderId}/substitution`, { itemId, approved });
      await fetchOrders(true);
    } catch (err) {
      setFeedback(err?.response?.data?.message || 'Could not update substitution preference');
    }
  };

  const handleResendOtp = async (orderId) => {
    try {
      const res = await api.post(`/orders/${orderId}/resend-otp`);
      setFeedback(
        res.data?.data?.deliveryOtp
          ? `Fresh Delivery OTP issued: ${res.data.data.deliveryOtp}`
          : 'Fresh Delivery OTP issued!'
      );
      await fetchOrders(true);
    } catch (err) {
      const msg = err?.response?.data?.message || 'Unable to resend OTP right now';
      setFeedback(msg);
    }
  };

  const submitRatings = async (e) => {
    e.preventDefault();
    if (!ratingOrder) return;
    try {
      await api.post(`/orders/${ratingOrder._id}/ratings`, {
        storeRating,
        storeComment: comment,
        deliveryRating: ratingOrder.deliveryPartner ? deliveryRating : undefined,
        deliveryComment: comment,
      });
      setRatingOrder(null);
      setComment('');
      setFeedback('Ratings submitted! Thank you.');
      await fetchOrders(true);
    } catch (err) {
      setFeedback(err?.response?.data?.message || 'Could not submit ratings');
    }
  };

  const openInvoice = async (orderId) => {
    try {
      const token = localStorage.getItem('waynemart_customer_token');
      const res = await fetch(`${API_BASE}/orders/${orderId}/invoice`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Invoice unavailable');
      const html = await res.text();
      const w = window.open('', '_blank');
      if (w) {
        w.document.write(html);
        w.document.close();
      }
    } catch {
      setFeedback('Unable to open GST invoice right now');
    }
  };

  if (showSkeleton || (loading && orders.length === 0)) return <OrdersListSkeleton count={2} />;
  if (loadError && orders.length === 0) return <ApiErrorBanner message={loadError} onRetry={fetchOrders} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold">Live Orders &amp; Tracking</h2>
          <p className="text-xs opacity-75">Real-time Socket.IO status updates, OTP handoff &amp; downloadable GST invoices</p>
        </div>
        <button
          onClick={fetchOrders}
          className="px-4 py-2 min-h-[42px] rounded-full text-xs font-bold flex items-center gap-1.5 border cursor-pointer shrink-0"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {feedback && (
        <div className="p-3 rounded-2xl text-xs font-bold text-white" style={{ backgroundColor: 'var(--botanical)' }}>
          {feedback}
        </div>
      )}

      {orders.length === 0 ? (
        <div className="themed-card rounded-[28px] p-10 text-center">
          <PackageCheck className="w-10 h-10 mx-auto mb-2 opacity-50" />
          <p className="font-bold">No orders yet</p>
          <p className="text-xs opacity-70 mt-1">Place your first quick commerce order to watch live dispatch &amp; tracking.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const stepIdx = STATUS_STEPS.indexOf(order.status);
            const coords = liveCoords[order._id] || order.deliveryPartner?.currentLocation?.coordinates;
            return (
              <motion.div
                key={order._id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="themed-card rounded-[28px] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span className="font-extrabold text-sm sm:text-base">#{order.orderNumber}</span>
                      <span
                        className="px-3 py-0.5 rounded-full text-[11px] font-bold text-white"
                        style={{
                          backgroundColor:
                            order.status === 'DELIVERED'
                              ? 'var(--botanical)'
                              : order.status === 'CANCELLED' || order.status === 'REJECTED'
                              ? '#b91c1c'
                              : 'var(--bg-accent)',
                        }}
                      >
                        {order.status.replace(/_/g, ' ')}
                      </span>
                      {order.deliveryOtp && !['DELIVERED', 'CANCELLED'].includes(order.status) && (
                        <span className="px-3 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-900">
                          Delivery OTP: {order.deliveryOtp}
                        </span>
                      )}
                    </div>
                    <p className="text-xs mt-1 opacity-75">
                      {order.store?.name} • {new Date(order.createdAt).toLocaleString()} • {order.paymentMethod} ({order.paymentStatus})
                    </p>
                  </div>

                  <div className="text-right">
                    <div className="text-xl font-extrabold">₹{order.priceSnapshot?.grandTotal}</div>
                    {order.refundAmount > 0 && <div className="text-[11px] text-emerald-700 font-bold">Refunded ₹{order.refundAmount}</div>}
                  </div>
                </div>

                {stepIdx >= 0 && (
                  <div className="grid grid-cols-7 gap-1 pt-1">
                    {STATUS_STEPS.map((st, idx) => (
                      <div key={st} className="text-center">
                        <div
                          className="h-1.5 rounded-full mb-1 transition-all"
                          style={{ backgroundColor: idx <= stepIdx ? 'var(--botanical)' : 'var(--bg-pill-soft)' }}
                        />
                        <span className="text-[9px] font-bold opacity-75 hidden sm:inline">{st.replace(/_/g, ' ')}</span>
                      </div>
                    ))}
                  </div>
                )}

                {order.deliveryPartner && (
                  <div
                    className="p-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-3"
                    style={{ backgroundColor: 'var(--bg-elevated)' }}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full flex items-center justify-center text-white" style={{ backgroundColor: 'var(--bg-noir)' }}>
                        <Truck className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-extrabold">{order.deliveryPartner.fullName}</div>
                        <div className="text-[11px] opacity-75">
                          {order.deliveryPartner.vehicleType} • {order.deliveryPartner.vehicleNumber} • ★{' '}
                          {order.deliveryPartner.metrics?.ratingAverage || 4.8}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {coords && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white font-semibold">
                          <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                          Live GPS: {coords[1].toFixed(4)}, {coords[0].toFixed(4)}
                        </span>
                      )}
                      {order.trackingMeta?.trackingPhase && (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 text-[11px] font-bold">
                          {order.trackingMeta.trackingPhase.replace(/_/g, ' ')}
                        </span>
                      )}
                      {['MAPBOX', 'GOOGLE_MAPS', 'OSRM'].includes(order.trackingMeta?.routeProvider) &&
                        order.trackingMeta?.riderToCustomerEtaMin != null && (
                        <span className="inline-flex items-center gap-1 font-bold">
                          <Clock className="w-3.5 h-3.5" /> ETA {order.trackingMeta.riderToCustomerEtaMin}m
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  {order.items.map((item) => (
                    <div
                      key={item._id}
                      className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl"
                      style={{ backgroundColor: 'var(--bg-elevated)' }}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <img
                          src={resolveMediaUrl(item.image) || 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=200&q=80'}
                          alt=""
                          className="w-10 h-10 rounded-xl object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold break-words">
                            {item.name} × {item.quantity}{' '}
                            {item.itemStatus === 'CANCELLED' && <span className="text-red-600">(Cancelled)</span>}
                          </p>
                          <p className="text-[11px] opacity-70">₹{item.unitPrice} each • Subtotal ₹{item.lineTotal}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {item.substitution?.requested && item.substitution.customerApproved === null && (
                          <div className="flex items-center gap-1.5 text-[11px]">
                            <span className="font-semibold">Sub: {item.substitution.substituteName}?</span>
                            <button
                              onClick={() => handleSubstitution(order._id, item._id, true)}
                              className="px-2 py-1 rounded-full bg-emerald-700 text-white font-bold cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => handleSubstitution(order._id, item._id, false)}
                              className="px-2 py-1 rounded-full bg-red-700 text-white font-bold cursor-pointer"
                            >
                              Decline
                            </button>
                          </div>
                        )}
                        {['PLACED', 'ACCEPTED', 'PREPARING'].includes(order.status) &&
                          item.itemStatus === 'ACTIVE' &&
                          order.items.filter((i) => i.itemStatus === 'ACTIVE').length > 1 && (
                            <button
                              onClick={() => handleCancelOrder(order._id, item._id)}
                              className="text-[11px] font-bold text-red-700 underline cursor-pointer"
                            >
                              Cancel Item
                            </button>
                          )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <div className="flex flex-wrap gap-2">
                    {!['CANCELLED', 'REJECTED', 'REFUNDED'].includes(order.status) && (
                      <button
                        onClick={() => setTrackingOrderId(order._id)}
                        className="px-3.5 py-1.5 rounded-full text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                        style={{ backgroundColor: 'var(--bg-noir)' }}
                      >
                        <Navigation className="w-3.5 h-3.5 text-emerald-400" /> Track Live Map
                      </button>
                    )}
                    {['PICKED_UP', 'OUT_FOR_DELIVERY'].includes(order.status) && (
                      <button
                        onClick={() => handleResendOtp(order._id)}
                        className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 flex items-center gap-1.5 cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" /> Resend OTP
                      </button>
                    )}
                    <button
                      onClick={() => openInvoice(order._id)}
                      className="px-3.5 py-1.5 rounded-full text-xs font-bold border flex items-center gap-1.5 cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <FileText className="w-3.5 h-3.5" /> Tax Invoice / PDF
                    </button>
                    <button
                      onClick={() => handleReorder(order._id)}
                      className="px-3.5 py-1.5 rounded-full text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-accent)' }}
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Reorder
                    </button>
                    {['PLACED', 'ACCEPTED', 'PREPARING', 'PACKED'].includes(order.status) && (
                      <button
                        onClick={() => handleCancelOrder(order._id)}
                        className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-red-100 text-red-800 flex items-center gap-1.5 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Cancel Order
                      </button>
                    )}
                    {order.status === 'DELIVERED' && !order.storeRating?.rating && (
                      <button
                        onClick={() => setRatingOrder(order)}
                        className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Star className="w-3.5 h-3.5" /> Rate Store &amp; Rider
                      </button>
                    )}
                    {order.storeRating?.rating && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Rated ★ {order.storeRating.rating}
                      </span>
                    )}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {ratingOrder && (
        <div
          onClick={() => setRatingOrder(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={submitRatings}
            className="themed-card rounded-[28px] p-6 max-w-md w-full space-y-4"
          >
            <h3 className="font-editorial text-2xl font-bold">Rate Order #{ratingOrder.orderNumber}</h3>
            <div>
              <label className="text-xs font-bold block mb-1">Store Quality ({storeRating}/5)</label>
              <input type="range" min={1} max={5} value={storeRating} onChange={(e) => setStoreRating(Number(e.target.value))} className="w-full" />
            </div>
            {ratingOrder.deliveryPartner && (
              <div>
                <label className="text-xs font-bold block mb-1">Delivery Partner ({deliveryRating}/5)</label>
                <input type="range" min={1} max={5} value={deliveryRating} onChange={(e) => setDeliveryRating(Number(e.target.value))} className="w-full" />
              </div>
            )}
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Share feedback on freshness & delivery speed..."
              className="w-full p-3 rounded-2xl text-xs border"
              rows={3}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRatingOrder(null)} className="px-4 py-2 rounded-full text-xs font-bold border cursor-pointer">
                Close
              </button>
              <button type="submit" className="px-5 py-2 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
                Submit Rating
              </button>
            </div>
          </form>
        </div>
      )}

      {trackingOrderId && (
        <Suspense fallback={null}>
          <LiveTrackingModal orderId={trackingOrderId} onClose={() => setTrackingOrderId(null)} />
        </Suspense>
      )}
    </div>
  );
}
