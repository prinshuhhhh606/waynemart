import React, { Suspense, lazy, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search,
  ShoppingBag,
  ShoppingBasket,
  Heart,
  Check,
  Store,
  Bell,
  User as UserIcon,
  LogOut,
  Package,
  SlidersHorizontal,
  ArrowRight,
  Bike,
  ShieldCheck,
  ShoppingCart,
  X,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Menu,
  Trash2,
  Loader2,
  SearchX,
  MapPin,
  Navigation,
  Apple,
  Milk,
  Wheat,
  Flame,
  Popcorn,
  Cookie,
  CupSoda,
  UtensilsCrossed,
  Sparkles,
  Palette,
  Baby,
  SprayCan,
  CookingPot,
  Sun,
  BookOpen,
  Headphones,
  HeartPulse,
  PawPrint,
  Drumstick,
  Snowflake,
  Shirt,
  Lightbulb,
  Dumbbell,
  Gamepad2,
  Car,
  Home,
  Pill,
  Coffee,
  MoreHorizontal,
} from 'lucide-react';
import { api, resolveMediaUrl } from './lib/api.js';
import { navigateToExternalPortal } from './lib/portals.js';
import {
  DEFAULT_STALE_MS,
  dedupedFetch,
  getCacheEntry,
  getInstantCache,
  optimizeImageUrl,
  prefetchPopularCategories,
  prefetchProductDetail,
} from './lib/fastCache.js';
import { ThemeProvider, useTheme } from './context/ThemeContext.jsx';
import { ThemeSwitcher } from './components/ThemeSwitcher.jsx';
import { ShopifyHeroSection, FullscreenVideoHero } from './components/ShopifyHeroSection.jsx';
import {
  ApiErrorBanner,
  CategoryStripSkeleton,
  ProductGridSkeleton,
  StoreStripSkeleton,
  AccountHubSkeleton,
  OrdersListSkeleton,
  useDelayedLoading,
} from './components/Skeleton.jsx';

const RoleAuthPage = lazy(() =>
  import('./components/RoleAuthPage.jsx').then((m) => ({ default: m.RoleAuthPage }))
);
const ProductDetailModal = lazy(() =>
  import('./components/ProductDetailModal.jsx').then((m) => ({ default: m.ProductDetailModal }))
);
const CartDrawer = lazy(() => import('./components/CartDrawer.jsx').then((m) => ({ default: m.CartDrawer })));
const OrdersView = lazy(() => import('./components/OrdersView.jsx').then((m) => ({ default: m.OrdersView })));
const AccountHubView = lazy(() => import('./components/AccountHubView.jsx').then((m) => ({ default: m.AccountHubView })));
const EditorialFooter = lazy(() =>
  import('./components/EditorialFooter.jsx').then((m) => ({ default: m.EditorialFooter }))
);
const ShopifyLowerSections = lazy(() =>
  import('./components/ShopifyLowerSections.jsx').then((m) => ({ default: m.ShopifyLowerSections }))
);
const ActionFeedbackPopup = lazy(() =>
  import('./components/ActionFeedbackPopup.jsx').then((m) => ({ default: m.ActionFeedbackPopup }))
);

const AUTH_ROUTE_CONFIG = {
  '/login': { role: 'CUSTOMER', mode: 'login' },
  '/signin': { role: 'CUSTOMER', mode: 'login' },
  '/register': { role: 'CUSTOMER', mode: 'register' },
  '/signup': { role: 'CUSTOMER', mode: 'register' },
  '/seller/login': { role: 'SELLER', mode: 'login' },
  '/seller/register': { role: 'SELLER', mode: 'register' },
  '/delivery/login': { role: 'DELIVERY_PARTNER', mode: 'login' },
  '/delivery/register': { role: 'DELIVERY_PARTNER', mode: 'register' },
  '/admin/login': { role: 'ADMIN', mode: 'login' },
};
const PROTECTED_TABS = ['orders', 'account', 'wishlist'];

const CATEGORY_VISUAL_MAP = {
  'Fruits & Vegetables': { bg: '#FADBD8', fg: '#DC2626', Icon: Apple },
  'Dairy, Bread & Eggs': { bg: '#FDEBD0', fg: '#D97706', Icon: Milk },
  'Atta, Rice & Dal': { bg: '#FDE7DA', fg: '#EA580C', Icon: Wheat },
  'Masala & Cooking Essentials': { bg: '#FEE2E2', fg: '#B91C1C', Icon: Flame },
  'Snacks & Munchies': { bg: '#FEF3C7', fg: '#D97706', Icon: Popcorn },
  'Biscuits, Chocolates & Sweets': { bg: '#FCE7F3', fg: '#BE185D', Icon: Cookie },
  'Cold Drinks & Beverages': { bg: '#E0F2FE', fg: '#0284C7', Icon: CupSoda },
  'Breakfast & Instant Food': { bg: '#FFEDD5', fg: '#C2410C', Icon: UtensilsCrossed },
  'Personal Care': { bg: '#E8DAEF', fg: '#7C3AED', Icon: Sparkles },
  'Beauty & Cosmetics': { bg: '#FDE8EF', fg: '#DB2777', Icon: Palette },
  'Baby Care & Kids': { bg: '#DBEAFE', fg: '#2563EB', Icon: Baby },
  'Cleaning & Household': { bg: '#D6EAF8', fg: '#1D4ED8', Icon: SprayCan },
  'Home & Kitchen': { bg: '#E2E8F0', fg: '#334155', Icon: CookingPot },
  'Pooja & Religious': { bg: '#FEF08A', fg: '#B45309', Icon: Sun },
  'Stationery & Office': { bg: '#E0E7FF', fg: '#4338CA', Icon: BookOpen },
  'Electronics & Accessories': { bg: '#E5E7EB', fg: '#111827', Icon: Headphones },
  'Health & Wellness': { bg: '#DCFCE7', fg: '#15803D', Icon: HeartPulse },
  'Pet Supplies': { bg: '#F3E8FF', fg: '#7E22CE', Icon: PawPrint },
  'Meat, Fish & Seafood': { bg: '#FFE4E6', fg: '#BE123C', Icon: Drumstick },
  'Frozen Foods': { bg: '#CFFAFE', fg: '#0E7490', Icon: Snowflake },
  'Clothing & Fashion': { bg: '#FAE8FF', fg: '#A21CAF', Icon: Shirt },
  'Home Improvement & Hardware': { bg: '#FEF9C3', fg: '#A16207', Icon: Lightbulb },
  'Sports & Fitness': { bg: '#D1FAE5', fg: '#047857', Icon: Dumbbell },
  'Toys & Games': { bg: '#FCE7F3', fg: '#E11D48', Icon: Gamepad2 },
  'Automobile Essentials': { bg: '#E2E8F0', fg: '#1E293B', Icon: Car },
  Groceries: { bg: '#FDE7DA', fg: '#EA580C', Icon: ShoppingBasket },
  'Dairy & Bakery': { bg: '#FDEBD0', fg: '#D97706', Icon: Milk },
  'Snacks & Beverages': { bg: '#FAD7DB', fg: '#E11D48', Icon: Coffee },
  'Household Essentials': { bg: '#D6EAF8', fg: '#2563EB', Icon: Home },
  Medicines: { bg: '#D4EEF9', fg: '#0284C7', Icon: Pill },
};

const STORE_BANNER_FALLBACKS = [
  'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=700&q=80',
  'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=700&q=80',
];

function getAuthConfigFromPath(pathname) {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return AUTH_ROUTE_CONFIG[clean] || null;
}

function getCustomerTabFromPath(pathname) {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (AUTH_ROUTE_CONFIG[clean]) return 'auth';
  if (clean === '/' || clean === '/cart') return 'shop';
  if (clean === '/orders') return 'orders';
  if (clean === '/account') return 'account';
  if (clean === '/wishlist') return 'wishlist';
  return 'notfound';
}

const StoreCard = memo(function StoreCard({ store, active, fav, coverSrc, viewAllStores, onToggleSelect, onToggleFav }) {
  return (
    <div
      onClick={() => onToggleSelect(store._id, active)}
      className={`rounded-[18px] overflow-hidden border transition-all duration-200 cursor-pointer shrink-0 snap-start hover:-translate-y-0.5 ${
        viewAllStores ? 'w-full' : 'w-[228px] sm:w-[275px]'
      }`}
      style={{
        backgroundColor: 'var(--bg-elevated)',
        borderColor: active ? 'var(--bg-accent)' : 'var(--border-subtle)',
        boxShadow: active ? '0 0 0 2px var(--bg-accent)' : undefined,
      }}
    >
      <div className="relative h-24 w-full overflow-hidden">
        <img
          src={optimizeImageUrl(coverSrc, 560, 72)}
          alt={store.name}
          width={275}
          height={96}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
        />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFav(store._id);
          }}
          aria-label="Favorite store"
          className="absolute top-2 right-2 w-7 h-7 rounded-full bg-white/85 backdrop-blur flex items-center justify-center shadow-sm cursor-pointer"
        >
          <Heart className="w-3.5 h-3.5" fill={fav ? '#ef4444' : 'none'} stroke={fav ? '#ef4444' : '#374151'} />
        </button>
      </div>

      <div className="p-3 flex items-start gap-2.5">
        <span className="px-2 py-0.5 rounded-lg text-[11px] font-extrabold text-white shrink-0 mt-0.5" style={{ backgroundColor: '#16a34a' }}>
          {store.etaMinutes || store.deliveryTimeMinutes || 10}m
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-bold text-sm leading-snug line-clamp-2">{store.name}</h3>
          <p className="text-[11px] opacity-70 mt-0.5 truncate">
            {store.distanceKm ?? 1.2} km • Min ₹{store.minOrderValue ?? 99}
          </p>
        </div>
      </div>
    </div>
  );
});

