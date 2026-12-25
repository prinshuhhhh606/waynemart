import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { io } from 'socket.io-client';
import {
  Bike,
  Power,
  Navigation,
  MapPin,
  Wallet,
  Clock,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  ShieldCheck,
  History,
  Phone,
  Wifi,
  RefreshCw,
  X,
  LayoutDashboard,
  PackageSearch,
  Truck,
  BadgeCheck,
  UserRound,
  Bell,
  CircleHelp,
  Settings,
  Star,
  Menu,
  Search,
  CalendarDays,
  PackageCheck,
} from 'lucide-react';
import { api, SOCKET_URL, CUSTOMER_PORTAL_URL } from './lib/api.js';
import {
  MAX_GPS_ACCURACY_METERS,
  createGpsSessionController,
  detectDeviceLocationProfile,
  formatGeolocationError,
  isValidBrowserReading,
  queryGeolocationPermissionState,
  requestInitialPositionPermission,
} from './lib/gpsAcquisition.js';
import { ThemeProvider, ThemeSwitcher } from './context/ThemeContext.jsx';
import { ApiErrorBanner, DeliveryDashboardSkeleton, SkeletonBox, useDelayedLoading } from './components/Skeleton.jsx';
import { PanelNotificationBell, PanelToast, formatRelativeTime, getNotificationMeta } from './components/PanelNotificationWidget.jsx';

const LiveRiderMap = lazy(() => import('./components/LiveRiderMap.jsx'));

function consumeSsoHash(tokenKey, refreshKey) {
  try {
    if (window.location.hash.startsWith('#sso=')) {
      const encoded = window.location.hash.slice(5);
      const parsed = JSON.parse(decodeURIComponent(atob(encoded)));
      if (parsed?.t) localStorage.setItem(tokenKey, parsed.t);
      if (parsed?.r) localStorage.setItem(refreshKey, parsed.r);
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  } catch {
    // ignore malformed hash
  }
}

const OfferExpiryCountdown = React.memo(function OfferExpiryCountdown({ expiresAt, onExpire }) {
  const [nowMs, setNowMs] = useState(Date.now());
  const expiredNotifiedRef = useRef(false);

  useEffect(() => {
    expiredNotifiedRef.current = false;
  }, [expiresAt]);

  useEffect(() => {
    const timerId = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timerId);
  }, []);

  const secondsLeft = Math.max(0, Math.floor((new Date(expiresAt).getTime() - nowMs) / 1000));

  useEffect(() => {
    if (secondsLeft === 0 && !expiredNotifiedRef.current && typeof onExpire === 'function') {
      expiredNotifiedRef.current = true;
      onExpire();
    }
  }, [secondsLeft, onExpire]);

  return (
    <span className="flex items-center gap-1 text-xs font-extrabold text-red-700">
      <Clock className="w-3.5 h-3.5" /> {secondsLeft}s left
    </span>
  );
});

const VALID_DELIVERY_TABS = [
  'dashboard',
  'requests',
  'active',
  'history',
  'earnings',
  'notifications',
  'kyc',
  'vehicle',
  'profile',
  'help',
  'settings',
];

