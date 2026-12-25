import React, { Suspense, lazy, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  Clock,
  MapPin,
  Phone,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Truck,
  Wifi,
} from 'lucide-react';
import { api } from '../lib/api.js';
import {
  acquireCustomerSocket,
  releaseCustomerSocket,
  subscribeCustomerOrder,
  unsubscribeCustomerOrder,
} from '../lib/socket.js';
import { ApiErrorBanner, LiveTrackingSkeleton, useDelayedLoading } from './Skeleton.jsx';
const LiveTrackingMap = lazy(() =>
  import('./LiveTrackingMap.jsx').then((m) => ({ default: m.LiveTrackingMap }))
);

const CUSTOMER_TIMELINE_STEPS = [
  { key: 'ORDER_PLACED', title: 'Order Placed', desc: 'Confirmed in WayneMart system' },
  { key: 'SELLER_ACCEPTED', title: 'Seller Accepted', desc: 'Store received and accepted your order' },
  { key: 'PREPARING', title: 'Preparing Order', desc: 'Items are being freshly packed' },
  { key: 'READY_FOR_PICKUP', title: 'Ready for Pickup', desc: 'Packed & staged for rider handover' },
  { key: 'RIDER_SEARCH_PENDING', title: 'Finding Nearby Partner', desc: 'Searching verified riders within 10 KM' },
  { key: 'RIDER_HEADING_TO_SELLER', title: 'Rider Heading to Store', desc: 'Delivery partner en route to pickup' },
  { key: 'RIDER_ARRIVED_AT_SELLER', title: 'Rider Arrived at Store', desc: 'Verifying pickup OTP at store counter' },
  { key: 'ON_THE_WAY', title: 'Picked Up & On the Way', desc: 'Live transit toward your address' },
  { key: 'NEAR_CUSTOMER', title: 'Near Your Location', desc: 'Rider is under 800m away' },
  { key: 'ARRIVED_AT_CUSTOMER', title: 'Arrived & OTP Verification', desc: 'Share your Delivery OTP to complete' },
  { key: 'DELIVERED', title: 'Order Delivered', desc: 'Handed over safely!' },
];

