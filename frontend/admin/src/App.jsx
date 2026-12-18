import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { io } from 'socket.io-client';
import {
  ShieldCheck,
  BarChart3,
  Store,
  Bike,
  ClipboardList,
  Radio,
  Wallet,
  Settings,
  LogOut,
  MapPin,
  Download,
  AlertOctagon,
  MessageSquare,
  Users,
  PackageCheck,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  Eye,
  Search,
} from 'lucide-react';
import { api, SOCKET_URL, CUSTOMER_PORTAL_URL, resolveMediaUrl } from './lib/api.js';
import { ThemeProvider, ThemeSwitcher } from './context/ThemeContext.jsx';
import { AdminDashboardSkeleton, ApiErrorBanner, useDelayedLoading } from './components/Skeleton.jsx';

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

function AdminCommandCenter() {
  const [panelMode, setPanelMode] = useState(() =>
    typeof window !== 'undefined' && window.location.pathname.startsWith('/super-admin') ? 'super-admin' : 'admin'
  );
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(() =>
    Boolean(localStorage.getItem('waynemart_admin_token') || localStorage.getItem('waynemart_admin_refresh'))
  );
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [tab, setTab] = useState(() =>
    typeof window !== 'undefined' && window.location.pathname.startsWith('/super-admin') ? 'super-admin' : 'overview'
  );
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [staffList, setStaffList] = useState([]);
  const [staffForm, setStaffForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: 'Password@123',
    role: 'ADMIN',
  });

  const [overview, setOverview] = useState(null);
  const [usersList, setUsersList] = useState([]);
  const [userRoleFilter, setUserRoleFilter] = useState('ALL');
  const [userSearch, setUserSearch] = useState('');

  const [sellers, setSellers] = useState([]);
  const [sellerStatusFilter, setSellerStatusFilter] = useState('ALL');

  const [productsList, setProductsList] = useState([]);
  const [productCounts, setProductCounts] = useState({ pending: 0, approved: 0, rejected: 0, published: 0, total: 0 });
  const [productStatusFilter, setProductStatusFilter] = useState('ALL');
  const [productCategoryFilter, setProductCategoryFilter] = useState('ALL');
  const [productStoreFilter, setProductStoreFilter] = useState('ALL');
  const [productSearch, setProductSearch] = useState('');
  const [productHistory, setProductHistory] = useState({ auditEntries: [], recentProducts: [] });
  const [previewProduct, setPreviewProduct] = useState(null);
  const [rejectProductTarget, setRejectProductTarget] = useState(null);
  const [rejectProductReason, setRejectProductReason] = useState('');

  const [partners, setPartners] = useState([]);
  const [partnerZones, setPartnerZones] = useState({});
  const [orders, setOrders] = useState([]);
  const [orderSearch, setOrderSearch] = useState('');
  const [dispatchData, setDispatchData] = useState(null);
  const [settlements, setSettlements] = useState([]);
  const [ledger, setLedger] = useState([]);
  const [zones, setZones] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [config, setConfig] = useState(null);
  const [auditData, setAuditData] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [manualAssignPartner, setManualAssignPartner] = useState({});
  const [newZone, setNewZone] = useState({ city: 'Mumbai', state: 'Maharashtra', zoneName: 'Bandra West', zoneCode: 'MUM-BAN', pincodes: '400050', lat: 19.0596, lng: 72.8295 });
  const [newCoupon, setNewCoupon] = useState({ code: '', title: '', discountType: 'PERCENTAGE', discountValue: 15, minOrderValue: 199, validUntil: '2027-12-31' });

  const notify = (m) => {
    setToast(m);
    setTimeout(() => setToast(''), 3000);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setPreviewProduct(null);
        setRejectProductTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const switchPanelMode = (nextMode) => {
    setPanelMode(nextMode);
    setAuthError('');
    if (!user) {
      setEmail('opsadmin@waynemart.com');
    } else if (nextMode === 'super-admin' && user.role === 'SUPER_ADMIN') {
      setTab('super-admin');
    } else if (nextMode === 'admin' && tab === 'super-admin') {
      setTab('overview');
    }
    const targetPath = nextMode === 'super-admin' ? '/super-admin' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
  };

  useEffect(() => {
    const onPop = () => {
      setPanelMode(window.location.pathname.startsWith('/super-admin') ? 'super-admin' : 'admin');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const loadAll = async (activeUser = user) => {
    setLoadingData(true);
    setLoadError('');
    try {
      const prodParams = new URLSearchParams();
      if (productStatusFilter && productStatusFilter !== 'ALL') prodParams.set('approvalStatus', productStatusFilter);
      if (productCategoryFilter && productCategoryFilter !== 'ALL') prodParams.set('category', productCategoryFilter);
      if (productStoreFilter && productStoreFilter !== 'ALL') prodParams.set('storeId', productStoreFilter);
      if (productSearch.trim()) prodParams.set('search', productSearch.trim());

      const results = await Promise.allSettled([
        api.get('/admin/overview'),
        api.get(`/admin/users?role=${userRoleFilter}${userSearch ? `&search=${encodeURIComponent(userSearch)}` : ''}`),
        api.get('/admin/sellers'),
        api.get(`/admin/products?${prodParams.toString()}`),
        api.get('/admin/delivery-partners'),
        api.get(`/admin/orders${orderSearch ? `?search=${encodeURIComponent(orderSearch)}` : ''}`),
        api.get('/dispatch/monitor'),
        api.get('/payments/settlements'),
        api.get('/payments/ledger'),
        api.get('/admin/zones'),
        api.get('/admin/coupons'),
        api.get('/admin/config'),
        api.get('/support/tickets'),
        api.get('/admin/products/history'),
      ]);
      const fulfilledCount = results.filter((r) => r.status === 'fulfilled').length;
      if (fulfilledCount === 0) {
        setLoadError('Unable to reach WayneMart Command Center APIs. Check server connection and retry.');
        return;
      }
      const val = (idx, fallback) => (results[idx].status === 'fulfilled' ? results[idx].value.data.data : fallback);
      setOverview(val(0, null));
      setUsersList(val(1, []));
      setSellers(val(2, []));
      setProductsList(val(3, []));
      if (results[3].status === 'fulfilled' && results[3].value.data.meta?.counts) {
        setProductCounts(results[3].value.data.meta.counts);
      }
      const partnerList = val(4, []);
      setPartners(partnerList);
      setPartnerZones(
        Object.fromEntries(
          partnerList.map((partner) => [
            partner._id,
            (partner.operatingZones || []).map((zone) => String(zone?._id || zone)),
          ])
        )
      );
      setOrders(val(5, []));
      setDispatchData(val(6, null));
      setSettlements(val(7, []));
      setLedger(val(8, []));
      setZones(val(9, []));
      setCoupons(val(10, []));
      setConfig(val(11, null));
      setTickets(val(12, []));
      if (results[13].status === 'fulfilled') setProductHistory(results[13].value.data.data || { auditEntries: [], recentProducts: [] });

      if ((activeUser || user)?.role === 'SUPER_ADMIN') {
        const [audRes, staffRes] = await Promise.allSettled([
          api.get('/admin/audit-fraud'),
          api.get('/admin/staff'),
        ]);
        if (audRes.status === 'fulfilled') setAuditData(audRes.value.data.data);
        if (staffRes.status === 'fulfilled') setStaffList(staffRes.value.data.data || []);
      }
    } catch (err) {
      setLoadError(err?.response?.data?.message || 'Unable to load Command Center data.');
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    consumeSsoHash('waynemart_admin_token', 'waynemart_admin_refresh');
    const token = localStorage.getItem('waynemart_admin_token');
    const refresh = localStorage.getItem('waynemart_admin_refresh');
    if (token || refresh) {
      setCheckingSession(true);
      api
        .get('/auth/me')
        .then((r) => {
          const u = r.data.data.user;
          const allowedAdminRoles = [
            'ADMIN',
            'SUPER_ADMIN',
            'OPS_ADMIN',
            'SELLER_ADMIN',
            'DELIVERY_ADMIN',
            'FINANCE_ADMIN',
            'SUPPORT_ADMIN',
            'CATALOGUE_MANAGER',
          ];
          if (!allowedAdminRoles.includes(u.role)) {
            localStorage.removeItem('waynemart_admin_token');
            localStorage.removeItem('waynemart_admin_refresh');
            setAuthError(`Access denied: ${u.role} accounts cannot open Admin Console.`);
            return;
          }
          setUser(u);
          loadAll(u);
        })
        .catch(() => {
          localStorage.removeItem('waynemart_admin_token');
          localStorage.removeItem('waynemart_admin_refresh');
        })
        .finally(() => setCheckingSession(false));
    }
  }, []);

  useEffect(() => {
    if (user) loadAll();
  }, [userRoleFilter, productStatusFilter, productCategoryFilter, productStoreFilter]);

  useEffect(() => {
    if (!user) return;
    const token = localStorage.getItem('waynemart_admin_token');
    if (!token) return;
    const socket = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      tryAllTransports: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      timeout: 20000,
    });
    socket.on('connect_error', (error) => {
      console.warn('[Admin Panel] Socket connection failed:', error.message);
    });
    socket.on('dispatch:unassigned', (d) => {
      notify(`Dispatch alert: Order #${d.orderNumber} needs manual assignment`);
      loadAll();
    });
    socket.on('fleet:location_update', () => loadAll());
    return () => {
      socket.disconnect();
    };
  }, [user?.id]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await api.post(
        '/auth/login',
        { identifier: email.trim(), password, portal: panelMode },
        { headers: { 'x-portal': panelMode } }
      );
      const { user: authedUser, accessToken, refreshToken } = res.data.data;
      if (panelMode === 'super-admin' && authedUser.role !== 'SUPER_ADMIN') {
        setAuthError(`403 Forbidden: ${authedUser.role} cannot access Super Admin Console.`);
        return;
      }
      localStorage.setItem('waynemart_admin_token', accessToken);
      localStorage.setItem('waynemart_admin_refresh', refreshToken);
      setUser(authedUser);
      if (panelMode === 'super-admin') setTab('super-admin');
      await loadAll(authedUser);
    } catch (err) {
      const msg = err?.response?.data?.message || 'Login failed';
      setAuthError(msg);
      notify(msg);
    }
  };

  const handleLogout = async () => {
    const refreshToken = localStorage.getItem('waynemart_admin_refresh');
    await api.post('/auth/logout', refreshToken ? { refreshToken } : {}).catch(() => {});
    localStorage.removeItem('waynemart_admin_token');
    localStorage.removeItem('waynemart_admin_refresh');
    setUser(null);
    setOverview(null);
    setStaffList([]);
  };

  const handleCreateStaff = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/staff', staffForm);
      notify(`Created ${staffForm.role} account for ${staffForm.email}`);
      setStaffForm({ name: '', email: '', phone: '', password: 'Password@123', role: 'ADMIN' });
      await loadAll(user);
    } catch (err) {
      notify(err?.response?.data?.message || 'Staff provisioning failed');
    }
  };

  const toggleUserStatus = async (userId, isActive) => {
    await api.patch(`/admin/users/${userId}/status`, { isActive });
    notify(`User account ${isActive ? 'activated' : 'suspended'}`);
    await loadAll();
  };

  const updateSellerStatus = async (storeId, status) => {
    await api.patch(`/admin/sellers/${storeId}/status`, { status });
    notify(`Store status set to ${status}`);
    await loadAll();
  };

  const openProductReview = async (prod) => {
    setPreviewProduct(prod);
    try {
      const res = await api.get(`/admin/products/${prod._id}`);
      if (res.data?.data) setPreviewProduct(res.data.data);
    } catch {
      // fallback to list snapshot
    }
  };

  const moderateProductAction = async (productId, approvalStatus, moderationReason = '') => {
    try {
      let res;
      if (approvalStatus === 'APPROVED') {
        res = await api.patch(`/admin/products/${productId}/approve`);
      } else if (approvalStatus === 'REJECTED') {
        res = await api.patch(`/admin/products/${productId}/reject`, { reason: moderationReason });
      } else {
        res = await api.patch(`/admin/products/${productId}/moderation`, { approvalStatus, moderationReason });
      }
      notify(res.data?.message || `Product listing marked ${approvalStatus}`);
      setRejectProductTarget(null);
      setRejectProductReason('');
      if (previewProduct?._id === productId) setPreviewProduct(null);
      await loadAll();
    } catch (err) {
      notify(err?.response?.data?.message || 'Moderation failed');
    }
  };

  const updatePartnerStatus = async (partnerId, status, operatingZones = partnerZones[partnerId] || []) => {
    try {
      await api.patch(`/admin/delivery-partners/${partnerId}/status`, {
        status,
        verified: status === 'ACTIVE',
        operatingZones,
      });
      notify(`Delivery partner updated to ${status}`);
      await loadAll();
    } catch (err) {
      notify(err?.response?.data?.message || 'Could not update delivery partner service areas');
    }
  };

  const handleManualAssign = async (orderId) => {
    const partnerId = manualAssignPartner[orderId];
    if (!partnerId) return notify('Select a delivery partner first');
    await api.post(`/dispatch/orders/${orderId}/manual-assign`, { partnerId });
    notify('Rider manually assigned & notified');
    await loadAll();
  };

  const handleTriggerAutoDispatch = async (orderId) => {
    await api.post(`/dispatch/orders/${orderId}/auto`);
    notify('Automatic 10 KM dispatch triggered');
    await loadAll();
  };

  const handleRefundOrder = async (orderId) => {
    await api.post('/payments/refunds', { orderId, reason: 'Admin approved dispute refund', refundToWallet: true });
    notify('Refund credited & recorded in Financial Ledger');
    await loadAll();
  };

  const handleGenerateSettlements = async (recipientType) => {
    const res = await api.post('/payments/settlements/generate', { recipientType });
    notify(res.data.message);
    await loadAll();
  };

  const handleApproveSettlement = async (id) => {
    await api.post(`/payments/settlements/${id}/approve`);
    notify('Settlement approved & UTR recorded');
    await loadAll();
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    await api.patch('/admin/config', config);
    notify('Platform rules, commissions & 10KM dispatch config saved');
    await loadAll();
  };

  const handleAddZone = async (e) => {
    e.preventDefault();
    await api.post('/admin/zones', {
      city: newZone.city,
      state: newZone.state,
      zoneName: newZone.zoneName,
      zoneCode: newZone.zoneCode,
      pincodes: newZone.pincodes.split(',').map((p) => p.trim()),
      center: { type: 'Point', coordinates: [Number(newZone.lng), Number(newZone.lat)] },
    });
    notify('City zone saved');
    await loadAll();
  };

  const handleAddCoupon = async (e) => {
    e.preventDefault();
    await api.post('/admin/coupons', newCoupon);
    setNewCoupon({ code: '', title: '', discountType: 'PERCENTAGE', discountValue: 15, minOrderValue: 199, validUntil: '2027-12-31' });
    notify('Campaign coupon created');
    await loadAll();
  };

  const exportAnalyticsJson = () => {
    const blob = new Blob([JSON.stringify(overview, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'waynemart-admin-analytics.json';
    a.click();
  };

  const showDashboardSkeleton = useDelayedLoading(loadingData, Boolean(overview), 120);

  if (checkingSession && !user) {
    return (
      <div className="min-h-screen p-4 sm:p-8 max-w-6xl mx-auto">
        <AdminDashboardSkeleton />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="themed-card rounded-[32px] max-w-md w-full overflow-hidden">
          <div className="p-6 text-white flex items-center justify-between" style={{ backgroundColor: 'var(--bg-nav)' }}>
            <div>
              <div className="font-editorial text-3xl font-bold">WayneMart Admin</div>
              <p className="text-xs opacity-75">Authorized Operations &amp; Platform Moderation Console</p>
            </div>
            <ThemeSwitcher />
          </div>
          <form onSubmit={handleLogin} className="p-6 space-y-3.5">
            {authError && <div className="text-xs px-3 py-2 rounded-xl bg-red-100 text-red-800 font-medium">{authError}</div>}
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Authorized Admin Email" className="w-full px-4 py-2.5 rounded-2xl text-xs border" />
            <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="w-full px-4 py-2.5 rounded-2xl text-xs border" />
            <button type="submit" className="w-full py-3 rounded-full text-xs font-extrabold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
              Sign In to Admin Console
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  if (panelMode === 'super-admin' && user.role !== 'SUPER_ADMIN') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="themed-card rounded-[32px] max-w-md w-full p-8 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-full bg-red-100 text-red-700 flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h2 className="font-editorial text-2xl font-bold">403 — Super Admin Clearance Required</h2>
          <p className="text-xs opacity-75">
            Signed in as <strong>{user.email}</strong> ({user.role}). Standard Admin accounts cannot open the Super Admin Governance console.
          </p>
          <div className="flex flex-wrap gap-2 justify-center">
            <button
              onClick={() => switchPanelMode('admin')}
              className="px-5 py-2.5 rounded-full text-xs font-bold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--bg-noir)' }}
            >
              Open Admin Overview
            </button>
            <button
              onClick={handleLogout}
              className="px-5 py-2.5 rounded-full text-xs font-bold border cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems = [
    ...(user.role === 'SUPER_ADMIN'
      ? [{ id: 'super-admin', label: 'Super Admin Command', icon: ShieldCheck }]
      : []),
    { id: 'overview', label: 'Executive BI', icon: BarChart3 },
    { id: 'users', label: 'Users & Staff', icon: Users },
    { id: 'sellers', label: 'Seller Approvals', icon: Store, badge: sellers.filter((s) => s.status === 'PENDING_APPROVAL').length || undefined },
    { id: 'products', label: 'Product Moderation', icon: PackageCheck, badge: productCounts.pending || productsList.filter((p) => ['PENDING', 'PENDING_APPROVAL'].includes(p.approvalStatus)).length || undefined },
    { id: 'orders', label: 'Orders Control', icon: ClipboardList },
    { id: 'dispatch', label: '10KM Dispatch', icon: Radio, badge: dispatchData?.unassignedOrders?.length || undefined },
    { id: 'delivery', label: 'Delivery Fleet', icon: Bike },
    { id: 'finance', label: 'Finance & Payouts', icon: Wallet },
    { id: 'platform', label: 'Zones & Config', icon: Settings },
    ...(user.role === 'SUPER_ADMIN' ? [{ id: 'governance', label: 'Support & Audit', icon: AlertOctagon }] : [{ id: 'governance', label: 'Support Queue', icon: AlertOctagon }]),
  ];

  const filteredSellers = sellerStatusFilter === 'ALL' ? sellers : sellers.filter((s) => s.status === sellerStatusFilter);

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-40 px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-white shadow-lg" style={{ backgroundColor: 'var(--bg-nav)' }}>
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button onClick={() => setMobileNavOpen((v) => !v)} className="lg:hidden w-9 h-9 rounded-full bg-white/15 flex items-center justify-center cursor-pointer shrink-0">
            {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <button onClick={() => setSidebarCollapsed((c) => !c)} className="hidden lg:flex w-8 h-8 rounded-full bg-white/15 items-center justify-center cursor-pointer shrink-0">
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center shrink-0"><ShieldCheck className="w-4 h-4" /></div>
            <div className="min-w-0">
              <div className="font-editorial text-base sm:text-lg font-bold leading-none truncate">WAYNEMART COMMAND</div>
              <div className="hidden sm:block text-[10px] opacity-75 truncate">{user.role} • 10 KM Auto-Dispatch</div>
            </div>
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
      </header>

      {toast && (
        <div className="fixed top-20 right-5 z-50 px-4 py-2.5 rounded-full text-xs font-bold text-white shadow-xl" style={{ backgroundColor: 'var(--bg-noir)' }}>
          {toast}
        </div>
      )}

      <div className="flex-1 flex">
        <aside
          className={`hidden lg:flex flex-col shrink-0 border-r transition-all duration-300 ${sidebarCollapsed ? 'w-20' : 'w-64'}`}
          style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="p-3 space-y-1 flex-1">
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
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-300 text-black">{item.badge}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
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
                    className="w-full px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer"
                    style={{
                      backgroundColor: tab === item.id ? 'var(--bg-accent)' : 'var(--bg-elevated)',
                      color: tab === item.id ? '#fff' : 'var(--text-primary)',
                    }}
                  >
                    <Icon className="w-4 h-4" /> {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 space-y-6 max-w-7xl mx-auto w-full pb-16">
          {loadError && <ApiErrorBanner message={loadError} onRetry={() => loadAll()} />}
          {(showDashboardSkeleton || (loadingData && !overview && !loadError)) ? (
            <AdminDashboardSkeleton />
          ) : (
            <>
              {tab === 'super-admin' && user.role === 'SUPER_ADMIN' && (
            <div className="space-y-6">
              <div className="themed-card rounded-[28px] p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-widest opacity-65">Super Admin Exclusive Console</span>
                  <h2 className="font-editorial text-3xl font-bold">Admin Staff Provisioning &amp; Governance</h2>
                </div>
                <span className="px-3.5 py-1 rounded-full text-xs font-bold text-white" style={{ backgroundColor: 'var(--bg-accent)' }}>
                  Role: {user.role}
                </span>
              </div>

              <div className="grid lg:grid-cols-2 gap-5">
                <form onSubmit={handleCreateStaff} className="themed-card rounded-[26px] p-5 space-y-3">
                  <h3 className="font-editorial text-2xl font-bold">Provision New Admin Account</h3>
                  <p className="text-xs opacity-70">Only Super Admin can provision Admin &amp; specialized Operations roles.</p>
                  <input required placeholder="Full Name" value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl text-xs border" />
                  <input required type="email" placeholder="Admin Email" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl text-xs border" />
                  <div className="grid grid-cols-2 gap-2">
                    <input required placeholder="Mobile Number" value={staffForm.phone} onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })} className="px-3.5 py-2.5 rounded-xl text-xs border" />
                    <select value={staffForm.role} onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })} className="px-3.5 py-2.5 rounded-xl text-xs border">
                      {['ADMIN', 'OPS_ADMIN', 'SELLER_ADMIN', 'DELIVERY_ADMIN', 'FINANCE_ADMIN', 'SUPPORT_ADMIN', 'CATALOGUE_MANAGER'].map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>
                  <input required type="password" placeholder="Initial Password" value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl text-xs border" />
                  <button type="submit" className="w-full py-2.5 rounded-full text-xs font-extrabold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
                    Create Admin Account
                  </button>
                </form>

                <div className="themed-card rounded-[26px] p-5 space-y-2.5 max-h-[420px] overflow-y-auto">
                  <h3 className="font-editorial text-2xl font-bold">Privileged Admin Directory ({staffList.length})</h3>
                  {staffList.map((st) => (
                    <div key={st.id || st._id} className="p-3 rounded-2xl text-xs flex items-center justify-between" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <div>
                        <div className="font-bold">{st.name}</div>
                        <div className="opacity-70">{st.email}</div>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-black/10">{st.role}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'overview' && overview && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="font-editorial text-3xl sm:text-4xl font-bold">Executive GMV & Operations Intelligence</h1>
                  <p className="text-xs opacity-75">Clear separation of GMV, Collected Revenue, Platform Commission & Seller Payables</p>
                </div>
                <button onClick={exportAnalyticsJson} className="px-4 py-2 rounded-full text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
                  <Download className="w-3.5 h-3.5" /> Export BI Snapshot
                </button>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Total GMV', val: `₹${overview.financials.totalGmv}` },
                  { label: 'Collected Revenue', val: `₹${overview.financials.collectedRevenue}` },
                  { label: 'Net Platform Revenue', val: `₹${overview.financials.netPlatformRevenue}` },
                  { label: 'Platform Commission', val: `₹${overview.financials.platformCommission}` },
                  { label: 'Seller Payable Pool', val: `₹${overview.financials.sellerPayableTotal}` },
                  { label: 'Active Stores / Total', val: `${overview.counts.activeStores} / ${overview.counts.totalSellers}` },
                  { label: 'Online Riders / Total', val: `${overview.counts.onlinePartners} / ${overview.counts.totalPartners}` },
                  { label: 'Orders (Success Rate)', val: `${overview.operations.totalOrders} (${overview.operations.deliverySuccessRate}%)` },
                ].map((card) => (
                  <div key={card.label} className="themed-card rounded-[26px] p-5">
                    <div className="text-[11px] font-semibold opacity-70">{card.label}</div>
                    <div className="text-2xl font-extrabold mt-1">{card.val}</div>
                  </div>
                ))}
              </div>

              <div className="grid lg:grid-cols-2 gap-5">
                <div className="themed-card rounded-[28px] p-5 space-y-3">
                  <h3 className="font-editorial text-2xl font-bold">Store-wise Sales Leaders</h3>
                  {(overview.topStores || []).map((st) => (
                    <div key={st.storeId} className="flex justify-between items-center p-3 rounded-2xl text-xs" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <div>
                        <div className="font-bold">{st.name}</div>
                        <div className="opacity-70">{st.city} • {st.orders} orders</div>
                      </div>
                      <div className="text-right">
                        <div className="font-extrabold">₹{st.gmv}</div>
                        <div className="text-[11px] text-emerald-700">Comm ₹{st.commission?.toFixed(2)}</div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="themed-card rounded-[28px] p-5 space-y-3">
                  <h3 className="font-editorial text-2xl font-bold">Inventory Stockout Forecast</h3>
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {(overview.forecast?.suggestions || []).slice(0, 6).map((s) => (
                      <div key={s.productId} className="flex justify-between items-center p-2.5 rounded-xl text-xs" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                        <span>{s.name} (Stock: {s.availableStock})</span>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900">
                          {s.riskLevel} • Cover {s.daysOfCover}d
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'users' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-editorial text-3xl font-bold">User & Role Access Directory ({usersList.length})</h2>
                <div className="flex flex-wrap gap-2">
                  <select value={userRoleFilter} onChange={(e) => setUserRoleFilter(e.target.value)} className="px-3.5 py-2 rounded-full text-xs font-bold border bg-white">
                    <option value="ALL">All Roles</option>
                    <option value="CUSTOMER">Customers</option>
                    <option value="SELLER">Sellers</option>
                    <option value="DELIVERY_PARTNER">Delivery Partners</option>
                    <option value="ADMIN">Admins</option>
                  </select>
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border bg-white">
                    <Search className="w-3.5 h-3.5 opacity-60" />
                    <input value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="Search name/email..." className="text-xs outline-none" />
                  </div>
                  <button onClick={loadAll} className="px-4 py-2 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
                    Filter
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {usersList.map((u) => (
                  <div key={u.id || u._id} className="themed-card rounded-[22px] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-sm">{u.name}</span>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-black/10">{u.role}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white" style={{ backgroundColor: u.isActive !== false ? 'var(--botanical)' : '#b91c1c' }}>
                          {u.isActive !== false ? 'ACTIVE' : 'SUSPENDED'}
                        </span>
                      </div>
                      <div className="opacity-70 mt-0.5">{u.email} • Loyalty Tier: {u.loyaltyTier} • Wallet ₹{u.walletBalance || 0}</div>
                    </div>
                    {u.role !== 'SUPER_ADMIN' && (
                      <button
                        onClick={() => toggleUserStatus(u.id || u._id, u.isActive === false)}
                        className="px-3.5 py-1.5 rounded-full font-bold border cursor-pointer"
                      >
                        {u.isActive === false ? 'Activate User' : 'Suspend User'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'sellers' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-editorial text-3xl font-bold">Seller & Store Governance ({filteredSellers.length})</h2>
                <select value={sellerStatusFilter} onChange={(e) => setSellerStatusFilter(e.target.value)} className="px-3.5 py-2 rounded-full text-xs font-bold border bg-white">
                  <option value="ALL">All Stores</option>
                  <option value="PENDING_APPROVAL">Pending Approval</option>
                  <option value="ACTIVE">Active</option>
                  <option value="SUSPENDED">Suspended</option>
                  <option value="REJECTED">Rejected</option>
                </select>
              </div>
              {filteredSellers.map((s) => (
                <div key={s._id} className="themed-card rounded-[26px] p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-base">{s.name}</span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold text-white" style={{ backgroundColor: s.status === 'ACTIVE' ? 'var(--botanical)' : '#b45309' }}>
                        {s.status}
                      </span>
                      {s.addressVerified ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900">Address Verified</span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900">Pending Address Check</span>
                      )}
                    </div>
                    <p className="text-xs opacity-80 mt-0.5">
                      Owner: {s.ownerDetails?.fullName} ({s.ownerDetails?.phone}) • GST: {s.documents?.gstNumber || 'N/A'}
                    </p>
                    <p className="text-xs opacity-75">
                      Store Address: {[s.address?.shopNumber, s.address?.street, s.address?.area, s.address?.line1].filter(Boolean).join(', ')}{s.address?.landmark ? ` (Near ${s.address.landmark})` : ''}, {s.address?.city}{s.address?.state ? `, ${s.address.state}` : ''} - {s.address?.pincode}
                    </p>
                    <p className="text-[11px] font-semibold mt-0.5">
                      {s.location?.coordinates?.length === 2
                        ? `GPS Pin [lng, lat]: [${s.location.coordinates[0].toFixed(4)}, ${s.location.coordinates[1].toFixed(4)}] • Radius: ${s.serviceRadiusKm} km`
                        : 'GPS Pin: Manual address (no map coordinates saved)'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => updateSellerStatus(s._id, 'ACTIVE')} className="px-3.5 py-1.5 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--botanical)' }}>
                      Approve / Activate
                    </button>
                    <button onClick={() => updateSellerStatus(s._id, 'SUSPENDED')} className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900 cursor-pointer">
                      Suspend
                    </button>
                    <button onClick={() => updateSellerStatus(s._id, 'REJECTED')} className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-red-100 text-red-800 cursor-pointer">
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'products' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-editorial text-3xl font-bold">Product Approval &amp; Publishing Control</h2>
                  <p className="text-xs opacity-70">Review seller submissions before they publish to WayneMart Customer Storefront</p>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                {[
                  { label: 'Pending Approval', val: productCounts.pending, bg: 'bg-amber-100 text-amber-950' },
                  { label: 'Approved Products', val: productCounts.approved, bg: 'bg-emerald-100 text-emerald-950' },
                  { label: 'Rejected Products', val: productCounts.rejected, bg: 'bg-red-100 text-red-900' },
                  { label: 'Published Products', val: productCounts.published, bg: 'bg-sky-100 text-sky-950' },
                ].map((stat) => (
                  <div key={stat.label} className={`rounded-[22px] p-4 ${stat.bg}`}>
                    <div className="text-[11px] font-bold opacity-80">{stat.label}</div>
                    <div className="text-2xl font-extrabold mt-0.5">{stat.val ?? 0}</div>
                  </div>
                ))}
              </div>

              <div className="themed-card rounded-[24px] p-3.5 flex flex-wrap gap-2 items-center">
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border bg-white flex-1 min-w-[180px]">
                  <Search className="w-3.5 h-3.5 opacity-60" />
                  <input
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Search title, brand or SKU..."
                    className="text-xs outline-none flex-1"
                  />
                </div>
                <select value={productStoreFilter} onChange={(e) => setProductStoreFilter(e.target.value)} className="px-3 py-1.5 rounded-full text-xs font-bold border bg-white">
                  <option value="ALL">All Sellers / Stores</option>
                  {sellers.map((s) => (
                    <option key={s._id} value={s._id}>{s.name}</option>
                  ))}
                </select>
                <select value={productCategoryFilter} onChange={(e) => setProductCategoryFilter(e.target.value)} className="px-3 py-1.5 rounded-full text-xs font-bold border bg-white">
                  <option value="ALL">All Categories</option>
                  {['Groceries', 'Fruits & Vegetables', 'Dairy & Bakery', 'Snacks & Beverages', 'Personal Care', 'Household Essentials', 'Medicines', 'Mobiles', 'Laptops', 'Electronics', 'Fashion', 'Furniture'].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <select value={productStatusFilter} onChange={(e) => setProductStatusFilter(e.target.value)} className="px-3 py-1.5 rounded-full text-xs font-bold border bg-white">
                  <option value="ALL">All Statuses</option>
                  <option value="PENDING">Pending Approval</option>
                  <option value="APPROVED">Approved</option>
                  <option value="PUBLISHED">Published Live</option>
                  <option value="REJECTED">Rejected</option>
                  <option value="SUSPENDED">Suspended</option>
                  <option value="DRAFT">Drafts</option>
                </select>
                <button onClick={() => loadAll()} className="px-4 py-1.5 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
                  Apply
                </button>
              </div>

              <div className="grid md:grid-cols-2 gap-3.5">
                {productsList.map((p) => (
                  <div key={p._id} className="themed-card rounded-[24px] p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img src={resolveMediaUrl(p.images?.[0]) || 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=200&q=80'} alt="" className="w-16 h-16 rounded-2xl object-cover shrink-0" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-sm truncate">{p.name}</span>
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-black/10">
                            {p.approvalStatus || 'PENDING'} • {p.isPublished ? 'PUBLISHED' : 'UNPUBLISHED'}
                          </span>
                        </div>
                        <div className="text-xs opacity-75 truncate">
                          {p.store?.name} ({p.store?.owner?.name || 'Seller'}) • {p.category} • {p.condition || 'BRAND_NEW'}
                        </div>
                        <div className="text-[11px] opacity-75">
                          Price: ₹{p.sellingPrice} • Stock: {p.availableStock} • SKU: {p.sku}
                        </div>
                        {p.moderationReason && <div className="text-[11px] text-red-700 truncate font-semibold">Reason: {p.moderationReason}</div>}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 shrink-0">
                      <button onClick={() => openProductReview(p)} title="Inspect Complete Details" className="p-2 rounded-full border cursor-pointer">
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      {!(p.approvalStatus === 'APPROVED' && p.isPublished) && (
                        <button onClick={() => moderateProductAction(p._id, 'APPROVED')} className="px-3 py-1 rounded-full text-[11px] font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--botanical)' }}>
                          Approve
                        </button>
                      )}
                      {p.approvalStatus !== 'REJECTED' && (
                        <button
                          onClick={() => {
                            setRejectProductTarget(p);
                            setRejectProductReason('');
                          }}
                          className="px-3 py-1 rounded-full text-[11px] font-bold bg-red-100 text-red-800 cursor-pointer"
                        >
                          Reject
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {productsList.length === 0 && (
                  <div className="themed-card rounded-[24px] p-8 text-center text-xs opacity-70 md:col-span-2">
                    No products match the selected moderation filters.
                  </div>
                )}
              </div>

              <div className="themed-card rounded-[26px] p-5 space-y-2.5">
                <h3 className="font-editorial text-2xl font-bold">Product Approval &amp; Moderation History</h3>
                <div className="space-y-1.5 max-h-60 overflow-y-auto">
                  {(productHistory.auditEntries || []).map((entry) => (
                    <div key={entry._id} className="p-2.5 rounded-xl text-xs flex flex-wrap items-center justify-between gap-2" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <span>
                        <strong>{entry.action}</strong> • Actor: {entry.actor?.name || entry.actorRole} ({entry.actorRole})
                        {entry.details?.reason ? ` • Reason: ${entry.details.reason}` : ''}
                      </span>
                      <span className="opacity-70">{new Date(entry.createdAt).toLocaleString()}</span>
                    </div>
                  ))}
                  {(!productHistory.auditEntries || productHistory.auditEntries.length === 0) && (
                    <p className="text-xs opacity-70">Moderation actions appear here automatically.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'delivery' && (
            <div className="space-y-3">
              <h2 className="font-editorial text-3xl font-bold">Delivery Fleet & Live Locations ({partners.length})</h2>
              {partners.map((p) => (
                <div key={p._id} className="themed-card rounded-[26px] p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-base">{p.fullName}</span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold text-white" style={{ backgroundColor: p.isOnline ? 'var(--botanical)' : '#6b7280' }}>
                        {p.status} • {p.isOnline ? 'ONLINE' : 'OFFLINE'}
                      </span>
                    </div>
                    <p className="text-xs opacity-75 mt-0.5">
                      {p.vehicleType} ({p.vehicleNumber}) • DL: {p.documents?.drivingLicenceNumber} • Completed: {p.metrics?.completedDeliveries} • Reliability: {p.metrics?.reliabilityScore}%
                    </p>
                    <p className="text-[11px] opacity-70 flex items-center gap-1 mt-0.5">
                      <MapPin className="w-3 h-3" /> GPS: {p.currentLocation?.coordinates?.[1]?.toFixed(4)}, {p.currentLocation?.coordinates?.[0]?.toFixed(4)}
                    </p>
                    <fieldset className="mt-3">
                      <legend className="text-[11px] font-bold">Dispatch service zones (required to activate)</legend>
                      <div className="mt-1 flex flex-wrap gap-2">
                        {zones.filter((zone) => zone.isActive).map((zone) => {
                          const selectedZones = partnerZones[p._id] || [];
                          const selected = selectedZones.includes(String(zone._id));
                          return (
                            <label key={zone._id} className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={() =>
                                  setPartnerZones((current) => ({
                                    ...current,
                                    [p._id]: selected
                                      ? selectedZones.filter((zoneId) => zoneId !== String(zone._id))
                                      : [...selectedZones, String(zone._id)],
                                  }))
                                }
                              />
                              {zone.zoneName} · {zone.city}
                            </label>
                          );
                        })}
                        {zones.every((zone) => !zone.isActive) && (
                          <span className="text-[11px] opacity-70">No active dispatch zones configured.</span>
                        )}
                      </div>
                    </fieldset>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => updatePartnerStatus(p._id, 'ACTIVE')} className="px-3.5 py-1.5 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--botanical)' }}>
                      Verify & Activate
                    </button>
                    <button onClick={() => updatePartnerStatus(p._id, p.status)} className="px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer">
                      Save Zones
                    </button>
                    <button onClick={() => updatePartnerStatus(p._id, 'SUSPENDED')} className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-red-100 text-red-800 cursor-pointer">
                      Suspend
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-editorial text-3xl font-bold">Platform Orders Monitor</h2>
                <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                  <input value={orderSearch} onChange={(e) => setOrderSearch(e.target.value)} placeholder="Search Order #" className="flex-1 sm:flex-none px-4 py-2 rounded-full text-xs border bg-white min-w-0" />
                  <button onClick={loadAll} className="px-4 py-2 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
                    Search
                  </button>
                </div>
              </div>
              {orders.map((o) => (
                <div key={o._id} className="themed-card rounded-[24px] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-extrabold text-sm">#{o.orderNumber} • {o.status}</div>
                    <div className="opacity-75">
                      Store: {o.store?.name} • Customer: {o.customer?.name} • ₹{o.priceSnapshot?.grandTotal} ({o.paymentStatus})
                    </div>
                  </div>
                  {o.paymentStatus === 'PAID' && o.refundAmount < o.priceSnapshot?.grandTotal && (
                    <button onClick={() => handleRefundOrder(o._id)} className="px-3.5 py-1.5 rounded-full font-bold bg-red-100 text-red-800 cursor-pointer">
                      Issue Refund
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {tab === 'dispatch' && dispatchData && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-editorial text-3xl font-bold">Automatic Dispatch (10 KM Radius)</h2>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900">
                  Online Riders: {partners.filter((p) => p.isOnline && p.status === 'ACTIVE').length} / {partners.length}
                </span>
              </div>
              <div className="themed-card rounded-[26px] p-5 space-y-3">
                <h3 className="font-bold text-sm">Orders Ready / Unassigned ({dispatchData.unassignedOrders?.length || 0})</h3>
                {(dispatchData.unassignedOrders || []).map((o) => (
                  <div key={o._id} className="p-3 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                    <span><strong>#{o.orderNumber}</strong> • {o.store?.name} • {o.dispatchStatus}</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <select value={manualAssignPartner[o._id] || ''} onChange={(e) => setManualAssignPartner({ ...manualAssignPartner, [o._id]: e.target.value })} className="max-w-full px-3 py-1.5 rounded-full border bg-white text-xs">
                        <option value="">Select Rider...</option>
                        {(dispatchData.activePartners || []).map((p) => (
                          <option key={p._id} value={p._id}>{p.fullName} ({p.isOnline ? 'Online' : 'Offline'})</option>
                        ))}
                      </select>
                      <button onClick={() => handleManualAssign(o._id)} className="px-3 py-1.5 rounded-full text-white font-bold cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
                        Assign
                      </button>
                      <button onClick={() => handleTriggerAutoDispatch(o._id)} className="px-3 py-1.5 rounded-full border font-bold cursor-pointer">
                        Retry Auto
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="themed-card rounded-[26px] p-5 space-y-2.5">
                <h3 className="font-bold text-sm">Recent Dispatch Assignment Logs</h3>
                {(dispatchData.assignments || []).map((a) => (
                  <div key={a._id} className="p-3 rounded-2xl text-xs flex justify-between" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                    <span>Order #{a.order?.orderNumber} • Status: <strong>{a.status}</strong> • Attempts: {a.attempts?.length || 0}</span>
                    <span>Rider: {a.assignedPartner?.fullName || a.currentCandidate?.fullName || 'Unassigned'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'finance' && (
            <div className="space-y-5">
              <div className="flex flex-wrap gap-2">
                <button onClick={() => handleGenerateSettlements('SELLER')} className="px-4 py-2 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-accent)' }}>
                  Generate Seller Settlements
                </button>
                <button onClick={() => handleGenerateSettlements('DELIVERY_PARTNER')} className="px-4 py-2 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
                  Generate Delivery Payouts
                </button>
              </div>
              <div className="grid lg:grid-cols-2 gap-5">
                <div className="themed-card rounded-[26px] p-5 space-y-2.5">
                  <h3 className="font-editorial text-2xl font-bold">Settlements & Payouts</h3>
                  {settlements.map((s) => (
                    <div key={s._id} className="p-3 rounded-2xl text-xs flex items-center justify-between" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <div>
                        <div className="font-bold">{s.settlementNumber} ({s.recipientType})</div>
                        <div className="opacity-70">{s.store?.name || s.deliveryPartner?.fullName} • Net ₹{s.netPayable}</div>
                      </div>
                      {s.status !== 'PAID' ? (
                        <button onClick={() => handleApproveSettlement(s._id)} className="px-3 py-1 rounded-full text-white font-bold cursor-pointer" style={{ backgroundColor: 'var(--botanical)' }}>
                          Approve & Pay
                        </button>
                      ) : (
                        <span className="font-bold text-emerald-700">PAID ({s.payoutReference})</span>
                      )}
                    </div>
                  ))}
                </div>
                <div className="themed-card rounded-[26px] p-5 space-y-2 max-h-96 overflow-y-auto">
                  <h3 className="font-editorial text-2xl font-bold">Immutable Financial Ledger</h3>
                  {ledger.map((l) => (
                    <div key={l._id} className="p-2.5 rounded-xl text-xs flex justify-between" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <span><strong>{l.entryType}</strong> • {l.description}</span>
                      <span className="font-extrabold">{l.direction === 'CREDIT' ? '+' : '-'}₹{l.amount}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'platform' && (
            <div className="grid lg:grid-cols-3 gap-5">
              {config && (
                <form onSubmit={handleSaveConfig} className="themed-card rounded-[26px] p-5 space-y-2.5">
                  <h3 className="font-editorial text-2xl font-bold">Commissions & 10KM Dispatch</h3>
                  <label className="text-xs font-bold block">Default Commission %</label>
                  <input type="number" value={config.defaultCommissionPercent} onChange={(e) => setConfig({ ...config, defaultCommissionPercent: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl text-xs border" />
                  <label className="text-xs font-bold block">Platform Fee (₹)</label>
                  <input type="number" value={config.platformFee} onChange={(e) => setConfig({ ...config, platformFee: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl text-xs border" />
                  <label className="text-xs font-bold block">Base Delivery Fee (₹)</label>
                  <input type="number" value={config.baseDeliveryFee} onChange={(e) => setConfig({ ...config, baseDeliveryFee: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl text-xs border" />
                  <label className="text-xs font-bold block">Strict Dispatch Radius (KM)</label>
                  <input type="number" value={10} readOnly className="w-full px-3 py-2 rounded-xl text-xs border opacity-75" />
                  <label className="text-xs font-bold block">Offer Countdown Window (Secs)</label>
                  <input type="number" min={10} max={90} value={config.dispatchTimeoutSeconds ?? 25} onChange={(e) => setConfig({ ...config, dispatchTimeoutSeconds: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl text-xs border" />
                  <label className="flex items-center gap-2 text-xs font-bold">
                    <input type="checkbox" checked={config.requireProductApproval || false} onChange={(e) => setConfig({ ...config, requireProductApproval: e.target.checked })} />
                    Require Admin Approval Before Listings Go Live
                  </label>
                  <label className="flex items-center gap-2 text-xs font-bold">
                    <input type="checkbox" checked={config.isPeakHourGlobal} onChange={(e) => setConfig({ ...config, isPeakHourGlobal: e.target.checked })} />
                    Global Peak Hour Surge Active
                  </label>
                  <button
                    type="submit"
                    disabled={user.role !== 'SUPER_ADMIN'}
                    className="w-full py-2.5 rounded-full text-xs font-bold text-white cursor-pointer disabled:opacity-45"
                    style={{ backgroundColor: 'var(--bg-noir)' }}
                  >
                    {user.role === 'SUPER_ADMIN' ? 'Save Platform Rules' : 'Super Admin Only'}
                  </button>
                </form>
              )}

              <form onSubmit={handleAddZone} className="themed-card rounded-[26px] p-5 space-y-2.5">
                <h3 className="font-editorial text-2xl font-bold">City & Zone Geofences ({zones.length})</h3>
                <input required placeholder="City" value={newZone.city} onChange={(e) => setNewZone({ ...newZone, city: e.target.value })} className="w-full px-3 py-2 rounded-xl text-xs border" />
                <input required placeholder="Zone Name" value={newZone.zoneName} onChange={(e) => setNewZone({ ...newZone, zoneName: e.target.value })} className="w-full px-3 py-2 rounded-xl text-xs border" />
                <input required placeholder="Zone Code (e.g. BLR-IND)" value={newZone.zoneCode} onChange={(e) => setNewZone({ ...newZone, zoneCode: e.target.value })} className="w-full px-3 py-2 rounded-xl text-xs border" />
                <input required placeholder="Pincodes comma-separated" value={newZone.pincodes} onChange={(e) => setNewZone({ ...newZone, pincodes: e.target.value })} className="w-full px-3 py-2 rounded-xl text-xs border" />
                <button type="submit" className="w-full py-2.5 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-accent)' }}>
                  Save Serviceable Zone
                </button>
                <div className="space-y-1 pt-2 max-h-32 overflow-y-auto text-xs">
                  {zones.map((z) => (
                    <div key={z._id} className="p-2 rounded-xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <strong>{z.zoneCode}</strong> • {z.zoneName}, {z.city}
                    </div>
                  ))}
                </div>
              </form>

              <form onSubmit={handleAddCoupon} className="themed-card rounded-[26px] p-5 space-y-2.5">
                <h3 className="font-editorial text-2xl font-bold">Campaign Coupons ({coupons.length})</h3>
                <input required placeholder="Coupon Code" value={newCoupon.code} onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value.toUpperCase() })} className="w-full px-3 py-2 rounded-xl text-xs border" />
                <input required placeholder="Title" value={newCoupon.title} onChange={(e) => setNewCoupon({ ...newCoupon, title: e.target.value })} className="w-full px-3 py-2 rounded-xl text-xs border" />
                <div className="grid grid-cols-2 gap-2">
                  <select value={newCoupon.discountType} onChange={(e) => setNewCoupon({ ...newCoupon, discountType: e.target.value })} className="px-3 py-2 rounded-xl text-xs border">
                    <option value="PERCENTAGE">% Off</option>
                    <option value="FLAT">Flat ₹</option>
                  </select>
                  <input type="number" value={newCoupon.discountValue} onChange={(e) => setNewCoupon({ ...newCoupon, discountValue: Number(e.target.value) })} className="px-3 py-2 rounded-xl text-xs border" />
                </div>
                <button type="submit" className="w-full py-2.5 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
                  Launch Coupon
                </button>
                <div className="space-y-1 pt-2 max-h-32 overflow-y-auto text-xs">
                  {coupons.map((c) => (
                    <div key={c._id} className="p-2 rounded-xl flex justify-between" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                      <strong>{c.code}</strong>
                      <span>Used {c.usedCount}/{c.usageLimit}</span>
                    </div>
                  ))}
                </div>
              </form>
            </div>
          )}

          {tab === 'governance' && (
            <div className="grid lg:grid-cols-2 gap-5">
              <div className="themed-card rounded-[26px] p-5 space-y-3">
                <h3 className="font-editorial text-2xl font-bold flex items-center gap-2"><MessageSquare className="w-5 h-5" /> Support & Dispute Queue</h3>
                {tickets.map((t) => (
                  <div key={t._id} className="p-3 rounded-2xl text-xs space-y-2" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                    <div className="flex justify-between font-bold">
                      <span>{t.ticketNumber} • {t.subject}</span>
                      <span>{t.status}</span>
                    </div>
                    <p className="opacity-75">{t.description}</p>
                    {t.status !== 'RESOLVED' && (
                      <button
                        onClick={async () => {
                          await api.post(`/support/tickets/${t._id}/reply`, {
                            message: 'Resolved by WayneMart Admin Support Desk',
                            status: 'RESOLVED',
                          });
                          notify('Ticket resolved');
                          loadAll();
                        }}
                        className="px-3 py-1 rounded-full text-white font-bold cursor-pointer"
                        style={{ backgroundColor: 'var(--botanical)' }}
                      >
                        Mark Resolved
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="themed-card rounded-[26px] p-5 space-y-2 max-h-[500px] overflow-y-auto">
                <h3 className="font-editorial text-2xl font-bold">Security Audit Trail & SLA Alerts</h3>
                {(auditData?.auditLogs || []).map((log) => (
                  <div key={log._id} className="p-2.5 rounded-xl text-xs flex justify-between" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                    <span><strong>{log.action}</strong> ({log.actorRole})</span>
                    <span className="opacity-70">{new Date(log.createdAt).toLocaleTimeString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
            </>
          )}
        </main>
      </div>

      <AnimatePresence>
        {previewProduct && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto" onClick={() => setPreviewProduct(null)}>
            <div className="themed-card rounded-[28px] p-6 max-w-xl w-full space-y-4 my-auto" onClick={(e) => e.stopPropagation()}>
              <div className="flex justify-between items-center">
                <div>
                  <span className="text-[10px] font-bold uppercase opacity-65">
                    {previewProduct.approvalStatus} • {previewProduct.isPublished ? 'PUBLISHED' : 'UNPUBLISHED'}
                  </span>
                  <h3 className="font-editorial text-2xl font-bold">Complete Listing Review</h3>
                </div>
                <button onClick={() => setPreviewProduct(null)} className="p-1 rounded-full cursor-pointer"><X className="w-4 h-4" /></button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(previewProduct.images?.length ? previewProduct.images : ['https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=600&q=80']).slice(0, 3).map((img, i) => (
                  <img key={i} src={resolveMediaUrl(img)} alt="" className={`w-full object-cover rounded-2xl ${i === 0 ? 'col-span-3 h-44' : 'h-20'}`} />
                ))}
              </div>

              <div className="text-xs space-y-1.5">
                <div className="font-bold text-base">{previewProduct.name}</div>
                <div className="opacity-75">
                  {previewProduct.category} • {previewProduct.condition || 'BRAND_NEW'} • SKU {previewProduct.sku} • Price ₹{previewProduct.sellingPrice} (MRP ₹{previewProduct.mrp}) • Stock {previewProduct.availableStock}
                </div>
                <p className="opacity-85">{previewProduct.description || 'No description provided.'}</p>
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5 text-[11px]">
                <div className="p-3 rounded-2xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                  <div className="font-bold uppercase opacity-65 mb-1">Store Details</div>
                  <div className="font-bold">{previewProduct.store?.name || 'Store'}</div>
                  <div>Status: {previewProduct.store?.status}</div>
                  <div>{previewProduct.store?.address?.line1}, {previewProduct.store?.address?.city}</div>
                </div>
                <div className="p-3 rounded-2xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                  <div className="font-bold uppercase opacity-65 mb-1">Seller Owner Details</div>
                  <div className="font-bold">{previewProduct.store?.owner?.name || 'Verified Seller'}</div>
                  <div>{previewProduct.store?.owner?.email || 'Email on file'}</div>
                  <div>{previewProduct.store?.owner?.phone || 'Phone on file'}</div>
                </div>
              </div>

              {previewProduct.moderationHistory?.length > 0 && (
                <div className="p-3 rounded-2xl text-[11px] space-y-1 max-h-28 overflow-y-auto" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                  <div className="font-bold uppercase opacity-65">Approval History</div>
                  {previewProduct.moderationHistory.map((h, idx) => (
                    <div key={idx} className="flex justify-between gap-2">
                      <span><strong>{h.status}</strong> {h.reason ? `— ${h.reason}` : ''}</span>
                      <span className="opacity-65">{new Date(h.at).toLocaleDateString()}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  onClick={() => {
                    const target = previewProduct;
                    setPreviewProduct(null);
                    setRejectProductTarget(target);
                    setRejectProductReason('');
                  }}
                  className="px-4 py-2 rounded-full text-xs font-bold bg-red-100 text-red-900 cursor-pointer"
                >
                  Reject with Reason
                </button>
                <button onClick={() => moderateProductAction(previewProduct._id, 'SUSPENDED', 'Policy violation')} className="px-4 py-2 rounded-full text-xs font-bold bg-amber-100 text-amber-900 cursor-pointer">
                  Suspend
                </button>
                <button onClick={() => moderateProductAction(previewProduct._id, 'APPROVED')} className="px-4 py-2 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--botanical)' }}>
                  Approve &amp; Publish Listing
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {rejectProductTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" onClick={() => setRejectProductTarget(null)}>
            <div className="themed-card rounded-[28px] p-6 max-w-sm w-full space-y-4" onClick={(e) => e.stopPropagation()}>
              <h3 className="font-editorial text-2xl font-bold">Reject &ldquo;{rejectProductTarget.name}&rdquo;</h3>
              <textarea
                rows={3}
                value={rejectProductReason}
                onChange={(e) => setRejectProductReason(e.target.value)}
                placeholder="Mandatory rejection reason for Seller..."
                className="w-full p-3 rounded-2xl text-xs border"
              />
              <div className="flex justify-end gap-2">
                <button onClick={() => setRejectProductTarget(null)} className="px-4 py-2 rounded-full text-xs font-bold border cursor-pointer">Cancel</button>
                <button
                  disabled={!rejectProductReason.trim()}
                  onClick={() => moderateProductAction(rejectProductTarget._id, 'REJECTED', rejectProductReason.trim())}
                  className="px-4 py-2 rounded-full text-xs font-bold bg-red-700 text-white cursor-pointer disabled:opacity-40"
                >
                  Confirm Reject
                </button>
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
      <AdminCommandCenter />
    </ThemeProvider>
  );
}
