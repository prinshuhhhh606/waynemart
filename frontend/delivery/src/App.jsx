import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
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
import { ThemeProvider, ThemeSwitcher } from './context/ThemeContext.jsx';
import { ApiErrorBanner, DeliveryDashboardSkeleton, SkeletonBox, useDelayedLoading } from './components/Skeleton.jsx';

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

const OfferExpiryCountdown = React.memo(function OfferExpiryCountdown({ expiresAt }) {
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const timerId = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timerId);
  }, []);

  const secondsLeft = Math.max(0, Math.floor((new Date(expiresAt).getTime() - nowMs) / 1000));
  return (
    <span className="flex items-center gap-1 text-xs font-extrabold text-red-700">
      <Clock className="w-3.5 h-3.5" /> {secondsLeft}s left
    </span>
  );
});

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
  const [history, setHistory] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [tab, setTab] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [historyStatus, setHistoryStatus] = useState('ALL');
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotalPages, setHistoryTotalPages] = useState(1);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [notificationItems, setNotificationItems] = useState([]);
  const [soundEnabled, setSoundEnabled] = useState(() => localStorage.getItem('waynemart_delivery_sound') === 'true');

  const [otpInputs, setOtpInputs] = useState({});
  const [codConfirmedMap, setCodConfirmedMap] = useState({});
  const [cardErrorMap, setCardErrorMap] = useState({});

  const [rejectOfferTarget, setRejectOfferTarget] = useState(null);
  const [rejectOfferReason, setRejectOfferReason] = useState('Distance too far');
  const [issueOrderTarget, setIssueOrderTarget] = useState(null);
  const [issueAction, setIssueAction] = useState('RETURN_TO_STORE');
  const [issueReason, setIssueReason] = useState('');

  const [gpsStatus, setGpsStatus] = useState({ state: 'IDLE' });
  const [runtimeConfig, setRuntimeConfig] = useState({
    deliveryTestMode: false,
    kycBypassActive: false,
    gpsAccuracyThresholdMeters: 50,
    nodeEnv: 'development',
  });

  const socketRef = useRef(null);
  const dashboardAbortRef = useRef(null);
  const latestCoordsRef = useRef(null);
  const gpsPingInFlightRef = useRef(false);
  const manualOfflineRef = useRef(false);
  const gpsAccuracyThresholdRef = useRef(50);
  const runtimeConfigRef = useRef(runtimeConfig);
  const soundEnabledRef = useRef(soundEnabled);
  const handledOfferIdsRef = useRef(new Set());
  const ackedOfferIdsRef = useRef(new Set());
  const [toast, setToast] = useState('');

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    runtimeConfigRef.current = runtimeConfig;
  }, [runtimeConfig]);

  const acknowledgeOfferReceipt = (assignmentId, viaSocket = true) => {
    const id = String(assignmentId || '');
    if (!id || ackedOfferIdsRef.current.has(id)) return;
    ackedOfferIdsRef.current.add(id);
    if (viaSocket && socketRef.current?.connected) {
      socketRef.current.emit('delivery:request:ack', { assignmentId: id }, () => {});
    } else {
      api.post(`/delivery/assignments/${id}/ack`).catch(() => {});
    }
  };

  const notify = (m) => {
    setToast(m);
    setTimeout(() => setToast(''), 3000);
    setNotificationItems((current) => [{ id: `${Date.now()}-${Math.random()}`, text: m, createdAt: new Date().toISOString() }, ...current].slice(0, 30));
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setRejectOfferTarget(null);
        setIssueOrderTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const loadDashboard = async () => {
    if (dashboardAbortRef.current) dashboardAbortRef.current.abort();
    const controller = new AbortController();
    dashboardAbortRef.current = controller;
    setLoadingDashboard(true);
    setLoadError('');
    try {
      const res = await api.get('/delivery/dashboard', { signal: controller.signal });
      const d = res.data.data;
      if (d.runtime) {
        setRuntimeConfig(d.runtime);
        if (Number.isFinite(Number(d.runtime.gpsAccuracyThresholdMeters))) {
          gpsAccuracyThresholdRef.current = Number(d.runtime.gpsAccuracyThresholdMeters);
        }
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
      setOffers((prev) => {
        const activeFresh = incomingOffersList.filter((o) => !handledOfferIdsRef.current.has(String(o._id)));
        activeFresh.forEach((o) => acknowledgeOfferReceipt(o._id, false));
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
      } else {
        setLoadError(err?.response?.data?.message || 'Unable to load Delivery dashboard. Please retry.');
      }
    } finally {
      if (!controller.signal.aborted) setLoadingDashboard(false);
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
    if (!token || !user) return;
    const socket = io(SOCKET_URL, {
      auth: (callback) => callback({ token: localStorage.getItem('waynemart_delivery_token') }),
      transports: ['websocket', 'polling'],
      tryAllTransports: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
    });
    socketRef.current = socket;
    let hasConnected = false;
    const onConnect = () => {
      if (hasConnected) loadDashboard();
      hasConnected = true;
    };
    socket.on('connect_error', (error) => {
      console.warn('[Delivery Panel] Socket connection failed:', error.message);
    });

    socket.on('connect', onConnect);
    socket.on('delivery:request:new', (payload) => {
      const assignmentId = String(payload.assignmentId || '');
      if (!assignmentId || handledOfferIdsRef.current.has(assignmentId)) return;
      acknowledgeOfferReceipt(assignmentId, true);
      const offer = {
        _id: assignmentId,
        dispatchCode: payload.dispatchId || assignmentId,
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
            distanceKm: payload.pickupDistanceKm ?? payload.distanceKm,
            deliveryDistanceKm: payload.deliveryDistanceKm,
            estimatedPickupMin: payload.estimatedPickupMin,
            roadDistanceKm: payload.roadDistanceKm,
          },
        ],
      };
      setOffers((prev) => (prev.some((item) => String(item._id) === assignmentId) ? prev : [offer, ...prev]));
      setIncomingOffer((current) => {
        if (current && String(current._id) === assignmentId) return current;
        return current || offer;
      });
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
      notify(`New 10 KM request: #${payload.orderNumber || ''} from ${payload.storeName || 'store'}`);
      loadDashboard();
    });
    const closeOffer = (payload) => {
      const closedId = String(payload.assignmentId || '');
      if (closedId) handledOfferIdsRef.current.add(closedId);
      setOffers((prev) => prev.filter((item) => String(item._id) !== closedId));
      setIncomingOffer((current) =>
        current && String(current._id) === closedId ? null : current
      );
      loadDashboard();
    };
    socket.on('delivery:request:expired', closeOffer);
    socket.on('delivery:request:rejected', closeOffer);
    socket.on('delivery:request:accepted', closeOffer);
    socket.on('delivery:availability_changed', (payload) => {
      if (payload?.partnerId) {
        setPartner((prev) =>
          prev && String(prev._id) === String(payload.partnerId)
            ? { ...prev, isOnline: Boolean(payload.isOnline), status: payload.status || prev.status }
            : prev
        );
      }
    });
    socket.on('dispatch:manual_assigned', () => {
      notify('Admin assigned a delivery order to you!');
      loadDashboard();
    });
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user?.id]);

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
    const pendingOffer = offers.find(
      (offer) =>
        !handledOfferIdsRef.current.has(String(offer._id)) &&
        new Date(offer.currentOfferExpiresAt).getTime() > Date.now()
    );
    if (pendingOffer) setIncomingOffer(pendingOffer);
  }, [offers, incomingOffer]);

  const pushGpsUpdate = async (coordsData, isOnlineFlag, forceHeartbeat = false) => {
    if (gpsPingInFlightRef.current) return;
    gpsPingInFlightRef.current = true;
    const payload = {
      ...(isOnlineFlag !== undefined ? { isOnline: isOnlineFlag } : {}),
      lat: coordsData.lat,
      lng: coordsData.lng,
      accuracy: coordsData.accuracy,
      heading: coordsData.heading,
      speedKmh: coordsData.speedKmh,
      gpsPermissionGranted: true,
    };

    if (!forceHeartbeat && socketRef.current?.connected) {
      try {
        socketRef.current.timeout(5000).emit('delivery:location_ping', payload, (error, response) => {
          gpsPingInFlightRef.current = false;
          if (error || !response?.ok) {
            setGpsStatus((prev) => ({
              ...prev,
              state: 'ERROR',
              error: 'Location update failed. Reconnecting or retrying shortly.',
            }));
            return;
          }
          setGpsStatus({
            state: 'ACTIVE',
            lat: coordsData.lat,
            lng: coordsData.lng,
            accuracy: coordsData.accuracy,
            lastSyncedAt: new Date().toLocaleTimeString(),
          });
        });
      } catch {
        gpsPingInFlightRef.current = false;
        setGpsStatus((prev) => ({
          ...prev,
          state: 'ERROR',
          error: 'Location update failed. Reconnecting or retrying shortly.',
        }));
      }
      return;
    }

    try {
      const endpoint = isOnlineFlag === undefined ? '/delivery/location' : '/delivery/availability';
      const response = await api.post(endpoint, payload);
      if (response.data?.data?.gpsDispatchEligible === false) {
        gpsAccuracyThresholdRef.current = response.data.data.accuracyThresholdMeters || gpsAccuracyThresholdRef.current;
        setGpsStatus((prev) => ({ ...prev, state: 'IMPROVING', accuracyThresholdMeters: gpsAccuracyThresholdRef.current, error: response.data.message }));
        return;
      }
      gpsAccuracyThresholdRef.current = response.data?.data?.accuracyThresholdMeters || gpsAccuracyThresholdRef.current;
      setGpsStatus({
        state: response.data?.data?.isOnline ? 'ACTIVE' : 'VERIFIED',
        lat: coordsData.lat,
        lng: coordsData.lng,
        accuracy: coordsData.accuracy,
        accuracyThresholdMeters: gpsAccuracyThresholdRef.current,
        lastSyncedAt: new Date().toLocaleTimeString(),
      });
    } catch (err) {
      setGpsStatus((prev) => ({
        ...prev,
        state: 'ERROR',
        error: err?.response?.data?.message || 'Location update failed. Check your connection and retry.',
      }));
    } finally {
      gpsPingInFlightRef.current = false;
    }
  };

  // Continuous live GPS tracking ONLY runs while partner is explicitly ONLINE.
  // Never auto-switch a partner ONLINE after login, and stop tracking cleanly on OFFLINE.
  useEffect(() => {
    if (!partner?.isOnline) return undefined;

    if (!navigator.geolocation) {
      setGpsStatus({
        state: 'UNAVAILABLE',
        error: 'Device geolocation API unavailable.',
      });
      return undefined;
    }

    setGpsStatus((prev) => prev.state === 'DENIED' ? prev : { ...prev, state: latestCoordsRef.current ? prev.state : 'DETECTING' });
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const accuracy = Number(pos.coords.accuracy);
        if (!Number.isFinite(accuracy) || accuracy < 0) {
          setGpsStatus((prev) => ({ ...prev, state: 'IMPROVING', error: 'Waiting for a valid GPS accuracy reading.' }));
          return;
        }
        const nextCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy,
          heading: pos.coords.heading ?? undefined,
          speedKmh: pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : undefined,
          capturedAt: Date.now(),
        };
        latestCoordsRef.current = nextCoords;
        setGpsStatus((prev) => ({
          ...prev,
          state: nextCoords.accuracy <= gpsAccuracyThresholdRef.current ? 'ACTIVE' : 'IMPROVING',
          lat: nextCoords.lat,
          lng: nextCoords.lng,
          accuracy: nextCoords.accuracy,
          error: undefined,
        }));
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          latestCoordsRef.current = null;
          setGpsStatus({
            state: 'DENIED',
            error: 'GPS permission required. Partner set OFFLINE until location access is granted.',
          });
          api.patch('/delivery/availability', { isOnline: false, gpsPermissionGranted: false }).catch(() => {});
          setPartner((prev) => (prev ? { ...prev, isOnline: false, gpsPermissionGranted: false } : prev));
        } else {
          setGpsStatus((prev) => ({ ...prev, state: 'UNAVAILABLE', error: 'GPS signal unavailable. Retrying location capture...' }));
        }
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
    );

    const runLocationSync = () => {
      const coords = latestCoordsRef.current;
      if (coords && Date.now() - coords.capturedAt <= 30000) {
        if (coords.accuracy > gpsAccuracyThresholdRef.current) {
          setGpsStatus((prev) => ({ ...prev, state: 'IMPROVING', error: undefined }));
        }
        pushGpsUpdate(coords, undefined, false);
      } else {
        setGpsStatus((prev) => ({ ...prev, state: 'UNAVAILABLE', error: 'GPS Signal Lost. Waiting for a fresh location.' }));
      }
    };

    const intervalMs = typeof document !== 'undefined' && document.hidden ? 20000 : 7000;
    const intervalId = setInterval(runLocationSync, intervalMs);
    const onVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) runLocationSync();
    };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility);

    return () => {
      navigator.geolocation.clearWatch(watchId);
      clearInterval(intervalId);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [partner?.isOnline, partner?._id]);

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
      await loadDashboard();
    } catch (err) {
      const msg = err?.response?.data?.message || 'Sign in failed';
      setAuthError(msg);
      notify(msg);
    }
  };

  const handleLogout = async () => {
    const refreshToken = localStorage.getItem('waynemart_delivery_refresh');
    await api.post('/auth/logout', refreshToken ? { refreshToken } : {}).catch(() => {});
    latestCoordsRef.current = null;
    manualOfflineRef.current = false;
    localStorage.removeItem('waynemart_delivery_token');
    localStorage.removeItem('waynemart_delivery_refresh');
    setUser(null);
    setPartner(null);
    setActiveOrders([]);
    setOffers([]);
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

  const toggleDutyAndHeartbeat = async () => {
    if (!partner || togglingAvailability) return;
    const nextOnline = !partner.isOnline;

    if (!nextOnline) {
      manualOfflineRef.current = true;
      setTogglingAvailability(true);
      try {
        await api.patch('/delivery/availability', { isOnline: false });
        setPartner((prev) => (prev ? { ...prev, isOnline: false } : prev));
        setGpsStatus((prev) => ({ ...prev, state: 'OFFLINE', error: undefined }));
        notify(
          activeOrders.length > 0
            ? 'You are OFFLINE and will not receive new requests (active deliveries continue cleanly).'
            : 'You are OFFLINE and will not receive new requests.'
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

    if (!navigator.geolocation) {
      setGpsStatus({ state: 'UNAVAILABLE', error: 'GPS location is unavailable in this browser.' });
      notify('GPS unavailable in browser — cannot go ONLINE without valid coordinates');
      return;
    }

    setTogglingAvailability(true);
    setGpsStatus((prev) => ({ ...prev, state: 'DETECTING', error: undefined }));
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const payload = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: Number(pos.coords.accuracy),
            heading: pos.coords.heading ?? undefined,
            speedKmh: pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : undefined,
          };
          latestCoordsRef.current = { ...payload, capturedAt: Date.now() };
          const response = await api.patch('/delivery/availability', {
            isOnline: true,
            ...payload,
            gpsPermissionGranted: true,
          });
          if (response.data?.data?.isOnline === false) {
            gpsAccuracyThresholdRef.current = response.data.data.accuracyThresholdMeters || gpsAccuracyThresholdRef.current;
            setGpsStatus({
              state: 'IMPROVING',
              lat: payload.lat,
              lng: payload.lng,
              accuracy: payload.accuracy,
              error: response.data.message || 'Improving GPS accuracy before going ONLINE.',
            });
            notify(response.data.message || 'Improve GPS accuracy to go ONLINE.');
            await loadDashboard();
            return;
          }
          setGpsStatus({
            state: 'ACTIVE',
            lat: payload.lat,
            lng: payload.lng,
            accuracy: payload.accuracy,
            lastSyncedAt: new Date().toLocaleTimeString(),
          });
          notify('You are ONLINE and eligible for requests.');
          await loadDashboard();
        } catch (err) {
          const msg = err?.response?.data?.message || 'Unable to go online';
          setGpsStatus((prev) => ({ ...prev, state: 'ERROR', error: msg }));
          notify(msg);
        } finally {
          setTogglingAvailability(false);
        }
      },
      async (err) => {
        setTogglingAvailability(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus({
            state: 'DENIED',
            error: 'GPS permission required. Allow browser location access to go ONLINE.',
          });
          await api.patch('/delivery/availability', { isOnline: false, gpsPermissionGranted: false }).catch(() => {});
          notify('GPS permission required — cannot go ONLINE');
        } else {
          setGpsStatus({ state: 'UNAVAILABLE', error: 'Unable to capture browser GPS. Retry location sync.' });
          notify('GPS signal unavailable — retry location sync');
        }
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
    );
  };

  const handleManualGpsSync = () => {
    if (!partner || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Number(pos.coords.accuracy),
          capturedAt: Date.now(),
        };
        latestCoordsRef.current = coords;
        await pushGpsUpdate(coords, undefined, true);
        notify('GPS coordinates synced!');
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus({ state: 'DENIED', error: 'GPS permission required.' });
        } else {
          setGpsStatus((prev) => ({ ...prev, state: 'UNAVAILABLE', error: 'Could not capture GPS location.' }));
        }
        notify('Could not sync GPS — check location permission');
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
    );
  };

  const handleOfferDecision = async (assignmentId, decision, rejectionReason) => {
    try {
      await api.post(`/delivery/assignments/${assignmentId}/respond`, { decision, rejectionReason });
      handledOfferIdsRef.current.add(String(assignmentId));
      setRejectOfferTarget(null);
      setIncomingOffer(null);
      notify(decision === 'ACCEPT' ? 'Accepted! Navigate to pickup store.' : 'Offer declined; searching next eligible partner.');
      await loadDashboard();
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not respond to offer');
      if ([404, 409].includes(err?.response?.status)) {
        handledOfferIdsRef.current.add(String(assignmentId));
        setIncomingOffer(null);
        setRejectOfferTarget(null);
      }
      await loadDashboard();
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
      notify('Pickup OTP verified! Order is OUT FOR DELIVERY.');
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
      notify('Order delivered! Earnings credited to your wallet.');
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
      notify('Delivery issue reported & dispatch team alerted.');
      setIssueOrderTarget(null);
      setIssueReason('');
      await loadDashboard();
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not report issue');
    }
  };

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
    { id: 'notifications', label: 'Notifications', icon: Bell, badge: notificationItems.length },
    { id: 'kyc', label: 'KYC documents', icon: BadgeCheck },
    { id: 'vehicle', label: 'My vehicle', icon: Bike },
    { id: 'profile', label: 'Profile', icon: UserRound },
    { id: 'help', label: 'Help & support', icon: CircleHelp },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];
  const canOperateWithKyc = partner?.documents?.verified === true || runtimeConfig.deliveryTestMode;
  const availabilityLabel = partner?.status === 'SUSPENDED'
    ? 'ACCOUNT SUSPENDED'
    : partner?.status !== 'ACTIVE'
    ? 'ACCOUNT PENDING'
    : !canOperateWithKyc
    ? 'KYC PENDING'
    : gpsStatus.state === 'IMPROVING'
    ? 'GPS IMPROVING'
    : gpsStatus.state === 'UNAVAILABLE' || gpsStatus.state === 'DENIED'
    ? 'GPS UNAVAILABLE'
    : partner?.isOnline ? 'ONLINE' : 'OFFLINE';
  const formatMoney = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value || 0));
  const displayOffers = tab === 'active' ? [] : offers;
  const displayActiveOrders = tab === 'requests' ? [] : activeOrders;

  return (
    <div className="min-h-screen pb-20 lg:pb-8 max-w-[1480px] mx-auto px-3 sm:px-5 lg:px-8 pt-3 lg:pt-6">
      <nav className="rounded-2xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-lg mb-4 lg:mb-6" style={{ backgroundColor: 'var(--bg-nav)', color: 'var(--text-on-nav)' }}>
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden w-8 h-8 rounded-full bg-white/15 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Toggle Menu"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0"><Bike className="w-4 h-4" /></div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm sm:text-base font-extrabold tracking-[0.12em] leading-none truncate">SWAYYSL <span className="text-orange-400">RIDER</span></span>
              {runtimeConfig.deliveryTestMode && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400 text-black uppercase tracking-wide shrink-0">
                  TEST MODE · Dev Only
                </span>
              )}
            </div>
            <div className="text-[10px] opacity-75 truncate">{partner?.vehicleNumber || 'Fleet Onboarding'}</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={CUSTOMER_PORTAL_URL}
            className="hidden sm:inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold bg-white/15 hover:bg-white/25"
          >
            Storefront ↗
          </a>
          <ThemeSwitcher />
          <button
            onClick={handleLogout}
            className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center cursor-pointer"
            title="Logout"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </nav>
      {mobileMenuOpen && partner && (
        <div className="lg:hidden mb-4 themed-card rounded-2xl p-2 flex flex-wrap gap-1.5">
          {navigationItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => { setTab(item.id); setMobileMenuOpen(false); }}
                className={`px-3 py-2 rounded-xl flex items-center gap-1.5 text-xs font-bold cursor-pointer ${tab === item.id ? 'bg-orange-500 text-white' : ''}`}
              >
                <Icon className="w-3.5 h-3.5" /> {item.label}
                {item.badge > 0 && <span className="px-1.5 rounded-full bg-black/15 text-[10px]">{item.badge}</span>}
              </button>
            );
          })}
        </div>
      )}

      {toast && (
        <div className="mb-3 px-4 py-2.5 rounded-full text-xs font-bold text-white text-center shadow" style={{ backgroundColor: 'var(--bg-noir)' }}>
          {toast}
        </div>
      )}

      {gpsStatus.state === 'DENIED' && (
        <div className="mb-3 p-3 rounded-2xl bg-red-100 text-red-900 text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{gpsStatus.error}</span>
        </div>
      )}

      {needsProfileReg ? (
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
      ) : (showDashboardSkeleton || (loadingDashboard && !partner)) ? (
        <DeliveryDashboardSkeleton />
      ) : loadError && !partner ? (
        <ApiErrorBanner message={loadError} onRetry={loadDashboard} />
      ) : (
        <div className="grid lg:grid-cols-[248px_minmax(0,1fr)] gap-4 lg:gap-6 items-start">
        <aside className="hidden lg:block themed-card rounded-3xl p-3 sticky top-5 max-h-[calc(100vh-2.5rem)] overflow-y-auto">
          <div className="px-3 py-3 mb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="font-extrabold text-sm">Rider workspace</div>
            <div className="text-[11px] opacity-65 mt-1 truncate">{partner?.fullName}</div>
          </div>
          <div className="space-y-1">
            {navigationItems.map((item) => {
              const Icon = item.icon;
              return <button key={item.id} onClick={() => setTab(item.id)} className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-3 text-left text-xs font-bold transition-colors ${tab === item.id ? 'bg-orange-500 text-white shadow-sm' : 'hover:bg-black/5'}`}>
                <Icon className="w-4 h-4 shrink-0" /> <span className="flex-1">{item.label}</span>
                {item.badge > 0 && <span className={`min-w-5 px-1.5 py-0.5 rounded-full text-center text-[10px] ${tab === item.id ? 'bg-white/20' : 'bg-orange-100 text-orange-800'}`}>{item.badge}</span>}
              </button>;
            })}
          </div>
        </aside>
        <main className="space-y-4 lg:space-y-5 min-w-0">
          <div className="rounded-[28px] p-5 text-white shadow-xl space-y-3" style={{ background: 'linear-gradient(135deg, var(--bg-noir) 0%, var(--bg-nav) 100%)' }}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs uppercase tracking-widest opacity-75">{partner?.status}</span>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold" style={{ backgroundColor: availabilityLabel === 'ONLINE' ? '#15803d' : availabilityLabel.includes('PENDING') ? '#fef3c7' : availabilityLabel.includes('GPS') ? '#ffedd5' : '#e5e7eb', color: availabilityLabel === 'ONLINE' ? '#fff' : '#27272a' }}>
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
              <motion.button
                whileTap={{ scale: 0.92 }}
                onClick={toggleDutyAndHeartbeat}
                disabled={togglingAvailability || partner?.status !== 'ACTIVE' || !canOperateWithKyc}
                className="px-5 py-3 rounded-full text-xs font-extrabold flex items-center gap-2 cursor-pointer shrink-0 shadow-lg"
                style={{ backgroundColor: partner?.isOnline ? '#16a34a' : '#f97316', color: '#fff', opacity: togglingAvailability || (partner?.status === 'ACTIVE' && canOperateWithKyc) ? 1 : 0.55 }}
              >
                <Power className="w-4 h-4" />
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
            </div>
            {(partner?.status !== 'ACTIVE' || !canOperateWithKyc) && <p className="rounded-xl bg-white/10 px-3 py-2 text-[11px]">{partner?.status !== 'ACTIVE' ? `Account approval pending (${partner?.status}).` : partner?.documents?.rejectionReason ? `KYC rejected: ${partner.documents.rejectionReason}` : 'KYC verification is required before online availability.'}</p>}
            {runtimeConfig.deliveryTestMode && partner?.status === 'ACTIVE' && partner?.documents?.verified !== true && (
              <p className="rounded-xl bg-amber-400/20 border border-amber-300/35 px-3 py-2 text-[11px] text-amber-100">
                Development TEST MODE is active: you can go ONLINE and test 10 KM dispatch requests without KYC documents. Production enforces full KYC verification.
              </p>
            )}

            <div className="pt-2 border-t border-white/15 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="space-y-0.5">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Wifi className={`w-3.5 h-3.5 ${partner?.isOnline && gpsStatus.state === 'ACTIVE' ? 'text-emerald-300' : 'text-amber-300'}`} />
                  {gpsStatus.state === 'DENIED'
                    ? 'GPS permission required.'
                    : gpsStatus.state === 'ERROR'
                    ? `Location update failed. ${gpsStatus.error || ''}`
                    : gpsStatus.state === 'IMPROVING'
                    ? `Improving GPS accuracy... Current: ${Number.isFinite(gpsStatus.accuracy) ? `${Math.round(gpsStatus.accuracy)}m` : 'N/A'} (threshold ≤ ${runtimeConfig.gpsAccuracyThresholdMeters}m). Note: Laptop Wi-Fi/IP location can be less accurate than mobile phone GPS.`
                    : gpsStatus.state === 'UNAVAILABLE'
                    ? (gpsStatus.error || 'GPS Signal Lost.')
                    : gpsStatus.state === 'DETECTING'
                    ? 'Detecting GPS coordinates...'
                    : partner?.isOnline
                    ? `GPS location active. You are ONLINE and eligible for requests. Accuracy: ${Math.round(gpsStatus.accuracy ?? partner?.lastLocationAccuracy ?? 0)}m (limit ≤ ${runtimeConfig.gpsAccuracyThresholdMeters}m).`
                    : 'You are OFFLINE and will not receive new requests.'}
                </span>
                <div className="opacity-75 text-[10px] flex flex-wrap gap-3">
                  <span>
                    Coordinates:{' '}
                    {Number.isFinite(gpsStatus.lat ?? partner?.currentLocation?.coordinates?.[1])
                      ? `${Number(gpsStatus.lat ?? partner.currentLocation.coordinates[1]).toFixed(5)}, ${Number(gpsStatus.lng ?? partner.currentLocation.coordinates[0]).toFixed(5)}`
                      : 'Not captured yet'}
                  </span>
                  <span>Accuracy: {Number.isFinite(gpsStatus.accuracy ?? partner?.lastLocationAccuracy) ? `${Math.round(gpsStatus.accuracy ?? partner.lastLocationAccuracy)}m` : 'N/A'}</span>
                  <span>Permission: {gpsStatus.state === 'DENIED' ? 'Denied' : partner?.gpsPermissionGranted ? 'Granted' : 'Not requested'}</span>
                  <span>Last Updated: {gpsStatus.lastSyncedAt || (partner?.locationUpdatedAt ? new Date(partner.locationUpdatedAt).toLocaleTimeString() : 'Never')}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleManualGpsSync}
                className="px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 font-bold flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" /> Sync GPS
              </button>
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
                    : partner?.currentLocation?.coordinates
                }
                accuracyMeters={gpsStatus.accuracy ?? partner?.lastLocationAccuracy}
                isOnline={Boolean(partner?.isOnline)}
                activeOrder={activeOrders[0]}
              />
            </Suspense>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-5 gap-3">
            {[
              { label: "Today's deliveries", val: kpis.todayDeliveries ?? 0, icon: PackageCheck },
              { label: 'Active deliveries', val: kpis.activeDeliveries ?? 0, icon: Truck },
              { label: 'New requests', val: offers.length, icon: PackageSearch },
              { label: 'Completed', val: kpis.completedDeliveries ?? 0, icon: CheckCircle2 },
              { label: 'Cancelled', val: kpis.cancelledDeliveries ?? 0, icon: X },
              { label: "Today's earnings", val: formatMoney(kpis.todayEarnings), icon: Wallet },
              { label: 'Weekly earnings', val: formatMoney(kpis.weeklyEarnings), icon: CalendarDays },
              { label: 'Avg delivery time', val: `${kpis.averageDeliveryMinutes ?? 0} min`, icon: Clock },
              { label: 'Customer rating', val: Number(kpis.customerRating || 0).toFixed(1), icon: Star },
            ].map((item) => (
              <div key={item.label} className="themed-card rounded-2xl p-3.5 min-w-0">
                <div className="flex items-center justify-between gap-2 text-[11px] opacity-70"><span>{item.label}</span><item.icon className="w-4 h-4 text-orange-600 shrink-0" /></div>
                <div className="text-xl font-extrabold mt-1 truncate">{item.val}</div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-extrabold">{navigationItems.find((item) => item.id === tab)?.label || 'Dashboard'}</h1><p className="text-xs opacity-65 mt-1">Live view of your delivery work, availability and earnings.</p></div>{tab === 'dashboard' && <button onClick={() => setTab('requests')} className="px-4 py-2 rounded-xl bg-orange-500 text-white text-xs font-bold">Open live requests ({offers.length})</button>}</div>

          {['dashboard', 'requests', 'active'].includes(tab) && (
            <div className="space-y-4">
              <AnimatePresence>
                {displayOffers.map((offer) => {
                    const attempt = offer.attempts?.[offer.attempts.length - 1];
                  return (
                    <motion.div
                      key={offer._id}
                      initial={{ scale: 0.96, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.95, opacity: 0 }}
                      className="rounded-[26px] p-5 border-2 border-amber-500 shadow-xl space-y-3"
                      style={{ backgroundColor: 'var(--bg-card)' }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="px-3 py-1 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-900">
                          10KM DISPATCH • #{offer.order?.orderNumber}
                        </span>
                        <OfferExpiryCountdown expiresAt={offer.currentOfferExpiresAt} />
                      </div>
                      <div className="text-[11px] opacity-70 break-all">
                        Order ID: {String(offer.order?._id || '—')}
                      </div>
                      <div className="text-sm font-bold">
                        {offer.store?.name} ({offer.store?.address?.city || 'Store'}) → {offer.order?.deliveryAddress?.city || 'Drop Area'}
                      </div>
                      <div className="text-xs opacity-80 space-y-1">
                        <div><strong>Pickup:</strong> {[offer.store?.address?.shopNumber, offer.store?.address?.line1, offer.store?.address?.area, offer.store?.address?.city, offer.store?.address?.pincode].filter(Boolean).join(', ') || 'Store pickup address'}</div>
                        <div><strong>Customer:</strong> {[offer.order?.deliveryAddress?.houseNumber, offer.order?.deliveryAddress?.line1, offer.order?.deliveryAddress?.street, offer.order?.deliveryAddress?.area, offer.order?.deliveryAddress?.city, offer.order?.deliveryAddress?.pincode].filter(Boolean).join(', ') || 'Customer delivery address'}</div>
                      </div>
                      <div className="text-xs opacity-75">
                        {Number.isFinite(attempt?.distanceKm) ? `${attempt.distanceKm.toFixed(1)} km pickup distance` : 'Pickup distance unavailable'}
                        {' • '}
                        {Number.isFinite(attempt?.deliveryDistanceKm)
                          ? `${attempt.deliveryDistanceKm.toFixed(1)} km delivery distance`
                          : 'Customer GPS unavailable'}
                        {' · '}
                        {Number.isFinite(attempt?.estimatedPickupMin ?? offer.order?.estimatedMinutes) ? `ETA ${attempt?.estimatedPickupMin ?? offer.order?.estimatedMinutes} min` : 'ETA updating'}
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
                          onClick={() => {
                            setRejectOfferTarget(offer);
                            setRejectOfferReason('Distance too far');
                          }}
                          className="py-2.5 rounded-full text-xs font-bold bg-red-100 text-red-800 cursor-pointer"
                        >
                          Reject
                        </button>
                        <button
                          onClick={() => handleOfferDecision(offer._id, 'ACCEPT')}
                          className="py-2.5 rounded-full text-xs font-extrabold text-white cursor-pointer"
                          style={{ backgroundColor: 'var(--botanical)' }}
                        >
                          Accept Delivery
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>

              {displayActiveOrders.length === 0 && displayOffers.length === 0 ? (
                <div className="themed-card rounded-[26px] p-8 text-center text-xs opacity-75">
                  Stay Online with GPS active — 10 KM auto-dispatch will ping you immediately when a nearby store marks an order Ready for Pickup!
                </div>
              ) : (
                displayActiveOrders.map((ord) => (
                  <div key={ord._id} className="themed-card rounded-[28px] p-5 space-y-3.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-extrabold text-base">#{ord.orderNumber}</span>
                        <span className="ml-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold text-white" style={{ backgroundColor: 'var(--bg-accent)' }}>
                          {ord.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <span className="font-extrabold text-sm text-emerald-700">+₹{ord.priceSnapshot?.deliveryFeeEarning || 35}</span>
                    </div>

                    {cardErrorMap[ord._id] && (
                      <div className="p-2.5 rounded-xl bg-red-100 text-red-900 text-xs font-semibold">
                        {cardErrorMap[ord._id]}
                      </div>
                    )}

                    <div className="p-3 rounded-2xl text-xs space-y-1.5" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <div className="flex justify-between items-center gap-2">
                        <span><strong>Pickup:</strong> {ord.store?.name} ({ord.store?.address?.line1})</span>
                        {ord.store?.location?.coordinates && (
                          <a
                            target="_blank"
                            rel="noreferrer"
                            href={`https://www.google.com/maps/search/?api=1&query=${ord.store.location.coordinates[1]},${ord.store.location.coordinates[0]}`}
                            className="text-[11px] font-bold underline flex items-center gap-1 shrink-0"
                          >
                            <MapPin className="w-3 h-3" /> Maps
                          </a>
                        )}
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
                            onClick={() => handleDeliver(ord)}
                            className="w-full sm:w-auto px-4 py-2.5 rounded-full text-xs font-extrabold text-white cursor-pointer"
                            style={{ backgroundColor: 'var(--botanical)' }}
                          >
                            {ord.paymentMethod === 'COD' ? `Collect ₹${ord.priceSnapshot.grandTotal} & Deliver` : 'Complete Delivery'}
                          </button>
                        </div>
                        <button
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
                ))
              )}
            </div>
          )}

          {tab === 'history' && (
            <div className="space-y-2.5">
              {history.length === 0 ? (
                <div className="themed-card rounded-[22px] p-6 text-center text-xs opacity-70">No completed deliveries yet.</div>
              ) : (
                history.map((h) => (
                  <div key={h._id} className="themed-card rounded-[22px] p-4 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold">#{h.orderNumber} • {h.store?.name}</div>
                      <div className="opacity-70">{h.deliveryAddress?.line1}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-extrabold text-emerald-700">+₹{h.priceSnapshot?.deliveryFeeEarning || 35}</div>
                      <div className="inline-flex items-center gap-1 opacity-75"><CheckCircle2 className="w-3 h-3" /> {h.status}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'earnings' && (
            <div className="space-y-3">
              <div className="themed-card rounded-[26px] p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold flex items-center gap-1.5"><ShieldCheck className="w-4 h-4" /> Partner Wallet Balance</span>
                  <span className="text-2xl font-extrabold">₹{kpis.walletBalance ?? 0}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>COD Cash-in-Hand Pending Reconciliation</span>
                  <span className="font-bold text-amber-700">₹{kpis.codCollectedPending ?? 0}</span>
                </div>
                <div className="pt-2 border-t flex justify-between opacity-80" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span>Shift Schedule</span>
                  <span>{partner?.shiftSchedule?.shiftName} ({partner?.shiftSchedule?.startTime} - {partner?.shiftSchedule?.endTime})</span>
                </div>
              </div>

              <div className="themed-card rounded-[26px] p-5 space-y-2 text-xs">
                <div className="font-bold">Bank Settlement Statements</div>
                {settlements.length === 0 ? (
                  <p className="opacity-70">No payout settlements generated yet.</p>
                ) : (
                  settlements.map((s) => (
                    <div key={s._id} className="flex justify-between p-2.5 rounded-xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <span className="font-bold">{s.settlementNumber}</span>
                      <span>₹{s.netPayable} • {s.status}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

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
                  ['governmentId', 'Government ID', 'governmentIdUrl'],
                  ['drivingLicence', 'Driving Licence', 'drivingLicenceUrl'],
                  ['vehicleRegistration', 'Vehicle RC', 'vehicleRegistrationUrl'],
                  ['vehicleInsurance', 'Vehicle Insurance', 'vehicleInsuranceUrl'],
                ].map(([field, label, urlField]) => (
                  <div key={field} className="p-3 rounded-2xl border space-y-2">
                    <div className="flex items-center justify-between font-bold">
                      <span>{label}</span>
                      {partner?.documents?.[urlField] && (
                        <button type="button" onClick={() => openKycDocument(field)} className="underline text-orange-700 cursor-pointer">
                          View
                        </button>
                      )}
                    </div>
                    <input type="file" onChange={(e) => setKycFiles((prev) => ({ ...prev, [field]: e.target.files?.[0] || null }))} className="text-[11px] w-full" />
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

          {tab === 'notifications' && (
            <div className="themed-card rounded-[26px] p-5 space-y-2.5 text-xs">
              <h3 className="font-editorial text-2xl font-bold">Recent Dispatch Notifications</h3>
              {notificationItems.length === 0 ? (
                <p className="opacity-70">No alerts received in this session yet.</p>
              ) : (
                notificationItems.map((n) => (
                  <div key={n.id} className="p-3 rounded-xl flex justify-between gap-2" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                    <span className="font-semibold">{n.text}</span>
                    <span className="opacity-60">{new Date(n.createdAt).toLocaleTimeString()}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'vehicle' && (
            <div className="themed-card rounded-[26px] p-5 space-y-2 text-xs">
              <h3 className="font-editorial text-2xl font-bold">Registered Vehicle</h3>
              <p>Type: <strong>{partner?.vehicleType}</strong> · Plate: <strong>{partner?.vehicleNumber}</strong></p>
              <p>Batch Capacity: <strong>{partner?.maxBatchCapacity} orders</strong> · Active Orders: <strong>{partner?.activeOrderCount ?? 0}</strong></p>
            </div>
          )}

          {tab === 'profile' && (
            <div className="themed-card rounded-[26px] p-5 space-y-2 text-xs">
              <h3 className="font-editorial text-2xl font-bold">Rider Profile</h3>
              <p><strong>{partner?.fullName}</strong> ({partner?.email} · {partner?.phone})</p>
              <p>Account Status: <strong>{partner?.status}</strong> · Online: <strong>{partner?.isOnline ? 'YES' : 'NO'}</strong></p>
              <p>Operating Zones Assigned: <strong>{partner?.operatingZones?.length || 0}</strong></p>
            </div>
          )}

          {['help', 'settings'].includes(tab) && (
            <div className="themed-card rounded-[26px] p-5 space-y-3 text-xs">
              <h3 className="font-editorial text-2xl font-bold">{tab === 'help' ? 'Support & Dispatch Help' : 'Companion Settings'}</h3>
              <label className="flex items-center gap-2 font-bold cursor-pointer">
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
                Runtime Mode: <strong>{runtimeConfig.nodeEnv}</strong> · KYC Test Mode: <strong>{runtimeConfig.deliveryTestMode ? 'ON' : 'OFF'}</strong> · GPS Threshold: <strong>{runtimeConfig.gpsAccuracyThresholdMeters}m</strong>
              </p>
            </div>
          )}
        </main>
        </div>
      )}

      <AnimatePresence>
        {incomingOffer && !rejectOfferTarget && (
          <motion.div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="presentation"
          >
            <motion.section
              className="themed-card w-full max-w-lg rounded-[28px] p-5 sm:p-6 space-y-4 shadow-2xl"
              initial={{ y: 18, scale: 0.97 }}
              animate={{ y: 0, scale: 1 }}
              exit={{ y: 12, scale: 0.98 }}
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
                  <OfferExpiryCountdown expiresAt={incomingOffer.currentOfferExpiresAt} />
                )}
              </div>

              <div className="grid gap-3 text-xs">
                <div>
                  <div className="font-bold">Pickup · {incomingOffer.store?.name || 'Store'}</div>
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
                  onClick={() => {
                    setRejectOfferTarget(incomingOffer);
                    setIncomingOffer(null);
                  }}
                  className="py-3 rounded-full text-sm font-bold bg-red-100 text-red-800 cursor-pointer"
                >
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => handleOfferDecision(incomingOffer._id, 'ACCEPT')}
                  className="py-3 rounded-full text-sm font-extrabold text-white cursor-pointer"
                  style={{ backgroundColor: 'var(--botanical)' }}
                >
                  Accept Request
                </button>
              </div>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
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
                  onClick={() => handleOfferDecision(rejectOfferTarget._id, 'REJECT', rejectOfferReason)}
                  className="px-4 py-2 rounded-full text-xs font-bold bg-red-700 text-white cursor-pointer"
                >
                  Confirm Reject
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