export function LiveTrackingModal({ orderId, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [socketConnected, setSocketConnected] = useState(false);
  const [otpMessage, setOtpMessage] = useState('');
  const showSkeleton = useDelayedLoading(loading, Boolean(data), 100);

  const fetchTracking = async (signal) => {
    if (!orderId) return null;
    setLoading(true);
    setLoadError('');
    try {
      const res = await api.get(`/orders/${orderId}/tracking`, { signal });
      if (!signal?.aborted) {
        setData(res.data.data);
      }
      return res.data.data;
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return null;
      setLoadError(err?.response?.data?.message || 'Unable to load live tracking telemetry.');
      return null;
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    if (!orderId) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const controller = new AbortController();
    let socket = null;
    let detachSocketListeners = null;

    fetchTracking(controller.signal).then((snapshot) => {
      if (controller.signal.aborted) return;
      if (snapshot && ['DELIVERED', 'CANCELLED', 'REJECTED'].includes(snapshot.status)) {
        return;
      }
      const token = localStorage.getItem('waynemart_customer_token');
      if (!token) return;
      socket = acquireCustomerSocket(token);
      if (!socket) return;
      const onConnect = () => {
        setSocketConnected(true);
      };
      const onDisconnect = () => setSocketConnected(false);
      const onLocation = (payload) => {
        if (String(payload.orderId) !== String(orderId)) return;
        setData((prev) =>
          prev
            ? {
                ...prev,
                riderLocation: payload.coordinates ? { lat: payload.coordinates[1], lng: payload.coordinates[0] } : prev.riderLocation,
                lastLocationUpdatedAt: payload.updatedAt || new Date().toISOString(),
                estimatedMinutes: payload.estimatedMinutes ?? prev.estimatedMinutes,
                riderToCustomerKm: payload.trackingMeta?.riderToCustomerKm ?? prev.riderToCustomerKm,
                riderToStoreKm: payload.trackingMeta?.riderToStoreKm ?? prev.riderToStoreKm,
                routePolyline: payload.trackingMeta?.routePolyline || prev.routePolyline,
                trackingPhase: payload.trackingMeta?.trackingPhase || prev.trackingPhase,
                staleGps: false,
              }
            : prev
        );
      };
      const onTerminalOrStatus = () => fetchTracking(controller.signal);
      const onAssigned = () => fetchTracking(controller.signal);
      const onArrivedAtStore = () => fetchTracking(controller.signal);
      socket.on('connect', onConnect);
      socket.on('disconnect', onDisconnect);
      socket.on('delivery:location_update', onLocation);
      socket.on('order:status_updated', onTerminalOrStatus);
      socket.on('order:delivery_assigned', onAssigned);
      socket.on('delivery:pickup:arrived', onArrivedAtStore);
      subscribeCustomerOrder(socket, orderId);
      setSocketConnected(socket.connected);
      detachSocketListeners = () => {
        socket.off('connect', onConnect);
        socket.off('disconnect', onDisconnect);
        socket.off('delivery:location_update', onLocation);
        socket.off('order:status_updated', onTerminalOrStatus);
        socket.off('order:delivery_assigned', onAssigned);
        socket.off('delivery:pickup:arrived', onArrivedAtStore);
      };
    });

    return () => {
      controller.abort();
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
      detachSocketListeners?.();
      unsubscribeCustomerOrder(socket, orderId);
      releaseCustomerSocket(socket);
    };
  }, [orderId]);

  const handleResendOtp = async () => {
    if (!orderId) return;
    try {
      const res = await api.post(`/orders/${orderId}/resend-otp`);
      setOtpMessage(`New Delivery OTP: ${res.data.data.deliveryOtp}`);
      await fetchTracking();
    } catch (err) {
      setOtpMessage(err?.response?.data?.message || 'Unable to resend OTP yet');
    }
  };

  const currentPhaseIdx = CUSTOMER_TIMELINE_STEPS.findIndex((s) => s.key === data?.trackingPhase);

  return (
    <AnimatePresence>
      {orderId && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ y: 24, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 20, opacity: 0, scale: 0.97 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl rounded-[24px] sm:rounded-[32px] overflow-hidden shadow-2xl border border-white/20 my-auto max-h-[92vh] flex flex-col"
            style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-primary)' }}
          >
            <div className="p-4 sm:p-5 text-white flex flex-wrap items-center justify-between gap-3" style={{ backgroundColor: 'var(--bg-nav)' }}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs">
                  <span className="font-extrabold">Order #{data?.orderNumber || '...'}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 font-bold flex items-center gap-1">
                    <Wifi className="w-3 h-3" /> {socketConnected ? 'LIVE SOCKET' : 'SYNCED'}
                  </span>
                  {data?.isDelayed && (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-500 text-black font-bold flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> Slight Delay
                    </span>
                  )}
                </div>
                <h2 className="font-editorial text-2xl sm:text-3xl font-bold mt-1">
                  {data?.status === 'DELIVERED'
                    ? 'Order Delivered Successfully!'
                    : data?.estimatedMinutes != null
                    ? `Your order will arrive in approximately ${data.estimatedMinutes} minutes`
                    : 'Tracking Your Live Order'}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={fetchTracking}
                  className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                  title="Refresh GPS & ETA"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
                <button
                  onClick={onClose}
                  className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-3.5 sm:p-5 overflow-y-auto space-y-5">
              {showSkeleton || (loading && !data) ? (
                <LiveTrackingSkeleton />
              ) : loadError && !data ? (
                <ApiErrorBanner message={loadError} onRetry={fetchTracking} />
              ) : !data ? (
                <LiveTrackingSkeleton />
              ) : (
                <div className="grid lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-7 space-y-3 min-w-0">
                    <Suspense fallback={<div className="w-full h-56 sm:h-72 lg:h-80 rounded-[24px] skeleton-shimmer" />}>
                      <LiveTrackingMap
                        storeLocation={data.storeLocation}
                        customerLocation={data.customerLocation}
                        riderLocation={data.riderLocation}
                        lastLocationUpdatedAt={data.lastLocationUpdatedAt}
                        routePolyline={data.routePolyline || []}
                        heightClass="h-56 sm:h-72 lg:h-80"
                      />
                    </Suspense>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="p-3 rounded-2xl border" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                        <div className="opacity-70 text-[11px]">
                          {['RIDER_HEADING_TO_SELLER', 'RIDER_ARRIVED_AT_SELLER'].includes(data.trackingPhase)
                            ? 'Rider to Store'
                            : 'Remaining Distance'}
                        </div>
                        <div className="font-extrabold text-sm mt-0.5">
                          {['RIDER_HEADING_TO_SELLER', 'RIDER_ARRIVED_AT_SELLER'].includes(data.trackingPhase)
                            ? data.riderToStoreKm !== null
                              ? `${data.riderToStoreKm} km to store`
                              : 'Heading to store...'
                            : data.riderToCustomerKm !== null
                            ? `${data.riderToCustomerKm} km`
                            : 'Calculating...'}
                        </div>
                      </div>
                      <div className="p-3 rounded-2xl border" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                        <div className="opacity-70 text-[11px]">Distance Travelled</div>
                        <div className="font-extrabold text-sm mt-0.5">{data.distanceTravelledKm || 0} km</div>
                      </div>
                      <div className="p-3 rounded-2xl border" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                        <div className="opacity-70 text-[11px]">Expected Arrival</div>
                        <div className="font-extrabold text-sm mt-0.5 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {data.expectedArrivalAt
                            ? new Date(data.expectedArrivalAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                            : data.estimatedMinutes != null
                            ? `${data.estimatedMinutes} min`
                            : 'Route ETA unavailable'}
                        </div>
                      </div>
                    </div>

                    {data.staleGps && data.status !== 'DELIVERED' && (
                      <div className="p-2.5 rounded-2xl bg-amber-100 text-amber-900 text-xs font-semibold flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        Rider GPS signal is temporarily delayed; showing last verified location.
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-5 space-y-4">
                    {data.order?.deliveryPartner ? (
                      <div className="p-4 rounded-2xl border space-y-3" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-full bg-[#16a34a] text-white flex items-center justify-center">
                              <Truck className="w-5 h-5" />
                            </div>
                            <div>
                              <div className="font-extrabold text-sm">{data.order.deliveryPartner.fullName}</div>
                              <div className="text-[11px] opacity-75">
                                {data.order.deliveryPartner.vehicleType} • {data.order.deliveryPartner.vehicleNumber} • ★{' '}
                                {data.order.deliveryPartner.metrics?.ratingAverage || 4.8}
                              </div>
                            </div>
                          </div>
                          <a
                            href={`tel:${data.order.deliveryPartner.phone || ''}`}
                            className="px-3 py-1.5 rounded-full text-xs font-bold text-white flex items-center gap-1"
                            style={{ backgroundColor: 'var(--bg-noir)' }}
                          >
                            <Phone className="w-3 h-3" /> Call
                          </a>
                        </div>
                        {data.lastLocationUpdatedAt && (
                          <div className="text-[11px] opacity-70 flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-emerald-700" />
                            Last GPS ping: {new Date(data.lastLocationUpdatedAt).toLocaleTimeString()}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="p-4 rounded-2xl border text-xs" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                        <strong>Finding Nearby Rider (Strict 10 KM Radius)</strong>
                        <p className="opacity-75 mt-1">As soon as the store marks your package ready, the closest verified partner is assigned.</p>
                      </div>
                    )}

                    {data.order?.deliveryOtp && data.status !== 'DELIVERED' && data.status !== 'CANCELLED' && (
                      <div className="p-4 rounded-2xl border bg-amber-50 border-amber-200 text-amber-950 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className="text-xs font-bold flex items-center gap-1.5">
                            <ShieldCheck className="w-4 h-4" /> Customer Delivery OTP
                          </span>
                          <span className="text-xl font-extrabold tracking-widest">{data.order.deliveryOtp}</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span>Share only when rider reaches you.</span>
                          <button onClick={handleResendOtp} className="font-extrabold underline cursor-pointer">
                            Resend OTP
                          </button>
                        </div>
                        {otpMessage && <div className="text-[11px] font-bold text-emerald-800">{otpMessage}</div>}
                      </div>
                    )}

                    <div className="p-4 rounded-2xl border max-h-60 overflow-y-auto space-y-2.5" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                      <div className="text-xs font-extrabold uppercase tracking-wider opacity-70">Live Delivery Timeline</div>
                      {CUSTOMER_TIMELINE_STEPS.map((step, i) => {
                        const done = currentPhaseIdx >= i;
                        const isCurrent = currentPhaseIdx === i;
                        return (
                          <div key={step.key} className="flex items-start gap-2.5 text-xs">
                            <div
                              className="w-5 h-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 text-[10px] font-bold"
                              style={{
                                backgroundColor: done ? '#16a34a' : 'var(--bg-pill-soft)',
                                color: done ? '#fff' : 'var(--text-muted)',
                              }}
                            >
                              {done ? <CheckCircle2 className="w-3 h-3" /> : i + 1}
                            </div>
                            <div>
                              <div className={`font-bold ${isCurrent ? 'text-emerald-700' : done ? '' : 'opacity-55'}`}>
                                {step.title}
                              </div>
                              <div className="text-[10px] opacity-65">{step.desc}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