const ProductCard = memo(function ProductCard({
  product,
  wished,
  added,
  wishPending,
  cartPending,
  priority = false,
  onOpenDetail,
  onPrefetchDetail,
  onToggleWishlist,
  onAddToCart,
}) {
  const imageSrc = optimizeImageUrl(
    resolveMediaUrl(product.images?.[0]) ||
      'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=600&q=80',
    360,
    74
  );
  return (
    <div
      onMouseEnter={() => onPrefetchDetail?.(product._id)}
      onFocus={() => onPrefetchDetail?.(product._id)}
      className="themed-card rounded-[24px] sm:rounded-[28px] overflow-hidden flex flex-col justify-between group min-w-0 transition-transform duration-200 hover:-translate-y-1"
    >
      <div className="relative cursor-pointer" onClick={() => onOpenDetail(product._id)}>
        <img
          src={imageSrc}
          alt={product.name}
          width={320}
          height={176}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          decoding="async"
          className="w-full h-36 sm:h-44 object-cover group-hover:scale-105 transition-transform duration-300"
        />
        <div className="absolute inset-x-2.5 top-2.5 flex items-center justify-between">
          {product.discountPercent > 0 ? (
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-black/75 text-white">
              {product.discountPercent}% OFF
            </span>
          ) : (
            <span />
          )}
          <button
            disabled={wishPending}
            onClick={(e) => {
              e.stopPropagation();
              onToggleWishlist(product._id, product);
            }}
            aria-label="Toggle wishlist"
            className="w-8 h-8 rounded-full bg-black/50 flex items-center justify-center text-white cursor-pointer disabled:opacity-50"
          >
            <Heart className="w-3.5 h-3.5" fill={wished ? '#ef4444' : 'none'} stroke={wished ? '#ef4444' : '#ffffff'} />
          </button>
        </div>
        <span
          className="absolute left-2.5 bottom-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold text-white"
        style={{ backgroundColor: product.canPurchase === false || product.availableStock <= 0 ? '#b91c1c' : 'var(--botanical)' }}
        >
          {product.canPurchase === false && product.availabilityStatus === 'SELLER_OFFLINE'
            ? 'Seller Offline'
            : product.availabilityStatus === 'UNAVAILABLE'
              ? 'Unavailable'
            : product.availableStock > 0
            ? product.availableStock <= product.minStockAlert
              ? `Only ${product.availableStock} left`
              : 'In Stock'
            : 'Out of Stock'}
        </span>
      </div>

      <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between min-w-0">
        <div onClick={() => onOpenDetail(product._id)} className="cursor-pointer min-w-0">
          <div className="text-[10px] font-bold uppercase tracking-wider opacity-60 truncate">{product.store?.name || product.brand}</div>
          <h3 className="font-bold text-xs sm:text-sm mt-0.5 line-clamp-2 leading-snug">{product.name}</h3>
          <p className="text-[11px] opacity-70 mt-1">{product.unitLabel}</p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mt-3 pt-2.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="whitespace-nowrap">
            <span className="font-extrabold text-sm sm:text-base">₹{product.sellingPrice}</span>
            {product.mrp > product.sellingPrice && <span className="text-[11px] line-through opacity-50 ml-1.5">₹{product.mrp}</span>}
          </div>

          <button
            type="button"
            disabled={product.canPurchase === false || product.availableStock <= 0 || cartPending}
            onClick={() => onAddToCart(product._id, '', product)}
            className="w-full sm:w-auto px-3 sm:px-3.5 py-2 rounded-full text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 shadow-md cursor-pointer disabled:opacity-40 whitespace-nowrap active:scale-95 transition-transform"
            style={{ backgroundColor: added ? 'var(--botanical)' : 'var(--bg-noir)' }}
            title="Add to cart"
          >
            {cartPending ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Adding...</span>
              </>
            ) : added ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Added</span>
              </>
            ) : (
              <>
                <ShoppingCart className="w-3.5 h-3.5" />
                <span>{product.availabilityStatus === 'SELLER_OFFLINE' ? 'Seller Offline' : product.availabilityStatus === 'UNAVAILABLE' ? 'Unavailable' : product.availableStock <= 0 ? 'Out' : 'Add to Cart'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
});

function CustomerExperience({ onSwitchPortal }) {
  const { theme } = useTheme();
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(() =>
    Boolean(localStorage.getItem('waynemart_customer_token') || localStorage.getItem('waynemart_customer_refresh'))
  );
  const [tab, setTab] = useState(() => getCustomerTabFromPath(window.location.pathname));
  const [authRoute, setAuthRoute] = useState(() => getAuthConfigFromPath(window.location.pathname));
  const [signInMenuOpen, setSignInMenuOpen] = useState(false);
  const pendingRedirectRef = useRef(null);
  const isInitialCatalogMount = useRef(true);
  const [coords, setCoords] = useState({
    lat: null,
    lng: null,
    label: 'Select delivery location',
  });
  const [selectedAddress, setSelectedAddress] = useState(null);
  const initialDiscoveryCache = useMemo(() => getInstantCache('discovery:all'), []);
  const initialCatalogCache = useMemo(() => getInstantCache('catalog:sort=popular&page=1&limit=12'), []);
  const [stores, setStores] = useState(() => initialDiscoveryCache?.stores || []);
  const [selectedStoreId, setSelectedStoreId] = useState('');
  const [categories, setCategories] = useState(() => initialDiscoveryCache?.categories || []);
  const [activeCategory, setActiveCategory] = useState('ALL');
  const [products, setProducts] = useState(() => initialCatalogCache?.items || []);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('popular');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [conditionFilter, setConditionFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(() => initialCatalogCache?.totalPages || 1);
  const [totalCatalogCount, setTotalCatalogCount] = useState(() => initialCatalogCache?.total || 0);

  const [cart, setCart] = useState(null);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [addressMenuOpen, setAddressMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [navHidden, setNavHidden] = useState(false);
  const lastScrollYRef = useRef(0);

  const [cartOpen, setCartOpen] = useState(() => window.location.pathname.replace(/\/+$/, '') === '/cart');
  const [detailProductId, setDetailProductId] = useState(() => {
    const p = new URLSearchParams(window.location.search).get('product');
    return p || null;
  });
  const [justAddedMap, setJustAddedMap] = useState({});
  const [pendingActionMap, setPendingActionMap] = useState({});
  const [actionPopup, setActionPopup] = useState(null);
  const [wishlistProducts, setWishlistProducts] = useState([]);
  const [favoriteStoreIds, setFavoriteStoreIds] = useState([]);
  const [viewAllStores, setViewAllStores] = useState(false);
  const storeRailRef = useRef(null);
  const [toast, setToast] = useState('');
  const [loadingDiscovery, setLoadingDiscovery] = useState(() => !(initialDiscoveryCache?.stores?.length && initialDiscoveryCache?.categories?.length));
  const [discoveryError, setDiscoveryError] = useState('');
  const [loadingProducts, setLoadingProducts] = useState(() => !initialCatalogCache?.items?.length);
  const [loadingMoreProducts, setLoadingMoreProducts] = useState(false);
  const [isRefreshingProducts, setIsRefreshingProducts] = useState(false);
  const [productsError, setProductsError] = useState('');

  const showDiscoverySkeleton = useDelayedLoading(loadingDiscovery, stores.length > 0 && categories.length > 0, 120);
  const showProductsSkeleton = useDelayedLoading(loadingProducts, products.length > 0, 120);

  const toggleFavoriteStore = useCallback((storeId) => {
    setFavoriteStoreIds((prev) => (prev.includes(storeId) ? prev.filter((id) => id !== storeId) : [...prev, storeId]));
  }, []);

  const scrollStoresRight = () => {
    if (storeRailRef.current) {
      storeRailRef.current.scrollBy({ left: 320, behavior: 'smooth' });
    }
  };

  const navigateToAuth = useCallback((path, redirectAction = null) => {
    setMobileMenuOpen(false);
    setAddressMenuOpen(false);
    setAccountMenuOpen(false);
    setCategoryMenuOpen(false);
    setNotifOpen(false);
    setSignInMenuOpen(false);
    pendingRedirectRef.current = redirectAction;
    const clean = String(path || '/login').replace(/\/+$/, '') || '/login';
    const nextCfg = AUTH_ROUTE_CONFIG[clean] || AUTH_ROUTE_CONFIG['/login'];
    const targetUrl = AUTH_ROUTE_CONFIG[clean] ? clean : '/login';
    setAuthRoute(nextCfg);
    setTab('auth');
    if (window.location.pathname !== targetUrl) {
      window.history.pushState({}, '', targetUrl);
    }
    window.scrollTo(0, 0);
  }, []);

  const openAuthPage = useCallback(
    (mode = 'login', redirectAction = null) => {
      const targetUrl = mode === 'register' ? '/register' : '/login';
      navigateToAuth(targetUrl, redirectAction);
    },
    [navigateToAuth]
  );

  const navigateTab = useCallback((nextTab) => {
    setTab(nextTab);
    setAuthRoute(null);
    setMobileMenuOpen(false);
    setAddressMenuOpen(false);
    setAccountMenuOpen(false);
    setCategoryMenuOpen(false);
    setNotifOpen(false);
    setSignInMenuOpen(false);
    const pathMap = {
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
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const clean = window.location.pathname.replace(/\/+$/, '') || '/';
      setTab(getCustomerTabFromPath(clean));
      setAuthRoute(getAuthConfigFromPath(clean));
      setCartOpen(clean === '/cart');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setAddressMenuOpen(false);
        setAccountMenuOpen(false);
        setCategoryMenuOpen(false);
        setNotifOpen(false);
        setSignInMenuOpen(false);
        setMobileMenuOpen(false);
        setMobileFilterOpen(false);
      }
    };
    const onDocClick = () => {
      setAddressMenuOpen(false);
      setAccountMenuOpen(false);
      setCategoryMenuOpen(false);
      setNotifOpen(false);
      setSignInMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('click', onDocClick);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('click', onDocClick);
    };
  }, []);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  };

  const fetchCart = async (overrideLat, overrideLng, overrideCity) => {
    if (!localStorage.getItem('waynemart_customer_token')) {
      setCart(null);
      return;
    }
    try {
      const targetLat = overrideLat !== undefined ? overrideLat : coords.lat;
      const targetLng = overrideLng !== undefined ? overrideLng : coords.lng;
      const targetCity = overrideCity !== undefined ? overrideCity : selectedAddress?.city || '';
      const targetState = selectedAddress?.state || '';
      const targetPincode = selectedAddress?.pincode || '';
      const hasCoords = targetLat !== null && targetLat !== undefined && targetLng !== null && targetLng !== undefined;
      const cartParams = new URLSearchParams();
      if (hasCoords) {
        cartParams.set('lat', String(targetLat));
        cartParams.set('lng', String(targetLng));
      }
      if (targetCity) {
        cartParams.set('city', String(targetCity));
      }
      if (targetState) cartParams.set('state', String(targetState));
      if (targetPincode) cartParams.set('pincode', String(targetPincode));
      const qs = cartParams.toString();
      const res = await api.get(qs ? `/cart?${qs}` : '/cart');
      setCart(res.data.data);
    } catch {
      setCart(null);
    }
  };

  const syncUserAndAddressState = (updatedUser) => {
    setUser(updatedUser);
    if (!updatedUser) {
      setSelectedAddress(null);
      setCoords({ lat: null, lng: null, label: 'Select delivery location' });
      return;
    }
    const stillExists = selectedAddress
      ? updatedUser.addresses?.find((a) => String(a._id) === String(selectedAddress._id))
      : null;
    const def = stillExists || updatedUser.addresses?.find((a) => a.isDefault) || null;
    setSelectedAddress(def);
    if (def) {
      const hasGeo = Array.isArray(def.location?.coordinates) && def.location.coordinates.length === 2;
      setCoords({
        lat: hasGeo ? def.location.coordinates[1] : null,
        lng: hasGeo ? def.location.coordinates[0] : null,
        label: `${def.line1}, ${def.city}`,
      });
    } else {
      setCoords({ lat: null, lng: null, label: 'Add your delivery address' });
    }
  };

  const bootstrapSession = async () => {
    const token = localStorage.getItem('waynemart_customer_token');
    const refresh = localStorage.getItem('waynemart_customer_refresh');
    if (token || refresh) {
      setCheckingSession(true);
      try {
        const meRes = await api.get('/auth/me');
        const u = meRes.data.data.user;
        syncUserAndAddressState(u);
        try {
          const notifRes = await api.get('/notifications');
          setUnreadNotifs(notifRes.data.data.unreadCount || 0);
          setNotifications(notifRes.data.data.notifications || []);
        } catch {
          setUnreadNotifs(0);
          setNotifications([]);
        }
      } catch {
        localStorage.removeItem('waynemart_customer_token');
        localStorage.removeItem('waynemart_customer_refresh');
      } finally {
        setCheckingSession(false);
      }
    } else {
      setCheckingSession(false);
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

  const fetchDiscovery = async (forceRefresh = false) => {
    const hasCoords = coords.lat !== null && coords.lng !== null;
    const nearbyUrl = hasCoords
      ? `/quick-commerce/stores/nearby?lat=${coords.lat}&lng=${coords.lng}`
      : '/quick-commerce/stores/nearby';
    const discoveryKey = `discovery:${hasCoords ? `${coords.lat},${coords.lng}` : 'all'}`;
    const entry = !forceRefresh ? getCacheEntry(discoveryKey, DEFAULT_STALE_MS) : null;
    if (entry?.data) {
      setCategories(entry.data.categories || []);
      setStores(entry.data.stores || []);
      setLoadingDiscovery(false);
      setDiscoveryError('');
      prefetchPopularCategories(api, (entry.data.categories || []).map((c) => c.id), activeCategory);
      if (entry.isFresh) return;
    } else {
      setLoadingDiscovery(true);
      setDiscoveryError('');
    }
    try {
      const payload = await dedupedFetch(discoveryKey, async () => {
        const [catRes, storeRes] = await Promise.all([
          api.get('/quick-commerce/categories'),
          hasCoords ? api.get(nearbyUrl) : Promise.resolve({ data: { data: [] } }),
        ]);
        return {
          categories: catRes.data.data || [],
          stores: storeRes.data.data || [],
        };
      });
      setCategories(payload.categories);
      setStores(payload.stores);
      setDiscoveryError('');
      prefetchPopularCategories(api, payload.categories.map((c) => c.id), activeCategory);
    } catch (err) {
      if (!entry?.data) {
        setDiscoveryError(err?.response?.data?.message || 'Unable to load nearby stores and aisles right now.');
      }
    } finally {
      setLoadingDiscovery(false);
    }
  };

  const fetchProducts = async (forceRefresh = false) => {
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

    const queryStr = params.toString();
    const cacheKey = `catalog:${queryStr}`;
    const entry = !forceRefresh ? getCacheEntry(cacheKey, DEFAULT_STALE_MS) : null;
    const mergePageItems = (incomingItems) => {
      setProducts(incomingItems || []);
    };

    if (entry?.data) {
      mergePageItems(entry.data.items);
      setTotalPages(entry.data.totalPages || 1);
      setTotalCatalogCount(entry.data.total ?? (entry.data.items?.length || 0));
      setProductsError('');
      setLoadingProducts(false);
      setLoadingMoreProducts(false);
      if (entry.isFresh) return;
      setIsRefreshingProducts(true);
    } else if (products.length > 0) {
      setLoadingMoreProducts(true);
      setProductsError('');
    } else {
      if (products.length > 0) {
        setIsRefreshingProducts(true);
      } else {
        setLoadingProducts(true);
      }
      setProductsError('');
    }

    try {
      const payload = await dedupedFetch(cacheKey, async () => {
        const res = await api.get(`/quick-commerce/products?${queryStr}`);
        return {
          items: res.data.data || [],
          totalPages: res.data.meta?.totalPages || 1,
          total: res.data.meta?.total ?? (res.data.data?.length || 0),
        };
      });
      mergePageItems(payload.items);
      setTotalPages(payload.totalPages);
      setTotalCatalogCount(payload.total);
      setProductsError('');
    } catch (err) {
      if (!entry?.data && products.length === 0) {
        setProductsError(err?.response?.data?.message || 'Unable to load products. Please check your connection and retry.');
      }
    } finally {
      setLoadingProducts(false);
      setLoadingMoreProducts(false);
      setIsRefreshingProducts(false);
    }
  };

  useEffect(() => {
    bootstrapSession();
  }, []);

  useEffect(() => {
    fetchDiscovery();
    fetchCart();
    if (user?.id) fetchWishlistProducts();
  }, [coords.lat, coords.lng, user?.id, selectedAddress?._id, selectedAddress?.city]);

  const prevFilterSigRef = useRef('');

  useEffect(() => {
    const filterSig = `${selectedStoreId}|${activeCategory}|${searchQuery}|${sortBy}|${inStockOnly}|${minPrice}|${maxPrice}|${conditionFilter}`;
    if (isInitialCatalogMount.current) {
      isInitialCatalogMount.current = false;
      prevFilterSigRef.current = filterSig;
      fetchProducts();
      return undefined;
    }
    if (prevFilterSigRef.current !== filterSig) {
      prevFilterSigRef.current = filterSig;
      if (page !== 1) {
        setPage(1);
        return undefined;
      }
    }
    const debounceMs = page > 1 ? 0 : 120;
    const timer = setTimeout(fetchProducts, debounceMs);
    return () => clearTimeout(timer);
  }, [selectedStoreId, activeCategory, searchQuery, sortBy, inStockOnly, minPrice, maxPrice, conditionFilter, page]);

  useEffect(() => {
    if (!checkingSession && !user && PROTECTED_TABS.includes(tab)) {
      const requestedTab = tab;
      setTab('shop');
      openAuthPage('login', { type: 'tab', tab: requestedTab });
    }
  }, [checkingSession, user, tab, openAuthPage]);

  const userRef = useRef(user);
  userRef.current = user;
  const productsRef = useRef(products);
  productsRef.current = products;
  const wishlistProductsRef = useRef(wishlistProducts);
  wishlistProductsRef.current = wishlistProducts;
  const actionLockRef = useRef({});

  const handleSelectStore = useCallback((storeId, isActive) => {
    setSelectedStoreId(isActive ? '' : storeId);
  }, []);

  const handleOpenDetail = useCallback((productId) => {
    setDetailProductId(productId);
  }, []);

  const handlePrefetchDetail = useCallback((productId) => {
    prefetchProductDetail(api, productId);
  }, []);

  const detectGpsLocation = async () => {
    if (!navigator.geolocation) {
      showToast('GPS is unavailable. Enter a delivery address and supported pincode manually.');
      return;
    }
    try {
      const permission = await navigator.permissions?.query({ name: 'geolocation' });
      if (permission?.state === 'denied') {
        showToast('GPS is blocked by browser settings. Allow Location in Page Info, or continue with a manual delivery address.');
        return;
      }
    } catch { /* Permissions API is optional; the GPS request can still proceed. */ }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          label: `GPS (${pos.coords.latitude.toFixed(3)}, ${pos.coords.longitude.toFixed(3)})`,
        });
        showToast('Updated nearby stores for your current GPS location');
      },
      () => {
        showToast('GPS permission is unavailable. Use a manual delivery address with a supported pincode.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleAddToCart = useCallback(
    async (productId, variantLabel = '', productSnapshot) => {
      if (!userRef.current) {
        openAuthPage('login', { type: 'cartAdd', productId, variantLabel, snapshot: productSnapshot });
        return;
      }
      const lockKey = `cart:${productId}`;
      if (actionLockRef.current[lockKey]) return;
      actionLockRef.current[lockKey] = true;
      setPendingActionMap((prev) => ({ ...prev, [lockKey]: true }));
      try {
        const res = await api.post('/cart/items', { productId, quantity: 1, variantLabel });
        const updatedCart = res.data.data;
        setCart(updatedCart);
        setJustAddedMap((p) => ({ ...p, [productId]: true }));
        setTimeout(() => setJustAddedMap((p) => ({ ...p, [productId]: false })), 1100);

        const matched =
          productSnapshot ||
          productsRef.current.find((item) => item._id === productId) ||
          wishlistProductsRef.current.find((item) => item._id === productId) ||
          updatedCart.storeBuckets?.flatMap((b) => b.items).find((i) => i.product?._id === productId)?.product;
        if (matched) {
          setActionPopup({
            type: 'CART',
            product: matched,
            quantity: 1,
            totalCount: updatedCart.totalItemsCount || 1,
          });
        }
      } catch (err) {
        const msg = err?.response?.data?.message || 'Could not add item';
        showToast(msg);
      } finally {
        actionLockRef.current[lockKey] = false;
        setPendingActionMap((prev) => ({ ...prev, [lockKey]: false }));
      }
    },
    [openAuthPage]
  );

  const handleBuyNow = useCallback(
    async (product, variantLabel = '') => {
      if (!userRef.current) {
        openAuthPage('login', { type: 'buyNow', product, variantLabel });
        return;
      }
      const lockKey = `cart:${product._id}`;
      if (actionLockRef.current[lockKey]) return;
      actionLockRef.current[lockKey] = true;
      setPendingActionMap((prev) => ({ ...prev, [lockKey]: true }));
      try {
        const res = await api.post('/cart/items', { productId: product._id, quantity: 1, variantLabel });
        setCart(res.data.data);
        setDetailProductId(null);
        setActionPopup(null);
        setCartOpen(true);
      } catch (err) {
        const msg = err?.response?.data?.message || 'Could not process express buy';
        showToast(msg);
      } finally {
        actionLockRef.current[lockKey] = false;
        setPendingActionMap((prev) => ({ ...prev, [lockKey]: false }));
      }
    },
    [openAuthPage]
  );

  const handleToggleWishlist = useCallback(
    async (productId, productSnapshot) => {
      const currentUser = userRef.current;
      if (!currentUser) {
        openAuthPage('login', { type: 'wishlist', productId, snapshot: productSnapshot });
        return;
      }
      const lockKey = `wish:${productId}`;
      if (actionLockRef.current[lockKey]) return;
      actionLockRef.current[lockKey] = true;
      setPendingActionMap((prev) => ({ ...prev, [lockKey]: true }));
      const wasWished = currentUser.wishlist?.includes(productId) || false;
      try {
        const res = await api.post(`/customer/wishlist/${productId}`);
        const nextIds = res.data.data.wishlistIds || [];
        setUser((prev) => (prev ? { ...prev, wishlist: nextIds } : prev));
        fetchWishlistProducts();

        if (wasWished) {
          showToast('Removed from Wishlist');
        } else {
          let matched =
            productSnapshot ||
            productsRef.current.find((item) => item._id === productId) ||
            wishlistProductsRef.current.find((item) => item._id === productId);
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
      } catch (err) {
        const msg = err?.response?.data?.message || 'Could not update wishlist';
        showToast(msg);
      } finally {
        actionLockRef.current[lockKey] = false;
        setPendingActionMap((prev) => ({ ...prev, [lockKey]: false }));
      }
    },
    [openAuthPage]
  );

  useEffect(() => {
    if (!user || !pendingRedirectRef.current) return;
    const pending = pendingRedirectRef.current;
    pendingRedirectRef.current = null;
    if (pending.type === 'tab') {
      navigateTab(pending.tab);
    } else {
      navigateTab('shop');
      if (pending.type === 'cart') {
        setCartOpen(true);
      } else if (pending.type === 'cartAdd') {
        handleAddToCart(pending.productId, pending.variantLabel, pending.snapshot);
      } else if (pending.type === 'buyNow') {
        handleBuyNow(pending.product, pending.variantLabel);
      } else if (pending.type === 'wishlist') {
        handleToggleWishlist(pending.productId, pending.snapshot);
      }
    }
  }, [user, navigateTab, handleAddToCart, handleBuyNow, handleToggleWishlist]);

  const handleMarkNotifRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
      setUnreadNotifs((c) => Math.max(0, c - 1));
    } catch {
      // ignore notification sync error
    }
  };

  const handleLogout = async () => {
    const refreshToken = localStorage.getItem('waynemart_customer_refresh');
    await api.post('/auth/logout', refreshToken ? { refreshToken } : {}).catch(() => {});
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
    const onScroll = () => {
      const y = window.scrollY || 0;
      if (y <= 60 || mobileMenuOpen || addressMenuOpen || accountMenuOpen || categoryMenuOpen || notifOpen || mobileFilterOpen) {
        setNavHidden(false);
      } else if (y > lastScrollYRef.current + 10 && y > 120) {
        setNavHidden(true);
      } else if (y < lastScrollYRef.current - 6) {
        setNavHidden(false);
      }
      lastScrollYRef.current = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [mobileMenuOpen, addressMenuOpen, accountMenuOpen, categoryMenuOpen, notifOpen, mobileFilterOpen]);

  const addressLabelTitle = selectedAddress?.label
    ? selectedAddress.label === 'HOME'
      ? 'Home'
      : selectedAddress.label === 'WORK'
      ? 'Work'
      : 'Other'
    : 'Home';

  const addressDisplayText = selectedAddress
    ? [selectedAddress.houseNumber, selectedAddress.street || selectedAddress.line1, selectedAddress.area || selectedAddress.line2, selectedAddress.city]
        .filter(Boolean)
        .join(', ')
    : coords.label || 'Select delivery location';

  const handleChooseNavbarAddress = (addr) => {
    setSelectedAddress(addr);
    const hasGeo = Array.isArray(addr?.location?.coordinates) && addr.location.coordinates.length === 2;
    setCoords({
      lat: hasGeo ? addr.location.coordinates[1] : null,
      lng: hasGeo ? addr.location.coordinates[0] : null,
      label: `${addr.line1 || addr.street}, ${addr.city}`,
    });
    setAddressMenuOpen(false);
    showToast(`Delivering to ${addr.label || 'selected'} address`);
  };

  const renderAddressDropdown = (alignClass = 'left-0') => (
    <div
      role="menu"
      className={`absolute ${alignClass} top-full mt-3 w-72 max-w-[calc(100vw-1rem)] rounded-2xl p-2.5 shadow-2xl border z-50 space-y-1.5`}
      style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
    >
      <div className="px-2 pt-1 text-[10px] font-extrabold uppercase tracking-wider opacity-60">
        Delivery Location
      </div>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          setAddressMenuOpen(false);
          detectGpsLocation();
        }}
        className="w-full text-left px-3 py-2 rounded-xl hover:bg-black/5 flex items-center gap-2.5 cursor-pointer"
      >
        <span className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-white" style={{ backgroundColor: 'var(--bg-accent)' }}>
          <Navigation className="w-3.5 h-3.5" />
        </span>
        <div className="min-w-0">
          <div className="text-xs font-extrabold leading-tight">Use Current GPS Location</div>
          <div className="text-[10px] opacity-70 truncate">Detect nearby stores automatically</div>
        </div>
      </button>

      {user?.addresses?.length > 0 && (
        <div className="pt-1.5 border-t space-y-1 max-h-48 overflow-y-auto" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="px-2 text-[10px] font-extrabold uppercase tracking-wider opacity-60">
            Saved Addresses
          </div>
          {user.addresses.map((addr) => {
            const active = selectedAddress?._id && String(selectedAddress._id) === String(addr._id);
            const tag = addr.label === 'WORK' ? 'Work' : addr.label === 'OTHER' ? 'Other' : 'Home';
            return (
              <button
                key={addr._id}
                type="button"
                role="menuitem"
                onClick={() => handleChooseNavbarAddress(addr)}
                className={`w-full text-left px-3 py-2 rounded-xl flex items-start justify-between gap-2 cursor-pointer transition-colors ${
                  active ? 'bg-black/10' : 'hover:bg-black/5'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-extrabold flex items-center gap-1.5">
                    <span>{tag}</span>
                    {addr.pincode && <span className="text-[10px] font-semibold opacity-60">{addr.pincode}</span>}
                  </div>
                  <div className="text-[11px] opacity-75 line-clamp-2">
                    {[addr.houseNumber, addr.street || addr.line1, addr.area || addr.line2, addr.city].filter(Boolean).join(', ')}
                  </div>
                </div>
                {active && <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />}
              </button>
            );
          })}
        </div>
      )}

      <div className="pt-1.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            setAddressMenuOpen(false);
            if (user) navigateTab('account');
            else openAuthPage('login', { type: 'tab', tab: 'account' });
          }}
          className="w-full text-left px-3 py-2 rounded-xl hover:bg-black/5 flex items-center gap-2 text-xs font-extrabold cursor-pointer"
          style={{ color: 'var(--bg-accent)' }}
        >
          <MapPin className="w-3.5 h-3.5 shrink-0" />
          <span>{user ? 'Add or Manage Addresses' : 'Sign in to Manage Saved Addresses'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <header
        className={`sticky top-0 z-40 transition-transform duration-300 ${
          navHidden ? '-translate-y-full pointer-events-none' : 'translate-y-0'
        }`}
      >
        <div className="px-2 sm:px-6 pt-2.5 pb-2">
          <nav
            className="max-w-[1440px] mx-auto rounded-full px-2.5 sm:px-5 py-2 flex items-center justify-between gap-1 sm:gap-2 xl:gap-4 shadow-2xl border"
            style={{
              backgroundColor: 'var(--bg-nav)',
              borderColor: 'rgba(255,255,255,0.1)',
              backdropFilter: 'blur(18px)',
              color: 'var(--text-on-nav)',
            }}
          >
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
              <button
                onClick={() => navigateTab('shop')}
                className="w-7 h-7 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-editorial text-sm sm:text-lg font-bold border border-white/30 shadow-inner cursor-pointer shrink-0"
                style={{ background: 'linear-gradient(135deg, #4e2f21 0%, #24140d 100%)', color: '#f3eae0' }}
                title="WayneMart Home"
              >
                W
              </button>
              <button onClick={() => navigateTab('shop')} className="text-left whitespace-nowrap cursor-pointer min-w-0">
                <div className="font-editorial text-sm sm:text-xl font-bold tracking-normal sm:tracking-wider leading-none truncate">WAYNEMART</div>
                <div className="hidden sm:block text-[8px] opacity-75 tracking-[0.16em] uppercase mt-0.5">Quick Commerce Atelier</div>
              </button>
            </div>

            <div className="hidden md:flex items-center gap-4 xl:gap-5 shrink min-w-0">
              <div className="relative min-w-0" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => {
                    setCategoryMenuOpen(false);
                    setNotifOpen(false);
                    setSignInMenuOpen(false);
                    setAccountMenuOpen(false);
                    setAddressMenuOpen((v) => !v);
                  }}
                  aria-expanded={addressMenuOpen}
                  aria-haspopup="menu"
                  className="group flex items-center gap-1.5 sm:gap-2 pb-1 border-b-2 border-white/80 hover:border-amber-300 transition-colors cursor-pointer min-w-0 text-left"
                  title={`${addressLabelTitle}: ${addressDisplayText}`}
                >
                  <span className="text-xs font-extrabold tracking-tight text-white group-hover:text-amber-300 transition-colors shrink-0">
                    {addressLabelTitle}
                  </span>
                  <span className="text-[11px] text-white/75 truncate max-w-[115px] lg:max-w-[170px] xl:max-w-[220px]">
                    {addressDisplayText}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                </button>
                {addressMenuOpen && renderAddressDropdown('left-0')}
              </div>

              <div className="hidden lg:block relative shrink-0 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => {
                    setAddressMenuOpen(false);
                    setNotifOpen(false);
                    setSignInMenuOpen(false);
                    setAccountMenuOpen(false);
                    setCategoryMenuOpen((v) => !v);
                  }}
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

            <div className="flex items-center gap-1 sm:gap-2 xl:gap-2.5 shrink-0 whitespace-nowrap">
              {!user && (
                <button
                  onClick={() => openAuthPage('login', { type: 'tab', tab: 'account' })}
                  className="hidden lg:flex flex-col items-center justify-center opacity-90 hover:opacity-100 cursor-pointer px-1"
                  title="Account"
                >
                  <UserIcon className="w-4 h-4" />
                  <span className="text-[9px] font-semibold mt-0.5">Account</span>
                </button>
              )}

              <button
                onClick={() => (user ? navigateTab('wishlist') : openAuthPage('login', { type: 'tab', tab: 'wishlist' }))}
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

              <div className="hidden min-[360px]:block">
                <ThemeSwitcher />
              </div>

              {user ? (
                <div className="flex items-center gap-1.5 relative" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => {
                      setAddressMenuOpen(false);
                      setCategoryMenuOpen(false);
                      setAccountMenuOpen(false);
                      setNotifOpen((v) => !v);
                    }}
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
                      className="absolute right-0 top-full mt-3 w-72 max-w-[calc(100vw-2rem)] rounded-2xl p-3 shadow-2xl border z-50"
                      style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    >
                      <div className="text-xs font-extrabold mb-2 flex justify-between">
                        <span>Alerts &amp; Updates</span>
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

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        setAddressMenuOpen(false);
                        setCategoryMenuOpen(false);
                        setNotifOpen(false);
                        setAccountMenuOpen((v) => !v);
                      }}
                      aria-expanded={accountMenuOpen}
                      aria-haspopup="menu"
                      className="px-2 sm:px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-[11px] font-bold flex items-center gap-1 sm:gap-1.5 cursor-pointer"
                      title="Customer Account Menu"
                    >
                      <UserIcon className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline max-w-[84px] truncate">{user.name?.split(' ')[0] || 'Account'}</span>
                      <ChevronDown className="w-3 h-3 opacity-80" />
                    </button>

                    {accountMenuOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 top-full mt-3 w-60 max-w-[calc(100vw-2rem)] rounded-2xl p-2 shadow-2xl border z-50 space-y-1"
                        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                      >
                        <div className="px-3 py-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                          <div className="text-xs font-extrabold truncate">{user.name}</div>
                          <div className="text-[10px] opacity-65 truncate">{user.email}</div>
                        </div>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => navigateTab('account')}
                          className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold hover:bg-black/5 flex items-center justify-between cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <UserIcon className="w-3.5 h-3.5 opacity-75" /> Club &amp; Wallet
                          </span>
                          <span className="text-[10px] font-extrabold opacity-70">₹{user.walletBalance ?? 0}</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => navigateTab('orders')}
                          className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold hover:bg-black/5 flex items-center gap-2 cursor-pointer"
                        >
                          <Package className="w-3.5 h-3.5 opacity-75" /> Track Orders
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => navigateTab('wishlist')}
                          className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold hover:bg-black/5 flex items-center justify-between cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Heart className="w-3.5 h-3.5 opacity-75" /> Saved Wishlist
                          </span>
                          <span className="text-[10px] font-extrabold opacity-70">{user.wishlist?.length || 0}</span>
                        </button>

                        <div className="pt-1 mt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setAccountMenuOpen(false);
                              handleLogout();
                            }}
                            className="w-full text-left px-3 py-2 rounded-xl text-xs font-extrabold text-rose-600 hover:bg-rose-500/10 flex items-center gap-2 cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" /> Logout
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="relative" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => {
                      setAddressMenuOpen(false);
                      setCategoryMenuOpen(false);
                      setNotifOpen(false);
                      setAccountMenuOpen(false);
                      setSignInMenuOpen((v) => !v);
                    }}
                    className="px-3 sm:px-4 py-1.5 rounded-full text-[11px] sm:text-xs font-extrabold cursor-pointer bg-white text-[#1b120e] hover:bg-emerald-300 transition-colors inline-flex items-center gap-1"
                    aria-expanded={signInMenuOpen}
                    aria-haspopup="menu"
                  >
                    <span>Sign In</span>
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  {signInMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full mt-3 w-64 rounded-2xl p-2 shadow-2xl border z-50 space-y-1"
                      style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    >
                      <div className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider opacity-60">
                        Select Sign In Portal
                      </div>
                      {[
                        { path: '/login', label: 'Customer', sub: 'Shop, orders & wallet', Icon: ShoppingBag },
                        { path: '/seller/login', label: 'Seller', sub: 'Store dashboard & orders', Icon: Store },
                        { path: '/delivery/login', label: 'Delivery Partner', sub: 'Fleet deliveries & earnings', Icon: Bike },
                        { path: '/admin/login', label: 'Admin', sub: 'Operations & moderation', Icon: ShieldCheck },
                      ].map((opt) => {
                        const ItemIcon = opt.Icon;
                        return (
                          <a
                            key={opt.path}
                            role="menuitem"
                            href={opt.path}
                            onClick={(e) => {
                              e.preventDefault();
                              navigateToAuth(opt.path);
                            }}
                            className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-black/5 transition-colors cursor-pointer"
                          >
                            <span className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-white" style={{ backgroundColor: 'var(--bg-noir)' }}>
                              <ItemIcon className="w-3.5 h-3.5" />
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold leading-tight">{opt.label}</div>
                              <div className="text-[10px] opacity-70 truncate">{opt.sub}</div>
                            </div>
                          </a>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="lg:hidden w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/15 flex items-center justify-center cursor-pointer shrink-0"
                aria-label="Open menu"
              >
                {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
            </div>
          </nav>

          <div className="md:hidden mt-1.5 flex justify-center relative" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => {
                setCategoryMenuOpen(false);
                setNotifOpen(false);
                setSignInMenuOpen(false);
                setAccountMenuOpen(false);
                setAddressMenuOpen((v) => !v);
              }}
              aria-expanded={addressMenuOpen}
              aria-haspopup="menu"
              className="group max-w-full px-3.5 py-1.5 rounded-full border border-white/15 shadow-lg inline-flex items-center gap-2 cursor-pointer"
              style={{ backgroundColor: 'var(--bg-nav)', color: 'var(--text-on-nav)' }}
            >
              <span className="text-[11px] font-extrabold border-b-2 border-white/85 pb-0.5 shrink-0">
                {addressLabelTitle}
              </span>
              <span className="text-[11px] text-white/80 truncate max-w-[190px]">
                {addressDisplayText}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            </button>
            {addressMenuOpen && renderAddressDropdown('left-1/2 -translate-x-1/2')}
          </div>

          {mobileMenuOpen && (
            <div
              className="lg:hidden max-w-md mx-auto mt-2 rounded-3xl p-4 shadow-2xl border space-y-3 max-h-[75vh] overflow-y-auto"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  navigateTab('shop');
                  setTimeout(() => document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' }), 60);
                }}
                className="flex items-center gap-2 bg-black/5 rounded-full px-3 py-2"
              >
                <Search className="w-3.5 h-3.5 opacity-60" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search products..."
                  className="bg-transparent text-xs outline-none flex-1 min-w-0"
                />
                <button type="submit" className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-black/10 cursor-pointer">
                  Go
                </button>
              </form>
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-[11px] font-bold opacity-70">Theme</span>
                <ThemeSwitcher />
              </div>
              <div className="grid grid-cols-2 gap-2">
                {['shop', 'orders', 'wishlist', 'account'].map((t) => (
                  <button
                    key={t}
                    onClick={() => {
                      if (t !== 'shop' && !user) openAuthPage('login', { type: 'tab', tab: t });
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
              {categories.length > 0 && (
                <div className="pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="text-[10px] font-bold uppercase opacity-60 mb-1.5">Browse Aisles</div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      onClick={() => {
                        setActiveCategory('ALL');
                        navigateTab('shop');
                        setTimeout(() => document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' }), 60);
                      }}
                      className="px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer"
                    >
                      All
                    </button>
                    {categories.map((cat) => (
                      <button
                        key={cat.id}
                        onClick={() => {
                          setActiveCategory(cat.id);
                          navigateTab('shop');
                          setTimeout(() => document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' }), 60);
                        }}
                        className="px-2.5 py-1.5 rounded-full text-[11px] font-semibold border cursor-pointer"
                      >
                        {cat.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {user ? (
                <div className="pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full py-2.5 min-h-[44px] rounded-full text-xs font-extrabold text-white bg-rose-600 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Logout
                  </button>
                </div>
              ) : (
                <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="text-[10px] font-bold uppercase opacity-60">Account &amp; Partner Sign In</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { path: '/login', label: 'Customer Login' },
                      { path: '/seller/login', label: 'Seller Login' },
                      { path: '/delivery/login', label: 'Delivery Login' },
                      { path: '/admin/login', label: 'Admin Login' },
                    ].map((opt) => (
                      <a
                        key={opt.path}
                        href={opt.path}
                        onClick={(e) => {
                          e.preventDefault();
                          navigateToAuth(opt.path);
                        }}
                        className="px-3 py-2 rounded-xl text-[11px] font-bold border text-center cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
                      >
                        {opt.label}
                      </a>
                    ))}
                  </div>
                  <a
                    href="/register"
                    onClick={(e) => {
                      e.preventDefault();
                      navigateToAuth('/register');
                    }}
                    className="w-full py-2.5 min-h-[44px] rounded-full text-xs font-extrabold text-white flex items-center justify-center cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-noir)' }}
                  >
                    Create Customer Account
                  </a>
                </div>
              )}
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

      <div
        className="relative z-20 pb-28 pt-2"
        style={{ backgroundColor: 'var(--bg-canvas-glass)' }}
      >
        <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-3 sm:pt-4 space-y-6 sm:space-y-8">
          {tab === 'auth' ? (
            <Suspense fallback={<AccountHubSkeleton />}>
              <RoleAuthPage
                role={authRoute?.role || 'CUSTOMER'}
                mode={authRoute?.mode || 'login'}
                onNavigate={(path) => navigateToAuth(path)}
                onNavigateHome={() => navigateTab('shop')}
                onAuthSuccess={(u, targetPortal, tokens) => {
                  if (targetPortal !== 'customer') {
                    onSwitchPortal(targetPortal, tokens, showToast);
                    return;
                  }
                  setUser(u);
                  setCheckingSession(false);
                  bootstrapSession();
                  fetchCart();
                  if (!pendingRedirectRef.current) {
                    navigateTab('shop');
                  }
                }}
              />
            </Suspense>
          ) : tab === 'notfound' ? (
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
          ) : checkingSession && tab === 'orders' ? (
            <OrdersListSkeleton />
          ) : checkingSession && tab === 'account' ? (
            <AccountHubSkeleton />
          ) : checkingSession && tab === 'wishlist' ? (
            <ProductGridSkeleton count={8} />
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
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                  {wishlistProducts.map((product) => (
                    <div key={product._id} className="themed-card rounded-[26px] overflow-hidden flex flex-col justify-between">
                      <div className="relative cursor-pointer" onClick={() => setDetailProductId(product._id)}>
                        <img
                          src={optimizeImageUrl(
                            resolveMediaUrl(product.images?.[0]) ||
                              'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=600&q=80',
                            480,
                            75
                          )}
                          alt={product.name}
                          width={320}
                          height={160}
                          loading="lazy"
                          decoding="async"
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
                      <div className="p-3 sm:p-4 flex-1 flex flex-col justify-between space-y-2.5 min-w-0">
                        <div>
                          <div className="text-[10px] font-bold uppercase opacity-60 truncate">{product.store?.name || product.brand}</div>
                          <div className="font-bold text-xs sm:text-sm truncate">{product.name}</div>
                          <div className="text-sm font-extrabold mt-1">₹{product.sellingPrice}</div>
                        </div>
                        <button
                          disabled={product.canPurchase === false || product.availableStock <= 0 || pendingActionMap[`cart:${product._id}`]}
                          onClick={() => handleAddToCart(product._id, '', product)}
                          className="w-full py-2 min-h-[40px] rounded-full text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                          style={{ backgroundColor: 'var(--bg-noir)' }}
                        >
                          <ShoppingCart className="w-3.5 h-3.5" />
                          <span>{product.availabilityStatus === 'SELLER_OFFLINE' ? 'Seller Offline' : product.availabilityStatus === 'UNAVAILABLE' ? 'Unavailable' : product.availableStock <= 0 ? 'Out of Stock' : 'Add to Cart'}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : tab === 'orders' && user ? (
            <Suspense fallback={<OrdersListSkeleton />}>
              <OrdersView onRefreshCart={fetchCart} onOpenCart={() => setCartOpen(true)} />
            </Suspense>
          ) : tab === 'account' && user ? (
            <Suspense fallback={<AccountHubSkeleton />}>
              <AccountHubView
                user={user}
                onUserUpdated={syncUserAndAddressState}
                selectedAddress={selectedAddress}
                onSelectAddress={(addr) => {
                  setSelectedAddress(addr);
                  const hasGeo = Array.isArray(addr?.location?.coordinates) && addr.location.coordinates.length === 2;
                  setCoords({
                    lat: hasGeo ? addr.location.coordinates[1] : null,
                    lng: hasGeo ? addr.location.coordinates[0] : null,
                    label: `${addr.line1}, ${addr.city}`,
                  });
                }}
                onAddToCart={(pid) => handleAddToCart(pid)}
                onToggleWishlist={(pid) => handleToggleWishlist(pid)}
              />
            </Suspense>
          ) : (
            <>
              <FullscreenVideoHero
                coordsLabel={coords.label}
                onDetectGps={detectGpsLocation}
                onJumpToCatalog={() => document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' })}
              />
              <ShopifyHeroSection stores={stores} />

              <section id="live-catalog" className="scroll-mt-24">
                <div className="themed-card rounded-[28px] p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <h2 className="text-base sm:text-xl font-extrabold flex items-center gap-2 tracking-tight">
                      <span className="w-7 h-7 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
                        <MapPin className="w-4 h-4" />
                      </span>
                      Nearby Express Stores
                    </h2>
                    <div className="flex items-center gap-3">
                      {selectedStoreId && (
                        <button onClick={() => setSelectedStoreId('')} className="text-xs font-bold underline cursor-pointer">
                          Reset Store
                        </button>
                      )}
                      <button
                        onClick={() => setViewAllStores((v) => !v)}
                        className="text-xs font-bold flex items-center gap-1 hover:opacity-75 cursor-pointer"
                      >
                        {viewAllStores ? 'Compact Strip' : 'View All'} <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {discoveryError && stores.length === 0 ? (
                    <ApiErrorBanner message={discoveryError} onRetry={() => fetchDiscovery(true)} compact />
                  ) : showDiscoverySkeleton ? (
                    <StoreStripSkeleton count={4} />
                  ) : (
                    <div className="relative">
                      <div
                        ref={storeRailRef}
                        className={
                          viewAllStores
                            ? 'grid sm:grid-cols-2 lg:grid-cols-3 gap-4'
                            : 'flex gap-4 overflow-x-auto pb-1 pr-6 scrollbar-none snap-x'
                        }
                      >
                        {stores.map((st, idx) => {
                          const coverSrc =
                            resolveMediaUrl(st.bannerImage) ||
                            STORE_BANNER_FALLBACKS[idx % STORE_BANNER_FALLBACKS.length];
                          return (
                            <StoreCard
                              key={st._id}
                              store={st}
                              active={selectedStoreId === st._id}
                              fav={favoriteStoreIds.includes(st._id)}
                              coverSrc={coverSrc}
                              viewAllStores={viewAllStores}
                              onToggleSelect={handleSelectStore}
                              onToggleFav={toggleFavoriteStore}
                            />
                          );
                        })}
                      </div>

                      {!viewAllStores && stores.length > 2 && (
                        <button
                          type="button"
                          onClick={scrollStoresRight}
                          aria-label="Scroll more stores"
                          className="hidden sm:flex absolute right-0 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white text-black shadow-lg border items-center justify-center cursor-pointer hover:scale-105 transition-transform"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </section>

              <section className="space-y-4">
                <div className="themed-card rounded-[28px] px-4 sm:px-6 py-4">
                  {showDiscoverySkeleton ? (
                    <CategoryStripSkeleton count={8} />
                  ) : (
                    <div className="flex items-start justify-between gap-4 overflow-x-auto pb-1 scrollbar-none">
                      {categories.map((cat) => {
                        const vis = CATEGORY_VISUAL_MAP[cat.id] || { bg: '#F2ECE1', fg: '#2B1810', Icon: ShoppingBag };
                        const IconComp = vis.Icon;
                        const isActive = activeCategory === cat.id;
                        return (
                          <button
                            key={cat.id}
                            onMouseEnter={() => prefetchPopularCategories(api, [cat.id], '')}
                            onClick={() => setActiveCategory(isActive ? 'ALL' : cat.id)}
                            className="group flex flex-col items-center gap-2 min-w-[78px] sm:min-w-[92px] text-center cursor-pointer shrink-0"
                          >
                            <div
                              className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center transition-transform group-hover:scale-105 ${
                                isActive ? 'ring-2 ring-offset-2 ring-black' : ''
                              }`}
                              style={{ backgroundColor: vis.bg }}
                            >
                              <IconComp className="w-6 h-6 sm:w-7 sm:h-7" style={{ color: vis.fg }} />
                            </div>
                            <span className={`text-[11px] sm:text-xs leading-tight font-semibold ${isActive ? 'font-extrabold underline' : ''}`}>
                              {cat.name}
                            </span>
                          </button>
                        );
                      })}

                      <button
                        onClick={() => setActiveCategory('ALL')}
                        className="group flex flex-col items-center gap-2 min-w-[78px] sm:min-w-[92px] text-center cursor-pointer shrink-0"
                      >
                        <div
                          className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center transition-transform group-hover:scale-105 ${
                            activeCategory === 'ALL' ? 'ring-2 ring-offset-2 ring-black' : ''
                          }`}
                          style={{ backgroundColor: '#F2ECE1' }}
                        >
                          <MoreHorizontal className="w-6 h-6 text-black" />
                        </div>
                        <span className={`text-[11px] sm:text-xs leading-tight font-semibold ${activeCategory === 'ALL' ? 'font-extrabold underline' : ''}`}>
                          More
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="md:hidden flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setMobileFilterOpen(true)}
                    className="min-h-[44px] px-4 py-2 rounded-full text-xs font-extrabold border flex items-center gap-2 cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Filters &amp; Sort
                    {(activeCategory !== 'ALL' || inStockOnly || minPrice || maxPrice || conditionFilter !== 'ALL') && (
                      <span className="w-2 h-2 rounded-full bg-emerald-600" />
                    )}
                  </button>
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    aria-label="Sort products"
                    className="min-h-[44px] px-3 py-2 rounded-full text-xs font-bold border outline-none cursor-pointer max-w-[52%]"
                    style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
                  >
                    <option value="popular">Popular Picks</option>
                    <option value="newest">Newest First</option>
                    <option value="price_asc">Price: Low → High</option>
                    <option value="price_desc">Price: High → Low</option>
                    <option value="discount">Best Discounts</option>
                    <option value="rating">Top Rated</option>
                  </select>
                </div>

                <div className="hidden md:flex flex-wrap items-center justify-end gap-2">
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
              </section>

              <section className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-editorial text-2xl sm:text-3xl font-bold">
                    {activeCategory === 'ALL' ? 'Curated Fresh & Express Picks' : activeCategory}
                  </h2>
                  <div className="flex items-center gap-2">
                    {isRefreshingProducts && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold opacity-65">
                        <Loader2 className="w-3 h-3 animate-spin" /> Syncing
                      </span>
                    )}
                    <span className="text-xs font-semibold opacity-70">{totalCatalogCount} item(s)</span>
                  </div>
                </div>

                {productsError ? (
                  <ApiErrorBanner message={productsError} onRetry={() => fetchProducts(true)} />
                ) : showProductsSkeleton ? (
                  <ProductGridSkeleton count={8} />
                ) : products.length === 0 && !loadingProducts ? (
                  <div className="themed-card rounded-[28px] p-12 text-center min-h-[340px] flex flex-col items-center justify-center">
                    <Package className="w-10 h-10 mx-auto mb-2 opacity-40" />
                    <p className="font-bold">No matching products found</p>
                    <p className="text-xs opacity-70 mt-1">Try clearing filters or searching another keyword.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 min-h-[340px]">
                    {products.map((product, idx) => (
                      <ProductCard
                        key={product._id}
                        product={product}
                        priority={idx < 4}
                        wished={user?.wishlist?.includes(product._id) || false}
                        added={Boolean(justAddedMap[product._id])}
                        wishPending={Boolean(pendingActionMap[`wish:${product._id}`])}
                        cartPending={Boolean(pendingActionMap[`cart:${product._id}`])}
                        onOpenDetail={handleOpenDetail}
                        onPrefetchDetail={handlePrefetchDetail}
                        onToggleWishlist={handleToggleWishlist}
                        onAddToCart={handleAddToCart}
                      />
                    ))}
                  </div>
                )}

                {totalPages > 1 && (
                  <nav aria-label="Product pages" className="flex flex-wrap items-center justify-center gap-2 pt-5">
                    <button type="button" disabled={page <= 1 || loadingMoreProducts}
                      onClick={() => { setPage(p => Math.max(1, p - 1)); document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' }); }}
                      className="px-4 py-2 rounded-full text-xs font-bold border inline-flex items-center gap-1 disabled:opacity-40">
                      <ChevronLeft className="w-3.5 h-3.5" /> Previous
                    </button>
                    {Array.from({ length: totalPages }, (_, index) => index + 1)
                      .filter(n => n === 1 || n === totalPages || Math.abs(n - page) <= 1)
                      .map(n => <button key={n} type="button" disabled={loadingMoreProducts} aria-current={n === page ? 'page' : undefined}
                        onClick={() => { setPage(n); document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' }); }}
                        className="w-9 h-9 rounded-full text-xs font-bold border disabled:opacity-50"
                        style={n === page ? { backgroundColor: 'var(--bg-noir)', color: 'white' } : { backgroundColor: 'var(--bg-card)' }}>{n}</button>)}
                    <button type="button" disabled={page >= totalPages || loadingMoreProducts}
                      onClick={() => { setPage(p => Math.min(totalPages, p + 1)); document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' }); }}
                      className="px-4 py-2 rounded-full text-xs font-bold border inline-flex items-center gap-1 disabled:opacity-40">
                      Next <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-full text-center text-[11px] opacity-65">Page {page} of {totalPages} · {totalCatalogCount} products</span>
                  </nav>
                )}
              </section>

              <div className="cv-auto">
                <Suspense fallback={<div className="min-h-[820px]" />}>
                  <ShopifyLowerSections
                    onSwitchPortal={(target) => onSwitchPortal(target, undefined, showToast)}
                    onJumpToCatalog={() => document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' })}
                    onOpenAuth={() => openAuthPage('login')}
                  />
                </Suspense>
              </div>
            </>
          )}

          <div className="cv-auto">
            <Suspense fallback={<div className="min-h-[420px]" />}>
              <EditorialFooter
                onSwitchPortal={(target) => onSwitchPortal(target, undefined, showToast)}
                onNavigateAuth={(path) => navigateToAuth(path)}
                onSelectCategory={(cat) => {
                  navigateTab('shop');
                  setActiveCategory(cat);
                  setTimeout(() => document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' }), 80);
                }}
                onScrollTop={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              />
            </Suspense>
          </div>
        </main>
      </div>

      <AnimatePresence>
        {cart && cart.totalItemsCount > 0 && !cartOpen && (
          <motion.div
            initial={{ y: 70, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 70, opacity: 0 }}
            className="fixed bottom-4 safe-pb inset-x-0 z-40 flex justify-center px-3 pointer-events-none"
          >
            <button
              onClick={() => setCartOpen(true)}
              className="glass-dock pointer-events-auto text-white px-4 sm:px-5 py-2.5 sm:py-3 rounded-full shadow-2xl flex items-center gap-3 sm:gap-4 cursor-pointer hover:scale-[1.02] transition-transform max-w-[calc(100vw-1.5rem)]"
            >
              <div className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center font-extrabold text-xs shrink-0">
                {cart.totalItemsCount}
              </div>
              <div className="text-left min-w-0">
                <div className="text-xs font-extrabold truncate">
                  {cart.totalItemsCount} Item(s) • {cart.storeCount} Store(s)
                </div>
                <div className="text-[10px] text-white/75 truncate">
                  Total ₹{cart.combinedGrandTotal} • Saved ₹{cart.combinedSavings}
                </div>
              </div>
              <span className="px-3.5 py-1.5 rounded-full text-xs font-extrabold bg-white text-black shrink-0 whitespace-nowrap">View Bag →</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {mobileFilterOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMobileFilterOpen(false)}
            className="fixed inset-0 z-50 md:hidden flex items-end bg-black/55 backdrop-blur-sm"
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full rounded-t-[28px] p-5 safe-pb space-y-4 max-h-[85vh] overflow-y-auto"
              style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-primary)' }}
            >
              <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
                <h3 className="font-editorial text-2xl font-bold">Filter &amp; Sort Products</h3>
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen(false)}
                  className="w-10 h-10 rounded-full flex items-center justify-center bg-black/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-bold block mb-1">Min Price (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={minPrice}
                    onChange={(e) => setMinPrice(e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl text-xs border"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold block mb-1">Max Price (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value)}
                    placeholder="5000"
                    className="w-full min-h-[44px] px-3 py-2 rounded-2xl text-xs border"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold block mb-1.5">Condition</label>
                <div className="flex flex-wrap gap-2">
                  {['ALL', 'Brand New', 'Like New', 'Excellent', 'Good', 'Refurbished'].map((cond) => (
                    <button
                      key={cond}
                      type="button"
                      onClick={() => setConditionFilter(cond)}
                      className="min-h-[38px] px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer"
                      style={{
                        backgroundColor: conditionFilter === cond ? 'var(--bg-accent)' : 'var(--bg-elevated)',
                        color: conditionFilter === cond ? '#fff' : 'var(--text-primary)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      {cond === 'ALL' ? 'All' : cond}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between p-3 rounded-2xl border min-h-[44px] cursor-pointer" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                <span className="text-xs font-bold">In-Stock Products Only</span>
                <input type="checkbox" checked={inStockOnly} onChange={(e) => setInStockOnly(e.target.checked)} className="w-4 h-4" />
              </label>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveCategory('ALL');
                    setSearchQuery('');
                    setSelectedStoreId('');
                    setInStockOnly(false);
                    setMinPrice('');
                    setMaxPrice('');
                    setConditionFilter('ALL');
                    setSortBy('popular');
                    setMobileFilterOpen(false);
                  }}
                  className="min-h-[46px] py-2.5 rounded-full text-xs font-bold border cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  Reset All
                </button>
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen(false)}
                  className="min-h-[46px] py-2.5 rounded-full text-xs font-extrabold text-white cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-noir)' }}
                >
                  Apply Filters
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {Boolean(detailProductId) && (
        <Suspense fallback={null}>
          <ProductDetailModal
            productId={detailProductId}
            onClose={() => setDetailProductId(null)}
            onAddToCart={(pid, variantLabel) => handleAddToCart(pid, variantLabel)}
            onBuyNow={handleBuyNow}
            wishlistIds={user?.wishlist || []}
            onToggleWishlist={(pid) => handleToggleWishlist(pid)}
          />
        </Suspense>
      )}

      {Boolean(actionPopup) && (
        <Suspense fallback={null}>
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
        </Suspense>
      )}

      {cartOpen && (
        <Suspense fallback={null}>
          <CartDrawer
            open={cartOpen}
            onClose={() => {
              setCartOpen(false);
              if (window.location.pathname.replace(/\/+$/, '') === '/cart') {
                window.history.replaceState({}, '', '/');
              }
            }}
            cart={cart}
            user={user}
            selectedAddress={selectedAddress}
            detectedCoords={coords}
            onSelectAddress={(addr) => {
              setSelectedAddress(addr);
              if (addr) {
                const hasGeo = Array.isArray(addr.location?.coordinates) && addr.location.coordinates.length === 2;
                setCoords({
                  lat: hasGeo ? addr.location.coordinates[1] : null,
                  lng: hasGeo ? addr.location.coordinates[0] : null,
                  label: `${addr.line1}, ${addr.city}`,
                });
              }
            }}
            onUserUpdated={syncUserAndAddressState}
            onRefreshCart={fetchCart}
            onCheckoutComplete={() => {
              navigateTab('orders');
              showToast('Order placed successfully! Switching to live tracking.');
            }}
            onRequireAuth={() => openAuthPage('login', { type: 'cart' })}
          />
        </Suspense>
      )}
    </div>
  );
}

function UnifiedShell() {
  const { theme } = useTheme();
  const [notice, setNotice] = useState('');

  const switchPortal = (target, tokens, showToast) => {
    if (target === 'customer') return;
    const redirected = navigateToExternalPortal(target, tokens);
    if (!redirected) {
      const msg = `Configure VITE_${target.toUpperCase()}_URL environment variable on Vercel to open the ${target} workspace.`;
      if (showToast) showToast(msg);
      setNotice(msg);
      setTimeout(() => setNotice(''), 4000);
    }
  };

  const backdropImage =
    theme === 'mocha'
      ? 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1800&q=80'
      : 'https://images.unsplash.com/photo-1511920170033-f8396924c348?auto=format&fit=crop&w=1800&q=80';

  return (
    <div className="relative min-h-screen overflow-x-hidden">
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
      {notice && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full text-xs font-bold bg-black text-white shadow-2xl">
          {notice}
        </div>
      )}
      <CustomerExperience onSwitchPortal={switchPortal} />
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
