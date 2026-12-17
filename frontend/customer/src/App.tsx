import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  MapPin,
  Search,
  ShoppingBag,
  Sparkles,
  Heart,
  Plus,
  Check,
  Clock,
  Store,
  Bell,
  User as UserIcon,
  LogOut,
  Navigation,
  Home,
  Package,
  SlidersHorizontal,
  ArrowRight,
  Leaf,
  Bike,
  ShieldCheck,
  Truck,
  ShoppingCart,
  X,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Menu,
  Trash2,
  Loader2,
  SearchX,
} from 'lucide-react';
import { api } from './lib/api';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { ThemeSwitcher } from './components/ThemeSwitcher';
import { AccountRoleChoice, AuthModal, PortalTarget } from './components/AuthModal';
import { ProductDetailModal } from './components/ProductDetailModal';
import { CartDrawer } from './components/CartDrawer';
import { OrdersView } from './components/OrdersView';
import { AccountHubView } from './components/AccountHubView';
import { EditorialFooter } from './components/EditorialFooter';
import { ShopifyHeroSection, FullscreenVideoHero } from './components/ShopifyHeroSection';
import { ShopifyLowerSections } from './components/ShopifyLowerSections';
import { ActionFeedbackPopup, FeedbackPopupState } from './components/ActionFeedbackPopup';
import { Address, CartData, ProductItem, StoreItem, UserProfile } from './types';

type CustomerTab = 'shop' | 'orders' | 'account' | 'wishlist' | 'notfound';

function getCustomerTabFromPath(pathname: string): CustomerTab {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/' || clean === '/cart') return 'shop';
  if (clean === '/orders') return 'orders';
  if (clean === '/account') return 'account';
  if (clean === '/wishlist') return 'wishlist';
  return 'notfound';
}

const SellerPanel = lazy(() => import('../../seller/src/App'));
const DeliveryPanel = lazy(() => import('../../delivery/src/App'));
const AdminPanel = lazy(() => import('../../admin/src/App'));

