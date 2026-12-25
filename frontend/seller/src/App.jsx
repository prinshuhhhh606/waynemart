import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { io } from 'socket.io-client';
import {
  Store,
  Package,
  ClipboardList,
  BarChart3,
  Boxes,
  Plus,
  PauseCircle,
  PlayCircle,
  Download,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  Truck,
  Upload,
  Navigation,
  RefreshCw,
  Edit3,
  Trash2,
  Copy,
  Eye,
  X,
  Menu,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Settings,
  ImagePlus,
  Sparkles,
  Search,
} from 'lucide-react';
import { api, API_BASE, SOCKET_URL, CUSTOMER_PORTAL_URL, resolveMediaUrl } from './lib/api.js';
import { ThemeProvider, ThemeSwitcher } from './context/ThemeContext.jsx';
import { ApiErrorBanner, SellerDashboardSkeleton, SkeletonBox, useDelayedLoading } from './components/Skeleton.jsx';
import { PanelNotificationBell, PanelToast } from './components/PanelNotificationWidget.jsx';

const LiveTrackingMap = lazy(() =>
  import('./components/LiveTrackingMap.jsx').then((m) => ({ default: m.LiveTrackingMap }))
);
const AddressMapPicker = lazy(() =>
  import('./components/AddressMapPicker.jsx').then((m) => ({ default: m.AddressMapPicker }))
);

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

const ALL_CATEGORIES = [
  'Fruits & Vegetables',
  'Dairy, Bread & Eggs',
  'Atta, Rice & Dal',
  'Masala & Cooking Essentials',
  'Snacks & Munchies',
  'Biscuits, Chocolates & Sweets',
  'Cold Drinks & Beverages',
  'Breakfast & Instant Food',
  'Personal Care',
  'Beauty & Cosmetics',
  'Baby Care & Kids',
  'Cleaning & Household',
  'Home & Kitchen',
  'Pooja & Religious',
  'Stationery & Office',
  'Electronics & Accessories',
  'Health & Wellness',
  'Pet Supplies',
  'Meat, Fish & Seafood',
  'Frozen Foods',
  'Clothing & Fashion',
  'Home Improvement & Hardware',
  'Sports & Fitness',
  'Toys & Games',
  'Automobile Essentials',
];

const SPEC_TEMPLATES = {
  Mobiles: ['RAM', 'Storage', 'Processor', 'Display Size', 'Battery', 'Camera', '5G Support', 'Colour', 'Warranty'],
  Laptops: ['Processor', 'RAM', 'SSD Storage', 'Graphics Card', 'Screen Size', 'Operating System', 'Battery Health', 'Warranty'],
  Cars: ['Manufacturing Year', 'Fuel Type', 'Transmission', 'KM Driven', 'Ownership', 'Registration State', 'Insurance Validity', 'Colour'],
  Bikes: ['Manufacturing Year', 'Engine CC', 'KM Driven', 'Fuel Type', 'Ownership', 'Registration State', 'Insurance'],
  Fashion: ['Size', 'Colour', 'Material', 'Collection', 'Fit'],
  Furniture: ['Furniture Type', 'Material', 'Dimensions', 'Colour', 'Age'],
  Electronics: ['Model Specifications', 'Power Rating', 'Connectivity', 'Warranty', 'Accessories Included'],
};

const EMPTY_PRODUCT_FORM = {
  name: '',
  description: '',
  category: 'Fruits & Vegetables',
  subcategory: '',
  brand: '',
  modelName: '',
  sku: '',
  condition: 'Brand New',
  productType: 'New',
  defectNotes: '',
  sellingPrice: 149,
  mrp: 199,
  minNegotiablePrice: 0,
  acceptOffers: false,
  gstPercent: 5,
  availableStock: 25,
  minStockAlert: 6,
  unitLabel: '500 g',
  weightGrams: 500,
  videoUrl: '',
  imageUrlsText: '',
  pickupCity: '',
  pickupLocality: '',
  pickupPincode: '',
  sellerPickupAvailable: true,
  customerPickupAvailable: false,
  platformDeliveryAvailable: true,
  fragile: false,
};