function getInitialDeliveryTab() {
  if (typeof window === 'undefined') return 'dashboard';
  const hashVal = window.location.hash.replace(/^#/, '').trim();
  if (VALID_DELIVERY_TABS.includes(hashVal)) return hashVal;
  const queryTab = new URLSearchParams(window.location.search).get('tab');
  return VALID_DELIVERY_TABS.includes(queryTab) ? queryTab : 'dashboard';
}

function DeliveryPartnerApp() {
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(() =>
    Boolean(localStorage.getItem('waynemart_delivery_token') || localStorage.getItem('waynemart_delivery_refresh'))
  );
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [authMode, setAuthMode] = useState('login');
  const [authError, setAuthError] = useState('');
  const [authForm, setAuthForm] = useState({ name: '', email: 'delivery@waynemart.com', phone: '', password: 'Password@123' });

  const [needsProfileReg, setNeedsProfileReg] = useState(false);
  const [submittingReg, setSubmittingReg] = useState(false);
  const [regError, setRegError] = useState('');
  const [togglingAvailability, setTogglingAvailability] = useState(false);
  const [regForm, setRegForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    governmentIdType: 'AADHAAR',
    governmentIdNumber: '',
    drivingLicenceNumber: '',
    vehicleType: 'EV_SCOOTER',
    vehicleNumber: '',
    accountNumber: '',
    ifscCode: '',
  });
  const [kycFiles, setKycFiles] = useState({});
  const [kycExpiry, setKycExpiry] = useState({});
  const [kycUploading, setKycUploading] = useState(false);

  const [partner, setPartner] = useState(null);
  const [kpis, setKpis] = useState({});
  const [offers, setOffers] = useState([]);
  const [incomingOffer, setIncomingOffer] = useState(null);
  const [activeOrders, setActiveOrders] = useState([]);
  const [selectedActiveOrderId, setSelectedActiveOrderId] = useState('');
  const [history, setHistory] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [tab, setTab] = useState(getInitialDeliveryTab);
  const [notificationFilter, setNotificationFilter] = useState('ALL');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [historyStatus, setHistoryStatus] = useState('ALL');
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [notificationItems, setNotificationItems] = useState([]);
  const [serverNotifications, setServerNotifications] = useState([]);
  const [unreadServerNotifs, setUnreadServerNotifs] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(() => localStorage.getItem('waynemart_delivery_sound') === 'true');

  const [otpInputs, setOtpInputs] = useState({});
  const [codConfirmedMap, setCodConfirmedMap] = useState({});
  const [cardErrorMap, setCardErrorMap] = useState({});

  const [rejectOfferTarget, setRejectOfferTarget] = useState(null);
  const [rejectOfferReason, setRejectOfferReason] = useState('Distance too far');
  const [respondingAssignmentId, setRespondingAssignmentId] = useState('');
  const respondingOfferIdsRef = useRef(new Set());
  const [issueOrderTarget, setIssueOrderTarget] = useState(null);
  const [issueAction, setIssueAction] = useState('RETURN_TO_STORE');
  const [issueReason, setIssueReason] = useState('');

  const [gpsStatus, setGpsStatus] = useState({ state: 'IDLE' });
  const [locationTelemetry, setLocationTelemetry] = useState({
    latestGpsReading: null,
    lastVerifiedLocation: null,
    resolvedAddress: null,
    gpsIsStale: true,
    preferredAccuracyMeters: 50,
    gpsGracePeriodMs: 120000,
  });
  const [manualFallbackForm, setManualFallbackForm] = useState({ lat: '', lng: '' });
  const [savingManualFallback, setSavingManualFallback] = useState(false);
  const [showLocationHelpModal, setShowLocationHelpModal] = useState(false);
  const [runtimeConfig, setRuntimeConfig] = useState({
    deliveryTestMode: false,
    kycBypassActive: false,
    preferredAccuracyMeters: 50,
    gpsAccuracyThresholdMeters: MAX_GPS_ACCURACY_METERS,
    gpsAcquisitionWindowMs: 30000,
    gpsGracePeriodMs: 120000,
    mapboxConfigured: false,
    mapboxPublicToken: '',
    nodeEnv: 'development',
  });

  const socketRef = useRef(null);
  const dashboardAbortRef = useRef(null);
  const gpsControllerRef = useRef(null);
  const partnerRef = useRef(null);
  const latestCoordsRef = useRef(null);
  const gpsPingInFlightRef = useRef(false);
  const lastSentFixRef = useRef({ key: '', sentAt: 0 });
  const manualOfflineRef = useRef(false);
  const gpsAccuracyThresholdRef = useRef(MAX_GPS_ACCURACY_METERS);
  const gpsAcquisitionWindowRef = useRef(30000);
  const runtimeConfigRef = useRef(runtimeConfig);
  const soundEnabledRef = useRef(soundEnabled);
  const handledOfferKeysRef = useRef(new Set());
  const ackedOfferKeysRef = useRef(new Set());
  const socketConnectedRef = useRef(false);
  const retryTimerRef = useRef(null);
  const retryAttemptRef = useRef(0);
  const pendingOnlineIntentRef = useRef(false);
  const autoGpsBootstrappedPartnerRef = useRef('');
  const permissionStatusRef = useRef(null);
  const permissionChangeHandlerRef = useRef(null);
  const toastTimerRef = useRef(null);
  const unmountedRef = useRef(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [toast, setToast] = useState('');
  const deviceProfile = useMemo(() => detectDeviceLocationProfile(), []);

  const getOfferIdentityKey = (offerLike) => {
    if (!offerLike) return '';
    const aId = String(offerLike.assignmentId || offerLike._id || '');
    const latestAttempt = offerLike.attempts?.[offerLike.attempts.length - 1];
    const round = Number(offerLike.dispatchRound || offerLike.round || latestAttempt?.round || 1);
    const offerToken = String(
      offerLike.offerId ||
        latestAttempt?.offerId ||
        offerLike.currentOfferId ||
        offerLike.currentOfferExpiresAt ||
        offerLike.expiresAt ||
        ''
    );
    return aId ? `${aId}:r${round}:${offerToken}` : '';
  };

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    runtimeConfigRef.current = runtimeConfig;
  }, [runtimeConfig]);

  useEffect(() => {
    partnerRef.current = partner;
  }, [partner]);

  const acknowledgeOfferReceipt = (assignmentId, viaSocket = true, offerKey = '') => {
    const id = String(assignmentId || '');
    const dedupeKey = offerKey || id;
    if (!id || ackedOfferKeysRef.current.has(dedupeKey)) return;
    ackedOfferKeysRef.current.add(dedupeKey);
    if (viaSocket && socketRef.current?.connected) {
      socketRef.current.emit('delivery:request:ack', { assignmentId: id }, () => {});
    } else {
      api.post(`/delivery/assignments/${id}/ack`).catch(() => {});
    }
  };

  const notify = (m, { recordNotification = false, category = 'system' } = {}) => {
    setToast(m);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      toastTimerRef.current = null;
      if (!unmountedRef.current) setToast('');
    }, 3500);
    if (recordNotification) {
      setNotificationItems((current) =>
        [{ id: `${Date.now()}-${Math.random()}`, text: m, category, createdAt: new Date().toISOString() }, ...current].slice(0, 40)
      );
    }
  };

  const selectTab = (nextTab) => {
    const cleanTab = VALID_DELIVERY_TABS.includes(nextTab) ? nextTab : 'dashboard';
    setTab(cleanTab);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#${cleanTab}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const onHashChange = () => {
      const next = window.location.hash.replace(/^#/, '').trim();
      if (VALID_DELIVERY_TABS.includes(next)) {
        setTab(next);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const onDocClick = () => setNotifOpen(false);
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setRejectOfferTarget(null);
        setIssueOrderTarget(null);
        setShowLocationHelpModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('click', onDocClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onDocClick);
    };
  }, []);

  const loadDashboard = async ({ silent = false } = {}) => {
    if (dashboardAbortRef.current) dashboardAbortRef.current.abort();
    const controller = new AbortController();
    dashboardAbortRef.current = controller;
    if (!silent) setLoadingDashboard(true);
    setLoadError('');
    try {
      const [res, notifRes] = await Promise.all([
        api.get('/delivery/dashboard', { signal: controller.signal }),
        !silent
          ? api.get('/notifications', { signal: controller.signal }).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (notifRes?.data?.data) {
        setServerNotifications(notifRes.data.data.notifications || []);
        setUnreadServerNotifs(notifRes.data.data.unreadCount || 0);
      }
      const d = res.data.data;
      if (d.runtime) {
        setRuntimeConfig(d.runtime);
        if (Number.isFinite(Number(d.runtime.gpsAccuracyThresholdMeters))) {
          gpsAccuracyThresholdRef.current = Math.max(MAX_GPS_ACCURACY_METERS, Number(d.runtime.gpsAccuracyThresholdMeters));
        }
        if (Number.isFinite(Number(d.runtime.gpsAcquisitionWindowMs))) {
          gpsAcquisitionWindowRef.current = Math.min(30000, Math.max(2000, Number(d.runtime.gpsAcquisitionWindowMs)));
        }
      }
      if (d.locationState || d.partner) {
        setLocationTelemetry((prev) => ({
          ...prev,
          latestGpsReading: d.locationState?.latestGpsReading ?? prev.latestGpsReading,
          lastVerifiedLocation: d.locationState?.lastVerifiedLocation ?? prev.lastVerifiedLocation,
          resolvedAddress: d.locationState?.resolvedAddress ?? prev.resolvedAddress,
          gpsIsStale: d.locationState?.gpsIsStale ?? true,
          preferredAccuracyMeters: d.runtime?.preferredAccuracyMeters || 50,
          gpsGracePeriodMs: d.runtime?.gpsGracePeriodMs || 120000,
        }));
      }
      if (d.needsOnboarding || !d.partner) {
        setNeedsProfileReg(true);
        setPartner(null);
        setKpis(d.kpis || {});
        setOffers([]);
        setActiveOrders([]);
        setHistory([]);
        setSettlements([]);
        return;
      }
      setNeedsProfileReg(false);
      setPartner(d.partner);
      setKpis(d.kpis || {});
      const incomingOffersList = d.availableRequests || [];
      setOffers(() => {
        const nowMs = Date.now();
        const activeFresh = incomingOffersList.filter((o) => {
          const expiresMs = o.currentOfferExpiresAt ? new Date(o.currentOfferExpiresAt).getTime() : nowMs + 1000;
          if (expiresMs <= nowMs) return false;
          const offerKey = getOfferIdentityKey(o);
          return !handledOfferKeysRef.current.has(offerKey);
        });
        activeFresh.forEach((o) => acknowledgeOfferReceipt(o._id, false, getOfferIdentityKey(o)));
        return activeFresh;
      });
      setActiveOrders(d.activeDeliveries || []);
      setHistory(d.deliveryHistory || []);
      setSettlements(d.settlements || []);
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.name === 'AbortError' || controller.signal.aborted) return;
      const code = err?.response?.data?.code;
      if (code === 'PARTNER_NOT_FOUND') {
        setNeedsProfileReg(true);
      } else if (!silent) {
        setLoadError(err?.response?.data?.message || 'Unable to load Delivery dashboard. Please retry.');
      }
    } finally {
      if (!controller.signal.aborted && !silent) setLoadingDashboard(false);
    }
  };

  useEffect(() => {
    consumeSsoHash('waynemart_delivery_token', 'waynemart_delivery_refresh');
    const token = localStorage.getItem('waynemart_delivery_token');
    const refresh = localStorage.getItem('waynemart_delivery_refresh');
    if (token || refresh) {
      setCheckingSession(true);
      api
        .get('/auth/me')
        .then((r) => {
          const u = r.data.data.user;
          if (!['DELIVERY_PARTNER', 'ADMIN', 'SUPER_ADMIN'].includes(u.role)) {
            latestCoordsRef.current = null;
            manualOfflineRef.current = false;
            localStorage.removeItem('waynemart_delivery_token');
            localStorage.removeItem('waynemart_delivery_refresh');
            setAuthError(`Access denied: ${u.role} accounts cannot open Delivery Partner workspace.`);
            return;
          }
          setUser(u);
          loadDashboard();
        })
        .catch(() => {
          latestCoordsRef.current = null;
          manualOfflineRef.current = false;
          localStorage.removeItem('waynemart_delivery_token');
          localStorage.removeItem('waynemart_delivery_refresh');
        })
        .finally(() => setCheckingSession(false));
    }
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('waynemart_delivery_token');
    if (!token || !user) return undefined;
    const socket = io(SOCKET_URL, {
      auth: (callback) => callback({ token: localStorage.getItem('waynemart_delivery_token') }),
      transports: ['polling', 'websocket'],
      tryAllTransports: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 15000,
      randomizationFactor: 0.3,
      timeout: 45000,
    });
    socketRef.current = socket;
    let hasConnected = false;

    const onConnect = () => {
      socketConnectedRef.current = true;
      setSocketConnected(true);
      console.info('[Delivery Socket] Connected', { socketId: socket.id, url: SOCKET_URL });
      if (hasConnected) loadDashboard({ silent: true });
      hasConnected = true;
    };

    const onDisconnect = (reason) => {
      socketConnectedRef.current = false;
      setSocketConnected(false);
      console.warn('[Delivery Socket] Disconnected', { reason });
    };

    const onRoomJoined = (info) => {
      console.info('[Delivery Socket] Joined room confirmed (server-side)', info);
    };

    const onConnectError = (error) => {
      socketConnectedRef.current = false;
      setSocketConnected(false);
      console.warn('[Delivery Panel] Socket connection failed:', error.message);
    };

    const onNewRequest = (payload) => {
      const assignmentId = String(payload.assignmentId || '');
      const dispatchRound = Number(payload.dispatchRound || payload.round || 1);
      const offerId = String(payload.offerId || '');
      const offerKey = getOfferIdentityKey(payload);
      const expiresMs = payload.expiresAt ? new Date(payload.expiresAt).getTime() : Date.now() + 25000;

      console.info('[Delivery Offer] Incoming event received', {
        assignmentId,
        offerId,
        dispatchRound,
        offerKey,
        expiresAt: payload.expiresAt,
      });

      if (!assignmentId || !offerKey) {
        console.warn('[Delivery Offer] Ignored: missing assignmentId/offerKey');
        return;
      }
      if (expiresMs <= Date.now()) {
        console.info('[Delivery Offer] Ignored: offer already expired', { offerKey });
        return;
      }
      if (handledOfferKeysRef.current.has(offerKey)) {
        console.info('[Delivery Offer] Ignored: duplicate handled offer in same round', { offerKey });
        return;
      }

      acknowledgeOfferReceipt(assignmentId, true, offerKey);
      const offer = {
        _id: assignmentId,
        dispatchCode: payload.dispatchId || assignmentId,
        dispatchRound,
        offerId,
        offerKey,
        order: {
          _id: payload.orderId,
          orderNumber: payload.orderNumber,
          deliveryAddress: payload.deliveryAddress || { city: payload.dropArea },
          preferredVehicleType: payload.vehicleRequirement,
          estimatedMinutes: payload.estimatedMinutes ?? null,
          priceSnapshot: {
            deliveryFeeEarning: payload.deliveryFee ?? payload.earningEstimate ?? null,
          },
        },
        store: {
          name: payload.storeName,
          address: payload.pickupAddress,
          location: payload.pickupCoordinates ? { type: 'Point', coordinates: payload.pickupCoordinates } : undefined,
        },
        currentOfferExpiresAt: payload.expiresAt,
        earningEstimate: payload.deliveryFee ?? payload.earningEstimate ?? null,
        kycTestModeBypass: Boolean(payload.kycTestModeBypass),
        attempts: [
          {
            round: dispatchRound,
            offerId,
            distanceKm: payload.pickupDistanceKm ?? payload.distanceKm,
            deliveryDistanceKm: payload.deliveryDistanceKm,
            estimatedPickupMin: payload.estimatedPickupMin,
            roadDistanceKm: payload.roadDistanceKm,
          },
        ],
      };
      setOffers((prev) => {
        const idx = prev.findIndex((item) => String(item._id) === assignmentId);
        if (idx === -1) return [offer, ...prev];
        const existingRound = Number(prev[idx].dispatchRound || 1);
        const existingKey = getOfferIdentityKey(prev[idx]);
        if (dispatchRound < existingRound || existingKey === offerKey) return prev;
        return prev.map((item, i) => (i === idx ? offer : item));
      });
      setIncomingOffer((current) => {
        if (current && String(current._id) === assignmentId) {
          const curRound = Number(current.dispatchRound || 1);
          if (dispatchRound < curRound) {
            console.info('[Delivery Offer] Ignored stale-round overwrite on popup', { dispatchRound, curRound });
            return current;
          }
          if (dispatchRound > curRound || getOfferIdentityKey(current) !== offerKey) {
            return offer;
          }
          return current;
        }
        return current || offer;
      });
      console.info('[Delivery Offer] Offer added to state', { assignmentId, offerId, dispatchRound, offerKey });

      if (soundEnabledRef.current && typeof window !== 'undefined' && window.AudioContext) {
        try {
          const audioContext = new window.AudioContext();
          const oscillator = audioContext.createOscillator();
          const gain = audioContext.createGain();
          oscillator.frequency.value = 880;
          gain.gain.value = 0.06;
          oscillator.connect(gain);
          gain.connect(audioContext.destination);
          oscillator.start();
          oscillator.stop(audioContext.currentTime + 0.14);
          oscillator.onended = () => audioContext.close();
        } catch {}
      }
      notify(`New 10 KM request: #${payload.orderNumber || ''} from ${payload.storeName || 'store'}`, {
        recordNotification: true,
        category: 'dispatch',
      });
      loadDashboard({ silent: true });
    };

    const closeOffer = (payload) => {
      const closedId = String(payload.assignmentId || '');
      const closedRound = payload.dispatchRound !== undefined ? Number(payload.dispatchRound) : null;
      const closedKey = payload.offerId && closedRound ? getOfferIdentityKey(payload) : '';
      if (closedKey) handledOfferKeysRef.current.add(closedKey);

      setOffers((prev) =>
        prev.filter((item) => {
          if (String(item._id) !== closedId) return true;
          const itemRound = Number(item.dispatchRound || 1);
          if (closedRound !== null && itemRound > closedRound) return true;
          if (closedKey && getOfferIdentityKey(item) !== closedKey && closedRound === null) return true;
          return false;
        })
      );
      setIncomingOffer((current) => {
        if (!current || String(current._id) !== closedId) return current;
        const curRound = Number(current.dispatchRound || 1);
        if (closedRound !== null && curRound > closedRound) return current;
        return null;
      });
      loadDashboard({ silent: true });
    };

    const onAvailabilityChanged = (payload) => {
      if (payload?.partnerId) {
        setPartner((prev) =>
          prev && String(prev._id) === String(payload.partnerId)
            ? { ...prev, isOnline: Boolean(payload.isOnline), status: payload.status || prev.status }
            : prev
        );
      }
    };

    const onManualAssigned = () => {
      notify('Admin assigned a delivery order to you!', { recordNotification: true, category: 'dispatch' });
      loadDashboard({ silent: true });
    };

    const onServerNotif = (notif) => {
      if (!notif?._id) return;
      setServerNotifications((prev) =>
        prev.some((n) => String(n._id) === String(notif._id)) ? prev : [notif, ...prev].slice(0, 40)
      );
      if (!notif.isRead) setUnreadServerNotifs((c) => c + 1);
      if (notif.title) notify(`${notif.title}${notif.body ? ` — ${notif.body}` : ''}`);
    };

    const onOrderTelemetryUpdate = (payload) => {
      if (!payload?.orderId) return;
      setActiveOrders((prev) =>
        prev.map((ord) =>
          String(ord._id) === String(payload.orderId)
            ? {
                ...ord,
                status: payload.status || ord.status,
                estimatedMinutes: payload.estimatedMinutes ?? ord.estimatedMinutes,
                trackingMeta: payload.trackingMeta ? { ...(ord.trackingMeta || {}), ...payload.trackingMeta } : ord.trackingMeta,
              }
            : ord
        )
      );
    };

    const onOrderLifecycleEvent = (payload) => {
      if (!payload?.orderId) return;
      onOrderTelemetryUpdate(payload);
      if (payload.status === 'DELIVERED' || payload.status === 'CANCELLED') {
        loadDashboard({ silent: true });
      }
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('delivery:connected', onRoomJoined);
    socket.on('connect_error', onConnectError);
    socket.on('delivery:request:new', onNewRequest);
    socket.on('delivery:request:expired', closeOffer);
    socket.on('delivery:request:rejected', closeOffer);
    socket.on('delivery:request:accepted', closeOffer);
    socket.on('delivery:availability_changed', onAvailabilityChanged);
    socket.on('dispatch:manual_assigned', onManualAssigned);
    socket.on('notification:new', onServerNotif);
    socket.on('delivery:location_update', onOrderTelemetryUpdate);
    socket.on('delivery:pickup:arrived', onOrderLifecycleEvent);
    socket.on('delivery:pickup:verified', onOrderLifecycleEvent);
    socket.on('order:status_updated', onOrderLifecycleEvent);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('delivery:connected', onRoomJoined);
      socket.off('connect_error', onConnectError);
      socket.off('delivery:request:new', onNewRequest);
      socket.off('delivery:request:expired', closeOffer);
      socket.off('delivery:request:rejected', closeOffer);
      socket.off('delivery:request:accepted', closeOffer);
      socket.off('delivery:availability_changed', onAvailabilityChanged);
      socket.off('dispatch:manual_assigned', onManualAssigned);
      socket.off('notification:new', onServerNotif);
      socket.off('delivery:location_update', onOrderTelemetryUpdate);
      socket.off('delivery:pickup:arrived', onOrderLifecycleEvent);
      socket.off('delivery:pickup:verified', onOrderLifecycleEvent);
      socket.off('order:status_updated', onOrderLifecycleEvent);
      socket.disconnect();
      socketRef.current = null;
      socketConnectedRef.current = false;
    };
  }, [user?.id]);

  // Dashboard API fallback polling while partner is ONLINE or Socket.IO is disconnected
  useEffect(() => {
    if (!user || !partner?._id) return undefined;
    if (socketConnected && !partner.isOnline) return undefined;
    const intervalMs = socketConnected ? 15000 : 7000;
    const timer = window.setInterval(() => {
      loadDashboard({ silent: true });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [user?.id, partner?._id, partner?.isOnline, socketConnected]);

  useEffect(() => {
    if (tab !== 'history' || !partner) return undefined;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setHistoryLoading(true);
      try {
        const response = await api.get('/delivery/history', {
          params: { page: historyPage, limit: 12, status: historyStatus, search: historySearch },
          signal: controller.signal,
        });
        setHistory(response.data.data.items || []);
        setHistoryTotalPages(response.data.data.totalPages || 1);
      } catch (err) {
        if (err.name !== 'CanceledError' && err.name !== 'AbortError') notify(err?.response?.data?.message || 'Delivery history could not be loaded.');
      } finally {
        if (!controller.signal.aborted) setHistoryLoading(false);
      }
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [tab, partner?._id, historyPage, historyStatus, historySearch]);

  useEffect(() => {
    if (incomingOffer) return;
    const pendingOffer = offers.find((offer) => {
      const key = getOfferIdentityKey(offer);
      return !handledOfferKeysRef.current.has(key) && new Date(offer.currentOfferExpiresAt).getTime() > Date.now();
    });
    if (pendingOffer) setIncomingOffer(pendingOffer);
  }, [offers, incomingOffer]);

  const detachPermissionListener = () => {
    const statusObj = permissionStatusRef.current;
    const handler = permissionChangeHandlerRef.current;
    if (statusObj && handler) {
      if (typeof statusObj.removeEventListener === 'function') {
        statusObj.removeEventListener('change', handler);
      } else if (statusObj.onchange === handler) {
        statusObj.onchange = null;
      }
    }
    permissionStatusRef.current = null;
    permissionChangeHandlerRef.current = null;
  };

  const clearGpsTimersAndAbort = () => {
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    gpsControllerRef.current?.cancelAcquisition?.();
  };

  const stopAllGpsActivity = () => {
    pendingOnlineIntentRef.current = false;
    retryAttemptRef.current = 0;
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    gpsControllerRef.current?.stopAll?.();
  };

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      detachPermissionListener();
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      gpsControllerRef.current?.destroy?.();
      gpsControllerRef.current = null;
    };
  }, []);

  const classifyClientGpsConfidence = (accuracyMeters) => {
    const acc = Number(accuracyMeters);
    const maxAccepted = Math.max(MAX_GPS_ACCURACY_METERS, Number(gpsAccuracyThresholdRef.current) || MAX_GPS_ACCURACY_METERS);
    if (!Number.isFinite(acc) || acc < 0) {
      return { confidence: 'UNKNOWN', label: 'GPS Unavailable', accepted: false };
    }
    if (acc <= 50) {
      return { confidence: 'GOOD', label: 'GPS Accuracy Good (0-50m)', accepted: true };
    }
    if (acc <= MAX_GPS_ACCURACY_METERS) {
      return { confidence: 'MODERATE', label: `GPS Accuracy Moderate (51-${MAX_GPS_ACCURACY_METERS}m)`, accepted: true };
    }
    if (Number.isFinite(acc) && acc <= maxAccepted) {
      const confidence = acc <= 50 ? 'GOOD' : acc <= MAX_GPS_ACCURACY_METERS ? 'MODERATE' : 'WEAK';
      return {
        confidence,
        label:
          confidence === 'GOOD'
            ? 'GPS Accuracy Good (0-50m)'
            : confidence === 'MODERATE'
            ? `GPS Accuracy Moderate (51-${MAX_GPS_ACCURACY_METERS}m)`
            : `GPS Dev Accepted (${Math.round(acc)}m <= ${maxAccepted}m)`,
        accepted: true,
      };
    }
    return {
      confidence: 'WEAK',
      label: `GPS Accuracy Weak (above ${maxAccepted}m)`,
      accepted: false,
    };
  };

  const syncTelemetryFromPayload = (coordsData, serverData) => {
    const cls = classifyClientGpsConfidence(coordsData.accuracy);
    const readingObj = serverData?.latestGpsReading || {
      coordinates: [coordsData.lng, coordsData.lat],
      accuracy: coordsData.accuracy,
      confidence: cls.confidence,
      source: coordsData.source || 'BROWSER_WATCH',
      capturedAt: new Date(coordsData.capturedAt || Date.now()).toISOString(),
    };
    setLocationTelemetry((prev) => ({
      ...prev,
      latestGpsReading: readingObj,
      resolvedAddress: serverData?.resolvedAddress ?? prev.resolvedAddress,
      // Only update verified location when server explicitly returns a fresh verified fix or client threshold accepted it;
      // never overwrite lastVerifiedLocation with unverified (>threshold) readings.
      lastVerifiedLocation: serverData?.lastVerifiedLocation ?? (cls.accepted
        ? {
            coordinates: [coordsData.lng, coordsData.lat],
            accuracy: coordsData.accuracy,
            confidence: cls.confidence,
            source: coordsData.source || 'BROWSER_WATCH',
            verifiedAt: new Date().toISOString(),
            isStale: false,
          }
        : prev.lastVerifiedLocation),
      gpsIsStale: serverData?.gpsIsStale ?? !cls.accepted,
    }));
  };

  const pushGpsUpdate = async (coordsData, isOnlineFlag, forceHeartbeat = false) => {
    if (unmountedRef.current) return { ok: false };
    const activePartner = partnerRef.current;
    const fixKey = `${Number(coordsData.lat).toFixed(6)},${Number(coordsData.lng).toFixed(6)},${Math.round(Number(coordsData.accuracy))}`;
    if (
      !forceHeartbeat &&
      isOnlineFlag === undefined &&
      lastSentFixRef.current.key === fixKey &&
      Date.now() - lastSentFixRef.current.sentAt < 12000
    ) {
      return { ok: true, deduplicated: true };
    }
    if (gpsPingInFlightRef.current) return { ok: false, inFlight: true };
    gpsPingInFlightRef.current = true;
    const cls = classifyClientGpsConfidence(coordsData.accuracy);
    const timestamp = coordsData.timestamp || coordsData.capturedAt || Date.now();
    const payload = {
      ...(activePartner?._id ? { riderId: String(activePartner._id) } : {}),
      ...(isOnlineFlag !== undefined ? { isOnline: isOnlineFlag } : {}),
      lat: coordsData.lat,
      lng: coordsData.lng,
      accuracy: coordsData.accuracy,
      capturedAt: timestamp,
      timestamp,
      deviceType: deviceProfile.type,
      source: coordsData.source || (forceHeartbeat ? 'BROWSER_SYNC' : 'BROWSER_WATCH'),
      heading: coordsData.heading,
      speedKmh: coordsData.speedKmh,
      gpsPermissionGranted: true,
    };

    if (!forceHeartbeat && socketRef.current?.connected) {
      return new Promise((resolve) => {
        try {
          socketRef.current.timeout(5000).emit('delivery:location_ping', payload, (error, response) => {
            gpsPingInFlightRef.current = false;
            if (error || !response?.ok) {
              setGpsStatus((prev) => ({
                ...prev,
                state: 'ERROR',
                error: 'Location update failed. Reconnecting or retrying shortly.',
              }));
              resolve({ ok: false });
              return;
            }
            lastSentFixRef.current = { key: fixKey, sentAt: Date.now() };
            if (Number.isFinite(Number(response.accuracyThresholdMeters))) {
              gpsAccuracyThresholdRef.current = Math.max(MAX_GPS_ACCURACY_METERS, Number(response.accuracyThresholdMeters));
            }
            syncTelemetryFromPayload(coordsData, response);
            const limitMeters = gpsAccuracyThresholdRef.current;
            setGpsStatus((prev) => ({
              ...prev,
              state: response.gpsDispatchEligible ? 'ACTIVE' : 'WEAK',
              confidence: response.gpsConfidenceLevel || cls.confidence,
              lat: coordsData.lat,
              lng: coordsData.lng,
              accuracy: coordsData.accuracy,
              source: payload.source,
              lastSyncedAt: new Date().toLocaleTimeString(),
              verifiedMessage: response.gpsDispatchEligible
                ? `GPS location verified successfully. Accuracy: ${Math.round(coordsData.accuracy)}m.`
                : prev.verifiedMessage,
              error: response.gpsDispatchEligible
                ? undefined
                : `GPS Accuracy Weak. Move to an open area. Searching for a better GPS signal... (${Math.round(coordsData.accuracy)}m > ${limitMeters}m limit; previous verified location preserved).`,
            }));
            resolve({ ok: true, data: response });
          });
        } catch {
          gpsPingInFlightRef.current = false;
          setGpsStatus((prev) => ({
            ...prev,
            state: 'ERROR',
            error: 'Location update failed. Reconnecting or retrying shortly.',
          }));
          resolve({ ok: false });
        }
      });
    }

    try {
      const endpoint = isOnlineFlag === undefined ? '/delivery/location' : '/delivery/availability';
      const response = await (isOnlineFlag === undefined ? api.post(endpoint, payload) : api.patch(endpoint, payload));
      const d = response.data?.data || {};
      lastSentFixRef.current = { key: fixKey, sentAt: Date.now() };
      if (Number.isFinite(Number(d.accuracyThresholdMeters))) {
        gpsAccuracyThresholdRef.current = Math.max(MAX_GPS_ACCURACY_METERS, Number(d.accuracyThresholdMeters));
      }
      syncTelemetryFromPayload(coordsData, d);
      if (d.gpsDispatchEligible === false) {
        const limitMeters = gpsAccuracyThresholdRef.current;
        setGpsStatus((prev) => ({
          ...prev,
          state: 'WEAK',
          confidence: cls.confidence,
          lat: coordsData.lat,
          lng: coordsData.lng,
          accuracy: coordsData.accuracy,
          accuracyThresholdMeters: limitMeters,
          lastSyncedAt: new Date().toLocaleTimeString(),
          error:
            response.data?.message ||
            `GPS Accuracy Weak. Move to an open area. Searching for a better GPS signal... (${Math.round(coordsData.accuracy)}m > ${limitMeters}m)`,
        }));
        return { ok: true, data: d, message: response.data?.message };
      }
      setGpsStatus((prev) => ({
        ...prev,
        state: 'ACTIVE',
        confidence: cls.confidence,
        lat: coordsData.lat,
        lng: coordsData.lng,
        accuracy: coordsData.accuracy,
        accuracyThresholdMeters: gpsAccuracyThresholdRef.current,
        lastSyncedAt: new Date().toLocaleTimeString(),
        verifiedMessage: `GPS location verified successfully. Accuracy: ${Math.round(coordsData.accuracy)}m.`,
        error: undefined,
      }));
      return { ok: true, data: d, message: response.data?.message };
    } catch (err) {
      const msg = err?.response?.data?.message || 'Location update failed. Check your connection and retry.';
      setGpsStatus((prev) => ({
        ...prev,
        state: 'ERROR',
        error: msg,
      }));
      return { ok: false, error: msg, status: err?.response?.status };
    } finally {
      gpsPingInFlightRef.current = false;
    }
  };

  const ensureGpsController = () => {
    if (gpsControllerRef.current) return gpsControllerRef.current;
    const ctrl = createGpsSessionController({
      geolocationApi: typeof navigator !== 'undefined' ? navigator.geolocation : null,
      profile: deviceProfile,
      getAcceptedLimitMeters: () => Math.max(MAX_GPS_ACCURACY_METERS, Number(gpsAccuracyThresholdRef.current) || MAX_GPS_ACCURACY_METERS),
      getAcquisitionWindowMs: () => gpsAcquisitionWindowRef.current || 30000,
      onSampleUpdate: ({ best, latest, samplesCount, accuracyTrail, isWeak }) => {
        if (unmountedRef.current) return;
        latestCoordsRef.current = best;
        syncTelemetryFromPayload(best, null);
        const cls = classifyClientGpsConfidence(best.accuracy);
        setGpsStatus((prev) => ({
          ...prev,
          state: isWeak ? 'WEAK' : partnerRef.current?.isOnline ? 'ACTIVE' : 'DETECTING',
          confidence: cls.confidence,
          lat: best.lat,
          lng: best.lng,
          accuracy: best.accuracy,
          latestSampleAccuracy: latest.accuracy,
          samplesCount,
          accuracyTrail,
          lastSyncedAt: new Date(latest.capturedAt || Date.now()).toLocaleTimeString(),
          error: isWeak
            ? 'GPS Accuracy Weak. Move to an open area. Searching for a better GPS signal...'
            : undefined,
        }));
      },
      onVerifiedReading: async (snapshot) => {
        if (unmountedRef.current) return;
        const { reading, samplesCount, accuracyTrail, wantOnline, source } = snapshot;
        latestCoordsRef.current = reading;
        const activePartner = partnerRef.current;
        const cls = classifyClientGpsConfidence(reading.accuracy);
        const shouldGoOnline = Boolean(wantOnline || pendingOnlineIntentRef.current);

        try {
          const serverResult = await pushGpsUpdate(reading, shouldGoOnline ? true : undefined, true);
          if (unmountedRef.current) return;
          const d = serverResult?.data || {};
          const limitMeters = Math.max(MAX_GPS_ACCURACY_METERS, Number(d.accuracyThresholdMeters || gpsAccuracyThresholdRef.current) || MAX_GPS_ACCURACY_METERS);
          gpsAccuracyThresholdRef.current = limitMeters;

          if (d.gpsDispatchEligible === false || (shouldGoOnline && d.isOnline === false)) {
            if (!activePartner?.isOnline) gpsControllerRef.current?.setOnlineTracking(false);
            setGpsStatus((prev) => ({
              ...prev,
              state: 'WEAK',
              confidence: 'WEAK',
              lat: reading.lat,
              lng: reading.lng,
              accuracy: reading.accuracy,
              samplesCount,
              accuracyTrail,
              source,
              error: `GPS Accuracy Weak. Move to an open area. Searching for a better GPS signal... (${Math.round(reading.accuracy)}m > ${limitMeters}m)`,
            }));
            scheduleWeakOrTransientRetry({ wantOnline: shouldGoOnline, source });
            return;
          }

          if (serverResult?.ok) {
            retryAttemptRef.current = 0;
            pendingOnlineIntentRef.current = false;
            const keepContinuousWatch = Boolean(shouldGoOnline || d.isOnline || activePartner?.isOnline);
            gpsControllerRef.current?.setOnlineTracking(keepContinuousWatch);
            const verifiedMsg = `GPS location verified successfully. Accuracy: ${Math.round(reading.accuracy)}m.`;
            setGpsStatus({
              state: 'ACTIVE',
              confidence: cls.confidence,
              lat: reading.lat,
              lng: reading.lng,
              accuracy: reading.accuracy,
              samplesCount,
              accuracyTrail,
              source,
              lastSyncedAt: new Date().toLocaleTimeString(),
              verifiedMessage: verifiedMsg,
              retryScheduled: false,
            });
            notify(
              shouldGoOnline
                ? `${verifiedMsg} You are ONLINE (best of ${samplesCount} reading${samplesCount === 1 ? '' : 's'}).`
                : verifiedMsg,
              { recordNotification: Boolean(shouldGoOnline), category: 'system' }
            );
            await loadDashboard({ silent: !shouldGoOnline });
          } else {
            if (!activePartner?.isOnline) gpsControllerRef.current?.setOnlineTracking(false);
            if (shouldGoOnline) {
              pendingOnlineIntentRef.current = false;
              notify(serverResult?.error || 'Could not verify location with server.');
            }
          }
        } finally {
          if (!unmountedRef.current) setTogglingAvailability(false);
        }
      },
      onWindowWeak: async (snapshot) => {
        if (unmountedRef.current) return;
        const { best, samplesCount, accuracyTrail, windowMs, limitMeters, wantOnline, source } = snapshot;
        const activePartner = partnerRef.current;
        if (!activePartner?.isOnline) {
          gpsControllerRef.current?.setOnlineTracking(false);
        }
        setTogglingAvailability(false);

        if (best) {
          latestCoordsRef.current = best;
          await pushGpsUpdate(best, undefined, true);
          if (unmountedRef.current) return;
          const windowSec = Math.round((windowMs || 30000) / 1000);
          const weakDetail = `GPS Accuracy Weak. Move to an open area. Searching for a better GPS signal... Accuracy remained weak after ${windowSec}s (best ${Math.round(best.accuracy)}m across ${samplesCount} reading${samplesCount === 1 ? '' : 's'}, > ${limitMeters}m limit). Previous verified location preserved.`;
          setGpsStatus({
            state: 'WEAK',
            confidence: 'WEAK',
            lat: best.lat,
            lng: best.lng,
            accuracy: best.accuracy,
            samplesCount,
            accuracyTrail,
            source,
            lastSyncedAt: new Date().toLocaleTimeString(),
            error: weakDetail,
          });
          if (wantOnline || pendingOnlineIntentRef.current) {
            notify(`Accuracy remained weak after ${windowSec}s (${Math.round(best.accuracy)}m > ${limitMeters}m). Retrying automatically...`);
          }
          await loadDashboard({ silent: true });
        } else {
          setGpsStatus((prev) => ({
            ...prev,
            state: 'UNAVAILABLE',
            error: 'No valid GPS readings captured within the 30s acquisition window. Retrying automatically...',
          }));
        }
        scheduleWeakOrTransientRetry({ wantOnline: Boolean(wantOnline || pendingOnlineIntentRef.current), source });
      },
      onContinuousReading: (nextCoords) => {
        if (unmountedRef.current) return;
        latestCoordsRef.current = nextCoords;
        syncTelemetryFromPayload(nextCoords, null);
        const cls = classifyClientGpsConfidence(nextCoords.accuracy);
        const limitMeters = Math.max(MAX_GPS_ACCURACY_METERS, Number(gpsAccuracyThresholdRef.current) || MAX_GPS_ACCURACY_METERS);
        setGpsStatus((prev) => ({
          ...prev,
          state: cls.accepted ? 'ACTIVE' : 'WEAK',
          confidence: cls.confidence,
          lat: nextCoords.lat,
          lng: nextCoords.lng,
          accuracy: nextCoords.accuracy,
          lastSyncedAt: new Date(nextCoords.capturedAt || Date.now()).toLocaleTimeString(),
          verifiedMessage: cls.accepted
            ? `GPS location verified successfully. Accuracy: ${Math.round(nextCoords.accuracy)}m.`
            : prev.verifiedMessage,
          error: cls.accepted
            ? undefined
            : `GPS Accuracy Weak. Move to an open area. Searching for a better GPS signal... (${Math.round(nextCoords.accuracy)}m > ${limitMeters}m limit; previous verified location retained).`,
        }));
      },
      onPermissionDenied: (mappedErr) => {
        if (unmountedRef.current) return;
        latestCoordsRef.current = null;
        stopAllGpsActivity();
        setTogglingAvailability(false);
        setGpsStatus({
          state: 'DENIED',
          error: mappedErr.message,
        });
        api.patch('/delivery/availability', { isOnline: false, gpsPermissionGranted: false }).catch(() => {});
        setPartner((prev) => (prev ? { ...prev, isOnline: false, gpsPermissionGranted: false } : prev));
      },
      onTransientError: (mappedErr) => {
        if (unmountedRef.current) return;
        setGpsStatus((prev) => ({
          ...prev,
          state: mappedErr.state,
          error: mappedErr.message,
        }));
      },
    });
    gpsControllerRef.current = ctrl;
    return ctrl;
  };

  // Automatic browser GPS permission request & initial fix upon dashboard login initialization.
  useEffect(() => {
    if (!user || !partner?._id || needsProfileReg) return undefined;
    const partnerId = String(partner._id);
    if (autoGpsBootstrappedPartnerRef.current === partnerId) return undefined;
    autoGpsBootstrappedPartnerRef.current = partnerId;

    let cancelled = false;

    const attachPermissionListener = (statusObj) => {
      if (!statusObj || permissionStatusRef.current === statusObj) return;
      detachPermissionListener();
      permissionStatusRef.current = statusObj;
      const onPermChange = () => {
        if (cancelled || unmountedRef.current) return;
        if (statusObj.state === 'denied') {
          latestCoordsRef.current = null;
          stopAllGpsActivity();
          setGpsStatus({ state: 'DENIED', error: formatGeolocationError({ code: 1 }, deviceProfile).message });
          api.patch('/delivery/availability', { isOnline: false, gpsPermissionGranted: false }).catch(() => {});
          setPartner((prev) => (prev ? { ...prev, isOnline: false, gpsPermissionGranted: false } : prev));
        } else if (statusObj.state === 'granted') {
          setShowLocationHelpModal(false);
          runMultiSampleGpsAcquisition({
            wantOnline: Boolean(partnerRef.current?.isOnline),
            source: 'BROWSER_WATCH',
            isRetry: false,
          });
        }
      };
      permissionChangeHandlerRef.current = onPermChange;
      if (typeof statusObj.addEventListener === 'function') {
        statusObj.addEventListener('change', onPermChange);
      } else {
        statusObj.onchange = onPermChange;
      }
    };

    const bootstrapGpsOnDashboardLogin = async () => {
      if (!navigator.geolocation) {
        setGpsStatus({
          state: 'UNAVAILABLE',
          error: 'GPS Unavailable: browser geolocation API is not supported on this device.',
        });
        return;
      }

      const perm = await queryGeolocationPermissionState();
      if (cancelled || unmountedRef.current) return;
      if (perm.statusObj) attachPermissionListener(perm.statusObj);

      if (perm.state === 'denied') {
        stopAllGpsActivity();
        setGpsStatus({
          state: 'DENIED',
          error: formatGeolocationError({ code: 1 }, deviceProfile).message,
        });
        api.patch('/delivery/availability', { isOnline: false, gpsPermissionGranted: false }).catch(() => {});
        return;
      }

      if (perm.state === 'granted') {
        // Permission already granted: start tracking automatically without prompting again.
        runMultiSampleGpsAcquisition({
          wantOnline: Boolean(partnerRef.current?.isOnline),
          source: 'BROWSER_WATCH',
          isRetry: false,
        });
        return;
      }

      // Permission not yet decided: invoke navigator.geolocation.getCurrentPosition() automatically
      // so Chrome triggers the genuine browser location prompt ("Allow WayneMart to know your location?").
      setGpsStatus((prev) => ({
        ...prev,
        state: 'DETECTING',
        error: undefined,
      }));
      const initialResult = await requestInitialPositionPermission({
        profile: deviceProfile,
        timeout: 20000,
      });
      if (cancelled || unmountedRef.current) return;

      if (initialResult.permissionDenied) {
        stopAllGpsActivity();
        setGpsStatus({ state: 'DENIED', error: initialResult.error.message });
        api.patch('/delivery/availability', { isOnline: false, gpsPermissionGranted: false }).catch(() => {});
        setPartner((prev) => (prev ? { ...prev, isOnline: false, gpsPermissionGranted: false } : prev));
        return;
      }

      runMultiSampleGpsAcquisition({
        wantOnline: Boolean(partnerRef.current?.isOnline),
        source: 'BROWSER_WATCH',
        initialReading: initialResult.ok ? initialResult.reading : null,
        isRetry: false,
      });
    };

    bootstrapGpsOnDashboardLogin();

    return () => {
      cancelled = true;
    };
  }, [user?.id, partner?._id, needsProfileReg]);

  // Maintain single continuous watchPosition & periodic backend sync while ONLINE or delivering an active order.
  const hasActiveOrders = activeOrders.length > 0;
  useEffect(() => {
    const shouldStreamLiveGps = Boolean(partner?.isOnline || hasActiveOrders);
    const ctrl = gpsControllerRef.current || (shouldStreamLiveGps ? ensureGpsController() : null);
    if (!shouldStreamLiveGps) {
      ctrl?.setOnlineTracking?.(false);
      return undefined;
    }

    if (!navigator.geolocation) {
      setGpsStatus({
        state: 'UNAVAILABLE',
        error: 'GPS Unavailable: device geolocation API not supported.',
      });
      return undefined;
    }

    ctrl?.setOnlineTracking?.(true);

    const runLocationSync = () => {
      const coords = latestCoordsRef.current;
      if (coords && Date.now() - coords.capturedAt <= 30000) {
        pushGpsUpdate(coords, undefined, false);
      }
    };

    const intervalMs = typeof document !== 'undefined' && document.hidden ? 20000 : 7000;
    const intervalId = setInterval(runLocationSync, intervalMs);
    const onVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) runLocationSync();
    };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearInterval(intervalId);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [partner?.isOnline, partner?._id, deviceProfile, hasActiveOrders]);

  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res =
        authMode === 'login'
          ? await api.post('/auth/login', { identifier: authForm.email.trim(), password: authForm.password, portal: 'delivery' })
          : await api.post('/auth/register-delivery', {
              name: authForm.name.trim(),
              email: authForm.email.trim(),
              phone: authForm.phone.trim(),
              password: authForm.password,
            });
      const { user: authedUser, accessToken, refreshToken } = res.data.data;
      if (!['DELIVERY_PARTNER', 'ADMIN', 'SUPER_ADMIN'].includes(authedUser.role)) {
        setAuthError(`Access denied: ${authedUser.role} account cannot access Delivery Partner portal.`);
        return;
      }
      localStorage.setItem('waynemart_delivery_token', accessToken);
      localStorage.setItem('waynemart_delivery_refresh', refreshToken);
      manualOfflineRef.current = false;
      setUser(authedUser);
      if (res.data.data?.existingPartner && res.data.message) {
        notify(res.data.message);
      }
      await loadDashboard();
    } catch (err) {
      const msg = err?.response?.data?.message || 'Sign in failed';
      setAuthError(msg);
      notify(msg);
    }
  };

  const handleLogout = async () => {
    stopAllGpsActivity();
    detachPermissionListener();
    gpsControllerRef.current?.destroy?.();
    gpsControllerRef.current = null;
    autoGpsBootstrappedPartnerRef.current = '';
    lastSentFixRef.current = { key: '', sentAt: 0 };
    const refreshToken = localStorage.getItem('waynemart_delivery_refresh');
    await api.post('/auth/logout', refreshToken ? { refreshToken } : {}).catch(() => {});
    latestCoordsRef.current = null;
    manualOfflineRef.current = false;
    handledOfferKeysRef.current.clear();
    ackedOfferKeysRef.current.clear();
    setSocketConnected(false);
    setShowLocationHelpModal(false);
    setGpsStatus({ state: 'IDLE' });
    localStorage.removeItem('waynemart_delivery_token');
    localStorage.removeItem('waynemart_delivery_refresh');
    setUser(null);
    setPartner(null);
    setActiveOrders([]);
    setOffers([]);
    setIncomingOffer(null);
    setServerNotifications([]);
    setUnreadServerNotifs(0);
    setNotificationItems([]);
    setNotifOpen(false);
  };

  const handleMarkNotifRead = async (id) => {
    if (!id) return;
    if (id === 'all') {
      setServerNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadServerNotifs(0);
    } else {
      let wasUnread = false;
      setServerNotifications((prev) =>
        prev.map((n) => {
          if (String(n._id) === String(id)) {
            if (!n.isRead) wasUnread = true;
            return { ...n, isRead: true };
          }
          return n;
        })
      );
      if (wasUnread) setUnreadServerNotifs((c) => Math.max(0, c - 1));
    }
    try {
      const res = await api.patch(`/notifications/${id}/read`);
      if (typeof res.data?.data?.unreadCount === 'number') setUnreadServerNotifs(res.data.data.unreadCount);
    } catch {
      // ignore notification sync error
    }
  };

  const handleRegisterPartner = async (e) => {
    e.preventDefault();
    if (submittingReg) return;
    setSubmittingReg(true);
    setRegError('');
    try {
      const response = await api.post('/delivery/register', {
        ...regForm,
        fullName: regForm.fullName || user?.name,
        email: regForm.email || user?.email,
        bankDetails: { accountNumber: regForm.accountNumber, ifscCode: regForm.ifscCode },
      });
      if (Object.keys(kycFiles).length) await submitKycDocuments();
      notify(response.data?.message || 'Profile saved. Opening Delivery Dashboard.');
      setNeedsProfileReg(false);
      await loadDashboard();
    } catch (err) {
      const code = err?.response?.data?.code;
      const msg = err?.response?.data?.message || 'Could not submit delivery profile.';
      if (err?.response?.status === 409 && code === 'PARTNER_EXISTS') {
        notify('Existing delivery partner profile found. Redirecting to dashboard.');
        setNeedsProfileReg(false);
        await loadDashboard();
      } else {
        setRegError(msg);
        notify(msg);
      }
    } finally {
      setSubmittingReg(false);
    }
  };

  const submitKycDocuments = async () => {
    const formData = new FormData();
    Object.entries(kycFiles).forEach(([name, file]) => file && formData.append(name, file));
    Object.entries(kycExpiry).forEach(([name, value]) => value && formData.append(name, value));
    if (![...formData.keys()].some((key) => ['governmentId', 'drivingLicence', 'vehicleRegistration', 'vehicleInsurance'].includes(key))) {
      notify('Choose at least one document first.');
      return;
    }
    setKycUploading(true);
    try {
      const response = await api.post('/delivery/documents', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
      setKycFiles({});
      notify(response.data?.message || 'Documents sent for review.');
      await loadDashboard();
    } catch (err) {
      notify(err?.response?.data?.message || 'Document upload failed.');
      throw err;
    } finally {
      setKycUploading(false);
    }
  };

  const openKycDocument = async (documentType) => {
    try {
      const response = await api.get(`/delivery/documents/${documentType}`, { responseType: 'blob' });
      const url = URL.createObjectURL(response.data);
      window.open(url, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not open document.');
    }
  };

  const scheduleWeakOrTransientRetry = ({ wantOnline, source }) => {
    if (unmountedRef.current || manualOfflineRef.current) return;
    const nextAttempt = retryAttemptRef.current + 1;
    if (nextAttempt > deviceProfile.maxAutoRetries) {
      pendingOnlineIntentRef.current = false;
      setGpsStatus((prev) => ({
        ...prev,
        retryScheduled: false,
        retryAttempt: retryAttemptRef.current,
        maxRetries: deviceProfile.maxAutoRetries,
      }));
      return;
    }
    retryAttemptRef.current = nextAttempt;
    setGpsStatus((prev) => ({
      ...prev,
      retryScheduled: true,
      retryAttempt: nextAttempt,
      maxRetries: deviceProfile.maxAutoRetries,
    }));
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
    }
    retryTimerRef.current = window.setTimeout(() => {
      retryTimerRef.current = null;
      if (unmountedRef.current || manualOfflineRef.current) return;
      runMultiSampleGpsAcquisition({ wantOnline, source, isRetry: true });
    }, deviceProfile.retryDelayMs);
  };

  const runMultiSampleGpsAcquisition = async ({
    wantOnline = false,
    source = 'BROWSER_SYNC',
    initialReading = null,
    isRetry = false,
  } = {}) => {
    const activePartner = partnerRef.current;
    if (!activePartner || unmountedRef.current) return;
    if (!navigator.geolocation) {
      setGpsStatus({
        state: 'UNAVAILABLE',
        error: 'GPS location is unavailable in this browser.',
      });
      if (wantOnline) notify('GPS unavailable in browser — cannot go ONLINE without valid coordinates');
      return;
    }

    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (!isRetry) {
      retryAttemptRef.current = 0;
    }
    pendingOnlineIntentRef.current = Boolean(wantOnline || pendingOnlineIntentRef.current);

    if (wantOnline) {
      const existing = latestCoordsRef.current;
      const existingFresh = existing && Date.now() - existing.capturedAt <= 15000;
      const existingCls = existing ? classifyClientGpsConfidence(existing.accuracy) : null;
      const ctrlState = gpsControllerRef.current?.getState?.();
      // Reuse already-verified fresh reading from the open watcher instead of making rider wait again!
      if (existingFresh && existingCls?.accepted && ctrlState && !ctrlState.isAcquiring) {
        setTogglingAvailability(true);
        try {
          const res = await pushGpsUpdate(existing, true, true);
          if (res?.ok && res?.data?.gpsDispatchEligible !== false) {
            pendingOnlineIntentRef.current = false;
            retryAttemptRef.current = 0;
            ensureGpsController().setOnlineTracking(true);
            const verifiedMsg = `GPS location verified successfully. Accuracy: ${Math.round(existing.accuracy)}m.`;
            notify(`${verifiedMsg} You are ONLINE.`);
            await loadDashboard();
            return;
          }
        } finally {
          if (!unmountedRef.current) setTogglingAvailability(false);
        }
      }
    }

    const ctrl = ensureGpsController();
    const currentlyAcquiring = ctrl.getState().isAcquiring;

    setGpsStatus((prev) => ({
      ...prev,
      state: prev.state === 'WEAK' && currentlyAcquiring ? 'WEAK' : 'DETECTING',
      samplesCount: currentlyAcquiring ? prev.samplesCount || 0 : 0,
      maxSamples: deviceProfile.maxSamples,
      retryAttempt: retryAttemptRef.current,
      maxRetries: deviceProfile.maxAutoRetries,
      retryScheduled: false,
      error: currentlyAcquiring ? prev.error : undefined,
    }));

    ctrl.startAcquisition({
      wantOnline: Boolean(wantOnline || pendingOnlineIntentRef.current),
      source,
      initialReading,
    });
  };

  const handleEnableLocationPermission = async () => {
    setShowLocationHelpModal(true);
    if (!navigator.geolocation) return;
    const perm = await queryGeolocationPermissionState();
    if (perm.state === 'denied') {
      notify('Location is still blocked in Chrome site settings. Follow the steps in the popup to Allow location.');
      return;
    }
    const result = await requestInitialPositionPermission({ profile: deviceProfile, timeout: 20000 });
    if (result.permissionDenied) {
      notify('Location permission is still blocked in browser settings.');
      return;
    }
    setShowLocationHelpModal(false);
    manualOfflineRef.current = false;
    runMultiSampleGpsAcquisition({
      wantOnline: Boolean(partnerRef.current?.isOnline),
      source: 'BROWSER_SYNC',
      initialReading: result.ok ? result.reading : null,
      isRetry: false,
    });
  };

  const toggleDutyAndHeartbeat = async () => {
    const activePartner = partnerRef.current;
    if (!activePartner || togglingAvailability) return;
    const nextOnline = !activePartner.isOnline;

    if (!nextOnline) {
      manualOfflineRef.current = true;
      if (activeOrders.length === 0) {
        stopAllGpsActivity();
      } else {
        clearGpsTimersAndAbort();
      }
      setTogglingAvailability(true);
      try {
        await api.patch('/delivery/availability', { isOnline: false });
        setPartner((prev) => (prev ? { ...prev, isOnline: false } : prev));
        setGpsStatus((prev) => ({
          ...prev,
          state: activeOrders.length > 0 ? 'ACTIVE' : 'OFFLINE',
          retryScheduled: false,
          error: undefined,
        }));
        notify(
          activeOrders.length > 0
            ? 'New dispatch requests paused; live GPS continues until active delivery finishes.'
            : 'You are OFFLINE and live GPS tracking has stopped.'
        );
        await loadDashboard();
      } catch (err) {
        notify(err?.response?.data?.message || 'Could not switch offline');
      } finally {
        setTogglingAvailability(false);
      }
      return;
    }

    manualOfflineRef.current = false;
    await runMultiSampleGpsAcquisition({ wantOnline: true, source: 'AVAILABILITY_TOGGLE', isRetry: false });
  };

  const handleManualGpsSync = () => {
    if (!partnerRef.current) return;
    manualOfflineRef.current = false;
    runMultiSampleGpsAcquisition({ wantOnline: Boolean(partnerRef.current.isOnline), source: 'BROWSER_SYNC', isRetry: false });
  };

  const handleSaveManualFallback = async (e) => {
    e.preventDefault();
    const latNum = Number(manualFallbackForm.lat);
    const lngNum = Number(manualFallbackForm.lng);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum) || Math.abs(latNum) > 90 || Math.abs(lngNum) > 180 || (latNum === 0 && lngNum === 0)) {
      notify('Enter valid non-zero latitude and longitude coordinates.');
      return;
    }
    setSavingManualFallback(true);
    try {
      const res = await api.post('/delivery/location', {
        lat: latNum,
        lng: lngNum,
        source: 'MANUAL_FALLBACK',
        manualFallback: true,
      });
      const d = res.data?.data || {};
      setLocationTelemetry((prev) => ({
        ...prev,
        latestGpsReading: d.latestGpsReading || {
          coordinates: [lngNum, latNum],
          accuracy: null,
          confidence: 'MANUAL',
          source: 'MANUAL_FALLBACK',
          capturedAt: new Date().toISOString(),
        },
        lastVerifiedLocation: d.lastVerifiedLocation ?? prev.lastVerifiedLocation,
        gpsIsStale: d.gpsIsStale ?? true,
      }));
      setGpsStatus((prev) => ({
        ...prev,
        lat: latNum,
        lng: lngNum,
        accuracy: null,
        source: 'MANUAL_FALLBACK',
        lastSyncedAt: new Date().toLocaleTimeString(),
      }));
      notify(res.data?.message || 'Manual fallback location saved.');
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not save manual fallback location.');
    } finally {
      setSavingManualFallback(false);
    }
  };

  const expireClientOffer = (offerLike) => {
    if (!offerLike?._id) return;
    const id = String(offerLike._id);
    const key = getOfferIdentityKey(offerLike) || id;
    handledOfferKeysRef.current.add(key);
    setOffers((prev) => prev.filter((o) => String(o._id) !== id || getOfferIdentityKey(o) !== key));
    setIncomingOffer((current) =>
      current && String(current._id) === id && getOfferIdentityKey(current) === key ? null : current
    );
    setRejectOfferTarget((current) =>
      current && String(current._id) === id && getOfferIdentityKey(current) === key ? null : current
    );
  };

  const handleOfferDecision = async (assignmentId, decision, rejectionReason) => {
    const id = String(assignmentId || '');
    if (!id || respondingOfferIdsRef.current.has(id)) return;
    const activeOffer =
      (incomingOffer && String(incomingOffer._id) === id ? incomingOffer : null) ||
      offers.find((o) => String(o._id) === id) ||
      (rejectOfferTarget && String(rejectOfferTarget._id) === id ? rejectOfferTarget : null);
    const offerKey = getOfferIdentityKey(activeOffer) || id;

    if (activeOffer?.currentOfferExpiresAt && new Date(activeOffer.currentOfferExpiresAt).getTime() <= Date.now()) {
      expireClientOffer(activeOffer);
      notify('Offer timer expired — searching next eligible partner.');
      loadDashboard({ silent: true });
      return;
    }

    respondingOfferIdsRef.current.add(id);
    setRespondingAssignmentId(id);
    try {
      await api.post(`/delivery/assignments/${id}/respond`, { decision, rejectionReason });
      handledOfferKeysRef.current.add(offerKey);
      setOffers((prev) => prev.filter((o) => String(o._id) !== id));
      setRejectOfferTarget(null);
      setIncomingOffer(null);
      notify(
        decision === 'ACCEPT' ? 'Accepted! Navigate to pickup store.' : 'Offer declined; searching next eligible partner.',
        { recordNotification: true, category: 'dispatch' }
      );
      await loadDashboard();
    } catch (err) {
      notify(err?.response?.data?.message || 'Offer expired or already assigned.');
      if ([404, 409].includes(err?.response?.status)) {
        handledOfferKeysRef.current.add(offerKey);
        setOffers((prev) => prev.filter((o) => String(o._id) !== id));
        setIncomingOffer((current) => (current && String(current._id) === id ? null : current));
        setRejectOfferTarget((current) => (current && String(current._id) === id ? null : current));
      }
      await loadDashboard();
    } finally {
      respondingOfferIdsRef.current.delete(id);
      if (!unmountedRef.current) setRespondingAssignmentId('');
    }
  };

  const handlePickup = async (orderId) => {
    const otp = (otpInputs[`pickup_${orderId}`] || '').trim();
    if (!otp) {
      setCardErrorMap((p) => ({ ...p, [orderId]: 'Please enter the 4-digit Pickup OTP shown by the seller.' }));
      return;
    }
    setCardErrorMap((p) => ({ ...p, [orderId]: '' }));
    try {
      await api.post(`/delivery/orders/${orderId}/pickup`, { otp });
      notify('Pickup OTP verified! Order is OUT FOR DELIVERY.', { recordNotification: true, category: 'dispatch' });
      await loadDashboard();
    } catch (err) {
      const msg = err?.response?.data?.message || 'Invalid pickup OTP';
      setCardErrorMap((p) => ({ ...p, [orderId]: msg }));
    }
  };

  const handleArrivedAtStore = async (orderId) => {
    setCardErrorMap((current) => ({ ...current, [orderId]: '' }));
    try {
      await api.post(`/delivery/orders/${orderId}/arrived`);
      notify('Arrival recorded. Ask the seller for the pickup OTP.');
      await loadDashboard();
    } catch (err) {
      setCardErrorMap((current) => ({
        ...current,
        [orderId]: err?.response?.data?.message || 'Unable to record store arrival.',
      }));
    }
  };

  const handleDeliver = async (ord) => {
    const isCod = ord.paymentMethod === 'COD';
    const otp = (otpInputs[`deliver_${ord._id}`] || '').trim();
    const isContactless = Boolean(ord.deliveryAddress?.contactlessDelivery);

    if (!isContactless && otp.length < 4) {
      setCardErrorMap((p) => ({ ...p, [ord._id]: 'Please enter the customer 4-digit Delivery OTP.' }));
      return;
    }
    if (isCod && !codConfirmedMap[ord._id]) {
      setCardErrorMap((p) => ({ ...p, [ord._id]: `Please tick Cash Collected (₹${ord.priceSnapshot.grandTotal}) confirmation first.` }));
      return;
    }

    setCardErrorMap((p) => ({ ...p, [ord._id]: '' }));
    try {
      await api.post(`/delivery/orders/${ord._id}/deliver`, {
        otp,
        codCollected: isCod && Boolean(codConfirmedMap[ord._id]),
      });
      notify('Order delivered! Earnings credited to your wallet.', { recordNotification: true, category: 'dispatch' });
      await loadDashboard();
    } catch (err) {
      const msg = err?.response?.data?.message || 'Delivery confirmation failed';
      setCardErrorMap((p) => ({ ...p, [ord._id]: msg }));
    }
  };

  const submitIssueReport = async (e) => {
    e.preventDefault();
    if (!issueOrderTarget || !issueReason.trim()) return;
    try {
      await api.post(`/delivery/orders/${issueOrderTarget._id}/issue`, {
        reason: issueReason.trim(),
        action: issueAction,
      });
      notify('Delivery issue reported & dispatch team alerted.', { recordNotification: true, category: 'dispatch' });
      setIssueOrderTarget(null);
      setIssueReason('');
      await loadDashboard();
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not report issue');
    }
  };

  const combinedNotifications = useMemo(() => {
    const merged = [
      ...serverNotifications.map((n) => ({
        ...n,
        category: String(n.eventType || '').toUpperCase().includes('DISPATCH') ? 'dispatch' : 'system',
        text: n.body || n.message || n.title || '',
      })),
      ...notificationItems.map((item) => ({
        ...item,
        title: item.category === 'dispatch' ? 'Live Dispatch Alert' : 'System Update',
        eventType: item.category === 'dispatch' ? 'DISPATCH_ALERT' : 'SYSTEM',
        isRead: true,
      })),
    ];
    return merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [serverNotifications, notificationItems]);

  const focusedActiveOrder = useMemo(
    () => activeOrders.find((o) => String(o._id) === String(selectedActiveOrderId)) || activeOrders[0] || null,
    [activeOrders, selectedActiveOrderId]
  );

  const showDashboardSkeleton = useDelayedLoading(loadingDashboard, Boolean(partner) || needsProfileReg, 120);

  if (checkingSession && !user) {
    return (
      <div className="min-h-screen max-w-2xl mx-auto px-3 sm:px-5 pt-6">
        <DeliveryDashboardSkeleton />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="themed-card rounded-[32px] max-w-md w-full overflow-hidden">
          <div className="p-6 text-white flex items-center justify-between" style={{ backgroundColor: 'var(--bg-nav)' }}>
            <div>
              <div className="font-editorial text-3xl font-bold">WayneMart Rider</div>
              <p className="text-xs opacity-75">Seeded Rider: delivery@waynemart.com / Password@123</p>
            </div>
            <ThemeSwitcher />
          </div>
          <form onSubmit={handleAuth} className="p-6 space-y-3">
            <div className="flex gap-2 p-1 rounded-full" style={{ backgroundColor: 'var(--bg-pill-soft)' }}>
              {['login', 'register'].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setAuthMode(m);
                    setAuthError('');
                  }}
                  className="flex-1 py-1.5 rounded-full text-xs font-bold capitalize cursor-pointer"
                  style={{ backgroundColor: authMode === m ? 'var(--bg-accent)' : 'transparent', color: authMode === m ? '#fff' : 'var(--text-primary)' }}
                >
                  {m}
                </button>
              ))}
            </div>
            {authError && <div className="text-xs px-3 py-2 rounded-xl bg-red-100 text-red-800 font-medium">{authError}</div>}
            {authMode === 'register' && (
              <>
                <input required placeholder="Full Name" value={authForm.name} onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })} className="w-full px-4 py-2.5 rounded-2xl text-xs border" />
                <input required placeholder="Mobile Number" value={authForm.phone} onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value })} className="w-full px-4 py-2.5 rounded-2xl text-xs border" />
              </>
            )}
            <input required type="email" placeholder="Email" value={authForm.email} onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })} className="w-full px-4 py-2.5 rounded-2xl text-xs border" />
            <input required type="password" placeholder="Password" value={authForm.password} onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })} className="w-full px-4 py-2.5 rounded-2xl text-xs border" />
            <button type="submit" className="w-full py-3 rounded-full text-xs font-extrabold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
              {authMode === 'login' ? 'Go to Rider Companion' : 'Create Rider Account'}
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  const acceptanceRate = partner?.metrics?.offeredCount
    ? Math.round((partner.metrics.acceptedCount / partner.metrics.offeredCount) * 100)
    : 100;
  const incomingOfferAttempt = incomingOffer?.attempts?.[incomingOffer.attempts.length - 1];
  const incomingPickupAddress = incomingOffer?.store?.address
    ? [
        incomingOffer.store.address.shopNumber,
        incomingOffer.store.address.line1,
        incomingOffer.store.address.area,
        incomingOffer.store.address.city,
        incomingOffer.store.address.pincode,
      ]
        .filter(Boolean)
        .join(', ')
    : 'Pickup address unavailable';
  const incomingCustomerAddress = incomingOffer?.order?.deliveryAddress
    ? [
        incomingOffer.order.deliveryAddress.houseNumber,
        incomingOffer.order.deliveryAddress.line1,
        incomingOffer.order.deliveryAddress.street,
        incomingOffer.order.deliveryAddress.area,
        incomingOffer.order.deliveryAddress.line2,
        incomingOffer.order.deliveryAddress.landmark,
        incomingOffer.order.deliveryAddress.city,
        incomingOffer.order.deliveryAddress.state,
        incomingOffer.order.deliveryAddress.pincode,
      ]
        .filter(Boolean)
        .filter((value, index, values) => values.indexOf(value) === index)
        .join(', ')
    : 'Customer address unavailable';
  const incomingDeliveryFee =
    incomingOffer?.order?.priceSnapshot?.deliveryFeeEarning ?? incomingOffer?.earningEstimate;
  const navigationItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'requests', label: 'Live requests', icon: PackageSearch, badge: offers.length },
    { id: 'active', label: 'Active deliveries', icon: Truck, badge: activeOrders.length },
    { id: 'history', label: 'My deliveries', icon: History },
    { id: 'earnings', label: 'Earnings & payouts', icon: Wallet },
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: unreadServerNotifs + notificationItems.length },
    { id: 'kyc', label: 'KYC documents', icon: BadgeCheck },
    { id: 'vehicle', label: 'My vehicle', icon: Bike },
    { id: 'profile', label: 'Profile', icon: UserRound },
    { id: 'help', label: 'Help & support', icon: CircleHelp },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];
  const canOperateWithKyc = partner?.documents?.verified === true || runtimeConfig.deliveryTestMode;
  const isManualFallbackReading =
    locationTelemetry.latestGpsReading?.confidence === 'MANUAL' || gpsStatus.source === 'MANUAL_FALLBACK';
  const activeReadingAccuracy = isManualFallbackReading
    ? null
    : gpsStatus.accuracy ??
      locationTelemetry.latestGpsReading?.accuracy ??
      partner?.latestGpsReading?.accuracy ??
      partner?.lastLocationAccuracy;
  const activeReadingConfidence = classifyClientGpsConfidence(activeReadingAccuracy);
  const previousVerifiedObj = locationTelemetry.lastVerifiedLocation || partner?.lastVerifiedLocation;
  const previousVerifiedAt = previousVerifiedObj?.verifiedAt || partner?.locationUpdatedAt || null;
  const isVerifiedLocationStale = Boolean(
    locationTelemetry.gpsIsStale ||
      !previousVerifiedAt ||
      Date.now() - new Date(previousVerifiedAt).getTime() > (runtimeConfig.gpsGracePeriodMs || 120000) ||
      gpsStatus.state === 'WEAK'
  );

  const effectiveGpsLimit = Math.max(
    MAX_GPS_ACCURACY_METERS,
    Number(runtimeConfig.gpsAccuracyThresholdMeters || gpsAccuracyThresholdRef.current) || MAX_GPS_ACCURACY_METERS
  );
  const gpsUiStatusLabel =
    gpsStatus.state === 'DENIED'
      ? 'GPS Permission Denied'
      : gpsStatus.state === 'TIMEOUT'
      ? 'GPS Timeout'
      : gpsStatus.state === 'UNAVAILABLE'
      ? 'GPS Unavailable'
      : gpsStatus.state === 'DETECTING'
      ? gpsStatus.samplesCount > 0
        ? `GPS Acquiring (sample ${gpsStatus.samplesCount}/${gpsStatus.maxSamples || deviceProfile.maxSamples})`
        : 'GPS Initializing'
      : gpsStatus.state === 'WEAK' || (Number.isFinite(Number(activeReadingAccuracy)) && Number(activeReadingAccuracy) > effectiveGpsLimit && gpsStatus.state !== 'OFFLINE' && gpsStatus.state !== 'IDLE')
      ? `GPS Accuracy Weak (above ${effectiveGpsLimit}m)`
      : partner?.isOnline || gpsStatus.state === 'ACTIVE'
      ? 'GPS Active'
      : 'GPS Idle (Offline)';

  const availabilityLabel = partner?.status === 'SUSPENDED'
    ? 'ACCOUNT SUSPENDED'
    : partner?.status !== 'ACTIVE'
    ? 'ACCOUNT PENDING'
    : !canOperateWithKyc
    ? 'KYC PENDING'
    : gpsStatus.state === 'DENIED'
    ? 'GPS PERMISSION DENIED'
    : gpsStatus.state === 'TIMEOUT'
    ? 'GPS TIMEOUT'
    : gpsStatus.state === 'UNAVAILABLE'
    ? 'GPS UNAVAILABLE'
    : gpsStatus.state === 'DETECTING'
    ? 'GPS INITIALIZING'
    : gpsStatus.state === 'WEAK'
    ? 'GPS ACCURACY WEAK'
    : partner?.isOnline ? 'ONLINE' : 'OFFLINE';
  const formatMoney = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value || 0));
  const activeNavItem = navigationItems.find((item) => item.id === tab) || navigationItems[0];
  const filteredNotifications =
    notificationFilter === 'DISPATCH'
      ? combinedNotifications.filter((n) => n.category === 'dispatch')
      : notificationFilter === 'UNREAD'
      ? combinedNotifications.filter((n) => !n.isRead)
      : combinedNotifications;

  const renderOfferCard = (offer) => {
    const attempt = offer.attempts?.[offer.attempts.length - 1];
    const storeCoords = offer.store?.location?.coordinates;
    return (
      <div
        key={offer._id}
        className="rounded-[26px] p-5 border-2 border-amber-500 shadow-xl space-y-3"
        style={{ backgroundColor: 'var(--bg-card)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="px-3 py-1 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-900">
            10KM DISPATCH • #{offer.order?.orderNumber}
          </span>
          <OfferExpiryCountdown expiresAt={offer.currentOfferExpiresAt} onExpire={() => expireClientOffer(offer)} />
        </div>
        <div className="text-[11px] opacity-70 break-all">
          Order ID: {String(offer.order?._id || '—')}
        </div>
        <div className="text-sm font-bold">
          {offer.store?.name} ({offer.store?.address?.city || 'Store'}) → {offer.order?.deliveryAddress?.city || 'Drop Area'}
        </div>
        <div className="text-xs opacity-80 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Pickup:</strong>{' '}
              {[
                offer.store?.address?.shopNumber,
                offer.store?.address?.line1,
                offer.store?.address?.area,
                offer.store?.address?.city,
                offer.store?.address?.pincode,
              ]
                .filter(Boolean)
                .join(', ') || 'Store pickup address'}
            </span>
            {Array.isArray(storeCoords) && storeCoords.length === 2 && (
              <a
                target="_blank"
                rel="noreferrer"
                href={`https://www.google.com/maps/search/?api=1&query=${storeCoords[1]},${storeCoords[0]}`}
                className="text-[11px] font-extrabold underline inline-flex items-center gap-1 text-orange-700 shrink-0"
              >
                <MapPin className="w-3 h-3" /> Store Pin
              </a>
            )}
          </div>
          <div>
            <strong>Customer:</strong>{' '}
            {[
              offer.order?.deliveryAddress?.houseNumber,
              offer.order?.deliveryAddress?.line1,
              offer.order?.deliveryAddress?.street,
              offer.order?.deliveryAddress?.area,
              offer.order?.deliveryAddress?.city,
              offer.order?.deliveryAddress?.pincode,
            ]
              .filter(Boolean)
              .join(', ') || 'Customer delivery address'}
          </div>
        </div>
        <div className="text-xs opacity-75">
          {Number.isFinite(attempt?.distanceKm) ? `${attempt.distanceKm.toFixed(1)} km pickup distance` : 'Pickup distance unavailable'}
          {' • '}
          {Number.isFinite(attempt?.deliveryDistanceKm)
            ? `${attempt.deliveryDistanceKm.toFixed(1)} km delivery distance`
            : 'Customer GPS unavailable'}
          {' · '}
          {Number.isFinite(attempt?.estimatedPickupMin ?? offer.order?.estimatedMinutes)
            ? `ETA ${attempt?.estimatedPickupMin ?? offer.order?.estimatedMinutes} min`
            : 'ETA updating'}
        </div>
        <div className="text-xs opacity-75">
          Delivery Fee:{' '}
          <strong>
            {Number.isFinite(offer.order?.priceSnapshot?.deliveryFeeEarning ?? offer.earningEstimate)
              ? `₹${offer.order?.priceSnapshot?.deliveryFeeEarning ?? offer.earningEstimate}`
              : 'Not configured'}
          </strong>
        </div>
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            disabled={respondingAssignmentId === offer._id}
            onClick={() => {
              setIncomingOffer(null);
              setRejectOfferTarget(offer);
              setRejectOfferReason('Distance too far');
            }}
            className="py-2.5 rounded-full text-xs font-bold bg-red-100 text-red-800 cursor-pointer disabled:opacity-55"
          >
            Reject
          </button>
          <button
            type="button"
            disabled={respondingAssignmentId === offer._id}
            onClick={() => handleOfferDecision(offer._id, 'ACCEPT')}
            className="py-2.5 rounded-full text-xs font-extrabold text-white cursor-pointer disabled:opacity-55"
            style={{ backgroundColor: 'var(--botanical)' }}
          >
            {respondingAssignmentId === offer._id ? 'Accepting...' : 'Accept Delivery'}
          </button>
        </div>
      </div>
    );
  };

  const renderActiveOrderCard = (ord) => {
    const meta = ord.trackingMeta || {};
    const isPrePickup = ord.status === 'READY_FOR_PICKUP';
    const isMapFocused = focusedActiveOrder && String(focusedActiveOrder._id) === String(ord._id);
    return (
    <div
      key={ord._id}
      className="themed-card rounded-[28px] p-5 space-y-3.5"
      style={isMapFocused && activeOrders.length > 1 ? { borderWidth: '2px', borderColor: 'var(--bg-accent)' } : undefined}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-extrabold text-base">#{ord.orderNumber}</span>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold text-white" style={{ backgroundColor: 'var(--bg-accent)' }}>
            {ord.status.replace(/_/g, ' ')}
          </span>
          {meta.trackingPhase && (
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900">
              {meta.trackingPhase.replace(/_/g, ' ')}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {activeOrders.length > 1 && (
            <button
              type="button"
              onClick={() => setSelectedActiveOrderId(ord._id)}
              className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer border ${
                isMapFocused ? 'bg-orange-500 text-white border-orange-500' : ''
              }`}
            >
              {isMapFocused ? 'On Map' : 'Show on Map'}
            </button>
          )}
          <span className="font-extrabold text-sm text-emerald-700">+₹{ord.priceSnapshot?.deliveryFeeEarning || 35}</span>
        </div>
      </div>

      {cardErrorMap[ord._id] && (
        <div className="p-2.5 rounded-xl bg-red-100 text-red-900 text-xs font-semibold">
          {cardErrorMap[ord._id]}
        </div>
      )}

      {(Number.isFinite(meta.riderToStoreKm) || Number.isFinite(meta.riderToCustomerKm)) && (
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
          {isPrePickup && Number.isFinite(meta.riderToStoreKm) && (
            <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-950">
              Pickup Distance: {meta.riderToStoreKm} km
              {meta.riderToStoreEtaMin != null ? ` (~${meta.riderToStoreEtaMin} min)` : ''}
            </span>
          )}
          {!isPrePickup && Number.isFinite(meta.riderToCustomerKm) && (
            <span className="px-2.5 py-1 rounded-full bg-sky-100 text-sky-950">
              Drop Distance: {meta.riderToCustomerKm} km
              {meta.riderToCustomerEtaMin != null ? ` (~${meta.riderToCustomerEtaMin} min)` : ''}
            </span>
          )}
          {meta.lastLocationUpdatedAt && (
            <span className="opacity-65 font-semibold">
              Live GPS sync: {new Date(meta.lastLocationUpdatedAt).toLocaleTimeString()}
            </span>
          )}
        </div>
      )}

      <div className="p-3 rounded-2xl text-xs space-y-1.5" style={{ backgroundColor: 'var(--bg-elevated)' }}>
        <div className="flex justify-between items-center gap-2">
          <span>
            <strong>Pickup:</strong> {ord.store?.name} (
            {[ord.store?.address?.shopNumber, ord.store?.address?.line1, ord.store?.address?.area, ord.store?.address?.city]
              .filter(Boolean)
              .join(', ')}
            )
          </span>
          <div className="flex items-center gap-2.5 shrink-0">
            {ord.store?.phone && (
              <a href={`tel:${ord.store.phone}`} className="text-[11px] font-bold underline flex items-center gap-1">
                <Phone className="w-3 h-3" /> Store
              </a>
            )}
            {ord.store?.location?.coordinates && (
              <a
                target="_blank"
                rel="noreferrer"
                href={`https://www.google.com/maps/search/?api=1&query=${ord.store.location.coordinates[1]},${ord.store.location.coordinates[0]}`}
                className="text-[11px] font-bold underline flex items-center gap-1 text-orange-700"
              >
                <MapPin className="w-3 h-3" /> Maps
              </a>
            )}
          </div>
        </div>
        <div className="flex justify-between items-center gap-2">
          <span><strong>Drop:</strong> {ord.deliveryAddress?.line1}, {ord.deliveryAddress?.city}</span>
          {ord.deliveryAddress?.location?.coordinates && (
            <a
              target="_blank"
              rel="noreferrer"
              href={`https://www.google.com/maps/search/?api=1&query=${ord.deliveryAddress.location.coordinates[1]},${ord.deliveryAddress.location.coordinates[0]}`}
              className="text-[11px] font-bold underline flex items-center gap-1 shrink-0"
            >
              <Navigation className="w-3 h-3" /> Navigate
            </a>
          )}
        </div>
        {ord.deliveryAddress?.phone && (
          <div className="flex items-center justify-between text-[11px] opacity-85 pt-1">
            <span className="flex items-center gap-1">
              <Phone className="w-3 h-3" /> Customer: {ord.deliveryAddress.phone}
            </span>
            <a href={`tel:${ord.deliveryAddress.phone}`} className="font-bold underline">Call</a>
          </div>
        )}
      </div>

      {ord.status === 'READY_FOR_PICKUP' ? (
        <div className="flex flex-col sm:flex-row gap-2">
          {ord.trackingMeta?.trackingPhase !== 'RIDER_ARRIVED_AT_SELLER' && (
            <button
              type="button"
              onClick={() => handleArrivedAtStore(ord._id)}
              className="w-full sm:w-auto px-4 py-2.5 rounded-full text-xs font-extrabold border cursor-pointer"
            >
              Arrived at Store
            </button>
          )}
          <input
            placeholder="Enter Store Pickup OTP *"
            value={otpInputs[`pickup_${ord._id}`] || ''}
            onChange={(e) => setOtpInputs({ ...otpInputs, [`pickup_${ord._id}`]: e.target.value })}
            className="flex-1 px-3.5 py-2.5 rounded-full text-xs border"
          />
          <button
            type="button"
            onClick={() => handlePickup(ord._id)}
            disabled={ord.trackingMeta?.trackingPhase !== 'RIDER_ARRIVED_AT_SELLER'}
            className="w-full sm:w-auto px-4 py-2.5 rounded-full text-xs font-extrabold text-white cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-noir)',
              opacity: ord.trackingMeta?.trackingPhase === 'RIDER_ARRIVED_AT_SELLER' ? 1 : 0.5,
            }}
          >
            Verify Pickup
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {ord.paymentMethod === 'COD' && (
            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-xs font-bold text-amber-900 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(codConfirmedMap[ord._id])}
                onChange={(e) => setCodConfirmedMap({ ...codConfirmedMap, [ord._id]: e.target.checked })}
              />
              Confirm Cash Collected: ₹{ord.priceSnapshot.grandTotal}
            </label>
          )}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              placeholder={ord.deliveryAddress?.contactlessDelivery ? 'Contactless drop (no OTP needed)' : 'Enter 4-digit Customer OTP *'}
              value={otpInputs[`deliver_${ord._id}`] || ''}
              onChange={(e) => setOtpInputs({ ...otpInputs, [`deliver_${ord._id}`]: e.target.value })}
              className="flex-1 px-3.5 py-2.5 rounded-full text-xs border"
            />
            <button
              type="button"
              onClick={() => handleDeliver(ord)}
              className="w-full sm:w-auto px-4 py-2.5 rounded-full text-xs font-extrabold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--botanical)' }}
            >
              {ord.paymentMethod === 'COD' ? `Collect ₹${ord.priceSnapshot.grandTotal} & Deliver` : 'Complete Delivery'}
            </button>
          </div>
          <button
            type="button"
            onClick={() => {
              setIssueOrderTarget(ord);
              setIssueReason('');
            }}
            className="text-[11px] font-bold text-red-700 flex items-center gap-1 cursor-pointer"
          >
            <AlertTriangle className="w-3 h-3" /> Report Delivery Issue / Return to Store
          </button>
        </div>
      )}
    </div>
  );
  };

  const renderManualFallbackForm = () => (
    <form onSubmit={handleSaveManualFallback} className="grid sm:grid-cols-3 gap-2 items-center">
      <input
        type="number"
        step="any"
        required
        placeholder="Latitude (e.g. 12.9716)"
        value={manualFallbackForm.lat}
        onChange={(e) => setManualFallbackForm((p) => ({ ...p, lat: e.target.value }))}
        className="px-3 py-2 rounded-xl text-xs border bg-white text-black"
      />
      <input
        type="number"
        step="any"
        required
        placeholder="Longitude (e.g. 77.5946)"
        value={manualFallbackForm.lng}
        onChange={(e) => setManualFallbackForm((p) => ({ ...p, lng: e.target.value }))}
        className="px-3 py-2 rounded-xl text-xs border bg-white text-black"
      />
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={savingManualFallback}
          className="flex-1 px-3 py-2 rounded-xl text-xs font-extrabold bg-red-700 text-white cursor-pointer disabled:opacity-50"
        >
          {savingManualFallback ? 'Saving...' : 'Save Manual Fallback'}
        </button>
        <button
          type="button"
          onClick={handleManualGpsSync}
          className="px-3 py-2 rounded-xl text-xs font-bold border border-red-300 bg-white text-black cursor-pointer"
        >
          Retry GPS
        </button>
      </div>
    </form>
  );

  return (
    <div className="min-h-screen">
      {needsProfileReg ? (
        <div className="max-w-3xl mx-auto px-3 sm:px-5 pt-4 pb-12 space-y-4">
          <nav className="rounded-2xl px-4 sm:px-6 py-3 flex items-center justify-between gap-3 shadow-lg" style={{ backgroundColor: 'var(--bg-nav)', color: 'var(--text-on-nav)' }}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0"><Bike className="w-4 h-4" /></div>
              <span className="text-sm sm:text-base font-extrabold tracking-[0.12em]">WAYNEMART <span className="text-orange-400">RIDER</span></span>
            </div>
            <div className="flex items-center gap-2">
              <ThemeSwitcher />
              <button type="button" onClick={handleLogout} className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center cursor-pointer" title="Logout">
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </nav>
          {toast && (
            <div className="px-4 py-2.5 rounded-full text-xs font-bold text-white text-center shadow" style={{ backgroundColor: 'var(--bg-noir)' }}>
              {toast}
            </div>
          )}
          <form onSubmit={handleRegisterPartner} className="themed-card rounded-[28px] p-6 space-y-3">
            <h2 className="font-editorial text-2xl font-bold">Complete Delivery KYC &amp; Vehicle Onboarding</h2>
            {regError && <div className="p-3 rounded-xl bg-red-100 text-red-900 text-xs font-semibold">{regError}</div>}
            <input required placeholder="Full Legal Name" value={regForm.fullName} onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl text-xs border" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select value={regForm.vehicleType} onChange={(e) => setRegForm({ ...regForm, vehicleType: e.target.value })} className="px-3 py-2.5 rounded-xl text-xs border">
                <option value="EV_SCOOTER">EV Scooter</option>
                <option value="BIKE">Motorbike</option>
                <option value="CYCLE">Cycle</option>
                <option value="MINI_VAN">Mini Van</option>
              </select>
              <input required placeholder="Vehicle Number (KA01...)" value={regForm.vehicleNumber} onChange={(e) => setRegForm({ ...regForm, vehicleNumber: e.target.value })} className="px-3 py-2.5 rounded-xl text-xs border" />
              <input required placeholder="Govt ID Number" value={regForm.governmentIdNumber} onChange={(e) => setRegForm({ ...regForm, governmentIdNumber: e.target.value })} className="px-3 py-2.5 rounded-xl text-xs border" />
              <input required placeholder="Driving Licence No." value={regForm.drivingLicenceNumber} onChange={(e) => setRegForm({ ...regForm, drivingLicenceNumber: e.target.value })} className="px-3 py-2.5 rounded-xl text-xs border" />
              <input placeholder="Bank Account No." value={regForm.accountNumber} onChange={(e) => setRegForm({ ...regForm, accountNumber: e.target.value })} className="px-3 py-2.5 rounded-xl text-xs border" />
              <input placeholder="IFSC Code" value={regForm.ifscCode} onChange={(e) => setRegForm({ ...regForm, ifscCode: e.target.value })} className="px-3 py-2.5 rounded-xl text-xs border" />
            </div>
            <button
              type="submit"
              disabled={submittingReg}
              className="w-full py-3 rounded-full text-xs font-extrabold text-white cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--bg-noir)' }}
            >
              {submittingReg ? 'Submitting...' : 'Submit for Verification'}
            </button>
          </form>
        </div>
      ) : (showDashboardSkeleton || (loadingDashboard && !partner)) ? (
        <div className="max-w-3xl mx-auto px-3 sm:px-5 pt-6">
          <DeliveryDashboardSkeleton />
        </div>
      ) : loadError && !partner ? (
        <div className="max-w-3xl mx-auto px-3 sm:px-5 pt-6">
          <ApiErrorBanner message={loadError} onRetry={loadDashboard} />
        </div>
      ) : (
        <div className="min-h-screen flex flex-col">
          {/* Full-screen static left sidebar (100vh pinned on desktop even during scroll) */}
          <aside
            className="hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 lg:w-[272px] z-30 shadow-2xl border-r"
            style={{ backgroundColor: 'var(--bg-nav)', color: 'var(--text-on-nav)', borderColor: 'rgba(255,255,255,0.1)' }}
          >
            <div className="px-4 py-4 border-b border-white/15 space-y-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center shrink-0">
                  <Bike className="w-4 h-4 text-orange-300" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-extrabold tracking-[0.12em] leading-tight truncate">
                    WAYNEMART <span className="text-orange-400">RIDER</span>
                  </div>
                  <div className="text-[10px] opacity-75 truncate">{partner?.vehicleNumber || 'Fleet Companion'}</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-extrabold"
                  style={{
                    backgroundColor: availabilityLabel === 'ONLINE' ? '#15803d' : availabilityLabel.includes('GPS') ? '#ffedd5' : '#e5e7eb',
                    color: availabilityLabel === 'ONLINE' ? '#fff' : '#27272a',
                  }}
                >
                  {availabilityLabel}
                </span>
                {runtimeConfig.deliveryTestMode && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400 text-black uppercase">
                    TEST MODE
                  </span>
                )}
              </div>
              <div className="rounded-xl bg-white/10 px-3 py-2 text-[11px]">
                <div className="font-bold truncate">{partner?.fullName}</div>
                <div className="text-[10px] opacity-75 truncate">{user?.email || partner?.email}</div>
              </div>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1" aria-label="Delivery workspace sections">
              {navigationItems.map((item) => {
                const Icon = item.icon;
                const isActive = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectTab(item.id)}
                    className={`w-full px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-left text-xs font-bold transition-colors cursor-pointer ${
                      isActive ? 'bg-orange-500 text-white shadow-md' : 'text-white/85 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.badge > 0 && (
                      <span
                        className={`min-w-5 px-1.5 py-0.5 rounded-full text-center text-[10px] font-extrabold ${
                          isActive ? 'bg-white/25 text-white' : 'bg-orange-400 text-black'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="mt-auto px-3 py-3 border-t border-white/15 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <a
                  href={CUSTOMER_PORTAL_URL}
                  className="px-3 py-1.5 rounded-full text-[11px] font-bold bg-white/15 hover:bg-white/25 truncate"
                >
                  Storefront ↗
                </a>
                <ThemeSwitcher />
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full px-3.5 py-2 rounded-xl bg-white/10 hover:bg-red-500/80 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" /> Logout
              </button>
            </div>
          </aside>

          {/* Main scrollable workspace alongside static full-height sidebar */}
          <div className="lg:pl-[272px] min-h-screen flex flex-col">
            <header
              className="sticky top-0 z-20 px-3 sm:px-6 lg:px-8 py-3 border-b shadow-sm backdrop-blur-md flex flex-wrap items-center justify-between gap-2.5"
              style={{ backgroundColor: 'var(--bg-nav)', color: 'var(--text-on-nav)', borderColor: 'rgba(255,255,255,0.12)' }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((v) => !v)}
                  className="lg:hidden w-8 h-8 rounded-full bg-white/15 flex items-center justify-center cursor-pointer shrink-0"
                  aria-label="Toggle Menu"
                >
                  {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="lg:hidden text-xs font-extrabold tracking-widest text-orange-400">WAYNEMART</span>
                    <span className="text-sm sm:text-base font-extrabold truncate">{activeNavItem.label}</span>
                    {runtimeConfig.deliveryTestMode && (
                      <span className="lg:hidden px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-amber-400 text-black uppercase shrink-0">
                        TEST MODE
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] opacity-75 flex items-center gap-2 truncate">
                    <span>{socketConnected ? '● Socket Connected' : '○ Connecting Socket...'}</span>
                    <span>•</span>
                    <span>{gpsUiStatusLabel}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => (gpsStatus.state === 'DENIED' ? handleEnableLocationPermission() : selectTab('dashboard'))}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold bg-white/15 hover:bg-white/25 cursor-pointer"
                >
                  <Wifi className={`w-3.5 h-3.5 ${gpsStatus.state === 'ACTIVE' || partner?.isOnline ? 'text-emerald-300' : gpsStatus.state === 'DENIED' || gpsStatus.state === 'WEAK' ? 'text-rose-300' : 'text-amber-300'}`} />
                  <span>{Number.isFinite(Number(activeReadingAccuracy)) ? `${Math.round(Number(activeReadingAccuracy))}m GPS` : gpsUiStatusLabel}</span>
                </button>

                <motion.button
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  onClick={toggleDutyAndHeartbeat}
                  disabled={togglingAvailability || partner?.status !== 'ACTIVE' || !canOperateWithKyc}
                  className="px-4 py-2 rounded-full text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0 shadow"
                  style={{
                    backgroundColor: partner?.isOnline ? '#16a34a' : '#f97316',
                    color: '#fff',
                    opacity: togglingAvailability || (partner?.status === 'ACTIVE' && canOperateWithKyc) ? 1 : 0.55,
                  }}
                >
                  <Power className="w-3.5 h-3.5" />
                  {togglingAvailability
                    ? 'Updating...'
                    : partner?.isOnline
                    ? 'ONLINE · Tap to Go Offline'
                    : partner?.status !== 'ACTIVE'
                    ? 'Account pending'
                    : !canOperateWithKyc
                    ? 'KYC pending'
                    : 'OFFLINE · Go Online'}
                </motion.button>

                <PanelNotificationBell
                  open={notifOpen}
                  onToggle={() => setNotifOpen((v) => !v)}
                  onClose={() => setNotifOpen(false)}
                  notifications={combinedNotifications}
                  unreadCount={unreadServerNotifs}
                  onMarkRead={handleMarkNotifRead}
                  onMarkAllRead={() => handleMarkNotifRead('all')}
                  onSelectNotification={() => {
                    setNotifOpen(false);
                    selectTab('notifications');
                  }}
                />

                <div className="lg:hidden flex items-center gap-1.5">
                  <ThemeSwitcher />
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center cursor-pointer"
                    title="Logout"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </header>

            {mobileMenuOpen && (
              <div className="lg:hidden mx-3 mt-3 themed-card rounded-2xl p-2 flex flex-wrap gap-1.5">
                {navigationItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectTab(item.id)}
                      className={`px-3 py-2 rounded-xl flex items-center gap-1.5 text-xs font-bold cursor-pointer ${
                        tab === item.id ? 'bg-orange-500 text-white' : ''
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" /> {item.label}
                      {item.badge > 0 && <span className="px-1.5 rounded-full bg-black/15 text-[10px]">{item.badge}</span>}
                    </button>
                  );
                })}
              </div>
            )}

            <main className="flex-1 px-3 sm:px-6 lg:px-8 py-5 max-w-[1280px] w-full mx-auto space-y-5 pb-20 lg:pb-10 min-w-0">
              <PanelToast message={toast} onDismiss={() => setToast('')} />

              {(gpsStatus.state === 'DENIED' ||
                ((gpsStatus.state === 'UNAVAILABLE' || gpsStatus.state === 'TIMEOUT') && !deviceProfile.hasDedicatedGpsHardware)) && (
                <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-950 text-xs space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
                      <span>
                        {gpsStatus.state === 'DENIED'
                          ? 'GPS Permission Denied — Enable Chrome Location permission to receive nearby 10 KM dispatch orders:'
                          : `${gpsUiStatusLabel} on Laptop — Enable Wi-Fi & OS Location Services, or enter offline Manual Location Fallback below:`}
                      </span>
                    </div>
                    {gpsStatus.state === 'DENIED' && (
                      <button
                        type="button"
                        onClick={handleEnableLocationPermission}
                        className="px-3.5 py-1.5 rounded-full text-xs font-extrabold bg-red-700 hover:bg-red-800 text-white cursor-pointer shrink-0 shadow-sm"
                      >
                        Enable Location
                      </button>
                    )}
                  </div>
                  {gpsStatus.state === 'DENIED' && (
                    <div className="text-[11px] bg-white/80 rounded-xl p-2.5 border border-red-200/80 space-y-1 text-red-900">
                      <div><strong>Desktop Chrome:</strong> Click the Lock / Site Info icon in the address bar → Set <strong>Location</strong> to <strong>Allow</strong> → Click <strong>Enable Location</strong>.</div>
                      <div><strong>Android Chrome:</strong> Tap <strong>⋮ Menu → Settings → Site settings → Location</strong> (or Lock icon → <strong>Permissions → Location → Allow</strong>) → Return and tap <strong>Enable Location</strong>.</div>
                    </div>
                  )}
                  {renderManualFallbackForm()}
                </div>
              )}

              {/* PAGE 1: DASHBOARD */}
              {tab === 'dashboard' && (
                <div className="space-y-5">
                  <div className="rounded-[28px] p-5 text-white shadow-xl space-y-3" style={{ background: 'linear-gradient(135deg, var(--bg-noir) 0%, var(--bg-nav) 100%)' }}>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs uppercase tracking-widest opacity-75">{partner?.status}</span>
                          <span
                            className="px-2.5 py-1 rounded-full text-[10px] font-extrabold"
                            style={{
                              backgroundColor: availabilityLabel === 'ONLINE' ? '#15803d' : availabilityLabel.includes('PENDING') ? '#fef3c7' : availabilityLabel.includes('GPS') ? '#ffedd5' : '#e5e7eb',
                              color: availabilityLabel === 'ONLINE' ? '#fff' : '#27272a',
                            }}
                          >
                            {availabilityLabel}
                          </span>
                          {runtimeConfig.deliveryTestMode && partner?.documents?.verified !== true && (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-400 text-black">
                              TEST MODE (KYC BYPASS)
                            </span>
                          )}
                        </div>
                        <h2 className="font-editorial text-2xl font-bold mt-1">{partner?.fullName}</h2>
                        <p className="text-[11px] opacity-75">
                          Reliability {partner?.metrics?.reliabilityScore ?? 98}% • Acceptance {acceptanceRate}% • ★ {partner?.metrics?.ratingAverage ?? 4.9}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleManualGpsSync}
                        className="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${gpsStatus.state === 'DETECTING' ? 'animate-spin' : ''}`} />
                        {gpsStatus.state === 'DETECTING' ? 'Sampling GPS...' : 'Sync GPS'}
                      </button>
                    </div>

                    {(partner?.status !== 'ACTIVE' || !canOperateWithKyc) && (
                      <p className="rounded-xl bg-white/10 px-3 py-2 text-[11px]">
                        {partner?.status !== 'ACTIVE'
                          ? `Account approval pending (${partner?.status}).`
                          : partner?.documents?.rejectionReason
                          ? `KYC rejected: ${partner.documents.rejectionReason}`
                          : 'KYC verification is required before online availability.'}
                      </p>
                    )}
                    {runtimeConfig.deliveryTestMode && partner?.status === 'ACTIVE' && partner?.documents?.verified !== true && (
                      <p className="rounded-xl bg-amber-400/20 border border-amber-300/35 px-3 py-2 text-[11px] text-amber-100">
                        Development TEST MODE is active: you can go ONLINE and test 10 KM dispatch requests without KYC documents. Production enforces full KYC verification.
                      </p>
                    )}

                    <div className="pt-2 border-t border-white/15 space-y-2.5 text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="flex items-center gap-1.5 font-bold">
                            <Wifi className={`w-3.5 h-3.5 ${gpsStatus.state === 'ACTIVE' || partner?.isOnline ? 'text-emerald-300' : gpsStatus.state === 'DENIED' || gpsStatus.state === 'WEAK' || gpsStatus.state === 'TIMEOUT' ? 'text-rose-300' : 'text-amber-300'}`} />
                            {gpsUiStatusLabel}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/15 text-white/90">
                            {deviceProfile.label}
                          </span>
                          {runtimeConfig.mapboxConfigured && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-400/20 text-sky-100 border border-sky-300/35">
                              Mapbox API Connected
                            </span>
                          )}
                          {Number.isFinite(Number(activeReadingAccuracy)) && gpsStatus.state !== 'DENIED' && activeReadingConfidence.label !== gpsUiStatusLabel && (
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                activeReadingConfidence.confidence === 'GOOD'
                                  ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-300/35'
                                  : activeReadingConfidence.confidence === 'MODERATE'
                                  ? 'bg-amber-400/20 text-amber-200 border border-amber-300/35'
                                  : 'bg-rose-500/25 text-rose-100 border border-rose-300/40'
                              }`}
                            >
                              {activeReadingConfidence.label}
                            </span>
                          )}
                          {gpsStatus.retryScheduled && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-300 text-black">
                              Auto-Retry {gpsStatus.retryAttempt}/{gpsStatus.maxRetries}
                            </span>
                          )}
                        </div>
                        {gpsStatus.retryScheduled && (
                          <button
                            type="button"
                            onClick={stopAllGpsActivity}
                            className="px-2.5 py-1 rounded-full bg-rose-500/30 hover:bg-rose-500/45 font-bold cursor-pointer"
                          >
                            Stop Retry
                          </button>
                        )}
                      </div>

                      {gpsStatus.verifiedMessage && gpsStatus.state === 'ACTIVE' && (
                        <div className="rounded-xl bg-emerald-500/20 border border-emerald-300/35 px-3 py-2 text-[11px] font-bold text-emerald-100">
                          {gpsStatus.verifiedMessage}
                        </div>
                      )}

                      {(gpsStatus.error || gpsStatus.state === 'WEAK' || (Array.isArray(gpsStatus.accuracyTrail) && gpsStatus.accuracyTrail.length > 0) || (!deviceProfile.hasDedicatedGpsHardware && gpsStatus.state !== 'ACTIVE' && !partner?.isOnline)) && (
                        <div className="rounded-xl bg-black/25 px-3 py-2 text-[11px] space-y-1">
                          {gpsStatus.error && <div className="text-amber-200 font-semibold">{gpsStatus.error}</div>}
                          {Array.isArray(gpsStatus.accuracyTrail) && gpsStatus.accuracyTrail.length > 0 && (
                            <div className="text-sky-200 font-semibold">
                              Live Accuracy Readings ({gpsStatus.samplesCount || gpsStatus.accuracyTrail.length}):{' '}
                              {gpsStatus.accuracyTrail.map((m) => `${m}m`).join(' → ')}
                            </div>
                          )}
                          <div className="text-white/80 text-[10px]">
                            {deviceProfile.guidance} (Server verification limit: {effectiveGpsLimit} m · Window: {Math.round((gpsAcquisitionWindowRef.current || 30000) / 1000)}s)
                          </div>
                        </div>
                      )}

                      <div className="grid sm:grid-cols-2 gap-2 text-[10px]">
                        <div className="rounded-xl bg-white/10 px-3 py-2 space-y-0.5">
                          <div className="font-extrabold uppercase tracking-wider opacity-75">Latest GPS Reading</div>
                          <div>
                            Coords:{' '}
                            {Number.isFinite(gpsStatus.lat ?? locationTelemetry.latestGpsReading?.coordinates?.[1])
                              ? `${Number(gpsStatus.lat ?? locationTelemetry.latestGpsReading.coordinates[1]).toFixed(5)}, ${Number(gpsStatus.lng ?? locationTelemetry.latestGpsReading.coordinates[0]).toFixed(5)}`
                              : 'Waiting for reading'}
                          </div>
                          <div>
                            Accuracy:{' '}
                            {isManualFallbackReading
                              ? 'Manual Fallback'
                              : Number.isFinite(Number(activeReadingAccuracy))
                              ? `${Math.round(Number(activeReadingAccuracy))}m`
                              : 'N/A'}{' '}
                            • Source: {gpsStatus.source || locationTelemetry.latestGpsReading?.source || 'BROWSER_SYNC'}
                          </div>
                          <div>
                            Updated:{' '}
                            {gpsStatus.lastSyncedAt ||
                              (locationTelemetry.latestGpsReading?.capturedAt
                                ? new Date(locationTelemetry.latestGpsReading.capturedAt).toLocaleTimeString()
                                : 'Never')}
                          </div>
                          {locationTelemetry.resolvedAddress?.fullAddress && (
                            <div className="text-sky-200 font-medium truncate" title={locationTelemetry.resolvedAddress.fullAddress}>
                              Mapbox Area: {locationTelemetry.resolvedAddress.fullAddress}
                            </div>
                          )}
                        </div>

                        <div className="rounded-xl bg-white/10 px-3 py-2 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold uppercase tracking-wider opacity-75">Last Verified Location</span>
                            {previousVerifiedObj && (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold ${
                                  isVerifiedLocationStale ? 'bg-amber-400 text-black' : 'bg-emerald-500 text-white'
                                }`}
                              >
                                {isVerifiedLocationStale ? 'STALE' : 'FRESH'}
                              </span>
                            )}
                          </div>
                          {previousVerifiedObj?.coordinates?.length === 2 ? (
                            <>
                              <div>
                                Coords: {Number(previousVerifiedObj.coordinates[1]).toFixed(5)}, {Number(previousVerifiedObj.coordinates[0]).toFixed(5)}
                              </div>
                              <div>
                                Accuracy: {Number.isFinite(Number(previousVerifiedObj.accuracy)) ? `${Math.round(Number(previousVerifiedObj.accuracy))}m` : 'N/A'} ({previousVerifiedObj.confidence || 'VERIFIED'})
                              </div>
                              <div>
                                Verified At: {previousVerifiedAt ? new Date(previousVerifiedAt).toLocaleString() : 'Unknown'}
                              </div>
                            </>
                          ) : (
                            <div className="opacity-75">No verified GPS location recorded yet.</div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="themed-card rounded-[24px] p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="font-bold flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-orange-600" /> Live Partner Location &amp; Dispatch Radius Telemetry
                      </div>
                      <span className="text-[11px] opacity-70">
                        {partner?.isOnline ? 'Live watchPosition active while ONLINE' : 'Tracking paused while OFFLINE (Sync GPS updates once)'}
                      </span>
                    </div>
                    <Suspense fallback={<SkeletonBox className="h-56 w-full rounded-2xl" />}>
                      <LiveRiderMap
                        riderCoords={
                          Number.isFinite(gpsStatus.lat) && Number.isFinite(gpsStatus.lng)
                            ? [gpsStatus.lng, gpsStatus.lat]
                            : locationTelemetry.latestGpsReading?.coordinates || previousVerifiedObj?.coordinates
                        }
                        accuracyMeters={activeReadingAccuracy}
                        gpsConfidence={
                          gpsStatus.state === 'WEAK'
                            ? 'WEAK'
                            : locationTelemetry.latestGpsReading?.confidence || activeReadingConfidence.confidence
                        }
                        isStaleLocation={
                          !(Number.isFinite(gpsStatus.lat) && Number.isFinite(gpsStatus.lng)) && isVerifiedLocationStale
                        }
                        locationLabel={
                          Number.isFinite(gpsStatus.lat) && Number.isFinite(gpsStatus.lng)
                            ? `${gpsUiStatusLabel} (${Math.round(Number(activeReadingAccuracy || 0))}m)`
                            : locationTelemetry.latestGpsReading?.confidence === 'MANUAL'
                            ? 'Manual Location Fallback'
                            : 'Previous Verified Location'
                        }
                        resolvedAddress={locationTelemetry.resolvedAddress}
                        mapboxToken={runtimeConfig.mapboxPublicToken}
                        isOnline={Boolean(partner?.isOnline)}
                        activeOrder={focusedActiveOrder}
                        onPickFallbackLocation={
                          !partner?.isOnline
                            ? async (pickedLat, pickedLng) => {
                                setManualFallbackForm({ lat: String(pickedLat), lng: String(pickedLng) });
                                try {
                                  const geoRes = await api.get(`/delivery/mapbox/reverse?lat=${pickedLat}&lng=${pickedLng}`);
                                  if (geoRes.data?.data?.resolvedAddress) {
                                    setLocationTelemetry((prev) => ({
                                      ...prev,
                                      resolvedAddress: geoRes.data.data.resolvedAddress,
                                    }));
                                    notify(`Pinned fallback: ${geoRes.data.data.resolvedAddress.fullAddress}`);
                                  }
                                } catch {
                                  // fallback coords still captured
                                }
                              }
                            : null
                        }
                      />
                    </Suspense>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
                    {[
                      { label: "Today's deliveries", val: kpis.todayDeliveries ?? 0, icon: PackageCheck, targetTab: 'history' },
                      { label: 'Active deliveries', val: kpis.activeDeliveries ?? 0, icon: Truck, targetTab: 'active' },
                      { label: 'New requests', val: offers.length, icon: PackageSearch, targetTab: 'requests' },
                      { label: 'Completed', val: kpis.completedDeliveries ?? 0, icon: CheckCircle2, targetTab: 'history' },
                      { label: 'Cancelled', val: kpis.cancelledDeliveries ?? 0, icon: X, targetTab: 'history' },
                      { label: "Today's earnings", val: formatMoney(kpis.todayEarnings), icon: Wallet, targetTab: 'earnings' },
                      { label: 'Weekly earnings', val: formatMoney(kpis.weeklyEarnings), icon: CalendarDays, targetTab: 'earnings' },
                      { label: 'Avg delivery time', val: `${kpis.averageDeliveryMinutes ?? 0} min`, icon: Clock, targetTab: 'profile' },
                      { label: 'Customer rating', val: Number(kpis.customerRating || 0).toFixed(1), icon: Star, targetTab: 'profile' },
                    ].map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => selectTab(item.targetTab)}
                        className="themed-card rounded-2xl p-3.5 min-w-0 text-left hover:border-orange-400 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] opacity-70">
                          <span>{item.label}</span>
                          <item.icon className="w-4 h-4 text-orange-600 shrink-0" />
                        </div>
                        <div className="text-xl font-extrabold mt-1 truncate">{item.val}</div>
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div>
                      <h2 className="text-xl font-extrabold">Live Queue Overview</h2>
                      <p className="text-xs opacity-65">Pending 10 KM offers &amp; assigned active drops.</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={() => selectTab('requests')} className="px-4 py-2 rounded-xl bg-orange-500 text-white text-xs font-bold cursor-pointer">
                        Live requests ({offers.length})
                      </button>
                      <button type="button" onClick={() => selectTab('active')} className="px-4 py-2 rounded-xl border text-xs font-bold cursor-pointer">
                        Active deliveries ({activeOrders.length})
                      </button>
                    </div>
                  </div>

                  {offers.length === 0 && activeOrders.length === 0 ? (
                    <div className="themed-card rounded-[26px] p-8 text-center text-xs opacity-75">
                      Stay Online with GPS active — 10 KM auto-dispatch will ping you immediately when a nearby store marks an order Ready for Pickup!
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {offers.map(renderOfferCard)}
                      {activeOrders.map(renderActiveOrderCard)}
                    </div>
                  )}
                </div>
              )}

              {/* PAGE 2: LIVE REQUESTS */}
              {tab === 'requests' && (
                <div className="space-y-4">
                  <div className="themed-card rounded-[24px] p-5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-editorial text-2xl font-bold">Incoming 10 KM Dispatch Requests</h2>
                      <p className="text-xs opacity-70 mt-0.5">
                        Auto-refreshes via Socket.IO · Showing valid nearby store offers within 10 KM radius.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => loadDashboard()}
                      className="px-4 py-2 rounded-full text-xs font-extrabold text-white flex items-center gap-1.5 cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-noir)' }}
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Refresh Requests
                    </button>
                  </div>

                  {!partner?.isOnline && (
                    <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex flex-wrap items-center justify-between gap-3">
                      <span>You are currently <strong>OFFLINE</strong> ({gpsUiStatusLabel}). Go ONLINE with verified GPS to receive live dispatch offers.</span>
                      <button type="button" onClick={() => selectTab('dashboard')} className="px-3.5 py-1.5 rounded-full bg-amber-900 text-white font-bold cursor-pointer">
                        Open GPS Status
                      </button>
                    </div>
                  )}

                  {offers.length === 0 ? (
                    <div className="themed-card rounded-[26px] p-10 text-center space-y-3 text-xs">
                      <PackageSearch className="w-10 h-10 mx-auto text-orange-500 opacity-80" />
                      <div className="font-bold text-sm">No active 10 KM delivery requests right now</div>
                      <p className="opacity-70 max-w-md mx-auto">
                        Keep your duty status ONLINE with valid GPS accuracy. New nearby orders appear here automatically with sound notification and accept/reject controls.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">{offers.map(renderOfferCard)}</div>
                  )}
                </div>
              )}

              {/* PAGE 3: ACTIVE DELIVERIES */}
              {tab === 'active' && (
                <div className="space-y-4">
                  <div className="themed-card rounded-[24px] p-5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-editorial text-2xl font-bold">Active Assigned Deliveries</h2>
                      <p className="text-xs opacity-70 mt-0.5">
                        Track store pickup OTP, customer navigation, COD collection, and final handover.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => selectTab('requests')}
                      className="px-4 py-2 rounded-full text-xs font-bold border cursor-pointer"
                    >
                      View Live Requests ({offers.length})
                    </button>
                  </div>

                  {activeOrders.length > 0 && (
                    <div className="themed-card rounded-[24px] p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="font-bold flex items-center gap-1.5">
                          <MapPin className="w-4 h-4 text-orange-600" /> Active Order Route Map (#{focusedActiveOrder?.orderNumber})
                        </div>
                        {focusedActiveOrder?.store?.location?.coordinates && (
                          <a
                            target="_blank"
                            rel="noreferrer"
                            href={`https://www.google.com/maps/search/?api=1&query=${focusedActiveOrder.store.location.coordinates[1]},${focusedActiveOrder.store.location.coordinates[0]}`}
                            className="text-[11px] font-extrabold underline text-orange-700 flex items-center gap-1"
                          >
                            <MapPin className="w-3 h-3" /> Open Store in Maps
                          </a>
                        )}
                      </div>
                      <Suspense fallback={<SkeletonBox className="h-56 w-full rounded-2xl" />}>
                        <LiveRiderMap
                          riderCoords={
                            Number.isFinite(gpsStatus.lat) && Number.isFinite(gpsStatus.lng)
                              ? [gpsStatus.lng, gpsStatus.lat]
                              : locationTelemetry.latestGpsReading?.coordinates || previousVerifiedObj?.coordinates
                          }
                          accuracyMeters={activeReadingAccuracy}
                          gpsConfidence={activeReadingConfidence.confidence}
                          isStaleLocation={false}
                          locationLabel={gpsUiStatusLabel}
                          resolvedAddress={locationTelemetry.resolvedAddress}
                          mapboxToken={runtimeConfig.mapboxPublicToken}
                          isOnline={Boolean(partner?.isOnline)}
                          activeOrder={focusedActiveOrder}
                        />
                      </Suspense>
                    </div>
                  )}

                  {activeOrders.length === 0 ? (
                    <div className="themed-card rounded-[26px] p-10 text-center space-y-3 text-xs">
                      <Truck className="w-10 h-10 mx-auto text-orange-500 opacity-80" />
                      <div className="font-bold text-sm">No active deliveries in progress</div>
                      <p className="opacity-70">Accept an incoming 10 KM request to begin store pickup and live delivery.</p>
                      <button type="button" onClick={() => selectTab('requests')} className="px-4 py-2 rounded-full bg-orange-500 text-white font-bold cursor-pointer">
                        Go to Live Requests
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">{activeOrders.map(renderActiveOrderCard)}</div>
                  )}
                </div>
              )}

              {/* PAGE 4: MY DELIVERIES (HISTORY) */}
              {tab === 'history' && (
                <div className="space-y-4">
                  <div className="themed-card rounded-[24px] p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="font-editorial text-2xl font-bold">My Deliveries History</h2>
                        <p className="text-xs opacity-70">Search past orders and filter by completion status.</p>
                      </div>
                      <span className="text-xs font-bold opacity-75">Total Completed: {kpis.completedDeliveries ?? 0}</span>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <div className="relative flex-1">
                        <Search className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" />
                        <input
                          value={historySearch}
                          onChange={(e) => {
                            setHistoryPage(1);
                            setHistorySearch(e.target.value);
                          }}
                          placeholder="Search by order # or store name..."
                          className="w-full pl-9 pr-4 py-2 rounded-full text-xs border"
                        />
                      </div>
                      <div className="flex gap-1.5">
                        {['ALL', 'DELIVERED', 'CANCELLED'].map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => {
                              setHistoryPage(1);
                              setHistoryStatus(st);
                            }}
                            className={`px-3.5 py-2 rounded-full text-xs font-bold cursor-pointer border ${
                              historyStatus === st ? 'bg-orange-500 text-white border-orange-500' : ''
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {historyLoading ? (
                    <div className="space-y-2.5">
                      <SkeletonBox className="h-20 w-full rounded-[22px]" />
                      <SkeletonBox className="h-20 w-full rounded-[22px]" />
                      <SkeletonBox className="h-20 w-full rounded-[22px]" />
                    </div>
                  ) : history.length === 0 ? (
                    <div className="themed-card rounded-[22px] p-8 text-center text-xs opacity-70">
                      No matching delivery records found.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {history.map((h) => (
                        <div key={h._id} className="themed-card rounded-[22px] p-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div>
                            <div className="font-bold">#{h.orderNumber} • {h.store?.name || 'Store'}</div>
                            <div className="opacity-70">{h.deliveryAddress?.line1 || 'Customer drop'}</div>
                            <div className="text-[10px] opacity-60 mt-0.5">
                              {new Date(h.deliveredAt || h.updatedAt || h.createdAt).toLocaleString()}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-extrabold text-emerald-700">+₹{h.priceSnapshot?.deliveryFeeEarning || 35}</div>
                            <div className="inline-flex items-center gap-1 opacity-75">
                              <CheckCircle2 className="w-3 h-3" /> {h.status}
                            </div>
                          </div>
                        </div>
                      ))}

                      {historyTotalPages > 1 && (
                        <div className="flex items-center justify-center gap-3 pt-2 text-xs">
                          <button
                            type="button"
                            disabled={historyPage <= 1}
                            onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                            className="px-4 py-1.5 rounded-full border font-bold cursor-pointer disabled:opacity-40"
                          >
                            Previous
                          </button>
                          <span className="font-bold">Page {historyPage} of {historyTotalPages}</span>
                          <button
                            type="button"
                            disabled={historyPage >= historyTotalPages}
                            onClick={() => setHistoryPage((p) => Math.min(historyTotalPages, p + 1))}
                            className="px-4 py-1.5 rounded-full border font-bold cursor-pointer disabled:opacity-40"
                          >
                            Next
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* PAGE 5: EARNINGS & PAYOUTS */}
              {tab === 'earnings' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: "Today's Earnings", val: formatMoney(kpis.todayEarnings), sub: `${kpis.todayDeliveries ?? 0} trips` },
                      { label: 'Weekly Earnings', val: formatMoney(kpis.weeklyEarnings), sub: `${kpis.weeklyDeliveries ?? 0} trips` },
                      { label: 'Total Earnings', val: formatMoney(kpis.totalEarnings), sub: `${kpis.completedDeliveries ?? 0} completed` },
                      { label: 'Wallet Balance', val: formatMoney(kpis.walletBalance), sub: 'Ready for payout' },
                    ].map((card) => (
                      <div key={card.label} className="themed-card rounded-2xl p-4">
                        <div className="text-[11px] opacity-70">{card.label}</div>
                        <div className="text-2xl font-extrabold mt-1">{card.val}</div>
                        <div className="text-[10px] opacity-65 mt-0.5">{card.sub}</div>
                      </div>
                    ))}
                  </div>

                  <div className="themed-card rounded-[26px] p-5 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 text-emerald-700" /> COD Cash-in-Hand Pending Reconciliation</span>
                      <span className="text-lg font-extrabold text-amber-700">₹{kpis.codCollectedPending ?? 0}</span>
                    </div>
                    <div className="pt-2 border-t flex flex-wrap justify-between gap-2 opacity-80" style={{ borderColor: 'var(--border-subtle)' }}>
                      <span>Shift Schedule</span>
                      <span>{partner?.shiftSchedule?.shiftName || 'Standard'} ({partner?.shiftSchedule?.startTime || '08:00'} - {partner?.shiftSchedule?.endTime || '22:00'})</span>
                    </div>
                  </div>

                  <div className="themed-card rounded-[26px] p-5 space-y-3 text-xs">
                    <h3 className="font-editorial text-2xl font-bold">Bank Settlement Statements</h3>
                    {settlements.length === 0 ? (
                      <p className="opacity-70">No payout settlements generated yet.</p>
                    ) : (
                      settlements.map((s) => (
                        <div key={s._id} className="flex justify-between p-3 rounded-xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                          <span className="font-bold">{s.settlementNumber}</span>
                          <span>₹{s.netPayable} • {s.status}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* PAGE 6: NOTIFICATIONS */}
              {tab === 'notifications' && (
                <div className="themed-card rounded-[26px] p-5 space-y-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-editorial text-2xl font-bold">Dispatch &amp; System Notifications</h3>
                      <p className="opacity-70 mt-0.5">Combines persisted account alerts and live session dispatch requests.</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {[
                        { id: 'ALL', label: `All (${combinedNotifications.length})` },
                        { id: 'UNREAD', label: `Unread (${unreadServerNotifs})` },
                        { id: 'DISPATCH', label: 'Dispatch Only' },
                      ].map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setNotificationFilter(f.id)}
                          className={`px-3 py-1.5 rounded-full font-bold cursor-pointer border ${
                            notificationFilter === f.id ? 'bg-orange-500 text-white border-orange-500' : ''
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                      {unreadServerNotifs > 0 && (
                        <button
                          type="button"
                          onClick={() => handleMarkNotifRead('all')}
                          className="px-3 py-1.5 rounded-full font-bold bg-emerald-100 text-emerald-800 cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                      {notificationItems.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setNotificationItems([])}
                          className="px-3 py-1.5 rounded-full font-bold border text-red-700 cursor-pointer"
                        >
                          Clear Session
                        </button>
                      )}
                    </div>
                  </div>
                  {filteredNotifications.length === 0 ? (
                    <div className="p-8 text-center opacity-70 rounded-2xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      {notificationFilter === 'UNREAD'
                        ? 'No unread notifications right now.'
                        : 'No dispatch or operational notifications yet.'}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {filteredNotifications.map((n) => {
                        const { Icon, badgeBg } = getNotificationMeta(n.eventType || n.category);
                        const unread = Boolean(n._id && !n.isRead);
                        return (
                          <button
                            key={n._id || n.id}
                            type="button"
                            onClick={() => {
                              if (unread) handleMarkNotifRead(n._id);
                            }}
                            className={`w-full text-left p-3.5 rounded-2xl flex items-start justify-between gap-3 border transition-colors cursor-pointer ${
                              unread ? 'border-orange-400/50 bg-orange-500/10' : 'border-transparent opacity-85'
                            }`}
                            style={{ backgroundColor: unread ? undefined : 'var(--bg-elevated)' }}
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${badgeBg}`}>
                                <Icon className="w-4 h-4" />
                              </div>
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="font-extrabold truncate">{n.title || 'Update'}</span>
                                  {unread && <span className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />}
                                </div>
                                <p className="opacity-85 leading-snug">{n.body || n.text || ''}</p>
                              </div>
                            </div>
                            <span className="opacity-60 shrink-0 text-[11px]">{formatRelativeTime(n.createdAt)}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* PAGE 7: KYC DOCUMENTS */}
              {tab === 'kyc' && (
                <div className="themed-card rounded-[26px] p-5 space-y-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-editorial text-2xl font-bold">KYC &amp; Vehicle Verification</h3>
                      <p className="opacity-75 mt-0.5">
                        Status: <strong>{partner?.documents?.verified ? 'VERIFIED' : runtimeConfig.deliveryTestMode ? 'TEST MODE BYPASS (Dev Only)' : partner?.documents?.verificationStatus || 'NOT_SUBMITTED'}</strong>
                      </p>
                    </div>
                    {runtimeConfig.deliveryTestMode && (
                      <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 font-bold">Dev KYC Bypass Active</span>
                    )}
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {[
                      ['governmentId', 'Government ID', 'governmentIdUrl', null],
                      ['drivingLicence', 'Driving Licence', 'drivingLicenceUrl', 'drivingLicenceExpiry'],
                      ['vehicleRegistration', 'Vehicle RC', 'vehicleRegistrationUrl', null],
                      ['vehicleInsurance', 'Vehicle Insurance', 'vehicleInsuranceUrl', 'vehicleInsuranceExpiry'],
                    ].map(([field, label, urlField, expiryField]) => (
                      <div key={field} className="p-3.5 rounded-2xl border space-y-2">
                        <div className="flex items-center justify-between font-bold">
                          <span>{label}</span>
                          {partner?.documents?.[urlField] && (
                            <button type="button" onClick={() => openKycDocument(field)} className="underline text-orange-700 cursor-pointer">
                              View
                            </button>
                          )}
                        </div>
                        <input
                          type="file"
                          onChange={(e) => setKycFiles((prev) => ({ ...prev, [field]: e.target.files?.[0] || null }))}
                          className="text-[11px] w-full"
                        />
                        {expiryField && (
                          <input
                            type="date"
                            value={kycExpiry[expiryField] || ''}
                            onChange={(e) => setKycExpiry((prev) => ({ ...prev, [expiryField]: e.target.value }))}
                            className="w-full px-3 py-1.5 rounded-xl border text-[11px]"
                            aria-label={`${label} expiry date`}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    disabled={kycUploading}
                    onClick={submitKycDocuments}
                    className="px-5 py-2.5 rounded-full text-xs font-extrabold text-white cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-noir)' }}
                  >
                    {kycUploading ? 'Uploading...' : 'Upload KYC Documents'}
                  </button>
                </div>
              )}

              {/* PAGE 8: MY VEHICLE */}
              {tab === 'vehicle' && (
                <div className="themed-card rounded-[26px] p-5 space-y-4 text-xs">
                  <div>
                    <h3 className="font-editorial text-2xl font-bold">Registered Vehicle Details</h3>
                    <p className="opacity-70 mt-0.5">Vehicle details used for 10 KM order eligibility and batch routing.</p>
                  </div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="p-4 rounded-2xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <div className="opacity-70">Vehicle Type</div>
                      <div className="text-base font-extrabold mt-1">{partner?.vehicleType || 'N/A'}</div>
                    </div>
                    <div className="p-4 rounded-2xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <div className="opacity-70">Registration Plate</div>
                      <div className="text-base font-extrabold mt-1">{partner?.vehicleNumber || 'N/A'}</div>
                    </div>
                    <div className="p-4 rounded-2xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <div className="opacity-70">Max Batch Capacity</div>
                      <div className="text-base font-extrabold mt-1">{partner?.maxBatchCapacity ?? 1} order(s)</div>
                    </div>
                    <div className="p-4 rounded-2xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <div className="opacity-70">Active Order Slots</div>
                      <div className="text-base font-extrabold mt-1">{partner?.activeOrderCount ?? 0} assigned</div>
                    </div>
                  </div>
                  <div className="p-3.5 rounded-2xl border space-y-1 opacity-85">
                    <div>Shift Hours: <strong>{partner?.shiftSchedule?.shiftName || 'Standard'}</strong> ({partner?.shiftSchedule?.startTime || '08:00'} - {partner?.shiftSchedule?.endTime || '22:00'})</div>
                    <div>Operating Zones Assigned: <strong>{partner?.operatingZones?.length || 0}</strong></div>
                  </div>
                </div>
              )}

              {/* PAGE 9: PROFILE */}
              {tab === 'profile' && (
                <div className="themed-card rounded-[26px] p-5 space-y-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-editorial text-2xl font-bold">{partner?.fullName}</h3>
                      <p className="opacity-75 mt-0.5">{partner?.email || user?.email} · {partner?.phone}</p>
                    </div>
                    <span className="px-3 py-1 rounded-full font-extrabold bg-emerald-100 text-emerald-900">
                      {partner?.status} · {partner?.isOnline ? 'ONLINE' : 'OFFLINE'}
                    </span>
                  </div>
                  <div className="grid sm:grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-2xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <div className="opacity-70">Reliability Score</div>
                      <div className="text-lg font-extrabold mt-0.5">{partner?.metrics?.reliabilityScore ?? 98}%</div>
                    </div>
                    <div className="p-3.5 rounded-2xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <div className="opacity-70">Acceptance Rate</div>
                      <div className="text-lg font-extrabold mt-0.5">{acceptanceRate}%</div>
                    </div>
                    <div className="p-3.5 rounded-2xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <div className="opacity-70">Customer Rating</div>
                      <div className="text-lg font-extrabold mt-0.5">★ {Number(partner?.metrics?.ratingAverage || 0).toFixed(1)}</div>
                    </div>
                  </div>
                  <div className="p-4 rounded-2xl border space-y-1.5">
                    <div className="font-bold">GPS &amp; Territory Profile</div>
                    <div>Operating Zones Assigned: <strong>{partner?.operatingZones?.length || 0}</strong></div>
                    <div>
                      Last Verified GPS:{' '}
                      <strong>
                        {previousVerifiedObj?.coordinates?.length === 2
                          ? `${Number(previousVerifiedObj.coordinates[1]).toFixed(5)}, ${Number(previousVerifiedObj.coordinates[0]).toFixed(5)} (${Math.round(Number(previousVerifiedObj.accuracy || 0))}m)`
                          : 'None recorded yet'}
                      </strong>
                    </div>
                    {locationTelemetry.resolvedAddress?.fullAddress && (
                      <div>Resolved Area: <strong>{locationTelemetry.resolvedAddress.fullAddress}</strong></div>
                    )}
                  </div>
                </div>
              )}

              {/* PAGE 10: HELP & SUPPORT */}
              {tab === 'help' && (
                <div className="space-y-4 text-xs">
                  <div className="themed-card rounded-[26px] p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-editorial text-2xl font-bold">GPS &amp; Dispatch Help</h3>
                      <button
                        type="button"
                        onClick={() => setShowLocationHelpModal(true)}
                        className="px-4 py-2 rounded-full text-xs font-extrabold text-white cursor-pointer"
                        style={{ backgroundColor: 'var(--bg-noir)' }}
                      >
                        Enable Location Guide
                      </button>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div className="p-4 rounded-2xl space-y-1.5" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                        <div className="font-extrabold">Why does Laptop Wi-Fi show &gt;{MAX_GPS_ACCURACY_METERS}m in Production?</div>
                        <p className="opacity-80 leading-relaxed">
                          Desktop and laptop browsers lack dedicated GNSS/GPS chips and rely on Wi-Fi triangulation (often above {MAX_GPS_ACCURACY_METERS}m indoors). In production, WayneMart strictly requires verified &le; {MAX_GPS_ACCURACY_METERS}m accuracy; open WayneMart Rider on Android Chrome outdoors or near a window for &le; 50m GNSS precision.
                        </p>
                      </div>
                      <div className="p-4 rounded-2xl space-y-1.5" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                        <div className="font-extrabold">Chrome Site Permission Steps</div>
                        <p className="opacity-80 leading-relaxed">
                          On Desktop Chrome click the Lock/Tune icon left of the URL → Set Location to Allow. On Android Chrome tap ⋮ → Settings → Site settings → Location → Allow.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* PAGE 11: SETTINGS */}
              {tab === 'settings' && (
                <div className="space-y-4 text-xs">
                  <div className="themed-card rounded-[26px] p-5 space-y-4">
                    <h3 className="font-editorial text-2xl font-bold">Companion Settings</h3>
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-2xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <div>
                        <div className="font-bold">Color Theme</div>
                        <div className="opacity-70">Switch between Mocha and Velvet interface palettes.</div>
                      </div>
                      <ThemeSwitcher />
                    </div>
                    <label className="flex items-center gap-2 font-bold cursor-pointer p-3.5 rounded-2xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <input
                        type="checkbox"
                        checked={soundEnabled}
                        onChange={(e) => {
                          const next = e.target.checked;
                          setSoundEnabled(next);
                          localStorage.setItem('waynemart_delivery_sound', String(next));
                        }}
                      />
                      Play sound chime when a new 10 KM dispatch offer arrives
                    </label>
                    <p className="opacity-75">
                      Runtime Mode: <strong>{runtimeConfig.nodeEnv}</strong> · KYC Test Mode: <strong>{runtimeConfig.deliveryTestMode ? 'ON' : 'OFF'}</strong> · GPS Threshold: <strong>{runtimeConfig.gpsAccuracyThresholdMeters}m</strong> · Window: <strong>{Math.round((gpsAcquisitionWindowRef.current || 30000) / 1000)}s</strong>
                    </p>
                  </div>

                  {!partner?.isOnline && (
                    <div className="themed-card rounded-[26px] p-5 space-y-3">
                      <div className="font-bold text-sm">Offline Manual Coordinate Fallback</div>
                      <p className="opacity-75">Save approximate coordinates while offline without bypassing live GPS verification for dispatch.</p>
                      {renderManualFallbackForm()}
                    </div>
                  )}
                </div>
              )}
            </main>
          </div>
        </div>
      )}

      {incomingOffer && !rejectOfferTarget && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-4"
          role="presentation"
        >
          <section
            className="themed-card w-full max-w-lg rounded-[28px] p-5 sm:p-6 space-y-4 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="incoming-delivery-title"
          >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700">New 10 KM delivery request</p>
                    {incomingOffer.kycTestModeBypass && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900">TEST MODE</span>
                    )}
                  </div>
                  <h2 id="incoming-delivery-title" className="font-editorial text-2xl font-bold">
                    Order #{incomingOffer.order?.orderNumber || '—'}
                  </h2>
                  <p className="text-[11px] opacity-65 break-all">
                    Order ID: {String(incomingOffer.order?._id || incomingOffer.orderId || 'Unavailable')}
                  </p>
                </div>
                {incomingOffer.currentOfferExpiresAt && (
                  <OfferExpiryCountdown expiresAt={incomingOffer.currentOfferExpiresAt} onExpire={() => expireClientOffer(incomingOffer)} />
                )}
              </div>

              <div className="grid gap-3 text-xs">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold">Pickup · {incomingOffer.store?.name || 'Store'}</div>
                    {Array.isArray(incomingOffer.store?.location?.coordinates) &&
                      incomingOffer.store.location.coordinates.length === 2 && (
                        <a
                          target="_blank"
                          rel="noreferrer"
                          href={`https://www.google.com/maps/search/?api=1&query=${incomingOffer.store.location.coordinates[1]},${incomingOffer.store.location.coordinates[0]}`}
                          className="text-[11px] font-extrabold underline text-orange-700 flex items-center gap-1 shrink-0"
                        >
                          <MapPin className="w-3 h-3" /> Store Maps Pin
                        </a>
                      )}
                  </div>
                  <div className="opacity-75">{incomingPickupAddress}</div>
                </div>
                <div>
                  <div className="font-bold">Customer delivery address</div>
                  <div className="opacity-75">{incomingCustomerAddress}</div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl p-3" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                    <div className="opacity-70">Pickup distance</div>
                    <strong>
                      {Number.isFinite(incomingOfferAttempt?.distanceKm)
                        ? `${incomingOfferAttempt.distanceKm.toFixed(1)} km`
                        : 'Unavailable'}
                    </strong>
                  </div>
                  <div className="rounded-xl p-3" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                    <div className="opacity-70">Delivery distance</div>
                    <strong>
                      {Number.isFinite(incomingOfferAttempt?.deliveryDistanceKm)
                        ? `${incomingOfferAttempt.deliveryDistanceKm.toFixed(1)} km`
                        : 'Unavailable'}
                    </strong>
                  </div>
                  <div className="rounded-xl p-3" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                    <div className="opacity-70">Delivery fee</div>
                    <strong>
                      {Number.isFinite(incomingDeliveryFee) ? `₹${incomingDeliveryFee}` : 'Not configured'}
                    </strong>
                  </div>
                </div>
                <div className="flex justify-between gap-2 text-[11px] opacity-75">
                  <span>Vehicle: {incomingOffer.order?.preferredVehicleType || 'Any eligible vehicle'}</span>
                  <span>
                    Estimated time:{' '}
                    <strong>
                      {Number.isFinite(incomingOfferAttempt?.estimatedPickupMin ?? incomingOffer.order?.estimatedMinutes)
                        ? `${incomingOfferAttempt?.estimatedPickupMin ?? incomingOffer.order?.estimatedMinutes} min`
                        : 'Updating'}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={respondingAssignmentId === incomingOffer._id}
                  onClick={() => {
                    setRejectOfferTarget(incomingOffer);
                    setIncomingOffer(null);
                  }}
                  className="py-3 rounded-full text-sm font-bold bg-red-100 text-red-800 cursor-pointer disabled:opacity-55"
                >
                  Reject
                </button>
                <button
                  type="button"
                  disabled={respondingAssignmentId === incomingOffer._id}
                  onClick={() => handleOfferDecision(incomingOffer._id, 'ACCEPT')}
                  className="py-3 rounded-full text-sm font-extrabold text-white cursor-pointer disabled:opacity-55"
                  style={{ backgroundColor: 'var(--botanical)' }}
                >
                  {respondingAssignmentId === incomingOffer._id ? 'Accepting...' : 'Accept Request'}
                </button>
              </div>
            </section>
          </div>
      )}

      {rejectOfferTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" onClick={() => setRejectOfferTarget(null)}>
            <div className="themed-card rounded-[28px] p-6 max-w-sm w-full space-y-4" onClick={(e) => e.stopPropagation()}>
              <div className="flex justify-between items-center">
                <h3 className="font-editorial text-2xl font-bold">Decline Offer</h3>
                <button onClick={() => setRejectOfferTarget(null)} className="p-1 rounded-full cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {['Distance too far', 'Vehicle issue', 'Battery low', 'Shift ending'].map((reasonOpt) => (
                  <button
                    key={reasonOpt}
                    type="button"
                    onClick={() => setRejectOfferReason(reasonOpt)}
                    className="px-3 py-1 rounded-full text-[11px] font-bold border cursor-pointer"
                    style={{
                      backgroundColor: rejectOfferReason === reasonOpt ? 'var(--bg-accent)' : 'var(--bg-elevated)',
                      color: rejectOfferReason === reasonOpt ? '#fff' : 'var(--text-primary)',
                    }}
                  >
                    {reasonOpt}
                  </button>
                ))}
              </div>
              <input
                value={rejectOfferReason}
                onChange={(e) => setRejectOfferReason(e.target.value)}
                placeholder="Reason..."
                className="w-full px-3.5 py-2 rounded-xl text-xs border"
              />
              <div className="flex justify-end gap-2">
                <button onClick={() => setRejectOfferTarget(null)} className="px-4 py-2 rounded-full text-xs font-bold border cursor-pointer">Cancel</button>
                <button
                  disabled={respondingAssignmentId === rejectOfferTarget._id}
                  onClick={() => handleOfferDecision(rejectOfferTarget._id, 'REJECT', rejectOfferReason)}
                  className="px-4 py-2 rounded-full text-xs font-bold bg-red-700 text-white cursor-pointer disabled:opacity-55"
                >
                  {respondingAssignmentId === rejectOfferTarget._id ? 'Declining...' : 'Confirm Reject'}
                </button>
              </div>
            </div>
          </div>
        )}

      <AnimatePresence>
        {showLocationHelpModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" onClick={() => setShowLocationHelpModal(false)}>
            <div onClick={(e) => e.stopPropagation()} className="themed-card rounded-[28px] p-6 max-w-md w-full space-y-4 text-xs">
              <div className="flex justify-between items-center">
                <h3 className="font-editorial text-2xl font-bold">Enable Location Permission</h3>
                <button type="button" onClick={() => setShowLocationHelpModal(false)} className="p-1 rounded-full cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="opacity-80">
                Chrome blocked location access for WayneMart Rider. Live GPS tracking with high accuracy (&le; {effectiveGpsLimit} m in production) requires browser location permission.
              </p>
              <div className="rounded-2xl p-3.5 space-y-2" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                <div className="font-extrabold">Desktop Chrome</div>
                <ol className="list-decimal list-inside space-y-1 opacity-85">
                  <li>Click the Tune / Lock icon on the left side of Chrome&apos;s address bar.</li>
                  <li>Find <strong>Location</strong> and switch it to <strong>Allow</strong> (or <strong>Ask</strong>).</li>
                  <li>Ensure OS Location Services and Wi-Fi are turned ON, then click Retry below.</li>
                </ol>
              </div>
              <div className="rounded-2xl p-3.5 space-y-2" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                <div className="font-extrabold">Android Chrome</div>
                <ol className="list-decimal list-inside space-y-1 opacity-85">
                  <li>Tap the Lock icon in Chrome&apos;s address bar → <strong>Permissions</strong> → <strong>Location → Allow</strong>.</li>
                  <li>Or open Chrome <strong>⋮ Menu → Settings → Site settings → Location</strong> and allow this site.</li>
                  <li>Turn on phone GPS / High-accuracy Location and step near an open window.</li>
                </ol>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowLocationHelpModal(false)} className="px-4 py-2 rounded-full text-xs font-bold border cursor-pointer">
                  Close
                </button>
                <button
                  type="button"
                  onClick={handleEnableLocationPermission}
                  className="px-4 py-2 rounded-full text-xs font-extrabold text-white cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-noir)' }}
                >
                  I Enabled It — Retry GPS
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {issueOrderTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" onClick={() => setIssueOrderTarget(null)}>
            <form onSubmit={submitIssueReport} onClick={(e) => e.stopPropagation()} className="themed-card rounded-[28px] p-6 max-w-md w-full space-y-4">
              <div className="flex justify-between items-center">
                <h3 className="font-editorial text-2xl font-bold">Report Issue #{issueOrderTarget.orderNumber}</h3>
                <button type="button" onClick={() => setIssueOrderTarget(null)} className="p-1 rounded-full cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <select
                value={issueAction}
                onChange={(e) => setIssueAction(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl text-xs border"
              >
                <option value="RETURN_TO_STORE">Return Parcel to Store</option>
                <option value="CUSTOMER_UNAVAILABLE">Customer Unavailable / Phone Off</option>
                <option value="DAMAGED_PARCEL">Parcel Damaged / Spilled</option>
              </select>
              <textarea
                required
                rows={3}
                value={issueReason}
                onChange={(e) => setIssueReason(e.target.value)}
                placeholder="Explain issue in detail for Admin & Seller review..."
                className="w-full p-3 rounded-2xl text-xs border"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setIssueOrderTarget(null)} className="px-4 py-2 rounded-full text-xs font-bold border cursor-pointer">Close</button>
                <button type="submit" className="px-4 py-2 rounded-full text-xs font-bold bg-red-700 text-white cursor-pointer">
                  Submit Issue Report
                </button>
              </div>
            </form>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <DeliveryPartnerApp />
    </ThemeProvider>
  );
}