function CustomerExperience({
  onSwitchPortal,
  portalBar,
}: {
  onSwitchPortal: (p: PortalTarget) => void;
  portalBar: React.ReactNode;
}) {
  const { theme } = useTheme();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [tab, setTab] = useState<CustomerTab>(() => getCustomerTabFromPath(window.location.pathname));
  const [scrolled, setScrolled] = useState(false);
  const [authRolePreset, setAuthRolePreset] = useState<AccountRoleChoice>('CUSTOMER');
  const [coords, setCoords] = useState<{ lat: number; lng: number; label: string }>({
    lat: 12.9718,
    lng: 77.6412,
    label: 'Indiranagar, Bengaluru',
  });
  const [selectedAddress, setSelectedAddress] = useState<Address | null>(null);
  const [stores, setStores] = useState<StoreItem[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState<string>('');
  const [categories, setCategories] = useState<Array<{ id: string; name: string; tagline: string }>>([]);
  const [activeCategory, setActiveCategory] = useState<string>('ALL');
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('popular');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [conditionFilter, setConditionFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCatalogCount, setTotalCatalogCount] = useState(0);

  const [cart, setCart] = useState<CartData | null>(null);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [notifications, setNotifications] = useState<Array<{ _id: string; title: string; message: string; isRead: boolean; createdAt: string }>>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [authOpen, setAuthOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(() => window.location.pathname === '/cart');
  const [detailProductId, setDetailProductId] = useState<string | null>(() => {
    const p = new URLSearchParams(window.location.search).get('product');
    return p || null;
  });
  const [justAddedMap, setJustAddedMap] = useState<Record<string, boolean>>({});
  const [pendingActionMap, setPendingActionMap] = useState<Record<string, boolean>>({});
  const [actionPopup, setActionPopup] = useState<FeedbackPopupState | null>(null);
  const [wishlistProducts, setWishlistProducts] = useState<ProductItem[]>([]);
  const [toast, setToast] = useState('');
  const [loadingProducts, setLoadingProducts] = useState(true);

  const navigateTab = (nextTab: CustomerTab) => {
    setTab(nextTab);
    setMobileMenuOpen(false);
    setCategoryMenuOpen(false);
    setNotifOpen(false);
    const pathMap: Record<CustomerTab, string> = {
      shop: '/',
      orders: '/orders',
      account: '/account',
      wishlist: '/wishlist',
      notfound: '/404',
    };
    const nextPath = pathMap[nextTab];
    if (nextPath && nextTab !== 'notfound' && window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    const onPopState = () => {
      if (!['/seller', '/delivery', '/admin'].some((p) => window.location.pathname.startsWith(p))) {
        setTab(getCustomerTabFromPath(window.location.pathname));
        setCartOpen(window.location.pathname === '/cart');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCategoryMenuOpen(false);
        setNotifOpen(false);
        setMobileMenuOpen(false);
      }
    };
    const onDocClick = () => {
      setCategoryMenuOpen(false);
      setNotifOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('click', onDocClick);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('click', onDocClick);
    };
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2600);
  };

  const fetchCart = async () => {
    if (!localStorage.getItem('waynemart_customer_token')) {
      setCart(null);
      return;
    }
    try {
      const res = await api.get(`/cart?lat=${coords.lat}&lng=${coords.lng}`);
      setCart(res.data.data);
    } catch {
      setCart(null);
    }
  };

  const bootstrapSession = async () => {
    const token = localStorage.getItem('waynemart_customer_token');
    if (token) {
      try {
        const [meRes, notifRes] = await Promise.all([api.get('/auth/me'), api.get('/notifications')]);
        const u: UserProfile = meRes.data.data.user;
        setUser(u);
        const def = u.addresses?.find((a) => a.isDefault) || u.addresses?.[0] || null;
        if (def) {
          setSelectedAddress(def);
          if (def.location?.coordinates) {
            setCoords({ lat: def.location.coordinates[1], lng: def.location.coordinates[0], label: `${def.line1}, ${def.city}` });
          }
        }
        setUnreadNotifs(notifRes.data.data.unreadCount || 0);
        setNotifications(notifRes.data.data.notifications || []);
      } catch {
        localStorage.removeItem('waynemart_customer_token');
      }
    }
  };

  const fetchWishlistProducts = async () => {
    if (!localStorage.getItem('waynemart_customer_token')) {
      setWishlistProducts([]);
      return;
    }
    try {
      const res = await api.get('/customer/wishlist');
      setWishlistProducts(res.data.data || []);
    } catch {
      setWishlistProducts([]);
    }
  };

  const fetchDiscovery = async () => {
    const [catRes, storeRes] = await Promise.all([
      api.get('/quick-commerce/categories'),
      api.get(`/quick-commerce/stores/nearby?lat=${coords.lat}&lng=${coords.lng}`),
    ]);
    setCategories(catRes.data.data || []);
    setStores(storeRes.data.data || []);
  };

  const fetchProducts = async () => {
    setLoadingProducts(true);
    try {
      const params = new URLSearchParams();
      if (selectedStoreId) params.set('storeId', selectedStoreId);
      if (activeCategory !== 'ALL') params.set('category', activeCategory);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      if (inStockOnly) params.set('inStockOnly', 'true');
      if (minPrice.trim()) params.set('minPrice', minPrice.trim());
      if (maxPrice.trim()) params.set('maxPrice', maxPrice.trim());
      if (conditionFilter !== 'ALL') params.set('condition', conditionFilter);
      params.set('sort', sortBy);
      params.set('page', String(page));
      params.set('limit', '12');

      const res = await api.get(`/quick-commerce/products?${params.toString()}`);
      setProducts(res.data.data || []);
      setTotalPages(res.data.meta?.totalPages || 1);
      setTotalCatalogCount(res.data.meta?.total ?? (res.data.data?.length || 0));
    } finally {
      setLoadingProducts(false);
    }
  };

  useEffect(() => {
    bootstrapSession();
  }, []);

  useEffect(() => {
    fetchDiscovery();
    fetchCart();
    if (user?.id) fetchWishlistProducts();
  }, [coords.lat, coords.lng, user?.id]);

  useEffect(() => {
    setPage(1);
  }, [selectedStoreId, activeCategory, searchQuery, sortBy, inStockOnly, minPrice, maxPrice, conditionFilter]);

  useEffect(() => {
    const timer = setTimeout(fetchProducts, 180);
    return () => clearTimeout(timer);
  }, [selectedStoreId, activeCategory, searchQuery, sortBy, inStockOnly, minPrice, maxPrice, conditionFilter, page]);

  const detectGpsLocation = () => {
    if (!navigator.geolocation) {
      showToast('GPS unavailable; using Indiranagar Bengaluru');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude, label: 'Current GPS Location' });
        showToast('Updated nearby stores for your GPS coordinates');
      },
      () => {
        setCoords({ lat: 12.9352, lng: 77.6271, label: 'Koramangala 4th Block, Bengaluru' });
        showToast('Switched location to Koramangala cluster');
      }
    );
  };

  const handleAddToCart = async (productId: string, variantLabel = '', productSnapshot?: ProductItem) => {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    const lockKey = `cart:${productId}`;
    if (pendingActionMap[lockKey]) return;
    setPendingActionMap((prev) => ({ ...prev, [lockKey]: true }));
    try {
      const res = await api.post('/cart/items', { productId, quantity: 1, variantLabel });
      const updatedCart: CartData = res.data.data;
      setCart(updatedCart);
      setJustAddedMap((p) => ({ ...p, [productId]: true }));
      setTimeout(() => setJustAddedMap((p) => ({ ...p, [productId]: false })), 1100);

      const matched =
        productSnapshot ||
        products.find((item) => item._id === productId) ||
        wishlistProducts.find((item) => item._id === productId) ||
        updatedCart.storeBuckets?.flatMap((b) => b.items).find((i) => i.product?._id === productId)?.product;
      if (matched) {
        setActionPopup({
          type: 'CART',
          product: matched,
          quantity: 1,
          totalCount: updatedCart.totalItemsCount || 1,
        });
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Could not add item';
      showToast(msg);
    } finally {
      setPendingActionMap((prev) => ({ ...prev, [lockKey]: false }));
    }
  };

  const handleBuyNow = async (product: ProductItem, variantLabel = '') => {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    const lockKey = `cart:${product._id}`;
    if (pendingActionMap[lockKey]) return;
    setPendingActionMap((prev) => ({ ...prev, [lockKey]: true }));
    try {
      const res = await api.post('/cart/items', { productId: product._id, quantity: 1, variantLabel });
      setCart(res.data.data);
      setDetailProductId(null);
      setActionPopup(null);
      setCartOpen(true);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Could not process express buy';
      showToast(msg);
    } finally {
      setPendingActionMap((prev) => ({ ...prev, [lockKey]: false }));
    }
  };

  const handleToggleWishlist = async (productId: string, productSnapshot?: ProductItem) => {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    const lockKey = `wish:${productId}`;
    if (pendingActionMap[lockKey]) return;
    setPendingActionMap((prev) => ({ ...prev, [lockKey]: true }));
    const wasWished = user.wishlist?.includes(productId) || false;
    try {
      const res = await api.post(`/customer/wishlist/${productId}`);
      const nextIds: string[] = res.data.data.wishlistIds || [];
      setUser((prev) => (prev ? { ...prev, wishlist: nextIds } : prev));
      fetchWishlistProducts();

      if (wasWished) {
        showToast('Removed from Wishlist');
      } else {
        let matched =
          productSnapshot ||
          products.find((item) => item._id === productId) ||
          wishlistProducts.find((item) => item._id === productId);
        if (!matched) {
          try {
            const pRes = await api.get(`/quick-commerce/products/${productId}`);
            matched = pRes.data?.data?.product;
          } catch {
            matched = undefined;
          }
        }
        if (matched) {
          setActionPopup({
            type: 'WISHLIST',
            product: matched,
            quantity: 1,
            totalCount: nextIds.length,
          });
        } else {
          showToast('Added to Your Wishlist!');
        }
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Could not update wishlist';
      showToast(msg);
    } finally {
      setPendingActionMap((prev) => ({ ...prev, [lockKey]: false }));
    }
  };

  const handleMarkNotifRead = async (id: string) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
      setUnreadNotifs((c) => Math.max(0, c - 1));
    } catch {
      // ignore notification sync error
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('waynemart_customer_token');
    localStorage.removeItem('waynemart_customer_refresh');
    setUser(null);
    setCart(null);
    setWishlistProducts([]);
    setNotifications([]);
    setUnreadNotifs(0);
    navigateTab('shop');
  };

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 56);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const featuredStore = useMemo(() => stores[0] || null, [stores]);
  const isTransparentOverHero = tab === 'shop' && !scrolled;

  return (
    <div className="min-h-screen">
      {/* Floating / Sticky Header + Portal Strip sitting transparently over the 100vh Hero Video */}
      <header className={tab === 'shop' ? 'fixed top-0 inset-x-0 z-40' : 'sticky top-0 z-40'}>
        <div
          className="transition-colors duration-300"
          style={{
            backgroundColor: isTransparentOverHero ? 'rgba(10, 12, 14, 0.36)' : 'var(--bg-noir)',
            backdropFilter: 'blur(14px)',
          }}
        >
          {portalBar}
        </div>
        <div className="px-3 sm:px-6 pt-2.5">
          <nav
            className="max-w-[1440px] mx-auto rounded-full px-4 sm:px-5 py-2 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 xl:gap-4 shadow-2xl border transition-all duration-400"
            style={{
              backgroundColor: isTransparentOverHero
                ? theme === 'mocha'
                  ? 'rgba(28, 18, 13, 0.56)'
                  : 'rgba(68, 11, 18, 0.62)'
                : 'var(--bg-nav)',
              borderColor: isTransparentOverHero ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.1)',
              backdropFilter: 'blur(18px)',
              color: 'var(--text-on-nav)',
            }}
          >
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={() => navigateTab('shop')}
              className="w-9 h-9 rounded-full flex items-center justify-center font-editorial text-lg font-bold border border-white/30 shadow-inner cursor-pointer shrink-0"
              style={{ background: 'linear-gradient(135deg, #4e2f21 0%, #24140d 100%)', color: '#f3eae0' }}
              title="WayneMart Home"
            >
              W
            </button>
            <button onClick={() => navigateTab('shop')} className="text-left whitespace-nowrap cursor-pointer">
              <div className="font-editorial text-lg sm:text-xl font-bold tracking-wider leading-none">WAYNEMART</div>
              <div className="text-[8px] opacity-75 tracking-[0.16em] uppercase mt-0.5">Quick Commerce Atelier</div>
            </button>
          </div>

          {/* Two-line Editorial Nav Items in single crisp row */}
          <div className="hidden lg:flex items-center gap-3.5 xl:gap-5 shrink-0 whitespace-nowrap">
            {[
              { id: 'shop', title: 'Storefront', sub: `${stores.length} Nearby Hubs` },
              { id: 'orders', title: 'Track Orders', sub: 'Live Order GPS' },
              { id: 'account', title: 'Club & Wallet', sub: user ? `₹${user.walletBalance}` : 'Sign In' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  if (item.id !== 'shop' && !user) setAuthOpen(true);
                  else navigateTab(item.id as CustomerTab);
                }}
                className={`text-left transition-opacity cursor-pointer ${tab === item.id ? 'opacity-100' : 'opacity-75 hover:opacity-100'}`}
              >
                <div className="text-[11px] xl:text-xs font-bold leading-tight">{item.title}</div>
                <div className="text-[9px] xl:text-[10px] opacity-70">{item.sub}</div>
              </button>
            ))}

            <div className="relative" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setCategoryMenuOpen((v) => !v)}
                className="text-left opacity-80 hover:opacity-100 cursor-pointer flex items-center gap-1"
              >
                <div>
                  <div className="text-[11px] xl:text-xs font-bold leading-tight flex items-center gap-0.5">
                    Aisles <ChevronDown className="w-3 h-3" />
                  </div>
                  <div className="text-[9px] xl:text-[10px] opacity-70">{activeCategory === 'ALL' ? 'All Categories' : activeCategory}</div>
                </div>
              </button>
              {categoryMenuOpen && (
                <div
                  className="absolute left-0 top-full mt-3 w-56 rounded-2xl p-2 shadow-2xl border z-50 text-[#2b1810]"
                  style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  <button
                    onClick={() => {
                      setActiveCategory('ALL');
                      navigateTab('shop');
                      setTimeout(() => document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' }), 60);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold hover:bg-black/5 cursor-pointer"
                  >
                    All Categories
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => {
                        setActiveCategory(cat.id);
                        navigateTab('shop');
                        setTimeout(() => document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' }), 60);
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold hover:bg-black/5 cursor-pointer truncate"
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Embedded White Pill Search Bar inside Navbar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              navigateTab('shop');
              setTimeout(() => document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' }), 60);
            }}
            className="hidden md:flex items-center bg-white text-[#2b1810] rounded-full px-3 py-1.5 w-36 lg:w-44 xl:w-52 shrink min-w-0 shadow-inner"
          >
            <Search className="w-3.5 h-3.5 opacity-60 shrink-0 mr-1.5" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products..."
              className="bg-transparent text-xs outline-none flex-1 min-w-0 placeholder:text-[#6e5649]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="opacity-60 hover:opacity-100 cursor-pointer shrink-0 mr-1"
                title="Clear Search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
            <button type="submit" className="opacity-65 hover:opacity-100 cursor-pointer shrink-0" title="Search">
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>

          <div className="flex items-center gap-2 xl:gap-2.5 shrink-0 whitespace-nowrap">
            <button
              onClick={() => (user ? navigateTab('account') : setAuthOpen(true))}
              className="hidden lg:flex flex-col items-center justify-center opacity-90 hover:opacity-100 cursor-pointer px-1"
              title="Account"
            >
              <UserIcon className="w-4 h-4" />
              <span className="text-[9px] font-semibold mt-0.5">{user ? user.name.split(' ')[0] : 'Account'}</span>
            </button>

            <button
              onClick={() => (user ? navigateTab('wishlist') : setAuthOpen(true))}
              className="hidden lg:flex flex-col items-center justify-center opacity-90 hover:opacity-100 cursor-pointer px-1 relative"
              title="Wishlist"
            >
              <div className="relative">
                <Heart className="w-4 h-4" />
                {user && (user.wishlist?.length || 0) > 0 && (
                  <span className="absolute -top-1.5 -right-2 min-w-[14px] h-[14px] px-1 rounded-full text-[9px] font-extrabold bg-rose-500 text-white flex items-center justify-center">
                    {user.wishlist.length}
                  </span>
                )}
              </div>
              <span className="text-[9px] font-semibold mt-0.5">Wishlist</span>
            </button>

            <button
              onClick={() => setCartOpen(true)}
              className="relative flex flex-col items-center justify-center opacity-95 hover:opacity-100 cursor-pointer px-1.5"
              title="Open Bag"
            >
              <div className="relative">
                <ShoppingCart className="w-4 h-4" />
                <span className="absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 rounded-full text-[9px] font-extrabold bg-[#22c55e] text-white flex items-center justify-center">
                  {cart?.totalItemsCount || 0}
                </span>
              </div>
              <span className="text-[9px] font-semibold mt-0.5 hidden sm:inline">Cart</span>
            </button>

            {/* Required Navbar Theme Switcher (Mocha <-> Velvet) */}
            <ThemeSwitcher />

            {user ? (
              <div className="flex items-center gap-1.5 relative" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  className="relative w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                  title="Notifications"
                >
                  <Bell className={`w-3.5 h-3.5 ${unreadNotifs > 0 ? 'text-amber-300' : ''}`} />
                  {unreadNotifs > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 text-black text-[9px] font-extrabold flex items-center justify-center">
                      {unreadNotifs}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div
                    className="absolute right-0 top-full mt-3 w-72 rounded-2xl p-3 shadow-2xl border z-50"
                    style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  >
                    <div className="text-xs font-extrabold mb-2 flex justify-between">
                      <span>Alerts & Updates</span>
                      <button onClick={() => setNotifOpen(false)} className="opacity-60 hover:opacity-100 cursor-pointer">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="text-xs opacity-70 py-3 text-center">No notifications yet.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-60 overflow-y-auto">
                        {notifications.slice(0, 6).map((n) => (
                          <button
                            key={n._id}
                            onClick={() => handleMarkNotifRead(n._id)}
                            className={`w-full text-left p-2 rounded-xl text-[11px] cursor-pointer ${n.isRead ? 'opacity-65' : 'font-semibold bg-amber-500/10'}`}
                          >
                            <div className="font-bold">{n.title}</div>
                            <div className="opacity-80 line-clamp-2">{n.message}</div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <button
                  onClick={handleLogout}
                  className="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  title="Logout"
                >
                  <LogOut className="w-3.5 h-3.5" /> Logout
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    setAuthRolePreset('SELLER');
                    setAuthOpen(true);
                  }}
                  className="hidden sm:inline-flex px-3 py-1.5 rounded-full text-[11px] font-bold border border-white/35 bg-white/10 hover:bg-white/20 cursor-pointer"
                >
                  Seller / Rider Auth
                </button>
                <button
                  onClick={() => {
                    setAuthRolePreset('CUSTOMER');
                    setAuthOpen(true);
                  }}
                  className="px-3.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer bg-white text-[#1b120e] hover:bg-emerald-300 transition-colors"
                >
                  Sign In
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden w-8 h-8 rounded-full bg-white/15 flex items-center justify-center cursor-pointer"
              aria-label="Open menu"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </nav>

        {/* Mobile Hamburger Drawer */}
        {mobileMenuOpen && (
          <div
            className="lg:hidden max-w-md mx-auto mt-2 rounded-3xl p-4 shadow-2xl border space-y-2"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <div className="flex items-center gap-2 bg-black/5 rounded-full px-3 py-2">
              <Search className="w-3.5 h-3.5 opacity-60" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products..."
                className="bg-transparent text-xs outline-none flex-1"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['shop', 'orders', 'wishlist', 'account'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => {
                    if (t !== 'shop' && !user) setAuthOpen(true);
                    else navigateTab(t);
                  }}
                  className="px-3 py-2 rounded-2xl text-xs font-bold capitalize border cursor-pointer"
                  style={{
                    backgroundColor: tab === t ? 'var(--bg-accent)' : 'var(--bg-elevated)',
                    color: tab === t ? '#fff' : 'var(--text-primary)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        )}
        </div>
      </header>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -20, opacity: 0 }}
            className="fixed top-28 right-5 z-50 px-4 py-2.5 rounded-full text-xs font-bold text-white shadow-xl"
            style={{ backgroundColor: 'var(--bg-noir)' }}
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full-Screen 100vh Shopify Video Hero behind Navbar & full first viewport */}
      {tab === 'shop' && (
        <FullscreenVideoHero
          coordsLabel={coords.label}
          onDetectGps={detectGpsLocation}
          featuredStore={featuredStore}
          stores={stores}
          cart={cart}
          onJumpToCatalog={() => document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' })}
          onOpenCart={() => setCartOpen(true)}
          onOpenAuth={(role) => {
            setAuthRolePreset(role);
            setAuthOpen(true);
          }}
        />
      )}

      {/* Lower Sections Container with curved top transition over Blurred Backdrop */}
      <div
        className={
          tab === 'shop'
            ? 'relative z-20 -mt-10 rounded-t-[2.75rem] border-t border-white/25 backdrop-blur-md pb-28'
            : 'relative z-20 pb-28 pt-4'
        }
        style={{ backgroundColor: 'var(--bg-canvas-glass)' }}
      >
        <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-8">
          {tab === 'notfound' ? (
            <div className="themed-card rounded-[32px] p-12 text-center space-y-4">
              <SearchX className="w-12 h-12 mx-auto opacity-45" />
              <h2 className="font-editorial text-4xl font-bold">404 — Aisle Not Found</h2>
              <p className="text-sm opacity-75 max-w-md mx-auto">
                The WayneMart page you visited does not exist or moved. Jump back to live nearby stores and express products.
              </p>
              <button
                onClick={() => navigateTab('shop')}
                className="px-6 py-3 rounded-full text-xs font-bold text-white cursor-pointer"
                style={{ backgroundColor: 'var(--bg-noir)' }}
              >
                Return to WayneMart Storefront
              </button>
            </div>
          ) : tab === 'wishlist' && user ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-editorial text-3xl font-bold flex items-center gap-2">
                    <Heart className="w-6 h-6 text-rose-500 fill-rose-500" /> Saved Wishlist ({wishlistProducts.length})
                  </h2>
                  <p className="text-xs opacity-75">Quick-add favorites to your express bag or explore more items</p>
                </div>
                <button
                  onClick={() => navigateTab('shop')}
                  className="px-4 py-2 rounded-full text-xs font-bold border cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-card)' }}
                >
                  Continue Exploring
                </button>
              </div>
              {wishlistProducts.length === 0 ? (
                <div className="themed-card rounded-[28px] p-10 text-center space-y-3">
                  <Heart className="w-10 h-10 mx-auto opacity-35" />
                  <p className="font-bold">Your wishlist is empty</p>
                  <button
                    onClick={() => navigateTab('shop')}
                    className="px-5 py-2 rounded-full text-xs font-bold text-white cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-accent)' }}
                  >
                    Browse Products
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {wishlistProducts.map((product) => (
                    <div key={product._id} className="themed-card rounded-[26px] overflow-hidden flex flex-col justify-between">
                      <div className="relative cursor-pointer" onClick={() => setDetailProductId(product._id)}>
                        <img
                          src={product.images?.[0] || 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=600&q=80'}
                          alt={product.name}
                          className="w-full h-40 object-cover"
                        />
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleWishlist(product._id, product);
                          }}
                          title="Remove from Wishlist"
                          className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-black/60 text-white flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                        <div>
                          <div className="text-[10px] font-bold uppercase opacity-60">{product.store?.name || product.brand}</div>
                          <div className="font-bold text-sm truncate">{product.name}</div>
                          <div className="text-sm font-extrabold mt-1">₹{product.sellingPrice}</div>
                        </div>
                        <button
                          disabled={product.availableStock <= 0 || pendingActionMap[`cart:${product._id}`]}
                          onClick={() => handleAddToCart(product._id, '', product)}
                          className="w-full py-2 rounded-full text-xs font-bold text-white cursor-pointer disabled:opacity-40"
                          style={{ backgroundColor: 'var(--bg-noir)' }}
                        >
                          {product.availableStock <= 0 ? 'Out of Stock' : 'Move to Cart'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : tab === 'orders' && user ? (
            <OrdersView onRefreshCart={fetchCart} onOpenCart={() => setCartOpen(true)} />
          ) : tab === 'account' && user ? (
            <AccountHubView
              user={user}
              onUserUpdated={setUser}
              selectedAddress={selectedAddress}
              onSelectAddress={(addr) => {
                setSelectedAddress(addr);
                if (addr.location?.coordinates) {
                  setCoords({ lat: addr.location.coordinates[1], lng: addr.location.coordinates[0], label: `${addr.line1}, ${addr.city}` });
                }
              }}
              onAddToCart={(pid) => handleAddToCart(pid)}
              onToggleWishlist={(pid) => handleToggleWishlist(pid)}
            />
          ) : (
            <>
              <ShopifyHeroSection
                stores={stores}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                onJumpToCatalog={() => document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' })}
                onSwitchPortal={onSwitchPortal}
              />

            {/* Nearby Stores Bento Strip */}
            <section id="live-catalog" className="space-y-3 scroll-mt-24">
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-2xl sm:text-3xl font-bold flex items-center gap-2">
                  <Store className="w-5 h-5" /> Nearby Express Stores
                </h2>
                {selectedStoreId && (
                  <button
                    onClick={() => setSelectedStoreId('')}
                    className="text-xs font-bold underline cursor-pointer"
                  >
                    Show All Stores
                  </button>
                )}
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {stores.map((st, idx) => {
                  const active = selectedStoreId === st._id;
                  return (
                    <motion.button
                      key={st._id}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.06 }}
                      whileHover={{ y: -3 }}
                      onClick={() => setSelectedStoreId(active ? '' : st._id)}
                      className="themed-card rounded-[26px] p-4 text-left cursor-pointer flex items-center justify-between gap-3"
                      style={{
                        borderColor: active ? 'var(--bg-accent)' : 'var(--border-subtle)',
                        borderWidth: active ? '2px' : '1px',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white" style={{ backgroundColor: 'var(--botanical)' }}>
                            {st.etaMinutes || st.deliveryTimeMinutes}m
                          </span>
                          <span className="text-[11px] opacity-70">{st.distanceKm ?? 1.2} km</span>
                        </div>
                        <h3 className="font-bold text-sm mt-1.5 truncate">{st.name}</h3>
                        <p className="text-[11px] opacity-70 truncate">
                          {st.storeCategory} • ★ {st.ratingAverage?.toFixed(1)} • Min ₹{st.minOrderValue}
                        </p>
                      </div>
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-xs font-bold"
                        style={{
                          backgroundColor: active ? 'var(--bg-accent)' : 'var(--bg-pill-soft)',
                          color: active ? '#fff' : 'var(--text-primary)',
                        }}
                      >
                        {active ? '✓' : '→'}
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </section>

            {/* Category Chips (Frosted Filter Bar modeled on Image 3) */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                  <button
                    onClick={() => setActiveCategory('ALL')}
                    className="px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap border transition-all cursor-pointer"
                    style={{
                      backgroundColor: activeCategory === 'ALL' ? 'var(--bg-noir)' : 'var(--bg-card)',
                      color: activeCategory === 'ALL' ? '#fff' : 'var(--text-primary)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    All Categories
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => setActiveCategory(cat.id)}
                      className="px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap border transition-all cursor-pointer"
                      style={{
                        backgroundColor: activeCategory === cat.id ? 'var(--bg-accent)' : 'var(--bg-card)',
                        color: activeCategory === cat.id ? '#fff' : 'var(--text-primary)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    value={minPrice}
                    onChange={(e) => setMinPrice(e.target.value)}
                    placeholder="Min ₹"
                    className="w-20 px-3 py-2 rounded-full text-xs font-bold border outline-none"
                    style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
                  />
                  <input
                    type="number"
                    min={0}
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value)}
                    placeholder="Max ₹"
                    className="w-20 px-3 py-2 rounded-full text-xs font-bold border outline-none"
                    style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
                  />
                  <select
                    value={conditionFilter}
                    onChange={(e) => setConditionFilter(e.target.value)}
                    className="px-3 py-2 rounded-full text-xs font-bold border outline-none cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
                  >
                    <option value="ALL">All Conditions</option>
                    <option value="Brand New">Brand New</option>
                    <option value="Like New">Like New</option>
                    <option value="Excellent">Excellent</option>
                    <option value="Good">Good</option>
                    <option value="Refurbished">Refurbished</option>
                  </select>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="px-3.5 py-2 rounded-full text-xs font-bold border outline-none cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
                  >
                    <option value="popular">Popular Picks</option>
                    <option value="newest">Newest First</option>
                    <option value="price_asc">Price: Low → High</option>
                    <option value="price_desc">Price: High → Low</option>
                    <option value="discount">Best Discounts</option>
                    <option value="rating">Top Rated</option>
                  </select>
                  <button
                    onClick={() => setInStockOnly((v) => !v)}
                    className="px-3.5 py-2 rounded-full text-xs font-bold border flex items-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: inStockOnly ? 'var(--botanical)' : 'var(--bg-card)',
                      color: inStockOnly ? '#fff' : 'var(--text-primary)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" /> In-Stock Only
                  </button>
                  {(activeCategory !== 'ALL' || searchQuery || selectedStoreId || inStockOnly || minPrice || maxPrice || conditionFilter !== 'ALL') && (
                    <button
                      onClick={() => {
                        setActiveCategory('ALL');
                        setSearchQuery('');
                        setSelectedStoreId('');
                        setInStockOnly(false);
                        setMinPrice('');
                        setMaxPrice('');
                        setConditionFilter('ALL');
                      }}
                      className="px-3 py-2 rounded-full text-xs font-bold border cursor-pointer hover:opacity-80"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* Products Bento Grid with N99° Animations & Quick-Add */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-editorial text-2xl sm:text-3xl font-bold">
                  {activeCategory === 'ALL' ? 'Curated Fresh & Express Picks' : activeCategory}
                </h2>
                <span className="text-xs font-semibold opacity-70">{totalCatalogCount} item(s)</span>
              </div>

              {loadingProducts ? (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="themed-card rounded-[26px] h-72 animate-pulse" />
                  ))}
                </div>
              ) : products.length === 0 ? (
                <div className="themed-card rounded-[28px] p-12 text-center">
                  <Package className="w-10 h-10 mx-auto mb-2 opacity-40" />
                  <p className="font-bold">No matching products found</p>
                  <p className="text-xs opacity-70 mt-1">Try clearing filters or searching another keyword.</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {products.map((product, index) => {
                    const wished = user?.wishlist?.includes(product._id) || false;
                    const added = justAddedMap[product._id];
                    return (
                      <motion.div
                        key={product._id}
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: Math.min(index * 0.03, 0.3) }}
                        whileHover={{ y: -4 }}
                        className="themed-card rounded-[28px] overflow-hidden flex flex-col justify-between group"
                      >
                        <div className="relative cursor-pointer" onClick={() => setDetailProductId(product._id)}>
                          <img
                            src={
                              product.images?.[0] ||
                              'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=600&q=80'
                            }
                            alt={product.name}
                            className="w-full h-44 object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                          <div className="absolute inset-x-2.5 top-2.5 flex items-center justify-between">
                            {product.discountPercent > 0 ? (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-black/75 text-white backdrop-blur">
                                {product.discountPercent}% OFF
                              </span>
                            ) : (
                              <span />
                            )}
                            <button
                              disabled={pendingActionMap[`wish:${product._id}`]}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleWishlist(product._id, product);
                              }}
                              className="w-8 h-8 rounded-full bg-black/45 backdrop-blur flex items-center justify-center text-white cursor-pointer disabled:opacity-50"
                            >
                              <Heart className="w-3.5 h-3.5" fill={wished ? '#ef4444' : 'none'} stroke={wished ? '#ef4444' : '#ffffff'} />
                            </button>
                          </div>
                          <span
                            className="absolute left-2.5 bottom-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold text-white"
                            style={{ backgroundColor: product.availableStock > 0 ? 'var(--botanical)' : '#b91c1c' }}
                          >
                            {product.availableStock > 0
                              ? product.availableStock <= product.minStockAlert
                                ? `Only ${product.availableStock} left`
                                : 'In Stock'
                              : 'Out of Stock'}
                          </span>
                        </div>

                        <div className="p-4 flex-1 flex flex-col justify-between">
                          <div onClick={() => setDetailProductId(product._id)} className="cursor-pointer">
                            <div className="text-[10px] font-bold uppercase tracking-wider opacity-60 truncate">
                              {product.store?.name || product.brand}
                            </div>
                            <h3 className="font-bold text-sm mt-0.5 line-clamp-2 leading-snug">{product.name}</h3>
                            <p className="text-[11px] opacity-70 mt-1">{product.unitLabel}</p>
                          </div>

                          <div className="flex items-center justify-between mt-3 pt-2.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                            <div>
                              <span className="font-extrabold text-base">₹{product.sellingPrice}</span>
                              {product.mrp > product.sellingPrice && (
                                <span className="text-[11px] line-through opacity-50 ml-1.5">₹{product.mrp}</span>
                              )}
                            </div>

                            <motion.button
                              whileTap={{ scale: 0.88 }}
                              disabled={product.availableStock <= 0 || pendingActionMap[`cart:${product._id}`]}
                              onClick={() => handleAddToCart(product._id, '', product)}
                              className="w-9 h-9 rounded-full text-white flex items-center justify-center shadow-md cursor-pointer disabled:opacity-35"
                              style={{ backgroundColor: added ? 'var(--botanical)' : 'var(--bg-noir)' }}
                              title="Add to cart"
                            >
                              {pendingActionMap[`cart:${product._id}`] ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : added ? (
                                <Check className="w-4 h-4" />
                              ) : (
                                <Plus className="w-4 h-4" />
                              )}
                            </motion.button>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}

              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="px-4 py-2 rounded-full text-xs font-bold border flex items-center gap-1 cursor-pointer disabled:opacity-40"
                    style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Prev
                  </button>
                  <span className="text-xs font-bold">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="px-4 py-2 rounded-full text-xs font-bold border flex items-center gap-1 cursor-pointer disabled:opacity-40"
                    style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
                  >
                    Next <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </section>

            <ShopifyLowerSections
              onSwitchPortal={onSwitchPortal}
              onJumpToCatalog={() => document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' })}
              onOpenAuth={() => {
                setAuthRolePreset('CUSTOMER');
                setAuthOpen(true);
              }}
            />
          </>
        )}

        <EditorialFooter
          onSwitchPortal={onSwitchPortal}
          onSelectCategory={(cat) => {
            navigateTab('shop');
            setActiveCategory(cat);
            setTimeout(() => document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' }), 80);
          }}
          onScrollTop={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        />
        </main>
      </div>

      {/* N99°-Inspired Floating Dark Glass Bottom Cart Dock */}
      <AnimatePresence>
        {cart && cart.totalItemsCount > 0 && !cartOpen && (
          <motion.div
            initial={{ y: 70, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 70, opacity: 0 }}
            className="fixed bottom-5 inset-x-0 z-40 flex justify-center px-4 pointer-events-none"
          >
            <button
              onClick={() => setCartOpen(true)}
              className="glass-dock pointer-events-auto text-white px-5 py-3 rounded-full shadow-2xl flex items-center gap-4 cursor-pointer hover:scale-[1.02] transition-transform"
            >
              <div className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center font-extrabold text-xs">
                {cart.totalItemsCount}
              </div>
              <div className="text-left">
                <div className="text-xs font-extrabold">
                  Added {cart.totalItemsCount} Item(s) • {cart.storeCount} Store(s)
                </div>
                <div className="text-[10px] text-white/75">
                  Total ₹{cart.combinedGrandTotal} • Saved ₹{cart.combinedSavings}
                </div>
              </div>
              <span className="px-4 py-1.5 rounded-full text-xs font-extrabold bg-white text-black">View Bag →</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AuthModal
        key={authRolePreset}
        open={authOpen}
        initialRole={authRolePreset}
        onClose={() => setAuthOpen(false)}
        onSuccess={(u, targetPortal) => {
          if (targetPortal !== 'customer') {
            onSwitchPortal(targetPortal);
            return;
          }
          setUser(u);
          bootstrapSession();
          fetchCart();
        }}
      />

      <ProductDetailModal
        productId={detailProductId}
        onClose={() => setDetailProductId(null)}
        onAddToCart={(pid, variantLabel) => handleAddToCart(pid, variantLabel)}
        onBuyNow={handleBuyNow}
        wishlistIds={user?.wishlist || []}
        onToggleWishlist={(pid) => handleToggleWishlist(pid)}
      />

      <ActionFeedbackPopup
        popup={actionPopup}
        onClose={() => setActionPopup(null)}
        onPrimaryAction={() => {
          if (actionPopup?.type === 'CART') {
            setCartOpen(true);
          } else {
            navigateTab('wishlist');
          }
        }}
      />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        user={user}
        selectedAddress={selectedAddress}
        onRefreshCart={fetchCart}
        onCheckoutComplete={() => {
          navigateTab('orders');
          showToast('Order placed & confirmed! Switching to live tracking.');
        }}
        onRequireAuth={() => {
          setAuthRolePreset('CUSTOMER');
          setAuthOpen(true);
        }}
      />
    </div>
  );
}

function getPortalFromPath(pathname: string): PortalTarget {
  if (pathname.startsWith('/seller')) return 'seller';
  if (pathname.startsWith('/delivery')) return 'delivery';
  if (pathname.startsWith('/admin')) return 'admin';
  return 'customer';
}

function UnifiedShell() {
  const { theme } = useTheme();
  const [portal, setPortal] = useState<PortalTarget>(() => getPortalFromPath(window.location.pathname));

  useEffect(() => {
    const onPop = () => setPortal(getPortalFromPath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const switchPortal = (target: PortalTarget) => {
    const nextPath = target === 'customer' ? '/' : `/${target}`;
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPortal(target);
  };

  const backdropImage =
    theme === 'mocha'
      ? 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1800&q=80'
      : 'https://images.unsplash.com/photo-1511920170033-f8396924c348?auto=format&fit=crop&w=1800&q=80';

  const portalBarNode = (
    <div className="w-full px-4 sm:px-8 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] sm:text-[11px] border-b border-white/10 text-[#F6EDE2]">
      <div className="flex items-center gap-4 font-semibold tracking-wide">
        <span className="inline-flex items-center gap-1.5">
          <Truck className="w-3.5 h-3.5 text-emerald-400" /> FREE SHIPPING ON ORDERS ABOVE ₹499
        </span>
        <span className="hidden md:inline opacity-35">|</span>
        <span className="hidden md:inline-flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> CASH ON DELIVERY AVAILABLE
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {[
          { id: 'customer' as const, label: 'Customer', icon: ShoppingBag },
          { id: 'seller' as const, label: 'Seller', icon: Store },
          { id: 'delivery' as const, label: 'Delivery', icon: Bike },
          { id: 'admin' as const, label: 'Admin', icon: ShieldCheck },
        ].map((p) => {
          const Icon = p.icon;
          const active = portal === p.id;
          return (
            <button
              key={p.id}
              onClick={() => switchPortal(p.id)}
              className="px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1 transition-all cursor-pointer"
              style={{
                backgroundColor: active ? '#F3EAE0' : 'rgba(255,255,255,0.12)',
                color: active ? '#2B1810' : '#F6EDE2',
              }}
            >
              <Icon className="w-3 h-3" /> {p.label}
            </button>
          );
        })}
        <span className="hidden lg:inline-flex items-center gap-1 pl-2 opacity-85 font-semibold">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> 100% SECURE PAYMENTS
        </span>
      </div>
    </div>
  );

  return (
    <div className={portal === 'customer' ? 'relative min-h-screen overflow-x-hidden' : 'relative min-h-screen px-2 sm:px-5 py-2 sm:py-4 overflow-x-hidden'}>
      {/* Full-bleed Blurred Ambient Background Image (inspired by reference 1122522275921736689) */}
      <div
        className="fixed inset-0 -z-20 bg-cover bg-center scale-110 blur-2xl transition-all duration-700"
        style={{ backgroundImage: `url(${backdropImage})` }}
        aria-hidden="true"
      />
      <div
        className="fixed inset-0 -z-10 transition-colors duration-700"
        style={{
          background:
            theme === 'mocha'
              ? 'radial-gradient(circle at top, rgba(58, 34, 24, 0.45), rgba(22, 14, 10, 0.72))'
              : 'radial-gradient(circle at top, rgba(90, 17, 25, 0.42), rgba(38, 12, 16, 0.72))',
        }}
        aria-hidden="true"
      />

      {portal === 'customer' ? (
        <CustomerExperience onSwitchPortal={switchPortal} portalBar={portalBarNode} />
      ) : (
        <div
          className="max-w-[1380px] mx-auto rounded-[32px] sm:rounded-[38px] shadow-2xl border overflow-hidden backdrop-blur-md transition-colors duration-500"
          style={{
            backgroundColor: 'var(--bg-canvas-glass)',
            borderColor: 'rgba(255, 255, 255, 0.28)',
          }}
        >
          <div style={{ backgroundColor: 'var(--bg-noir)' }}>{portalBarNode}</div>
          <Suspense fallback={<div className="p-16 text-center text-sm font-bold opacity-75">Loading {portal} workspace...</div>}>
            {portal === 'seller' && <SellerPanel />}
            {portal === 'delivery' && <DeliveryPanel />}
            {portal === 'admin' && <AdminPanel />}
          </Suspense>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <UnifiedShell />
    </ThemeProvider>
  );
}