function SellerConsole() {
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(() =>
    Boolean(localStorage.getItem('waynemart_seller_token') || localStorage.getItem('waynemart_seller_refresh'))
  );
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [authMode, setAuthMode] = useState('login');
  const [authError, setAuthError] = useState('');
  const [authForm, setAuthForm] = useState({
    name: '',
    email: 'seller@waynemart.com',
    phone: '',
    password: 'Password@123',
    storeName: '',
    storeCategory: 'Multi-Category',
    shopNumber: '',
    street: '',
    area: '',
    landmark: '',
    city: '',
    state: '',
    pincode: '',
    lat: null,
    lng: null,
    identityDocument: null,
    businessDocument: null,
  });

  const [stores, setStores] = useState([]);
  const [activeStoreId, setActiveStoreId] = useState('');
  const [tab, setTab] = useState('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [kpis, setKpis] = useState({});
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [productCounts, setProductCounts] = useState({ total: 0, pending: 0, approved: 0, published: 0, rejected: 0, draft: 0 });
  const [liveDeliveries, setLiveDeliveries] = useState([]);
  const [liveStats, setLiveStats] = useState({});
  const [selectedLiveOrderId, setSelectedLiveOrderId] = useState('');

  const [inventoryData, setInventoryData] = useState(null);
  const [reports, setReports] = useState(null);
  const [settlements, setSettlements] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [supportForm, setSupportForm] = useState({ subject: '', category: 'SELLER_DISPUTE', description: '' });

  const [prodSearch, setProdSearch] = useState('');
  const [prodStatusFilter, setProdStatusFilter] = useState('ALL');
  const [prodCategoryFilter, setProdCategoryFilter] = useState('ALL');
  const [prodSort, setProdSort] = useState('newest');

  const [formState, setFormState] = useState(EMPTY_PRODUCT_FORM);
  const [specsState, setSpecsState] = useState({});
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [urlImages, setUrlImages] = useState([]);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [csvBulk, setCsvBulk] = useState('name,category,sku,sellingPrice,mrp,availableStock,unitLabel\nOrganic Jaggery Powder,Groceries,WM-JAG-91,129,160,30,500 g');

  const [rejectModalOrder, setRejectModalOrder] = useState(null);
  const [rejectReason, setRejectReason] = useState('Item temporarily out of stock');
  const [deleteConfirmProduct, setDeleteConfirmProduct] = useState(null);
  const [editProductModal, setEditProductModal] = useState(null);

  const [storeReg, setStoreReg] = useState({
    name: '',
    ownerName: '',
    storePhone: '',
    storeCategory: 'Multi-Category',
    shopNumber: '',
    street: '',
    area: '',
    landmark: '',
    city: '',
    state: '',
    pincode: '',
    lat: null,
    lng: null,
    gstNumber: '',
    fssaiLicense: '',
    accountNumber: '',
    ifscCode: '',
  });
  const [storeAddressForm, setStoreAddressForm] = useState({
    name: '',
    ownerName: '',
    storePhone: '',
    shopNumber: '',
    street: '',
    area: '',
    landmark: '',
    city: '',
    state: '',
    pincode: '',
    lat: null,
    lng: null,
  });
  const [correctionDocuments, setCorrectionDocuments] = useState({ identityDocument: null, businessDocument: null });
  const [storeSettingsForm, setStoreSettingsForm] = useState({
    prepTimeMinutes: 8,
    serviceRadiusKm: 10,
    minOrderValue: 99,
    description: '',
  });
  const [toast, setToast] = useState('');
  const [notifications, setNotifications] = useState([]);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const toastTimerRef = useRef(null);
  const activeStoreIdRef = useRef('');
  const tabRef = useRef('overview');
  const socketConnectedRef = useRef(false);
  const sellerReloadTimerRef = useRef(null);

  useEffect(() => {
    activeStoreIdRef.current = activeStoreId;
  }, [activeStoreId]);

  useEffect(() => {
    tabRef.current = tab;
  }, [tab]);

  const notify = (m) => {
    setToast(m);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      toastTimerRef.current = null;
      setToast('');
    }, 4000);
  };

  useEffect(() => {
    const onDocClick = () => setNotifOpen(false);
    document.addEventListener('click', onDocClick);
    return () => {
      document.removeEventListener('click', onDocClick);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setRejectModalOrder(null);
        setDeleteConfirmProduct(null);
        setEditProductModal(null);
        setPreviewOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const loadLiveDeliveries = async (sid) => {
    if (!sid) return;
    try {
      const res = await api.get(`/seller/stores/live-deliveries?storeId=${sid}`);
      const list = res.data.data?.deliveries || [];
      setLiveDeliveries(list);
      setLiveStats(res.data.data?.stats || {});
      if (list.length > 0 && !selectedLiveOrderId) {
        const active = list.find((d) => !['DELIVERED', 'CANCELLED'].includes(d.status)) || list[0];
        setSelectedLiveOrderId(active.orderId);
      }
    } catch {
      // handled gracefully
    }
  };

  const loadSellerData = async (storeIdOverride, activeUser = user) => {
    setLoadingDashboard(true);
    setLoadError('');
    try {
      const storesRes = await api.get('/seller/stores/my-stores');
      const list = storesRes.data.data || [];
      setStores(list);
      if (!list.length) {
        setTab('store-settings');
        return;
      }
      const sid = storeIdOverride || activeStoreId || list[0]._id;
      setActiveStoreId(sid);
      const chosenStore = list.find((s) => s._id === sid) || list[0];
      setStoreSettingsForm({
        prepTimeMinutes: chosenStore.prepTimeMinutes || 8,
        serviceRadiusKm: chosenStore.serviceRadiusKm || 10,
        minOrderValue: chosenStore.minOrderValue || 99,
        description: chosenStore.description || '',
      });
      setStoreAddressForm({
        name: chosenStore.name || '',
        ownerName: chosenStore.ownerDetails?.fullName || '',
        storePhone: chosenStore.ownerDetails?.phone || '',
        shopNumber: chosenStore.address?.shopNumber || '',
        street: chosenStore.address?.street || chosenStore.address?.line1 || '',
        area: chosenStore.address?.area || chosenStore.address?.line2 || '',
        landmark: chosenStore.address?.landmark || '',
        city: chosenStore.address?.city || '',
        state: chosenStore.address?.state || '',
        pincode: chosenStore.address?.pincode || '',
        lat: chosenStore.location?.coordinates?.length === 2 ? chosenStore.location.coordinates[1] : null,
        lng: chosenStore.location?.coordinates?.length === 2 ? chosenStore.location.coordinates[0] : null,
      });

      const sellerOwner = activeUser?.role === 'SELLER';
      const legacyApproved = !activeUser?.sellerApprovalStatus && chosenStore.status === 'ACTIVE' && chosenStore.addressVerified;
      if (sellerOwner && !legacyApproved && activeUser.sellerApprovalStatus !== 'APPROVED') return;
      if (legacyApproved) setUser((current) => current ? { ...current, sellerApprovalStatus: 'APPROVED' } : current);

      const q = `?storeId=${sid}`;
      const [dashRes, ordRes, prodRes, invRes, repRes, liveRes, tktRes, notifRes] = await Promise.all([
        api.get(`/seller/stores/dashboard${q}`),
        api.get(`/seller/stores/orders${q}`),
        api.get(`/seller/products${q}`),
        api.get(`/seller/inventory${q}`),
        api.get(`/seller/stores/reports${q}`),
        api.get(`/seller/stores/live-deliveries${q}`),
        api.get('/support/tickets').catch(() => ({ data: { data: [] } })),
        api.get('/notifications').catch(() => ({ data: { data: { notifications: [], unreadCount: 0 } } })),
      ]);
      setKpis(dashRes.data.data.kpis || {});
      setSettlements(dashRes.data.data.settlements || []);
      setOrders(ordRes.data.data || []);
      setProducts(prodRes.data.data || []);
      if (prodRes.data.meta?.counts) setProductCounts(prodRes.data.meta.counts);
      setInventoryData(invRes.data.data);
      setReports(repRes.data.data);
      const deliveriesList = liveRes.data.data?.deliveries || [];
      setLiveDeliveries(deliveriesList);
      setLiveStats(liveRes.data.data?.stats || {});
      if (deliveriesList.length && !selectedLiveOrderId) {
        setSelectedLiveOrderId((deliveriesList.find((d) => d.status !== 'DELIVERED') || deliveriesList[0]).orderId);
      }
      setTickets(tktRes.data.data || []);
      setNotifications(notifRes.data.data?.notifications || []);
      setUnreadNotifs(notifRes.data.data?.unreadCount || 0);
    } catch (err) {
      setLoadError(err?.response?.data?.message || 'Unable to load Seller Studio metrics. Please retry.');
    } finally {
      setLoadingDashboard(false);
    }
  };

  useEffect(() => {
    consumeSsoHash('waynemart_seller_token', 'waynemart_seller_refresh');
    const token = localStorage.getItem('waynemart_seller_token');
    const refresh = localStorage.getItem('waynemart_seller_refresh');
    if (token || refresh) {
      setCheckingSession(true);
      api
        .get('/auth/me')
        .then((res) => {
          const u = res.data.data.user;
          if (!['SELLER', 'SELLER_STAFF', 'ADMIN', 'SUPER_ADMIN'].includes(u.role)) {
            localStorage.removeItem('waynemart_seller_token');
            localStorage.removeItem('waynemart_seller_refresh');
            setAuthError(`Access denied: ${u.role} accounts cannot open Seller Studio.`);
            return;
          }
          setUser(u);
          loadSellerData(undefined, u);
        })
        .catch(() => {
          localStorage.removeItem('waynemart_seller_token');
          localStorage.removeItem('waynemart_seller_refresh');
        })
        .finally(() => setCheckingSession(false));
    }
  }, []);

  useEffect(() => {
    const token = localStorage.getItem('waynemart_seller_token');
    if (!token || !user) return;
    const socket = io(SOCKET_URL, {
      auth: (callback) => callback({ token: localStorage.getItem('waynemart_seller_token') }),
      transports: ['websocket', 'polling'],
      tryAllTransports: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
    });
    const refreshOrdersQuick = () => {
      const sid = activeStoreIdRef.current;
      if (!sid) return;
      if (sellerReloadTimerRef.current) clearTimeout(sellerReloadTimerRef.current);
      sellerReloadTimerRef.current = setTimeout(async () => {
        try {
          const q = `?storeId=${sid}`;
          const [dashRes, ordRes, liveRes] = await Promise.all([
            api.get(`/seller/stores/dashboard${q}`),
            api.get(`/seller/stores/orders${q}`),
            api.get(`/seller/stores/live-deliveries${q}`),
          ]);
          setKpis(dashRes.data.data.kpis || {});
          setOrders(ordRes.data.data || []);
          setLiveDeliveries(liveRes.data.data?.deliveries || []);
          setLiveStats(liveRes.data.data?.stats || {});
        } catch {
          // handled gracefully
        }
      }, 220);
    };
    socket.on('connect', () => {
      socketConnectedRef.current = true;
    });
    socket.on('disconnect', () => {
      socketConnectedRef.current = false;
    });
    socket.on('connect_error', (error) => {
      socketConnectedRef.current = false;
      console.warn('[Seller Panel] Socket connection failed:', error.message);
    });
    socket.on('notification:new', (notif) => {
      if (notif?._id) {
        setNotifications((prev) =>
          prev.some((n) => String(n._id) === String(notif._id)) ? prev : [notif, ...prev].slice(0, 40)
        );
        if (!notif.isRead) setUnreadNotifs((c) => c + 1);
        if (notif.title) notify(`${notif.title}${notif.body ? ` — ${notif.body}` : ''}`);
      }
      refreshOrdersQuick();
    });
    socket.on('order:updated', refreshOrdersQuick);
    socket.on('delivery:rider:assigned', (payload) => {
      setOrders((prev) =>
        prev.map((o) =>
          String(o._id) === String(payload.orderId)
            ? {
                ...o,
                dispatchStatus: 'ASSIGNED',
                deliveryPartner: payload.partner
                  ? {
                      _id: payload.partner.id,
                      fullName: payload.partner.fullName,
                      phone: payload.partner.phone,
                      vehicleType: payload.partner.vehicleType,
                      vehicleNumber: payload.partner.vehicleNumber,
                    }
                  : o.deliveryPartner,
              }
            : o
        )
      );
      notify(`Rider ${payload.partner?.fullName || 'assigned'} accepted #${payload.orderNumber || ''} (${payload.partner?.vehicleNumber || ''})`);
      refreshOrdersQuick();
    });
    socket.on('delivery:request:rejected', () => {
      notify('A delivery partner declined; searching for the next eligible rider.');
    });
    socket.on('delivery:location_update', (payload) => {
      setLiveDeliveries((current) =>
        current.map((delivery) => {
          if (String(delivery.orderId) !== String(payload.orderId)) return delivery;
          const coords = payload.coordinates;
          return {
            ...delivery,
            status: payload.status || delivery.status,
            trackingPhase: payload.trackingMeta?.trackingPhase || delivery.trackingPhase,
            trackingMeta: payload.trackingMeta || delivery.trackingMeta,
            riderLocation:
              Array.isArray(coords) && coords.length === 2
                ? { lat: Number(coords[1]), lng: Number(coords[0]) }
                : delivery.riderLocation,
            lastLocationUpdatedAt: payload.updatedAt || delivery.lastLocationUpdatedAt,
            estimatedMinutes: payload.estimatedMinutes ?? delivery.estimatedMinutes,
            riderToStoreKm: payload.trackingMeta?.riderToStoreKm ?? delivery.riderToStoreKm,
            riderToStoreEtaMin: payload.trackingMeta?.riderToStoreEtaMin ?? delivery.riderToStoreEtaMin,
            riderToCustomerKm: payload.trackingMeta?.riderToCustomerKm ?? delivery.riderToCustomerKm,
            riderToCustomerEtaMin:
              payload.trackingMeta?.riderToCustomerEtaMin ?? delivery.riderToCustomerEtaMin,
            routePolyline: payload.trackingMeta?.routePolyline || delivery.routePolyline,
            staleGps: false,
          };
        })
      );
    });
    return () => {
      socketConnectedRef.current = false;
      if (sellerReloadTimerRef.current) clearTimeout(sellerReloadTimerRef.current);
      socket.disconnect();
    };
  }, [user?.id]);

  useEffect(() => {
    if (tab !== 'live-tracking' || !activeStoreId) return;
    const id = setInterval(() => {
      if (!socketConnectedRef.current) loadLiveDeliveries(activeStoreId);
    }, 15000);
    return () => clearInterval(id);
  }, [tab, activeStoreId]);

  const handleAuth = async (e) => {
    e.preventDefault();
    setAuthError('');
    try {
      let res;
      if (authMode === 'login') {
        res = await api.post('/auth/login', {
          identifier: authForm.email.trim(),
          password: authForm.password,
          portal: 'seller',
        });
      } else {
        if (authForm.phone.replace(/\D/g, '').length < 10) {
          setAuthError('Valid 10-digit mobile number is required for Seller registration.');
          return;
        }
        if (authForm.storeName.trim().length < 2) {
          setAuthError('Please enter your Store / Business Name.');
          return;
        }
        if (!authForm.shopNumber.trim() || !authForm.street.trim() || !authForm.area.trim() || !authForm.city.trim() || !authForm.state.trim() || !/^\d{6}$/.test(authForm.pincode.trim())) {
          setAuthError('Please enter complete store address (Shop No., Street, Area, City, State & 6-digit PIN).');
          return;
        }
        if (authForm.lat === null || authForm.lng === null || !Number.isFinite(Number(authForm.lat)) || !Number.isFinite(Number(authForm.lng))) {
          setAuthError('Please pin the actual store location on the map.');
          return;
        }
        if (!authForm.identityDocument || !authForm.businessDocument) {
          setAuthError('Upload an identity document and a business registration document.');
          return;
        }
        const registration = new FormData();
        registration.append('name', authForm.name.trim());
        registration.append('email', authForm.email.trim());
        registration.append('phone', authForm.phone.trim());
        registration.append('password', authForm.password);
        registration.append('storeName', authForm.storeName.trim());
        registration.append('storeCategory', authForm.storeCategory || 'Multi-Category');
        registration.append('address', JSON.stringify({
            shopNumber: authForm.shopNumber.trim(),
            street: authForm.street.trim(),
            area: authForm.area.trim(),
            landmark: authForm.landmark.trim(),
            city: authForm.city.trim(),
            state: authForm.state.trim(),
            pincode: authForm.pincode.trim(),
        }));
        registration.append('lat', String(authForm.lat));
        registration.append('lng', String(authForm.lng));
        registration.append('identityDocument', authForm.identityDocument);
        registration.append('businessDocument', authForm.businessDocument);
        res = await api.post('/auth/register-seller', registration);
      }
      const { user: authedUser, accessToken, refreshToken } = res.data.data;
      if (!['SELLER', 'SELLER_STAFF', 'ADMIN', 'SUPER_ADMIN'].includes(authedUser.role)) {
        setAuthError(`Access denied: ${authedUser.role} account cannot sign in to Seller Studio.`);
        return;
      }
      localStorage.setItem('waynemart_seller_token', accessToken);
      localStorage.setItem('waynemart_seller_refresh', refreshToken);
      setUser(authedUser);
      await loadSellerData(undefined, authedUser);
    } catch (err) {
      const msg = err?.response?.data?.message || 'Auth failed';
      setAuthError(msg);
      notify(msg);
    }
  };

  const handleLogout = async () => {
    const refreshToken = localStorage.getItem('waynemart_seller_refresh');
    await api.post('/auth/logout', refreshToken ? { refreshToken } : {}).catch(() => {});
    localStorage.removeItem('waynemart_seller_token');
    localStorage.removeItem('waynemart_seller_refresh');
    setUser(null);
    setStores([]);
    setActiveStoreId('');
    setOrders([]);
    setProducts([]);
    setKpis({});
    setNotifications([]);
    setUnreadNotifs(0);
    setNotifOpen(false);
  };

  const handleMarkNotifRead = async (id) => {
    if (!id) return;
    if (id === 'all') {
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadNotifs(0);
    } else {
      let wasUnread = false;
      setNotifications((prev) =>
        prev.map((n) => {
          if (String(n._id) === String(id)) {
            if (!n.isRead) wasUnread = true;
            return { ...n, isRead: true };
          }
          return n;
        })
      );
      if (wasUnread) setUnreadNotifs((c) => Math.max(0, c - 1));
    }
    try {
      const res = await api.patch(`/notifications/${id}/read`);
      if (typeof res.data?.data?.unreadCount === 'number') setUnreadNotifs(res.data.data.unreadCount);
    } catch {
      // ignore notification sync error
    }
  };

  const handleOrderStatus = async (orderId, status, rejectionReason = '') => {
    try {
      const response = await api.patch(`/seller/stores/orders/${orderId}/status?storeId=${activeStoreId}`, { status, rejectionReason });
      const dispatch = response.data?.data?.dispatch;
      const dispatchStatus = dispatch?.status;
      notify(status === 'READY_FOR_PICKUP'
        ? dispatchStatus === 'OFFERED'
          ? `Order dispatched! Offer sent via Socket.IO (${dispatch?.socketSendResult || 'SENT'}) within 10 KM.`
          : dispatch?.failureReason || 'Order is READY_FOR_PICKUP, but no eligible rider is online within 10 km.'
        : `Order updated to ${status}`);
      setRejectModalOrder(null);
      await loadSellerData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Update failed');
    }
  };

  const handleRetryDispatch = async (orderId) => {
    try {
      const res = await api.post(`/seller/stores/orders/${orderId}/retry-dispatch?storeId=${activeStoreId}`);
      notify(res.data?.message || 'Retried automatic 10 KM rider dispatch');
      await loadSellerData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Dispatch retry failed');
    }
  };

  const handleSelectImageFiles = (e) => {
    const files = Array.from(e.target.files || []);
    const remainingSlots = Math.max(0, 5 - uploadedFiles.length);
    const chosen = files.slice(0, remainingSlots);
    const valid = [];
    for (const f of chosen) {
      if (!['image/jpeg', 'image/png', 'image/webp', 'image/jpg'].includes(f.type)) {
        notify(`${f.name}: Only JPG, PNG or WebP images are supported.`);
        continue;
      }
      if (f.size > 3 * 1024 * 1024) {
        notify(`${f.name}: Max file size is 3 MB.`);
        continue;
      }
      valid.push({ file: f, previewUrl: URL.createObjectURL(f) });
    }
    setUploadedFiles((prev) => [...prev, ...valid]);
  };

  const moveUploadedImage = (idx, dir) => {
    const target = idx + dir;
    if (target < 0 || target >= uploadedFiles.length) return;
    setUploadedFiles((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const handleAddImageUrl = () => {
    const clean = formState.imageUrlsText.trim();
    if (!clean) return;
    setUrlImages((prev) => [...prev, clean]);
    setFormState((p) => ({ ...p, imageUrlsText: '' }));
  };

  const generateAutoSku = () => {
    const prefix = (formState.category || 'WM').slice(0, 3).toUpperCase().replace(/[^A-Z]/g, 'W');
    const code = Math.random().toString(36).substring(2, 6).toUpperCase();
    setFormState((p) => ({ ...p, sku: `WM-${prefix}-${code}` }));
  };

  const submitProduct = async (approvalStatus) => {
    if (!formState.name.trim() || !formState.sku.trim()) {
      notify('Product name and SKU are required.');
      return;
    }
    setSavingProduct(true);
    try {
      const pickupLocation = {
        state: activeStore?.address?.state || '',
        city: formState.pickupCity.trim() || activeStore?.address?.city || '',
        area: formState.pickupLocality.trim() || activeStore?.address?.area || activeStore?.address?.line1 || '',
        pincode: formState.pickupPincode.trim() || activeStore?.address?.pincode || '',
        address: activeStore?.address?.line1 || '',
      };
      const deliveryPreferences = {
        sellerPickupAvailable: formState.sellerPickupAvailable,
        customerPickupAvailable: formState.customerPickupAvailable,
        platformDeliveryAvailable: formState.platformDeliveryAvailable,
        fragile: formState.fragile,
      };

      if (uploadedFiles.length > 0) {
        const fd = new FormData();
        fd.append('name', formState.name.trim());
        fd.append('description', formState.description.trim());
        fd.append('category', formState.category);
        fd.append('subcategory', formState.subcategory.trim());
        fd.append('brand', formState.brand.trim() || 'WayneMart');
        fd.append('modelName', formState.modelName.trim());
        fd.append('sku', formState.sku.trim());
        fd.append('condition', formState.condition);
        fd.append('productType', formState.productType);
        fd.append('defectNotes', formState.defectNotes.trim());
        fd.append('sellingPrice', String(formState.sellingPrice));
        fd.append('mrp', String(formState.mrp));
        fd.append('minNegotiablePrice', String(formState.minNegotiablePrice || 0));
        fd.append('acceptOffers', String(formState.acceptOffers));
        fd.append('gstPercent', String(formState.gstPercent));
        fd.append('availableStock', String(formState.availableStock));
        fd.append('minStockAlert', String(formState.minStockAlert));
        fd.append('unitLabel', formState.unitLabel.trim());
        fd.append('weightGrams', String(formState.weightGrams));
        fd.append('videoUrl', formState.videoUrl.trim());
        fd.append('approvalStatus', approvalStatus);
        fd.append('specifications', JSON.stringify(specsState));
        fd.append('pickupLocation', JSON.stringify(pickupLocation));
        fd.append('deliveryPreferences', JSON.stringify(deliveryPreferences));
        if (urlImages.length > 0) {
          fd.append('images', urlImages.join(','));
        }
        uploadedFiles.forEach((item) => fd.append('images', item.file));
        await api.post(`/seller/products?storeId=${activeStoreId}`, fd);
      } else {
        await api.post(`/seller/products?storeId=${activeStoreId}`, {
          name: formState.name.trim(),
          description: formState.description.trim(),
          category: formState.category,
          subcategory: formState.subcategory.trim(),
          brand: formState.brand.trim() || 'WayneMart',
          modelName: formState.modelName.trim(),
          sku: formState.sku.trim(),
          condition: formState.condition,
          productType: formState.productType,
          defectNotes: formState.defectNotes.trim(),
          sellingPrice: formState.sellingPrice,
          mrp: formState.mrp,
          minNegotiablePrice: formState.minNegotiablePrice || 0,
          acceptOffers: formState.acceptOffers,
          gstPercent: formState.gstPercent,
          availableStock: formState.availableStock,
          minStockAlert: formState.minStockAlert,
          unitLabel: formState.unitLabel.trim(),
          weightGrams: formState.weightGrams,
          videoUrl: formState.videoUrl.trim(),
          approvalStatus,
          specifications: specsState,
          pickupLocation,
          deliveryPreferences,
          images: urlImages,
        });
      }

      setFormState(EMPTY_PRODUCT_FORM);
      setSpecsState({});
      setUploadedFiles([]);
      setUrlImages([]);
      notify(
        approvalStatus === 'DRAFT'
          ? 'Product saved as Draft!'
          : 'Product submitted successfully. Waiting for Admin approval.'
      );
      await loadSellerData();
      setTab('my-products');
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to save product');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleSaveEditProduct = async (e) => {
    e.preventDefault();
    if (!editProductModal) return;
    try {
      const wasDraftOrRejected = ['DRAFT', 'REJECTED'].includes(editProductModal.approvalStatus);
      const res = await api.patch(`/seller/products/${editProductModal._id}?storeId=${activeStoreId}`, {
        name: editProductModal.name,
        category: editProductModal.category,
        sellingPrice: editProductModal.sellingPrice,
        mrp: editProductModal.mrp,
        availableStock: editProductModal.availableStock,
        minStockAlert: editProductModal.minStockAlert,
        unitLabel: editProductModal.unitLabel,
        description: editProductModal.description,
        ...(wasDraftOrRejected ? { submitForApproval: true } : {}),
      });
      notify(res.data?.message || 'Product updated cleanly!');
      setEditProductModal(null);
      await loadSellerData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Failed to update product');
    }
  };

  const handleDuplicateProduct = async (p) => {
    try {
      await api.post(`/seller/products?storeId=${activeStoreId}`, {
        name: `${p.name} (Copy)`,
        category: p.category,
        brand: p.brand || 'WayneMart',
        sku: `${p.sku}-${Date.now().toString().slice(-3)}`,
        sellingPrice: p.sellingPrice,
        mrp: p.mrp,
        availableStock: p.availableStock,
        minStockAlert: p.minStockAlert,
        unitLabel: p.unitLabel,
        description: p.description,
        images: p.images,
        approvalStatus: 'DRAFT',
      });
      notify('Duplicated product into Drafts');
      await loadSellerData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Duplicate failed');
    }
  };

  const handleToggleProductPause = async (p) => {
    try {
      if (p.approvalStatus !== 'APPROVED') {
        notify('Only Admin-approved listings can toggle storefront availability.');
        return;
      }
      const nextAvail = !p.isAvailable;
      await api.patch(`/seller/products/${p._id}?storeId=${activeStoreId}`, {
        isAvailable: nextAvail,
      });
      notify(nextAvail ? `${p.name} is now active on Storefront` : `${p.name} temporarily paused`);
      await loadSellerData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Action failed');
    }
  };

  const handleConfirmDeleteProduct = async () => {
    if (!deleteConfirmProduct) return;
    try {
      await api.delete(`/seller/products/${deleteConfirmProduct._id}?storeId=${activeStoreId}`);
      notify(`Deleted ${deleteConfirmProduct.name}`);
      setDeleteConfirmProduct(null);
      await loadSellerData();
    } catch (err) {
      notify(err?.response?.data?.message || 'Delete failed');
    }
  };

  const handleBulkImport = async () => {
    try {
      const res = await api.post(`/seller/products/bulk-import?storeId=${activeStoreId}`, { csvText: csvBulk });
      notify(res.data.message);
      await loadSellerData();
    } catch (err) {
      notify(err?.response?.data?.message || 'CSV import failed');
    }
  };

  const handleAdjustStock = async (productId, delta, actionType = 'MANUAL_ADJUSTMENT') => {
    await api.post(`/seller/inventory/adjust?storeId=${activeStoreId}`, {
      productId,
      delta,
      actionType,
      reason: delta > 0 ? 'Seller restock' : 'Seller manual adjustment',
    });
    notify('Inventory updated atomically');
    await loadSellerData();
  };

  const handleTogglePause = async (store) => {
    await api.patch(`/seller/stores/settings?storeId=${store._id}`, { isPaused: !store.isPaused });
    notify(store.isPaused ? 'Store resumed for customer orders' : 'Store temporarily paused');
    await loadSellerData();
  };

  const handleSaveStoreSettings = async (e) => {
    e.preventDefault();
    if (!activeStoreId) return;
    await api.patch(`/seller/stores/settings?storeId=${activeStoreId}`, storeSettingsForm);
    notify('Store operating parameters updated');
    await loadSellerData();
  };

  const handleUpdateStoreAddress = async (e) => {
    e.preventDefault();
    if (!activeStoreId) return;
    if (
      !storeAddressForm.shopNumber.trim() ||
      !storeAddressForm.street.trim() ||
      !storeAddressForm.area.trim() ||
      !storeAddressForm.city.trim() ||
      !storeAddressForm.state.trim() ||
      !/^\d{6}$/.test(storeAddressForm.pincode.trim()) ||
      storeAddressForm.lat === null || storeAddressForm.lng === null ||
      !Number.isFinite(Number(storeAddressForm.lat)) || !Number.isFinite(Number(storeAddressForm.lng))
    ) {
      notify('Please complete the address, 6-digit PIN code, and actual store GPS pin.');
      return;
    }
    try {
      if (correctionDocuments.identityDocument || correctionDocuments.businessDocument) {
        const files = new FormData();
        if (correctionDocuments.identityDocument) files.append('identityDocument', correctionDocuments.identityDocument);
        if (correctionDocuments.businessDocument) files.append('businessDocument', correctionDocuments.businessDocument);
        await api.patch(`/seller/stores/application-documents?storeId=${activeStoreId}`, files);
      }
      const res = await api.patch(`/seller/stores/address?storeId=${activeStoreId}`, {
        name: storeAddressForm.name.trim(),
        ownerDetails: {
          fullName: storeAddressForm.ownerName.trim(),
          phone: storeAddressForm.storePhone.trim(),
        },
        address: {
          shopNumber: storeAddressForm.shopNumber.trim(),
          street: storeAddressForm.street.trim(),
          area: storeAddressForm.area.trim(),
          landmark: storeAddressForm.landmark.trim(),
          city: storeAddressForm.city.trim(),
          state: storeAddressForm.state.trim(),
          pincode: storeAddressForm.pincode.trim(),
        },
        lat: storeAddressForm.lat,
        lng: storeAddressForm.lng,
      });
      notify(res.data.message || 'Store address updated');
      setCorrectionDocuments({ identityDocument: null, businessDocument: null });
      if (['CORRECTION_REQUESTED', 'REJECTED'].includes(user?.sellerApprovalStatus)) setUser((current) => ({ ...current, sellerApprovalStatus: 'PENDING_APPROVAL', sellerApprovalReason: '' }));
      await loadSellerData(activeStoreId);
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not update store address');
    }
  };

  const handleRegisterStore = async (e) => {
    e.preventDefault();
    if (
      !storeReg.name.trim() ||
      !storeReg.shopNumber.trim() ||
      !storeReg.street.trim() ||
      !storeReg.area.trim() ||
      !storeReg.city.trim() ||
      !storeReg.state.trim() ||
      !/^\d{6}$/.test(storeReg.pincode.trim())
    ) {
      notify('Please fill complete business address details including 6-digit PIN Code.');
      return;
    }
    try {
      await api.post('/seller/stores/register', {
        name: storeReg.name.trim(),
        storeCategory: storeReg.storeCategory,
        ownerDetails: {
          fullName: storeReg.ownerName.trim() || user?.name,
          phone: storeReg.storePhone.trim() || user?.phone,
          email: user?.email,
        },
        address: {
          shopNumber: storeReg.shopNumber.trim(),
          street: storeReg.street.trim(),
          area: storeReg.area.trim(),
          landmark: storeReg.landmark.trim(),
          city: storeReg.city.trim(),
          state: storeReg.state.trim(),
          pincode: storeReg.pincode.trim(),
        },
        ...(storeReg.lat !== null && storeReg.lng !== null ? { lat: storeReg.lat, lng: storeReg.lng } : {}),
        documents: { gstNumber: storeReg.gstNumber, fssaiLicense: storeReg.fssaiLicense },
        bankDetails: { accountNumber: storeReg.accountNumber, ifscCode: storeReg.ifscCode },
      });
      setStoreReg({
        name: '',
        ownerName: '',
        storePhone: '',
        storeCategory: 'Multi-Category',
        shopNumber: '',
        street: '',
        area: '',
        landmark: '',
        city: '',
        state: '',
        pincode: '',
        lat: null,
        lng: null,
        gstNumber: '',
        fssaiLicense: '',
        accountNumber: '',
        ifscCode: '',
      });
      notify('Store submitted for Admin approval!');
      await loadSellerData();
      setTab('overview');
    } catch (err) {
      notify(err?.response?.data?.message || 'Store submission failed');
    }
  };

  const handleRaiseTicket = async (e) => {
    e.preventDefault();
    await api.post('/support/tickets', supportForm);
    setSupportForm({ subject: '', category: 'SELLER_DISPUTE', description: '' });
    notify('Seller support ticket submitted!');
    await loadSellerData();
  };

  const downloadCsvReport = async () => {
    const token = localStorage.getItem('waynemart_seller_token');
    const res = await fetch(`${API_BASE}/seller/stores/reports?storeId=${activeStoreId}&format=csv`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const text = await res.text();
    const blob = new Blob([text], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'waynemart-seller-report.csv';
    a.click();
  };

  const activeStore = stores.find((s) => s._id === activeStoreId) || stores[0];
  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase();
    return products
      .filter((p) => {
        const st = p.approvalStatus || 'PENDING';
        if (prodStatusFilter === 'PENDING') {
          if (!['PENDING', 'PENDING_APPROVAL'].includes(st)) return false;
        } else if (prodStatusFilter === 'PUBLISHED') {
          if (!(st === 'APPROVED' && p.isPublished)) return false;
        } else if (prodStatusFilter !== 'ALL' && st !== prodStatusFilter) {
          return false;
        }
        if (prodCategoryFilter !== 'ALL' && p.category !== prodCategoryFilter) return false;
        if (q && !p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        if (prodSort === 'price_asc') return a.sellingPrice - b.sellingPrice;
        if (prodSort === 'price_desc') return b.sellingPrice - a.sellingPrice;
        if (prodSort === 'stock_low') return a.availableStock - b.availableStock;
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      });
  }, [products, prodSearch, prodStatusFilter, prodCategoryFilter, prodSort]);

  const activeLiveDelivery = liveDeliveries.find((d) => d.orderId === selectedLiveOrderId) || liveDeliveries[0] || null;
  const showDashboardSkeleton = useDelayedLoading(loadingDashboard, stores.length > 0 && Boolean(inventoryData), 120);
  const computedDiscount = formState.mrp > formState.sellingPrice && formState.mrp > 0
    ? Math.round(((formState.mrp - formState.sellingPrice) / formState.mrp) * 100)
    : 0;

  if (checkingSession && !user) {
    return (
      <div className="min-h-screen p-4 sm:p-8 max-w-6xl mx-auto">
        <SellerDashboardSkeleton />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="themed-card rounded-[32px] max-w-md w-full overflow-hidden">
          <div className="p-6 text-white flex items-center justify-between" style={{ backgroundColor: 'var(--bg-nav)' }}>
            <div>
              <div className="font-editorial text-3xl font-bold">WayneMart Seller Studio</div>
              <p className="text-xs opacity-75">Seeded Seller: seller@waynemart.com / Password@123</p>
            </div>
            <a
            href={CUSTOMER_PORTAL_URL}
            className="hidden sm:inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold bg-white/15 hover:bg-white/25"
          >
            Storefront ↗
          </a>
          <ThemeSwitcher />
          </div>
          <form onSubmit={handleAuth} className="p-6 space-y-3.5">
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
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                <input required placeholder="Owner Full Name *" value={authForm.name} onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })} className="w-full px-4 py-2 rounded-xl text-xs border" />
                <input required placeholder="Store Phone / Mobile *" value={authForm.phone} onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value })} className="w-full px-4 py-2 rounded-xl text-xs border" />
                <input required placeholder="Store / Business Name *" value={authForm.storeName} onChange={(e) => setAuthForm({ ...authForm, storeName: e.target.value })} className="w-full px-4 py-2 rounded-xl text-xs border" />
                <select value={authForm.storeCategory} onChange={(e) => setAuthForm({ ...authForm, storeCategory: e.target.value })} className="w-full px-3 py-2 rounded-xl text-xs border">
                  {['Multi-Category', ...ALL_CATEGORIES].map((c) => <option key={c}>{c}</option>)}
                </select>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input required placeholder="Shop / Building No. *" value={authForm.shopNumber} onChange={(e) => setAuthForm({ ...authForm, shopNumber: e.target.value })} className="px-3 py-2 rounded-xl text-xs border" />
                  <input required placeholder="Street *" value={authForm.street} onChange={(e) => setAuthForm({ ...authForm, street: e.target.value })} className="px-3 py-2 rounded-xl text-xs border" />
                  <input required placeholder="Area / Locality *" value={authForm.area} onChange={(e) => setAuthForm({ ...authForm, area: e.target.value })} className="px-3 py-2 rounded-xl text-xs border" />
                  <input placeholder="Landmark" value={authForm.landmark} onChange={(e) => setAuthForm({ ...authForm, landmark: e.target.value })} className="px-3 py-2 rounded-xl text-xs border" />
                  <input required placeholder="City *" value={authForm.city} onChange={(e) => setAuthForm({ ...authForm, city: e.target.value })} className="px-3 py-2 rounded-xl text-xs border" />
                  <input required placeholder="State *" value={authForm.state} onChange={(e) => setAuthForm({ ...authForm, state: e.target.value })} className="px-3 py-2 rounded-xl text-xs border" />
                </div>
                <input required maxLength={6} placeholder="6-Digit PIN Code *" value={authForm.pincode} onChange={(e) => setAuthForm({ ...authForm, pincode: e.target.value.replace(/\D/g, '') })} className="w-full px-3 py-2 rounded-xl text-xs border" />
                <label className="block text-xs font-semibold">Identity document *<input required type="file" accept=".pdf,image/jpeg,image/png,image/webp" onChange={(e) => setAuthForm({ ...authForm, identityDocument: e.target.files?.[0] || null })} className="block w-full mt-1 text-xs" /></label>
                <label className="block text-xs font-semibold">Business registration document *<input required type="file" accept=".pdf,image/jpeg,image/png,image/webp" onChange={(e) => setAuthForm({ ...authForm, businessDocument: e.target.files?.[0] || null })} className="block w-full mt-1 text-xs" /></label>
                <Suspense fallback={<SkeletonBox className="h-32 w-full rounded-2xl" />}>
                  <AddressMapPicker
                    compact
                    heightClass="h-32"
                    lat={authForm.lat}
                    lng={authForm.lng}
                    onChangeCoordinates={(nextLat, nextLng) => setAuthForm((prev) => ({ ...prev, lat: nextLat, lng: nextLng }))}
                    onReverseGeocoded={(geo) =>
                      setAuthForm((prev) => ({
                        ...prev,
                        shopNumber: prev.shopNumber || geo.shopNumber || '',
                        street: prev.street || geo.street || '',
                        area: prev.area || geo.area || '',
                        city: geo.city || prev.city,
                        state: geo.state || prev.state,
                        pincode: geo.pincode || prev.pincode,
                      }))
                    }
                  />
                </Suspense>
              </div>
            )}
            <input required type="email" placeholder="Seller Email" value={authForm.email} onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })} className="w-full px-4 py-2.5 rounded-2xl text-xs border" />
            <input required type="password" placeholder="Password" value={authForm.password} onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })} className="w-full px-4 py-2.5 rounded-2xl text-xs border" />
            <button type="submit" className="w-full py-3 rounded-full text-xs font-extrabold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
              {authMode === 'login' ? 'Sign In to Seller Studio' : 'Register Seller Account'}
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  if (user?.role === 'SELLER' && user.sellerApprovalStatus && user.sellerApprovalStatus !== 'APPROVED') {
    const correction = user.sellerApprovalStatus === 'CORRECTION_REQUESTED';
    const rejected = user.sellerApprovalStatus === 'REJECTED';
    return <div className="min-h-screen flex items-center justify-center p-4" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      <section className="themed-card rounded-3xl p-6 sm:p-8 max-w-2xl w-full space-y-4">
        <h1 className="font-editorial text-3xl font-bold">Seller application {rejected ? 'rejected' : correction ? 'needs correction' : 'pending'}</h1>
        <p className="text-sm">{rejected ? 'Your seller application was rejected.' : correction ? 'Admin requested updates. Correct your store details below and submit again.' : 'Your registration is submitted and waiting for Admin approval.'}</p>
        {user.sellerApprovalReason && <p className="rounded-xl bg-amber-100 text-amber-950 p-3 text-sm">Admin note: {user.sellerApprovalReason}</p>}
        {correction && activeStoreId && <form onSubmit={handleUpdateStoreAddress} className="space-y-3">
          <input required value={storeAddressForm.name} onChange={e=>setStoreAddressForm(v=>({...v,name:e.target.value}))} placeholder="Store name" className="w-full px-3 py-2 rounded-xl border text-sm" />
          <div className="grid sm:grid-cols-2 gap-2">{[['shopNumber','Shop / Building'],['street','Street'],['area','Area'],['landmark','Landmark'],['city','City'],['state','State'],['pincode','PIN code']].map(([key,label])=><input key={key} required={key!=='landmark'} value={storeAddressForm[key]} onChange={e=>setStoreAddressForm(v=>({...v,[key]:e.target.value}))} placeholder={label} className="px-3 py-2 rounded-xl border text-sm" />)}</div>
          <AddressMapPicker compact heightClass="h-48" lat={storeAddressForm.lat} lng={storeAddressForm.lng} onChangeCoordinates={(lat,lng)=>setStoreAddressForm(v=>({...v,lat,lng}))} />
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="text-xs font-semibold">Replace identity document (optional)<input type="file" accept=".pdf,image/jpeg,image/png,image/webp" onChange={e=>setCorrectionDocuments(v=>({...v,identityDocument:e.target.files?.[0]||null}))} className="block w-full mt-1" /></label>
            <label className="text-xs font-semibold">Replace business document (optional)<input type="file" accept=".pdf,image/jpeg,image/png,image/webp" onChange={e=>setCorrectionDocuments(v=>({...v,businessDocument:e.target.files?.[0]||null}))} className="block w-full mt-1" /></label>
          </div>
          <button className="px-5 py-2 rounded-full text-sm font-bold text-white" style={{backgroundColor:'var(--bg-noir)'}}>Update application</button>
        </form>}
        <button onClick={handleLogout} className="px-5 py-2 rounded-full text-sm font-bold border">Sign out</button>
      </section>
    </div>;
  }

  const navItems = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'orders', label: 'Orders', icon: ClipboardList, badge: Number(kpis.pendingOrders || 0) || undefined },
    { id: 'live-tracking', label: 'Live Tracking', icon: Navigation, badge: liveStats.activeDeliveries || undefined },
    { id: 'my-products', label: 'My Products', icon: Package },
    { id: 'add-product', label: 'Add New Product', icon: Plus },
    { id: 'inventory', label: 'Inventory & WMS', icon: Boxes },
    { id: 'reports', label: 'Payments & Reports', icon: Download },
    { id: 'store-settings', label: 'Store & Branches', icon: Settings },
    { id: 'support', label: 'Help & Support', icon: HelpCircle },
  ];

  const activeSpecFields = SPEC_TEMPLATES[formState.category] || ['Origin / Pack', 'Shelf Life'];

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 px-3 sm:px-4 py-2.5 lg:py-0 lg:h-14 flex flex-wrap items-center justify-between gap-2 sm:gap-3 text-white shadow-lg" style={{ backgroundColor: 'var(--bg-nav)' }}>
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            onClick={() => setMobileNavOpen((v) => !v)}
            className="lg:hidden w-9 h-9 rounded-full bg-white/15 flex items-center justify-center cursor-pointer shrink-0"
          >
            {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <button
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden lg:flex w-8 h-8 rounded-full bg-white/15 items-center justify-center cursor-pointer shrink-0"
            title="Toggle Sidebar"
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0"><Store className="w-4 h-4" /></div>
            <div className="min-w-0">
              <div className="font-editorial text-base sm:text-lg font-bold leading-none truncate">WAYNEMART SELLER</div>
              <div className="text-[10px] opacity-75 truncate">{activeStore?.name || 'Store Onboarding'}</div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {stores.length > 0 && (
            <select
              value={activeStoreId}
              onChange={(e) => {
                setActiveStoreId(e.target.value);
                loadSellerData(e.target.value);
              }}
              className="max-w-[130px] sm:max-w-[220px] truncate px-2.5 sm:px-3 py-1 rounded-full text-xs font-bold text-black bg-white/95 outline-none"
            >
              {stores.map((s) => (
                <option key={s._id} value={s._id}>{s.name} ({s.status})</option>
              ))}
            </select>
          )}
          <a
            href={CUSTOMER_PORTAL_URL}
            className="hidden sm:inline-flex items-center px-3 py-1 rounded-full text-[11px] font-bold bg-white/15 hover:bg-white/25"
          >
            Storefront ↗
          </a>
          <PanelNotificationBell
            open={notifOpen}
            onToggle={() => setNotifOpen((v) => !v)}
            onClose={() => setNotifOpen(false)}
            notifications={notifications}
            unreadCount={unreadNotifs}
            onMarkRead={handleMarkNotifRead}
            onMarkAllRead={() => handleMarkNotifRead('all')}
            onSelectNotification={(n) => {
              setNotifOpen(false);
              const t = String(n?.eventType || '').toUpperCase();
              if (t.includes('PRODUCT')) setTab('products');
              else if (t.includes('STORE') || t.includes('APPROV')) setTab('store-settings');
              else setTab('orders');
            }}
            subtitle="Live store orders & approvals"
          />
          <ThemeSwitcher />
          <button
            onClick={handleLogout}
            className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center cursor-pointer"
            title="Logout"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      <PanelToast message={toast} onDismiss={() => setToast('')} />

      <div className="flex-1 flex items-start">
        <aside
          className={`hidden lg:flex lg:flex-col lg:sticky lg:top-14 lg:h-[calc(100vh-3.5rem)] lg:self-start overflow-y-auto shrink-0 border-r transition-all duration-300 ${sidebarCollapsed ? 'w-20' : 'w-64'}`}
          style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="p-3 space-y-1 flex-1 overflow-y-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className="w-full px-3.5 py-2.5 rounded-2xl text-xs font-bold flex items-center justify-between transition-all cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--bg-accent)' : 'transparent',
                    color: active ? '#fff' : 'var(--text-primary)',
                  }}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    {!sidebarCollapsed && <span>{item.label}</span>}
                  </span>
                  {!sidebarCollapsed && item.badge ? (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-300 text-black">
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
          {!sidebarCollapsed && activeStore && (
            <div className="mt-auto p-3 border-t text-[11px]" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="font-bold truncate">{activeStore.name}</div>
              <div className="opacity-70">{activeStore.status} · {activeStore.isOpen ? 'Store Open' : 'Store Closed'}</div>
            </div>
          )}
        </aside>

        {mobileNavOpen && (
          <div className="lg:hidden fixed inset-0 top-14 z-40 bg-black/45" onClick={() => setMobileNavOpen(false)}>
            <div className="w-64 max-w-[82vw] h-full p-4 space-y-1.5 overflow-y-auto" style={{ backgroundColor: 'var(--bg-card)' }} onClick={(e) => e.stopPropagation()}>
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between cursor-pointer"
                    style={{
                      backgroundColor: tab === item.id ? 'var(--bg-accent)' : 'var(--bg-elevated)',
                      color: tab === item.id ? '#fff' : 'var(--text-primary)',
                    }}
                  >
                    <span className="flex items-center gap-2"><Icon className="w-4 h-4" /> {item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 space-y-6 max-w-7xl mx-auto w-full pb-16">
          {loadError && <ApiErrorBanner message={loadError} onRetry={() => loadSellerData()} />}
          {(showDashboardSkeleton || (loadingDashboard && stores.length === 0)) ? (
            <SellerDashboardSkeleton />
          ) : (
            <>
              {activeStore && (
            <div className="themed-card rounded-[24px] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  className="px-3 py-1 rounded-full text-[11px] font-bold text-white"
                  style={{ backgroundColor: activeStore.status === 'ACTIVE' ? 'var(--botanical)' : '#b45309' }}
                >
                  {activeStore.status}
                </span>
                <span className="text-xs font-semibold">
                  {activeStore.address.line1}, {activeStore.address.city} • Prep: {activeStore.prepTimeMinutes}m • Service Radius: {activeStore.serviceRadiusKm} km
                </span>
              </div>
              {activeStore.status === 'ACTIVE' ? (
                <button
                  onClick={() => handleTogglePause(activeStore)}
                  className="px-4 py-1.5 rounded-full text-xs font-bold text-white flex items-center gap-1.5 border-0 cursor-pointer hover:opacity-90"
                  style={{ backgroundColor: 'var(--bg-noir)', color: '#fff' }}
                >
                  {activeStore.isPaused ? <PlayCircle className="w-4 h-4 text-white" /> : <PauseCircle className="w-4 h-4 text-white" />}
                  {activeStore.isPaused ? 'Resume Orders' : 'Pause Temporarily'}
                </button>
              ) : (
                <div className="w-full mt-1 px-4 py-2.5 rounded-2xl bg-amber-100 text-amber-950 text-xs font-semibold flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Store Status: <strong>{activeStore.status}</strong>. Adding products, updating inventory, and fulfilling orders are restricted until Admin approval.
                    {activeStore.rejectionReason ? ` Reason: ${activeStore.rejectionReason}` : ''}
                  </span>
                </div>
              )}
            </div>
          )}

          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Total Products', val: products.length },
                  { label: 'Published Live', val: productCounts.published || products.filter((p) => p.approvalStatus === 'APPROVED' && p.isPublished).length },
                  { label: 'Pending Admin Approval', val: productCounts.pending || products.filter((p) => ['PENDING', 'PENDING_APPROVAL', 'DRAFT'].includes(p.approvalStatus || '')).length },
                  { label: 'Rejected Products', val: productCounts.rejected || products.filter((p) => p.approvalStatus === 'REJECTED').length },
                  { label: 'Total Orders', val: kpis.totalOrders ?? 0 },
                  { label: 'Pending Orders', val: kpis.pendingOrders ?? 0 },
                  { label: 'Completed Orders', val: kpis.completedOrders ?? 0 },
                  { label: 'Seller Net Revenue', val: `₹${kpis.revenue ?? 0}` },
                  { label: 'Inventory Valuation', val: `₹${inventoryData?.totalValuation ?? 0}` },
                ].map((card) => (
                  <motion.div key={card.label} whileHover={{ y: -3 }} className="themed-card rounded-[24px] p-5">
                    <div className="text-xs font-semibold opacity-70">{card.label}</div>
                    <div className="text-2xl sm:text-3xl font-extrabold mt-1">{card.val}</div>
                  </motion.div>
                ))}
              </div>

              <div className="grid lg:grid-cols-2 gap-5">
                <div className="themed-card rounded-[28px] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-editorial text-2xl font-bold">Top Performing SKUs</h3>
                    <button onClick={() => setTab('add-product')} className="px-3 py-1 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-accent)' }}>
                      + Add Product
                    </button>
                  </div>
                  {(reports?.productWiseSales || []).slice(0, 5).map((item) => (
                    <div key={item.sku} className="space-y-1 text-xs">
                      <div className="flex justify-between font-bold">
                        <span>{item.name} ({item.qty} sold)</span>
                        <span>₹{item.revenue}</span>
                      </div>
                      <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-pill-soft)' }}>
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, Math.max(12, Math.round((item.revenue / Math.max(1, reports?.summary.grossSales || 1)) * 100)))}%`,
                            backgroundColor: 'var(--botanical)',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                  {(!reports || reports.productWiseSales.length === 0) && (
                    <p className="text-xs opacity-65">Product revenue trends appear automatically once orders flow in.</p>
                  )}
                </div>

                <div className="themed-card rounded-[28px] p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-editorial text-2xl font-bold">Quick Actions &amp; Alerts</h3>
                    <button onClick={() => setTab('live-tracking')} className="px-3 py-1 rounded-full text-xs font-bold border cursor-pointer">
                      Live Dispatch Map
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <button onClick={() => setTab('orders')} className="p-3 rounded-2xl text-left border cursor-pointer" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <div className="font-bold">Incoming Orders</div>
                      <div className="opacity-70">{kpis.pendingOrders ?? 0} awaiting action</div>
                    </button>
                    <button onClick={() => setTab('inventory')} className="p-3 rounded-2xl text-left border cursor-pointer" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <div className="font-bold text-amber-800">Low Stock SKUs</div>
                      <div className="opacity-70">{kpis.lowStockProducts ?? 0} need restock</div>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'orders' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-3xl font-bold">Incoming &amp; Fulfilment Orders</h2>
                <button onClick={() => setTab('live-tracking')} className="px-4 py-2 rounded-full text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
                  <Navigation className="w-3.5 h-3.5 text-emerald-400" /> Open Live Rider Map
                </button>
              </div>
              {orders.length === 0 ? (
                <div className="themed-card rounded-[26px] p-8 text-center text-sm opacity-70">No orders in this store yet.</div>
              ) : (
                orders.map((ord) => (
                  <div key={ord._id} className="themed-card rounded-[26px] p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-extrabold text-base">#{ord.orderNumber}</span>
                          <span className="px-3 py-0.5 rounded-full text-[11px] font-bold text-white" style={{ backgroundColor: 'var(--bg-accent)' }}>
                            {ord.status}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold border" style={{ borderColor: 'var(--border-subtle)' }}>
                            Vehicle: {ord.preferredVehicleType || 'ANY'}
                          </span>
                          {ord.pickupOtp && (
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900">
                              Pickup OTP: {ord.pickupOtp}
                            </span>
                          )}
                        </div>
                        <p className="text-xs opacity-70 mt-1">
                          Fulfilment: {ord.fulfilmentStage} • Dispatch: {ord.dispatchStatus} • {ord.paymentMethod} • Payable ₹{ord.priceSnapshot?.sellerPayable}
                        </p>
                        {['UNASSIGNED_QUEUE', 'FAILED'].includes(ord.dispatchStatus) && (
                          <p className="mt-2 text-xs font-bold text-amber-800" role="status">
                            NO DELIVERY PARTNER AVAILABLE — retry the 10 KM search when a rider becomes available.
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {ord.status === 'PLACED' && (
                          <>
                            <button onClick={() => handleOrderStatus(ord._id, 'ACCEPTED')} className="px-3.5 py-1.5 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--botanical)' }}>
                              Accept Order
                            </button>
                            <button
                              onClick={() => {
                                setRejectModalOrder(ord);
                                setRejectReason('Item temporarily out of stock');
                              }}
                              className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-red-100 text-red-800 cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {ord.status === 'ACCEPTED' && (
                          <button onClick={() => handleOrderStatus(ord._id, 'PREPARING')} className="px-3.5 py-1.5 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-accent)' }}>
                            Start Preparing
                          </button>
                        )}
                        {ord.status === 'PREPARING' && (
                          <button onClick={() => handleOrderStatus(ord._id, 'PACKED')} className="px-3.5 py-1.5 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-accent)' }}>
                            Mark Packed
                          </button>
                        )}
                        {ord.status === 'PACKED' && (
                          <button onClick={() => handleOrderStatus(ord._id, 'READY_FOR_PICKUP')} className="px-4 py-1.5 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
                            Dispatch Order (10 KM Auto)
                          </button>
                        )}
                        {ord.status === 'READY_FOR_PICKUP' && !ord.deliveryPartner && (
                          <button onClick={() => handleRetryDispatch(ord._id)} className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 flex items-center gap-1 cursor-pointer">
                            <RefreshCw className="w-3.5 h-3.5" /> Dispatch / Retry 10KM Search
                          </button>
                        )}
                      </div>
                    </div>

                    {ord.deliveryPartner && (
                      <div className="text-xs px-3 py-2 rounded-xl flex items-center justify-between gap-2" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                        <span className="flex items-center gap-2">
                          <Truck className="w-4 h-4 text-emerald-700" />
                          Assigned Rider: <strong>{ord.deliveryPartner.fullName}</strong> ({ord.deliveryPartner.vehicleNumber})
                        </span>
                        <button
                          onClick={() => {
                            setSelectedLiveOrderId(ord._id);
                            setTab('live-tracking');
                          }}
                          className="text-xs font-bold underline cursor-pointer"
                        >
                          Track Rider →
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {ord.items.map((it) => (
                        <span key={it._id} className="px-3 py-1 rounded-full text-xs" style={{ backgroundColor: 'var(--bg-pill-soft)' }}>
                          {it.name} × {it.quantity}
                        </span>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'live-tracking' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-editorial text-3xl font-bold flex items-center gap-2">
                    <Navigation className="w-6 h-6 text-emerald-700" /> Seller Live Delivery Radar
                  </h2>
                  <p className="text-xs opacity-75">Monitor rider proximity to your store, pickup handover &amp; real-time customer delivery ETA</p>
                </div>
                <button
                  onClick={() => loadLiveDeliveries(activeStoreId)}
                  className="px-4 py-2 rounded-full text-xs font-bold border flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Sync GPS
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {[
                  { label: 'Active Pipeline', val: liveStats.activeDeliveries || 0 },
                  { label: '10KM Searching', val: liveStats.ridersSearching || 0 },
                  { label: 'Heading to Store', val: liveStats.headingToPickup || 0 },
                  { label: 'Out for Delivery', val: liveStats.inTransit || 0 },
                  { label: 'Completed', val: liveStats.completed || 0 },
                ].map((st) => (
                  <div key={st.label} className="themed-card rounded-2xl p-3.5">
                    <div className="text-[11px] font-semibold opacity-70">{st.label}</div>
                    <div className="text-2xl font-extrabold">{st.val}</div>
                  </div>
                ))}
              </div>

              {liveDeliveries.length === 0 ? (
                <div className="themed-card rounded-[28px] p-10 text-center text-sm opacity-75">
                  No orders in active delivery tracking right now.
                </div>
              ) : (
                <div className="grid lg:grid-cols-12 gap-5">
                  <div className="lg:col-span-5 space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                    {liveDeliveries.map((del) => {
                      const active = activeLiveDelivery?.orderId === del.orderId;
                      return (
                        <div
                          key={del.orderId}
                          onClick={() => setSelectedLiveOrderId(del.orderId)}
                          className="themed-card rounded-[22px] p-4 cursor-pointer space-y-2"
                          style={{
                            borderWidth: active ? '2px' : '1px',
                            borderColor: active ? 'var(--bg-accent)' : 'var(--border-subtle)',
                          }}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-extrabold text-sm">#{del.orderNumber}</span>
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold text-white" style={{ backgroundColor: del.isDelayed ? '#b45309' : 'var(--botanical)' }}>
                              {del.trackingPhase.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <div className="text-xs opacity-80">
                            {del.order.deliveryPartner ? (
                              <>
                                Rider: <strong>{del.order.deliveryPartner.fullName}</strong> ({del.order.deliveryPartner.vehicleNumber})
                              </>
                            ) : (
                              'Searching verified riders within 10 KM...'
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2 text-[11px] font-semibold">
                            {del.riderToStoreKm !== null && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                                {del.riderToStoreKm} km to Store
                                {del.riderToStoreEtaMin != null ? ` (${del.riderToStoreEtaMin} min)` : ''}
                              </span>
                            )}
                            {del.riderToCustomerKm !== null && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900">
                                {del.riderToCustomerKm} km to Drop
                                {del.riderToCustomerEtaMin != null ? ` (${del.riderToCustomerEtaMin} min)` : ''}
                              </span>
                            )}
                          </div>
                          {!del.order.deliveryPartner && del.status === 'READY_FOR_PICKUP' && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleRetryDispatch(del.orderId);
                              }}
                              className="px-3 py-1 rounded-full text-[11px] font-bold text-white cursor-pointer"
                              style={{ backgroundColor: 'var(--bg-noir)' }}
                            >
                              Retry 10 KM Dispatch
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="lg:col-span-7 themed-card rounded-[28px] p-5 space-y-4">
                    {activeLiveDelivery && (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="font-editorial text-2xl font-bold">
                              Order #{activeLiveDelivery.orderNumber}
                            </h3>
                            <p className="text-xs opacity-75">
                              {activeLiveDelivery.riderToStoreKm !== null
                                  ? `Rider is ${activeLiveDelivery.riderToStoreKm} km away from store${
                                      activeLiveDelivery.riderToStoreEtaMin != null
                                        ? ` (~${activeLiveDelivery.riderToStoreEtaMin} min)`
                                        : ''
                                    }`
                                : activeLiveDelivery.riderToCustomerKm !== null
                                  ? `${activeLiveDelivery.riderToCustomerKm} km remaining to customer${
                                      activeLiveDelivery.riderToCustomerEtaMin != null
                                        ? ` (~${activeLiveDelivery.riderToCustomerEtaMin} min)`
                                        : ''
                                    }`
                                : `Status: ${activeLiveDelivery.trackingPhase.replace(/_/g, ' ')}`}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            {activeLiveDelivery.riderLocation && activeLiveDelivery.status !== 'DELIVERED' && (
                              <span
                                className={`px-2.5 py-1 rounded-full font-bold ${
                                  activeLiveDelivery.staleGps ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'
                                }`}
                              >
                                {activeLiveDelivery.staleGps ? 'Stale GPS' : '● Live GPS'}
                                {activeLiveDelivery.lastLocationUpdatedAt
                                  ? ` · ${new Date(activeLiveDelivery.lastLocationUpdatedAt).toLocaleTimeString()}`
                                  : ''}
                              </span>
                            )}
                            {activeLiveDelivery.estimatedMinutes != null && (
                              <span className="px-3 py-1 rounded-full text-white font-bold" style={{ backgroundColor: 'var(--bg-noir)' }}>
                                ETA {activeLiveDelivery.estimatedMinutes} min
                              </span>
                            )}
                          </div>
                        </div>

                        <Suspense fallback={<SkeletonBox className="h-80 w-full rounded-[24px]" />}>
                          <LiveTrackingMap
                            storeLocation={activeLiveDelivery.storeLocation}
                            customerLocation={activeLiveDelivery.customerLocation}
                            riderLocation={activeLiveDelivery.riderLocation}
                            lastLocationUpdatedAt={activeLiveDelivery.lastLocationUpdatedAt}
                            routePolyline={activeLiveDelivery.routePolyline}
                            heightClass="h-80"
                          />
                        </Suspense>

                        {activeLiveDelivery.order.pickupOtp && (
                          <div className="p-3 rounded-2xl text-xs font-bold flex items-center justify-between" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                            <span>Verify Rider with Store Pickup OTP:</span>
                            <span className="text-base tracking-widest px-3 py-1 rounded-xl bg-amber-100 text-amber-900">
                              {activeLiveDelivery.order.pickupOtp}
                            </span>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'my-products' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-editorial text-3xl font-bold">My Store Products ({filteredProducts.length})</h2>
                <button onClick={() => setTab('add-product')} className="px-4 py-2 rounded-full text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
                  <Plus className="w-3.5 h-3.5" /> Add New Product
                </button>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { label: 'Pending Admin Approval', val: productCounts.pending || products.filter((p) => ['PENDING', 'PENDING_APPROVAL'].includes(p.approvalStatus)).length, bg: 'bg-amber-100 text-amber-950' },
                  { label: 'Approved & Published', val: productCounts.published || products.filter((p) => p.approvalStatus === 'APPROVED' && p.isPublished).length, bg: 'bg-emerald-100 text-emerald-950' },
                  { label: 'Rejected Listings', val: productCounts.rejected || products.filter((p) => p.approvalStatus === 'REJECTED').length, bg: 'bg-red-100 text-red-900' },
                  { label: 'Saved Drafts', val: productCounts.draft || products.filter((p) => p.approvalStatus === 'DRAFT').length, bg: 'bg-slate-200 text-slate-900' },
                ].map((s) => (
                  <div key={s.label} className={`rounded-[20px] p-3.5 ${s.bg}`}>
                    <div className="text-[11px] font-bold opacity-80">{s.label}</div>
                    <div className="text-xl font-extrabold">{s.val}</div>
                  </div>
                ))}
              </div>

              <div className="themed-card rounded-[24px] p-3.5 flex flex-wrap gap-2.5 items-center">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-full border flex-1 min-w-[160px] w-full sm:w-auto">
                  <Search className="w-3.5 h-3.5 opacity-60" />
                  <input
                    value={prodSearch}
                    onChange={(e) => setProdSearch(e.target.value)}
                    placeholder="Search by product title or SKU..."
                    className="bg-transparent text-xs outline-none flex-1"
                  />
                </div>
                <select value={prodCategoryFilter} onChange={(e) => setProdCategoryFilter(e.target.value)} className="px-3 py-1.5 rounded-full text-xs font-bold border">
                  <option value="ALL">All Categories</option>
                  {ALL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <select value={prodStatusFilter} onChange={(e) => setProdStatusFilter(e.target.value)} className="px-3 py-1.5 rounded-full text-xs font-bold border">
                  <option value="ALL">All Statuses</option>
                  <option value="PENDING">Pending Approval</option>
                  <option value="PUBLISHED">Approved &amp; Published</option>
                  <option value="REJECTED">Rejected</option>
                  <option value="DRAFT">Draft</option>
                  <option value="SUSPENDED">Suspended</option>
                </select>
                <select value={prodSort} onChange={(e) => setProdSort(e.target.value)} className="px-3 py-1.5 rounded-full text-xs font-bold border">
                  <option value="newest">Newest</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                  <option value="stock_low">Lowest Stock First</option>
                </select>
              </div>

              <div className="grid md:grid-cols-2 gap-3.5">
                {filteredProducts.map((p) => (
                  <div key={p._id} className="themed-card rounded-[24px] p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={resolveMediaUrl(p.images?.[0]) || 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=200&q=80'}
                        alt={p.name}
                        className="w-14 h-14 rounded-2xl object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold truncate">{p.name}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold ${
                              p.approvalStatus === 'APPROVED' && p.isPublished
                                ? 'bg-emerald-100 text-emerald-900'
                                : p.approvalStatus === 'REJECTED'
                                ? 'bg-red-100 text-red-900'
                                : ['PENDING', 'PENDING_APPROVAL'].includes(p.approvalStatus)
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-black/10'
                            }`}
                          >
                            {p.approvalStatus} • {p.isPublished ? 'PUBLISHED' : 'UNPUBLISHED'}
                          </span>
                        </div>
                        <div className="text-xs opacity-70 truncate">
                          {p.category} • SKU {p.sku} • ₹{p.sellingPrice} (MRP ₹{p.mrp})
                        </div>
                        <div className="text-[11px] font-semibold mt-0.5 flex flex-wrap items-center gap-2">
                          <span style={{ color: p.availableStock <= p.minStockAlert ? '#b45309' : 'var(--botanical)' }}>
                            Stock: {p.availableStock} {p.unitLabel}
                          </span>
                          {p.moderationReason && (
                            <span className="px-2 py-0.5 rounded-lg bg-red-50 text-red-800 border border-red-200">
                              Rejection Reason: {p.moderationReason}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                      <button onClick={() => handleAdjustStock(p._id, 10, 'RESTOCK')} title="Restock +10" className="px-2.5 py-1 rounded-full text-xs font-bold border cursor-pointer">
                        +10
                      </button>
                      <button onClick={() => setEditProductModal(p)} title="Edit" className="p-2 rounded-full border cursor-pointer">
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => handleDuplicateProduct(p)} title="Duplicate" className="p-2 rounded-full border cursor-pointer">
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleToggleProductPause(p)}
                        title={p.isAvailable ? 'Pause visibility' : 'Resume visibility'}
                        className="p-2 rounded-full border cursor-pointer"
                      >
                        {p.isAvailable ? <PauseCircle className="w-3.5 h-3.5 text-amber-700" /> : <PlayCircle className="w-3.5 h-3.5 text-emerald-700" />}
                      </button>
                      <button onClick={() => setDeleteConfirmProduct(p)} title="Delete" className="p-2 rounded-full border text-red-700 cursor-pointer">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'add-product' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-editorial text-3xl font-bold">Add New Product Listing</h2>
                  <p className="text-xs opacity-75">Category-dynamic specifications, multi-image gallery, pickup preferences &amp; draft preview</p>
                </div>
                <button type="button" onClick={() => setPreviewOpen(true)} className="px-4 py-2 rounded-full text-xs font-bold border flex items-center gap-1.5 cursor-pointer">
                  <Eye className="w-3.5 h-3.5" /> Preview Listing
                </button>
              </div>

              <div className="grid lg:grid-cols-12 gap-5">
                <div className="lg:col-span-8 space-y-5">
                  <section className="themed-card rounded-[26px] p-5 space-y-3">
                    <h3 className="font-bold text-sm uppercase tracking-wider opacity-75">A. Basic Product Information</h3>
                    <input required placeholder="Product Title *" value={formState.name} onChange={(e) => setFormState({ ...formState, name: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl text-xs border" />
                    <textarea placeholder="Detailed Description" value={formState.description} onChange={(e) => setFormState({ ...formState, description: e.target.value })} className="w-full px-3.5 py-2 rounded-xl text-xs border" rows={3} />
                    <div className="grid sm:grid-cols-3 gap-2.5">
                      <select value={formState.category} onChange={(e) => { setFormState({ ...formState, category: e.target.value }); setSpecsState({}); }} className="px-3 py-2 rounded-xl text-xs border">
                        {ALL_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                      </select>
                      <input placeholder="Subcategory" value={formState.subcategory} onChange={(e) => setFormState({ ...formState, subcategory: e.target.value })} className="px-3 py-2 rounded-xl text-xs border" />
                      <input placeholder="Brand" value={formState.brand} onChange={(e) => setFormState({ ...formState, brand: e.target.value })} className="px-3 py-2 rounded-xl text-xs border" />
                      <input placeholder="Model Name" value={formState.modelName} onChange={(e) => setFormState({ ...formState, modelName: e.target.value })} className="px-3 py-2 rounded-xl text-xs border" />
                      <div className="flex gap-1">
                        <input required placeholder="SKU *" value={formState.sku} onChange={(e) => setFormState({ ...formState, sku: e.target.value })} className="flex-1 min-w-0 px-3 py-2 rounded-xl text-xs border" />
                        <button type="button" onClick={generateAutoSku} className="px-2.5 py-1 rounded-xl text-[10px] font-bold border cursor-pointer">Auto</button>
                      </div>
                      <select value={formState.condition} onChange={(e) => setFormState({ ...formState, condition: e.target.value })} className="px-3 py-2 rounded-xl text-xs border">
                        {['Brand New', 'Like New', 'Excellent', 'Good', 'Fair', 'Refurbished', 'For Parts / Repair'].map((cond) => <option key={cond}>{cond}</option>)}
                      </select>
                    </div>
                  </section>

                  <section className="themed-card rounded-[26px] p-5 space-y-3">
                    <h3 className="font-bold text-sm uppercase tracking-wider opacity-75">B. Pricing &amp; C. Multi-Image Gallery</h3>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div>
                        <label className="text-[10px] font-bold opacity-70">Selling Price (₹)</label>
                        <input type="number" min={1} value={formState.sellingPrice} onChange={(e) => setFormState({ ...formState, sellingPrice: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl text-xs border" />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold opacity-70">MRP (₹)</label>
                        <input type="number" min={1} value={formState.mrp} onChange={(e) => setFormState({ ...formState, mrp: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl text-xs border" />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold opacity-70">Discount %</label>
                        <div className="px-3 py-2 rounded-xl text-xs font-extrabold bg-emerald-100 text-emerald-900">{computedDiscount}% OFF</div>
                      </div>
                      <div>
                        <label className="text-[10px] font-bold opacity-70">GST %</label>
                        <input type="number" min={0} max={28} value={formState.gstPercent} onChange={(e) => setFormState({ ...formState, gstPercent: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl text-xs border" />
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl border space-y-2.5" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
                          <ImagePlus className="w-3.5 h-3.5" /> Upload Product Images (Max 5)
                          <input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={handleSelectImageFiles} className="hidden" />
                        </label>
                        <div className="flex gap-1.5 flex-1 min-w-[200px]">
                          <input
                            placeholder="Or paste image URL..."
                            value={formState.imageUrlsText}
                            onChange={(e) => setFormState({ ...formState, imageUrlsText: e.target.value })}
                            className="flex-1 px-3 py-1.5 rounded-full text-xs border bg-white"
                          />
                          <button type="button" onClick={handleAddImageUrl} className="px-3 py-1.5 rounded-full text-xs font-bold border bg-white cursor-pointer">
                            Add URL
                          </button>
                        </div>
                      </div>

                      {(uploadedFiles.length > 0 || urlImages.length > 0) && (
                        <div className="flex flex-wrap gap-2.5">
                          {uploadedFiles.map((item, idx) => (
                            <div key={idx} className="relative w-20 h-20 rounded-xl overflow-hidden border">
                              <img src={item.previewUrl} alt="" className="w-full h-full object-cover" />
                              <div className="absolute inset-x-0 bottom-0 bg-black/70 text-white flex justify-around py-0.5 text-[10px]">
                                <button type="button" onClick={() => moveUploadedImage(idx, -1)} className="cursor-pointer">←</button>
                                <button type="button" onClick={() => setUploadedFiles((p) => p.filter((_, i) => i !== idx))} className="text-red-300 cursor-pointer">×</button>
                                <button type="button" onClick={() => moveUploadedImage(idx, 1)} className="cursor-pointer">→</button>
                              </div>
                            </div>
                          ))}
                          {urlImages.map((u, idx) => (
                            <div key={`u-${idx}`} className="relative w-20 h-20 rounded-xl overflow-hidden border">
                              <img src={resolveMediaUrl(u)} alt="" className="w-full h-full object-cover" />
                              <button
                                type="button"
                                onClick={() => setUrlImages((p) => p.filter((_, i) => i !== idx))}
                                className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/75 text-white text-[10px] cursor-pointer"
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </section>

                  <section className="themed-card rounded-[26px] p-5 space-y-3">
                    <h3 className="font-bold text-sm uppercase tracking-wider opacity-75">D. {formState.category} Specifications &amp; Condition Notes</h3>
                    <div className="grid sm:grid-cols-3 gap-2.5">
                      {activeSpecFields.map((field) => (
                        <input
                          key={field}
                          placeholder={field}
                          value={specsState[field] || ''}
                          onChange={(e) => setSpecsState((prev) => ({ ...prev, [field]: e.target.value }))}
                          className="px-3 py-2 rounded-xl text-xs border"
                        />
                      ))}
                    </div>
                    {formState.condition !== 'Brand New' && (
                      <input
                        placeholder="Describe any visible scratches, box availability or defect notes..."
                        value={formState.defectNotes}
                        onChange={(e) => setFormState({ ...formState, defectNotes: e.target.value })}
                        className="w-full px-3.5 py-2 rounded-xl text-xs border"
                      />
                    )}
                  </section>
                </div>

                <div className="lg:col-span-4 space-y-4">
                  <section className="themed-card rounded-[26px] p-5 space-y-3">
                    <h3 className="font-bold text-sm uppercase tracking-wider opacity-75">Inventory &amp; Delivery</h3>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] font-bold opacity-70">Stock Qty</label>
                        <input type="number" min={0} value={formState.availableStock} onChange={(e) => setFormState({ ...formState, availableStock: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl text-xs border" />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold opacity-70">Low Stock Alert</label>
                        <input type="number" min={1} value={formState.minStockAlert} onChange={(e) => setFormState({ ...formState, minStockAlert: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl text-xs border" />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold opacity-70">Unit Label</label>
                        <input value={formState.unitLabel} onChange={(e) => setFormState({ ...formState, unitLabel: e.target.value })} className="w-full px-3 py-2 rounded-xl text-xs border" />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold opacity-70">Weight (g)</label>
                        <input type="number" value={formState.weightGrams} onChange={(e) => setFormState({ ...formState, weightGrams: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl text-xs border" />
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs pt-1">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={formState.platformDeliveryAvailable} onChange={(e) => setFormState({ ...formState, platformDeliveryAvailable: e.target.checked })} />
                        WayneMart 10KM Express Rider Delivery
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={formState.fragile} onChange={(e) => setFormState({ ...formState, fragile: e.target.checked })} />
                        Mark Package as Fragile
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2">
                      <button
                        type="button"
                        disabled={savingProduct}
                        onClick={() => submitProduct('DRAFT')}
                        className="py-2.5 rounded-full text-xs font-bold border cursor-pointer disabled:opacity-50"
                      >
                        Save as Draft
                      </button>
                      <button
                        type="button"
                        disabled={savingProduct}
                        onClick={() => submitProduct('PENDING')}
                        className="py-2.5 rounded-full text-xs font-extrabold text-white cursor-pointer disabled:opacity-50"
                        style={{ backgroundColor: 'var(--bg-noir)' }}
                      >
                        {savingProduct ? 'Submitting...' : 'Submit for Approval'}
                      </button>
                    </div>
                  </section>

                  <section className="themed-card rounded-[26px] p-5 space-y-2.5">
                    <div className="text-xs font-bold flex items-center gap-1.5"><Upload className="w-3.5 h-3.5" /> Bulk CSV Product Import</div>
                    <textarea value={csvBulk} onChange={(e) => setCsvBulk(e.target.value)} rows={4} className="w-full p-2.5 rounded-xl text-[11px] font-mono border" />
                    <button type="button" onClick={handleBulkImport} className="w-full py-2 rounded-full text-xs font-bold border cursor-pointer">
                      Run CSV Import
                    </button>
                  </section>
                </div>
              </div>
            </div>
          )}

          {tab === 'inventory' && inventoryData && (
            <div className="space-y-5">
              <div className="grid md:grid-cols-3 gap-4">
                <div className="themed-card rounded-[24px] p-4">
                  <div className="text-xs font-bold text-amber-700 flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" /> Low Stock ({inventoryData.lowStockAlerts.length})</div>
                  {inventoryData.lowStockAlerts.map((p) => (
                    <div key={p._id} className="flex justify-between text-xs mt-2">
                      <span>{p.name} ({p.availableStock})</span>
                      <button onClick={() => handleAdjustStock(p._id, 20, 'RESTOCK')} className="font-bold underline cursor-pointer">Restock +20</button>
                    </div>
                  ))}
                </div>
                <div className="themed-card rounded-[24px] p-4">
                  <div className="text-xs font-bold text-red-700">Out of Stock ({inventoryData.outOfStockAlerts.length})</div>
                  {inventoryData.outOfStockAlerts.map((p) => (
                    <div key={p._id} className="flex justify-between text-xs mt-2">
                      <span>{p.name}</span>
                      <button onClick={() => handleAdjustStock(p._id, 15, 'RESTOCK')} className="font-bold underline cursor-pointer">Add +15</button>
                    </div>
                  ))}
                </div>
                <div className="themed-card rounded-[24px] p-4">
                  <div className="text-xs font-bold">Near Expiry Alerts ({inventoryData.expiryAlerts.length})</div>
                  {inventoryData.expiryAlerts.map((p) => (
                    <div key={p._id} className="text-xs mt-2 opacity-80">{p.name} ({p.sku})</div>
                  ))}
                </div>
              </div>

              <div className="themed-card rounded-[26px] p-5">
                <h3 className="font-editorial text-2xl font-bold mb-3">Immutable Inventory Audit Ledger</h3>
                <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
                  {inventoryData.history.map((log) => (
                    <div key={log._id} className="flex justify-between p-2.5 rounded-xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <span><strong>{log.actionType}</strong> • {log.product?.name || 'SKU'} • {log.reason}</span>
                      <span className="font-bold">{log.quantityDelta > 0 ? `+${log.quantityDelta}` : log.quantityDelta} → Stock {log.newStock}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'reports' && reports && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-3xl font-bold">Financial Reports &amp; Settlements</h2>
                <button onClick={downloadCsvReport} className="px-4 py-2 rounded-full text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
                  <Download className="w-3.5 h-3.5" /> Export CSV Report
                </button>
              </div>
              <div className="grid sm:grid-cols-4 gap-4">
                <div className="themed-card rounded-[24px] p-4"><div className="text-xs opacity-70">Gross Sales</div><div className="text-2xl font-extrabold">₹{reports.summary.grossSales}</div></div>
                <div className="themed-card rounded-[24px] p-4"><div className="text-xs opacity-70">Commission Deducted</div><div className="text-2xl font-extrabold">₹{reports.summary.totalCommission}</div></div>
                <div className="themed-card rounded-[24px] p-4"><div className="text-xs opacity-70">Refunds</div><div className="text-2xl font-extrabold">₹{reports.summary.totalRefunds}</div></div>
                <div className="themed-card rounded-[24px] p-4"><div className="text-xs opacity-70">Net Payable</div><div className="text-2xl font-extrabold text-emerald-700">₹{reports.summary.netPayable}</div></div>
              </div>
              <div className="themed-card rounded-[26px] p-5 space-y-2">
                <h3 className="font-bold text-sm">Settlement Statements</h3>
                {settlements.length === 0 ? (
                  <p className="text-xs opacity-70">No settlement batches generated yet (Admin generates payouts).</p>
                ) : (
                  settlements.map((s) => (
                    <div key={s._id} className="flex justify-between text-xs p-2.5 rounded-xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <span className="font-bold">{s.settlementNumber}</span>
                      <span>₹{s.netPayable} • <CheckCircle2 className="inline w-3.5 h-3.5" /> {s.status}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'store-settings' && (
            <div className="grid lg:grid-cols-2 gap-5">
              {activeStore && (
                <div className="space-y-5">
                  <form onSubmit={handleSaveStoreSettings} className="themed-card rounded-[28px] p-6 space-y-3 h-fit">
                    <h2 className="font-editorial text-2xl font-bold">Store Operating Rules</h2>
                    <div>
                      <label className="text-xs font-bold block mb-1">Preparation Time (minutes)</label>
                      <input type="number" min={2} max={60} value={storeSettingsForm.prepTimeMinutes} onChange={(e) => setStoreSettingsForm({ ...storeSettingsForm, prepTimeMinutes: Number(e.target.value) })} className="w-full px-3.5 py-2 rounded-xl text-xs border" />
                    </div>
                    <div>
                      <label className="text-xs font-bold block mb-1">Service Radius (km)</label>
                      <input type="number" min={1} max={10} value={storeSettingsForm.serviceRadiusKm} onChange={(e) => setStoreSettingsForm({ ...storeSettingsForm, serviceRadiusKm: Number(e.target.value) })} className="w-full px-3.5 py-2 rounded-xl text-xs border" />
                    </div>
                    <div>
                      <label className="text-xs font-bold block mb-1">Minimum Order Value (₹)</label>
                      <input type="number" min={0} value={storeSettingsForm.minOrderValue} onChange={(e) => setStoreSettingsForm({ ...storeSettingsForm, minOrderValue: Number(e.target.value) })} className="w-full px-3.5 py-2 rounded-xl text-xs border" />
                    </div>
                    <button type="submit" className="w-full py-2.5 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-accent)' }}>
                      Save Store Parameters
                    </button>
                  </form>

                  <form onSubmit={handleUpdateStoreAddress} className="themed-card rounded-[28px] p-6 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-editorial text-2xl font-bold">Verified Business Address &amp; Map</h2>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900">
                        {activeStore.addressVerified ? 'Location Verified' : activeStore.status}
                      </span>
                    </div>
                    <p className="text-[11px] opacity-75">
                      Changing an active store&apos;s address or GPS coordinates triggers Admin re-verification before going live again.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input required placeholder="Store Name *" value={storeAddressForm.name} onChange={(e) => setStoreAddressForm({ ...storeAddressForm, name: e.target.value })} className="sm:col-span-2 px-3 py-2 rounded-xl text-xs border" />
                      <input required placeholder="Owner Full Name *" value={storeAddressForm.ownerName} onChange={(e) => setStoreAddressForm({ ...storeAddressForm, ownerName: e.target.value })} className="px-3 py-2 rounded-xl text-xs border" />
                      <input required placeholder="Store Phone *" value={storeAddressForm.storePhone} onChange={(e) => setStoreAddressForm({ ...storeAddressForm, storePhone: e.target.value })} className="px-3 py-2 rounded-xl text-xs border" />
                      <input required placeholder="Shop / Building No. *" value={storeAddressForm.shopNumber} onChange={(e) => setStoreAddressForm({ ...storeAddressForm, shopNumber: e.target.value })} className="px-3 py-2 rounded-xl text-xs border" />
                      <input required placeholder="Street *" value={storeAddressForm.street} onChange={(e) => setStoreAddressForm({ ...storeAddressForm, street: e.target.value })} className="px-3 py-2 rounded-xl text-xs border" />
                      <input required placeholder="Area / Locality *" value={storeAddressForm.area} onChange={(e) => setStoreAddressForm({ ...storeAddressForm, area: e.target.value })} className="px-3 py-2 rounded-xl text-xs border" />
                      <input placeholder="Landmark" value={storeAddressForm.landmark} onChange={(e) => setStoreAddressForm({ ...storeAddressForm, landmark: e.target.value })} className="px-3 py-2 rounded-xl text-xs border" />
                      <input required placeholder="City *" value={storeAddressForm.city} onChange={(e) => setStoreAddressForm({ ...storeAddressForm, city: e.target.value })} className="px-3 py-2 rounded-xl text-xs border" />
                      <input required placeholder="State *" value={storeAddressForm.state} onChange={(e) => setStoreAddressForm({ ...storeAddressForm, state: e.target.value })} className="px-3 py-2 rounded-xl text-xs border" />
                    </div>
                    <input required maxLength={6} placeholder="6-Digit PIN Code *" value={storeAddressForm.pincode} onChange={(e) => setStoreAddressForm({ ...storeAddressForm, pincode: e.target.value.replace(/\D/g, '') })} className="w-full px-3 py-2 rounded-xl text-xs border" />
                    <Suspense fallback={<SkeletonBox className="h-44 w-full rounded-2xl" />}>
                      <AddressMapPicker
                        heightClass="h-44"
                        lat={storeAddressForm.lat}
                        lng={storeAddressForm.lng}
                        onChangeCoordinates={(nextLat, nextLng) => setStoreAddressForm((prev) => ({ ...prev, lat: nextLat, lng: nextLng }))}
                        onReverseGeocoded={(geo) =>
                          setStoreAddressForm((prev) => ({
                            ...prev,
                            shopNumber: prev.shopNumber || geo.shopNumber || '',
                            street: prev.street || geo.street || '',
                            area: prev.area || geo.area || '',
                            city: geo.city || prev.city,
                            state: geo.state || prev.state,
                            pincode: geo.pincode || prev.pincode,
                          }))
                        }
                      />
                    </Suspense>
                    <button type="submit" className="w-full py-2.5 rounded-full text-xs font-extrabold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
                      Update Business Address &amp; Coordinates
                    </button>
                  </form>
                </div>
              )}

              <form onSubmit={handleRegisterStore} className="themed-card rounded-[28px] p-6 space-y-3 h-fit">
                <h2 className="font-editorial text-2xl font-bold">Register New Store / Branch</h2>
                <input required placeholder="Store / Brand Name *" value={storeReg.name} onChange={(e) => setStoreReg({ ...storeReg, name: e.target.value })} className="w-full px-4 py-2.5 rounded-xl text-xs border" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input required placeholder="Owner Full Name *" value={storeReg.ownerName} onChange={(e) => setStoreReg({ ...storeReg, ownerName: e.target.value })} className="px-3.5 py-2 rounded-xl text-xs border" />
                  <input required placeholder="Store Phone *" value={storeReg.storePhone} onChange={(e) => setStoreReg({ ...storeReg, storePhone: e.target.value })} className="px-3.5 py-2 rounded-xl text-xs border" />
                </div>
                <select value={storeReg.storeCategory} onChange={(e) => setStoreReg({ ...storeReg, storeCategory: e.target.value })} className="w-full px-4 py-2 rounded-xl text-xs border">
                  {['Multi-Category', ...ALL_CATEGORIES].map((c) => <option key={c}>{c}</option>)}
                </select>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input required placeholder="Shop / Building No. *" value={storeReg.shopNumber} onChange={(e) => setStoreReg({ ...storeReg, shopNumber: e.target.value })} className="px-3.5 py-2 rounded-xl text-xs border" />
                  <input required placeholder="Street *" value={storeReg.street} onChange={(e) => setStoreReg({ ...storeReg, street: e.target.value })} className="px-3.5 py-2 rounded-xl text-xs border" />
                  <input required placeholder="Area / Locality *" value={storeReg.area} onChange={(e) => setStoreReg({ ...storeReg, area: e.target.value })} className="px-3.5 py-2 rounded-xl text-xs border" />
                  <input placeholder="Landmark" value={storeReg.landmark} onChange={(e) => setStoreReg({ ...storeReg, landmark: e.target.value })} className="px-3.5 py-2 rounded-xl text-xs border" />
                  <input required placeholder="City *" value={storeReg.city} onChange={(e) => setStoreReg({ ...storeReg, city: e.target.value })} className="px-3.5 py-2 rounded-xl text-xs border" />
                  <input required placeholder="State *" value={storeReg.state} onChange={(e) => setStoreReg({ ...storeReg, state: e.target.value })} className="px-3.5 py-2 rounded-xl text-xs border" />
                  <input required maxLength={6} placeholder="6-Digit PIN Code *" value={storeReg.pincode} onChange={(e) => setStoreReg({ ...storeReg, pincode: e.target.value.replace(/\D/g, '') })} className="px-3.5 py-2 rounded-xl text-xs border" />
                  <input placeholder="GST Number" value={storeReg.gstNumber} onChange={(e) => setStoreReg({ ...storeReg, gstNumber: e.target.value })} className="px-3.5 py-2 rounded-xl text-xs border" />
                  <input placeholder="FSSAI License" value={storeReg.fssaiLicense} onChange={(e) => setStoreReg({ ...storeReg, fssaiLicense: e.target.value })} className="px-3.5 py-2 rounded-xl text-xs border" />
                  <input placeholder="Bank Account Number" value={storeReg.accountNumber} onChange={(e) => setStoreReg({ ...storeReg, accountNumber: e.target.value })} className="px-3.5 py-2 rounded-xl text-xs border" />
                  <input placeholder="IFSC Code" value={storeReg.ifscCode} onChange={(e) => setStoreReg({ ...storeReg, ifscCode: e.target.value })} className="px-3.5 py-2 rounded-xl text-xs border sm:col-span-2" />
                </div>
                <Suspense fallback={<SkeletonBox className="h-44 w-full rounded-2xl" />}>
                  <AddressMapPicker
                    heightClass="h-44"
                    lat={storeReg.lat}
                    lng={storeReg.lng}
                    onChangeCoordinates={(nextLat, nextLng) => setStoreReg((prev) => ({ ...prev, lat: nextLat, lng: nextLng }))}
                    onReverseGeocoded={(geo) =>
                      setStoreReg((prev) => ({
                        ...prev,
                        shopNumber: prev.shopNumber || geo.shopNumber || '',
                        street: prev.street || geo.street || '',
                        area: prev.area || geo.area || '',
                        city: geo.city || prev.city,
                        state: geo.state || prev.state,
                        pincode: geo.pincode || prev.pincode,
                      }))
                    }
                  />
                </Suspense>
                <button type="submit" className="w-full py-3 rounded-full text-xs font-extrabold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
                  Submit Store for Admin Verification
                </button>
              </form>
            </div>
          )}

          {tab === 'support' && (
            <div className="grid md:grid-cols-2 gap-5">
              <form onSubmit={handleRaiseTicket} className="themed-card rounded-[28px] p-6 space-y-3 h-fit">
                <h2 className="font-editorial text-2xl font-bold">Contact Seller Support</h2>
                <input required placeholder="Subject" value={supportForm.subject} onChange={(e) => setSupportForm({ ...supportForm, subject: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl text-xs border" />
                <textarea required rows={4} placeholder="Describe payout, order or rider dispatch concern..." value={supportForm.description} onChange={(e) => setSupportForm({ ...supportForm, description: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl text-xs border" />
                <button type="submit" className="px-5 py-2.5 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
                  Submit Ticket
                </button>
              </form>

              <div className="themed-card rounded-[28px] p-6 space-y-2.5">
                <h3 className="font-bold text-sm">Recent Support Tickets</h3>
                {tickets.length === 0 ? (
                  <p className="text-xs opacity-70">No open tickets.</p>
                ) : (
                  tickets.map((t) => (
                    <div key={t._id} className="p-3 rounded-2xl border text-xs flex justify-between" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <span className="font-bold">{t.ticketNumber} • {t.subject}</span>
                      <span className="px-2 py-0.5 rounded-full bg-white text-[10px]">{t.status}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
            </>
          )}
        </main>
      </div>

      <AnimatePresence>
        {rejectModalOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" onClick={() => setRejectModalOrder(null)}>
            <div className="themed-card rounded-[28px] p-6 max-w-md w-full space-y-4" onClick={(e) => e.stopPropagation()}>
              <h3 className="font-editorial text-2xl font-bold">Reject Order #{rejectModalOrder.orderNumber}</h3>
              <p className="text-xs opacity-75">Provide a mandatory reason. Stock will be restored and refund auto-initiated.</p>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="w-full p-3 rounded-2xl text-xs border"
                placeholder="Reason for order rejection..."
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setRejectModalOrder(null)} className="px-4 py-2 rounded-full text-xs font-bold border cursor-pointer">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!rejectReason.trim()}
                  onClick={() => handleOrderStatus(rejectModalOrder._id, 'REJECTED', rejectReason.trim())}
                  className="px-4 py-2 rounded-full text-xs font-bold bg-red-700 text-white cursor-pointer disabled:opacity-40"
                >
                  Confirm Rejection
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {deleteConfirmProduct && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" onClick={() => setDeleteConfirmProduct(null)}>
            <div className="themed-card rounded-[28px] p-6 max-w-sm w-full space-y-4" onClick={(e) => e.stopPropagation()}>
              <h3 className="font-editorial text-2xl font-bold">Delete Product?</h3>
              <p className="text-xs opacity-75">
                Are you sure you want to permanently remove <strong>{deleteConfirmProduct.name}</strong> ({deleteConfirmProduct.sku})?
              </p>
              <div className="flex justify-end gap-2">
                <button onClick={() => setDeleteConfirmProduct(null)} className="px-4 py-2 rounded-full text-xs font-bold border cursor-pointer">Keep</button>
                <button onClick={handleConfirmDeleteProduct} className="px-4 py-2 rounded-full text-xs font-bold bg-red-700 text-white cursor-pointer">Delete Permanently</button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {editProductModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto" onClick={() => setEditProductModal(null)}>
            <form onSubmit={handleSaveEditProduct} onClick={(e) => e.stopPropagation()} className="themed-card rounded-[28px] p-6 max-w-md w-full space-y-3 my-auto">
              <div className="flex items-center justify-between">
                <h3 className="font-editorial text-2xl font-bold">Edit Product</h3>
                <button type="button" onClick={() => setEditProductModal(null)} className="p-1.5 rounded-full hover:bg-black/10 cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <input required value={editProductModal.name} onChange={(e) => setEditProductModal({ ...editProductModal, name: e.target.value })} className="w-full px-3.5 py-2 rounded-xl text-xs border" />
              <div className="grid grid-cols-2 gap-2">
                <input type="number" value={editProductModal.sellingPrice} onChange={(e) => setEditProductModal({ ...editProductModal, sellingPrice: Number(e.target.value) })} placeholder="Price" className="px-3 py-2 rounded-xl text-xs border" />
                <input type="number" value={editProductModal.mrp} onChange={(e) => setEditProductModal({ ...editProductModal, mrp: Number(e.target.value) })} placeholder="MRP" className="px-3 py-2 rounded-xl text-xs border" />
                <input type="number" value={editProductModal.availableStock} onChange={(e) => setEditProductModal({ ...editProductModal, availableStock: Number(e.target.value) })} placeholder="Stock" className="px-3 py-2 rounded-xl text-xs border" />
                <input value={editProductModal.unitLabel} onChange={(e) => setEditProductModal({ ...editProductModal, unitLabel: e.target.value })} placeholder="Unit" className="px-3 py-2 rounded-xl text-xs border" />
              </div>
              <textarea rows={2} value={editProductModal.description || ''} onChange={(e) => setEditProductModal({ ...editProductModal, description: e.target.value })} className="w-full px-3.5 py-2 rounded-xl text-xs border" />
              <button type="submit" className="w-full py-2.5 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
                Save Changes
              </button>
            </form>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {previewOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" onClick={() => setPreviewOpen(false)}>
            <div className="themed-card rounded-[30px] p-6 max-w-md w-full space-y-4" onClick={(e) => e.stopPropagation()}>
              <div className="flex justify-between items-center">
                <span className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1 opacity-70"><Sparkles className="w-3.5 h-3.5" /> Marketplace Preview</span>
                <button onClick={() => setPreviewOpen(false)} className="p-1.5 rounded-full hover:bg-black/10 cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <img
                src={uploadedFiles[0]?.previewUrl || resolveMediaUrl(urlImages[0]) || 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=600&q=80'}
                alt="Preview"
                className="w-full h-48 object-cover rounded-2xl"
              />
              <div>
                <div className="text-[11px] font-bold uppercase opacity-65">{formState.category} • {formState.brand || activeStore?.name}</div>
                <h4 className="font-editorial text-2xl font-bold">{formState.name || 'Untitled Product'}</h4>
                <p className="text-xs opacity-75 mt-1">{formState.description || 'Product description preview'}</p>
                <div className="mt-3 flex items-center gap-2">
                  <span className="text-xl font-extrabold">₹{formState.sellingPrice}</span>
                  {formState.mrp > formState.sellingPrice && <span className="text-xs line-through opacity-50">₹{formState.mrp}</span>}
                  {computedDiscount > 0 && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900">{computedDiscount}% OFF</span>}
                </div>
                {Object.keys(specsState).length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-1 text-[11px] p-2.5 rounded-xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                    {Object.entries(specsState).filter(([, v]) => v).map(([k, v]) => (
                      <div key={k}><span className="opacity-65">{k}:</span> <strong>{v}</strong></div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <SellerConsole />
    </ThemeProvider>
  );
}
