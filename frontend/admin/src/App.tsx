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
import { api, SOCKET_URL } from './lib/api';
import { ThemeProvider, ThemeSwitcher } from './context/ThemeContext';

type AdminTab =
  | 'overview'
  | 'users'
  | 'sellers'
  | 'products'
  | 'orders'
  | 'dispatch'
  | 'delivery'
  | 'finance'
  | 'platform'
  | 'governance';

function AdminCommandCenter() {
  const [user, setUser] = useState<{ id: string; name: string; role: string } | null>(null);
  const [email, setEmail] = useState('admin@waynemart.com');
  const [password, setPassword] = useState('Password@123');
  const [tab, setTab] = useState<AdminTab>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toast, setToast] = useState('');

  const [overview, setOverview] = useState<any>(null);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [userRoleFilter, setUserRoleFilter] = useState('ALL');
  const [userSearch, setUserSearch] = useState('');

  const [sellers, setSellers] = useState<any[]>([]);
  const [sellerStatusFilter, setSellerStatusFilter] = useState('ALL');

  const [productsList, setProductsList] = useState<any[]>([]);
  const [productStatusFilter, setProductStatusFilter] = useState('ALL');
  const [previewProduct, setPreviewProduct] = useState<any | null>(null);
  const [rejectProductTarget, setRejectProductTarget] = useState<any | null>(null);
  const [rejectProductReason, setRejectProductReason] = useState('');

  const [partners, setPartners] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [orderSearch, setOrderSearch] = useState('');
  const [dispatchData, setDispatchData] = useState<any>(null);
  const [settlements, setSettlements] = useState<any[]>([]);
  const [ledger, setLedger] = useState<any[]>([]);
  const [zones, setZones] = useState<any[]>([]);
  const [coupons, setCoupons] = useState<any[]>([]);
  const [config, setConfig] = useState<any>(null);
  const [auditData, setAuditData] = useState<any>(null);
  const [tickets, setTickets] = useState<any[]>([]);
  const [manualAssignPartner, setManualAssignPartner] = useState<Record<string, string>>({});
  const [newZone, setNewZone] = useState({ city: 'Mumbai', state: 'Maharashtra', zoneName: 'Bandra West', zoneCode: 'MUM-BAN', pincodes: '400050', lat: 19.0596, lng: 72.8295 });
  const [newCoupon, setNewCoupon] = useState({ code: '', title: '', discountType: 'PERCENTAGE', discountValue: 15, minOrderValue: 199, validUntil: '2027-12-31' });

  const notify = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(''), 3000);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewProduct(null);
        setRejectProductTarget(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const loadAll = async () => {
    try {
      const [ov, usr, sel, prod, del, ord, disp, stl, ldg, zn, cpn, cfg, aud, tkt] = await Promise.all([
        api.get('/admin/overview'),
        api.get(`/admin/users?role=${userRoleFilter}${userSearch ? `&search=${encodeURIComponent(userSearch)}` : ''}`),
        api.get('/admin/sellers'),
        api.get(`/admin/products?approvalStatus=${productStatusFilter}`),
        api.get('/admin/delivery-partners'),
        api.get(`/admin/orders${orderSearch ? `?search=${encodeURIComponent(orderSearch)}` : ''}`),
        api.get('/dispatch/monitor'),
        api.get('/payments/settlements'),
        api.get('/payments/ledger'),
        api.get('/admin/zones'),
        api.get('/admin/coupons'),
        api.get('/admin/config'),
        api.get('/admin/audit-fraud'),
        api.get('/support/tickets'),
      ]);
      setOverview(ov.data.data);
      setUsersList(usr.data.data || []);
      setSellers(sel.data.data || []);
      setProductsList(prod.data.data || []);
      setPartners(del.data.data || []);
      setOrders(ord.data.data || []);
      setDispatchData(disp.data.data);
      setSettlements(stl.data.data || []);
      setLedger(ldg.data.data || []);
      setZones(zn.data.data || []);
      setCoupons(cpn.data.data || []);
      setConfig(cfg.data.data);
      setAuditData(aud.data.data);
      setTickets(tkt.data.data || []);
    } catch {
      // handled cleanly
    }
  };

  useEffect(() => {
    const token = localStorage.getItem('waynemart_admin_token');
    if (token) {
      api
        .get('/auth/me')
        .then((r) => {
          setUser(r.data.data.user);
          loadAll();
        })
        .catch(() => localStorage.removeItem('waynemart_admin_token'));
    }
  }, []);

  useEffect(() => {
    if (user) loadAll();
  }, [userRoleFilter, productStatusFilter]);

  useEffect(() => {
    if (!user) return;
    const token = localStorage.getItem('waynemart_admin_token');
    if (!token) return;
    const socket = io(SOCKET_URL, { auth: { token } });
    socket.on('dispatch:unassigned', (d: { orderNumber: string }) => {
      notify(`Dispatch alert: Order #${d.orderNumber} needs manual assignment`);
      loadAll();
    });
    socket.on('fleet:location_update', () => loadAll());
    return () => {
      socket.disconnect();
    };
  }, [user?.id]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/auth/login', { email, password });
      localStorage.setItem('waynemart_admin_token', res.data.data.accessToken);
      localStorage.setItem('waynemart_admin_refresh', res.data.data.refreshToken);
      setUser(res.data.data.user);
      await loadAll();
    } catch (err: unknown) {
      notify((err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Login failed');
    }
  };

  const toggleUserStatus = async (userId: string, isActive: boolean) => {
    await api.patch(`/admin/users/${userId}/status`, { isActive });
    notify(`User account ${isActive ? 'activated' : 'suspended'}`);
    await loadAll();
  };

  const updateSellerStatus = async (storeId: string, status: string) => {
    await api.patch(`/admin/sellers/${storeId}/status`, { status });
    notify(`Store status set to ${status}`);
    await loadAll();
  };

  const moderateProductAction = async (productId: string, approvalStatus: 'APPROVED' | 'REJECTED' | 'SUSPENDED', moderationReason = '') => {
    try {
      await api.patch(`/admin/products/${productId}/moderation`, { approvalStatus, moderationReason });
      notify(`Product listing marked ${approvalStatus}`);
      setRejectProductTarget(null);
      setRejectProductReason('');
      await loadAll();
    } catch (err: unknown) {
      notify((err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Moderation failed');
    }
  };

  const updatePartnerStatus = async (partnerId: string, status: string) => {
    await api.patch(`/admin/delivery-partners/${partnerId}/status`, { status, verified: status === 'ACTIVE' });
    notify(`Delivery partner updated to ${status}`);
    await loadAll();
  };

  const handleManualAssign = async (orderId: string) => {
    const partnerId = manualAssignPartner[orderId];
    if (!partnerId) return notify('Select a delivery partner first');
    await api.post(`/dispatch/orders/${orderId}/manual-assign`, { partnerId });
    notify('Rider manually assigned & notified');
    await loadAll();
  };

  const handleTriggerAutoDispatch = async (orderId: string) => {
    await api.post(`/dispatch/orders/${orderId}/auto`);
    notify('Automatic 10 KM dispatch triggered');
    await loadAll();
  };

  const handleRefundOrder = async (orderId: string) => {
    await api.post('/payments/refunds', { orderId, reason: 'Admin approved dispute refund', refundToWallet: true });
    notify('Refund credited & recorded in Financial Ledger');
    await loadAll();
  };

  const handleGenerateSettlements = async (recipientType: 'SELLER' | 'DELIVERY_PARTNER') => {
    const res = await api.post('/payments/settlements/generate', { recipientType });
    notify(res.data.message);
    await loadAll();
  };

  const handleApproveSettlement = async (id: string) => {
    await api.post(`/payments/settlements/${id}/approve`);
    notify('Settlement approved & UTR recorded');
    await loadAll();
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.patch('/admin/config', config);
    notify('Platform rules, commissions & 10KM dispatch config saved');
    await loadAll();
  };

  const handleAddZone = async (e: React.FormEvent) => {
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

  const handleAddCoupon = async (e: React.FormEvent) => {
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
    a.download = `waynemart-admin-analytics.json`;
    a.click();
  };

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="themed-card rounded-[32px] max-w-md w-full overflow-hidden">
          <div className="p-6 text-white flex items-center justify-between" style={{ backgroundColor: 'var(--bg-nav)' }}>
            <div>
              <div className="font-editorial text-3xl font-bold">WayneMart Admin</div>
              <p className="text-xs opacity-75">Seeded Admin: admin@waynemart.com / Password@123</p>
            </div>
            <ThemeSwitcher />
          </div>
          <form onSubmit={handleLogin} className="p-6 space-y-3.5">
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Admin Email" className="w-full px-4 py-2.5 rounded-2xl text-xs border" />
            <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" className="w-full px-4 py-2.5 rounded-2xl text-xs border" />
            <button type="submit" className="w-full py-3 rounded-full text-xs font-extrabold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
              Enter Command Console
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'overview', label: 'Executive BI', icon: BarChart3 },
    { id: 'users', label: 'Users & Staff', icon: Users },
    { id: 'sellers', label: 'Seller Approvals', icon: Store, badge: sellers.filter((s) => s.status === 'PENDING_APPROVAL').length || undefined },
    { id: 'products', label: 'Product Moderation', icon: PackageCheck, badge: productsList.filter((p) => p.approvalStatus === 'PENDING_APPROVAL').length || undefined },
    { id: 'orders', label: 'Orders Control', icon: ClipboardList },
    { id: 'dispatch', label: '10KM Dispatch', icon: Radio, badge: dispatchData?.unassignedOrders?.length || undefined },
    { id: 'delivery', label: 'Delivery Fleet', icon: Bike },
    { id: 'finance', label: 'Finance & Payouts', icon: Wallet },
    { id: 'platform', label: 'Zones & Config', icon: Settings },
    { id: 'governance', label: 'Support & Audit', icon: AlertOctagon },
  ];

  const filteredSellers = sellerStatusFilter === 'ALL' ? sellers : sellers.filter((s) => s.status === sellerStatusFilter);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-40 px-4 py-2.5 flex items-center justify-between gap-3 text-white shadow-lg" style={{ backgroundColor: 'var(--bg-nav)' }}>
        <div className="flex items-center gap-3">
          <button onClick={() => setMobileNavOpen((v) => !v)} className="lg:hidden w-9 h-9 rounded-full bg-white/15 flex items-center justify-center cursor-pointer">
            {mobileNavOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <button onClick={() => setSidebarCollapsed((c) => !c)} className="hidden lg:flex w-8 h-8 rounded-full bg-white/15 items-center justify-center cursor-pointer">
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center"><ShieldCheck className="w-4 h-4" /></div>
            <div>
              <div className="font-editorial text-lg font-bold leading-none">WAYNEMART COMMAND</div>
              <div className="text-[10px] opacity-75">{user.role} • {config?.dispatchRadiusKm ?? 10} KM Auto-Dispatch</div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <ThemeSwitcher />
          <button
            onClick={() => {
              localStorage.removeItem('waynemart_admin_token');
              setUser(null);
            }}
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
        {/* Desktop Collapsible SaaS Sidebar */}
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

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div className="lg:hidden fixed inset-0 top-14 z-40 bg-black/45" onClick={() => setMobileNavOpen(false)}>
            <div className="w-64 h-full p-4 space-y-1.5" style={{ backgroundColor: 'var(--bg-card)' }} onClick={(e) => e.stopPropagation()}>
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
          {/* 1. OVERVIEW */}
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
                  {(overview.topStores || []).map((st: any) => (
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
                    {(overview.forecast?.suggestions || []).slice(0, 6).map((s: any) => (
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

          {/* 2. USER MANAGEMENT */}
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

          {/* 3. SELLERS */}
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
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-base">{s.name}</span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold text-white" style={{ backgroundColor: s.status === 'ACTIVE' ? 'var(--botanical)' : '#b45309' }}>
                        {s.status}
                      </span>
                    </div>
                    <p className="text-xs opacity-75">
                      Owner: {s.ownerDetails?.fullName} • {s.address?.line1}, {s.address?.city} • GST: {s.documents?.gstNumber || 'N/A'}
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

          {/* 4. PRODUCT APPROVALS & MODERATION */}
          {tab === 'products' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-editorial text-3xl font-bold">Product Approvals & Moderation ({productsList.length})</h2>
                <select value={productStatusFilter} onChange={(e) => setProductStatusFilter(e.target.value)} className="px-3.5 py-2 rounded-full text-xs font-bold border bg-white">
                  <option value="ALL">All Statuses</option>
                  <option value="PENDING_APPROVAL">Pending Approval</option>
                  <option value="APPROVED">Approved</option>
                  <option value="REJECTED">Rejected</option>
                  <option value="SUSPENDED">Suspended</option>
                  <option value="DRAFT">Drafts</option>
                </select>
              </div>
              <div className="grid md:grid-cols-2 gap-3.5">
                {productsList.map((p) => (
                  <div key={p._id} className="themed-card rounded-[24px] p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img src={p.images?.[0] || 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=200&q=80'} alt="" className="w-14 h-14 rounded-2xl object-cover shrink-0" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm truncate">{p.name}</span>
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-black/10">{p.approvalStatus || 'APPROVED'}</span>
                        </div>
                        <div className="text-xs opacity-75 truncate">{p.store?.name} • {p.category} • ₹{p.sellingPrice}</div>
                        {p.moderationReason && <div className="text-[11px] text-red-700 truncate">Reason: {p.moderationReason}</div>}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 shrink-0">
                      <button onClick={() => setPreviewProduct(p)} title="Inspect Listing" className="p-2 rounded-full border cursor-pointer">
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => moderateProductAction(p._id, 'APPROVED')} className="px-3 py-1 rounded-full text-[11px] font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--botanical)' }}>
                        Approve
                      </button>
                      <button
                        onClick={() => {
                          setRejectProductTarget(p);
                          setRejectProductReason('');
                        }}
                        className="px-3 py-1 rounded-full text-[11px] font-bold bg-red-100 text-red-800 cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 5. DELIVERY FLEET */}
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
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => updatePartnerStatus(p._id, 'ACTIVE')} className="px-3.5 py-1.5 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--botanical)' }}>
                      Verify & Activate
                    </button>
                    <button onClick={() => updatePartnerStatus(p._id, 'SUSPENDED')} className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-red-100 text-red-800 cursor-pointer">
                      Suspend
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 6. ORDERS */}
          {tab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-editorial text-3xl font-bold">Platform Orders Monitor</h2>
                <div className="flex gap-2">
                  <input value={orderSearch} onChange={(e) => setOrderSearch(e.target.value)} placeholder="Search Order #" className="px-4 py-2 rounded-full text-xs border bg-white" />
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

          {/* 7. 10KM DISPATCH CONTROL */}
          {tab === 'dispatch' && dispatchData && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-editorial text-3xl font-bold">Automatic Dispatch ({config?.dispatchRadiusKm ?? 10} KM Radius)</h2>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900">
                  Online Riders: {partners.filter((p) => p.isOnline && p.status === 'ACTIVE').length} / {partners.length}
                </span>
              </div>
              <div className="themed-card rounded-[26px] p-5 space-y-3">
                <h3 className="font-bold text-sm">Orders Ready / Unassigned ({dispatchData.unassignedOrders?.length || 0})</h3>
                {(dispatchData.unassignedOrders || []).map((o: any) => (
                  <div key={o._id} className="p-3 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                    <span><strong>#{o.orderNumber}</strong> • {o.store?.name} • {o.dispatchStatus}</span>
                    <div className="flex items-center gap-2">
                      <select value={manualAssignPartner[o._id] || ''} onChange={(e) => setManualAssignPartner({ ...manualAssignPartner, [o._id]: e.target.value })} className="px-3 py-1.5 rounded-full border bg-white text-xs">
                        <option value="">Select Rider...</option>
                        {(dispatchData.activePartners || []).map((p: any) => (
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
                {(dispatchData.assignments || []).map((a: any) => (
                  <div key={a._id} className="p-3 rounded-2xl text-xs flex justify-between" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                    <span>Order #{a.order?.orderNumber} • Status: <strong>{a.status}</strong> • Attempts: {a.attempts?.length || 0}</span>
                    <span>Rider: {a.assignedPartner?.fullName || a.currentCandidate?.fullName || 'Unassigned'}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 8. FINANCE */}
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

          {/* 9. ZONES & CONFIG */}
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
                  <input type="number" min={1} max={10} value={config.dispatchRadiusKm ?? 10} onChange={(e) => setConfig({ ...config, dispatchRadiusKm: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl text-xs border" />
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
                  <button type="submit" className="w-full py-2.5 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
                    Save Platform Rules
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

          {/* 10. GOVERNANCE & SUPPORT */}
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
                {(auditData?.auditLogs || []).map((log: any) => (
                  <div key={log._id} className="p-2.5 rounded-xl text-xs flex justify-between" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                    <span><strong>{log.action}</strong> ({log.actorRole})</span>
                    <span className="opacity-70">{new Date(log.createdAt).toLocaleTimeString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Product Moderation Preview Modal */}
      <AnimatePresence>
        {previewProduct && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" onClick={() => setPreviewProduct(null)}>
            <div className="themed-card rounded-[28px] p-6 max-w-md w-full space-y-4" onClick={(e) => e.stopPropagation()}>
              <div className="flex justify-between items-center">
                <h3 className="font-editorial text-2xl font-bold">Listing Review</h3>
                <button onClick={() => setPreviewProduct(null)} className="p-1 rounded-full cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <img src={previewProduct.images?.[0] || 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=600&q=80'} alt="" className="w-full h-44 object-cover rounded-2xl" />
              <div className="text-xs space-y-1">
                <div className="font-bold text-base">{previewProduct.name}</div>
                <div className="opacity-70">{previewProduct.category} • SKU {previewProduct.sku} • ₹{previewProduct.sellingPrice}</div>
                <p className="opacity-85">{previewProduct.description}</p>
              </div>
              <div className="flex justify-end gap-2">
                <button onClick={() => moderateProductAction(previewProduct._id, 'SUSPENDED', 'Policy violation')} className="px-4 py-2 rounded-full text-xs font-bold bg-amber-100 text-amber-900 cursor-pointer">
                  Suspend
                </button>
                <button onClick={() => moderateProductAction(previewProduct._id, 'APPROVED')} className="px-4 py-2 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--botanical)' }}>
                  Approve Listing
                </button>
              </div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* Mandatory Rejection Reason Modal */}
      <AnimatePresence>
        {rejectProductTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4" onClick={() => setRejectProductTarget(null)}>
            <div className="themed-card rounded-[28px] p-6 max-w-sm w-full space-y-4" onClick={(e) => e.stopPropagation()}>
              <h3 className="font-editorial text-2xl font-bold">Reject "{rejectProductTarget.name}"</h3>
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
