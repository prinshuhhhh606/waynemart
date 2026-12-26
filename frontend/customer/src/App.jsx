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
  BadgePercent,
  HelpCircle,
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
import bootstrapCatalog from './lib/bootstrapCatalog.json';
import { ThemeProvider } from './context/ThemeContext.jsx';
import {
  ApiErrorBanner,
  CategoryStripSkeleton,
  ProductGridSkeleton,
  StoreStripSkeleton,
  AccountHubSkeleton,
  OrdersListSkeleton,
  useDelayedLoading,
} from './components/Skeleton.jsx';
import { NotificationBell, NotificationToast } from './components/NotificationCenter.jsx';

const RoleAuthPage = lazy(() =>
  import('./components/RoleAuthPage.jsx').then((m) => ({ default: m.RoleAuthPage }))
);
const ProductDetailModal = lazy(() =>
  import('./components/ProductDetailModal.jsx').then((m) => ({ default: m.ProductDetailModal }))
);
const CartDrawer = lazy(() => import('./components/CartDrawer.jsx').then((m) => ({ default: m.CartDrawer })));
const OrdersView = lazy(() => import('./components/OrdersView.jsx').then((m) => ({ default: m.OrdersView })));
const PaymentSuccessView = lazy(() =>
  import('./components/PaymentSuccessView.jsx').then((m) => ({ default: m.PaymentSuccessView }))
);
const AccountHubView = lazy(() => import('./components/AccountHubView.jsx').then((m) => ({ default: m.AccountHubView })));
const EditorialFooter = lazy(() =>
  import('./components/EditorialFooter.jsx').then((m) => ({ default: m.EditorialFooter }))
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
const PROTECTED_TABS = ['orders', 'account', 'wishlist', 'payment-success'];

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
  if (clean === '/payment-success') return 'payment-success';
  if (clean === '/account') return 'account';
  if (clean === '/wishlist') return 'wishlist';
  return 'notfound';
}

const StoreCard = memo(function StoreCard({ store, active, fav, coverSrc, viewAllStores, onToggleSelect, onToggleFav }) {
  const etaMins = store.etaMinutes || store.deliveryTimeMinutes || 12;
  const rating = Number(store.ratingAverage || 4.6).toFixed(1);
  return (
    <div
      onClick={() => onToggleSelect(store._id, active)}
      className={`group cursor-pointer shrink-0 snap-start transition-transform duration-200 hover:scale-[0.97] ${
        viewAllStores ? 'w-full' : 'w-[238px] sm:w-[272px]'
      }`}
    >
      <div
        className="relative h-40 sm:h-44 w-full rounded-2xl overflow-hidden bg-[#F4F5F7]"
        style={active ? { boxShadow: '0 0 0 3px #FF5200' } : undefined}
      >
        <img
          src={optimizeImageUrl(coverSrc, 560, 75)}
          alt={store.name}
          width={272}
          height={176}
          loading="lazy"
          decoding="async"
          onError={(e) => {
            e.currentTarget.style.opacity = '0';
          }}
          className="w-full h-full object-cover"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: 'linear-gradient(180deg, rgba(2,6,12,0) 45%, rgba(2,6,12,0.82) 100%)',
          }}
        />
        <div className="absolute left-3 right-10 bottom-2.5 text-white font-black text-sm sm:text-base tracking-tight uppercase drop-shadow-sm truncate">
          {etaMins} MINS EXPRESS • MIN ₹{store.minOrderValue ?? 99}
        </div>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFav(store._id);
          }}
          aria-label="Favorite store"
          className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/90 backdrop-blur flex items-center justify-center shadow-sm cursor-pointer"
        >
          <Heart className="w-4 h-4" fill={fav ? '#FF5200' : 'none'} stroke={fav ? '#FF5200' : '#02060C'} />
        </button>
      </div>

      <div className="pt-2.5 px-1 space-y-0.5">
        <h3 className="font-bold text-[15px] sm:text-[17px] text-[#02060C] leading-snug truncate flex items-center justify-between gap-2">
          <span className="truncate">{store.name}</span>
          {active && <span className="text-[10px] font-extrabold text-[#FF5200] shrink-0">SELECTED</span>}
        </h3>
        <div className="flex items-center gap-1.5 text-[13px] sm:text-[14px] font-bold text-[#02060C]">
          <span className="w-[18px] h-[18px] rounded-full bg-[#1BA672] text-white inline-flex items-center justify-center text-[10px] shrink-0">
            ★
          </span>
          <span>{rating}</span>
          <span>•</span>
          <span>{etaMins}-{etaMins + 5} mins</span>
        </div>
        <p className="text-[13px] text-[#02060C]/60 truncate">{store.storeCategory || 'Quick Commerce Hub'}</p>
        <p className="text-[13px] text-[#02060C]/60 truncate">
          {store.address?.area || store.address?.city || 'Local Hub'} • {store.distanceKm ?? 1.2} km
        </p>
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
    420,
    76
  );
  const etaMins = product.store?.deliveryTimeMinutes || 11;
  const rating = Number(product.ratingAverage || 4.5).toFixed(1);
  const unavailable = product.canPurchase === false || product.availableStock <= 0;
  const offerHeadline =
    product.discountPercent > 0
      ? `${product.discountPercent}% OFF • ₹${product.sellingPrice}`
      : `ITEMS AT ₹${product.sellingPrice}`;

  return (
    <div
      onMouseEnter={() => onPrefetchDetail?.(product._id)}
      onFocus={() => onPrefetchDetail?.(product._id)}
      className="group min-w-0 flex flex-col justify-between wm-fade-up"
    >
      <div>
        <div
          className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#F4F5F7] cursor-pointer transition-transform duration-200 group-hover:scale-[0.96]"
          onClick={() => onOpenDetail(product._id)}
        >
          <img
            src={imageSrc}
            alt={product.name}
            width={360}
            height={270}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
            decoding="async"
            onError={(e) => {
              e.currentTarget.style.opacity = '0';
            }}
            className="w-full h-full object-cover"
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: 'linear-gradient(180deg, rgba(2,6,12,0) 48%, rgba(2,6,12,0.84) 100%)',
            }}
          />

          <div className="absolute inset-x-2.5 top-2.5 flex items-center justify-between gap-2">
            {product.canPurchase === false && product.availabilityStatus === 'SELLER_OFFLINE' ? (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-[#02060C]/80 text-white">
                Seller Offline
              </span>
            ) : product.availabilityStatus === 'UNAVAILABLE' ? (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-red-600 text-white">
                Unavailable
              </span>
            ) : product.availableStock <= 0 ? (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-red-600 text-white">
                Out of Stock
              </span>
            ) : product.availableStock <= product.minStockAlert ? (
              <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-500 text-white">
                Only {product.availableStock} left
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
              className="w-8 h-8 rounded-full bg-white/90 shadow-sm flex items-center justify-center cursor-pointer disabled:opacity-50 hover:scale-105 transition-transform"
            >
              <Heart className="w-4 h-4" fill={wished ? '#FF5200' : 'none'} stroke={wished ? '#FF5200' : '#02060C'} />
            </button>
          </div>

          <div className="absolute inset-x-3 bottom-2.5 flex items-end justify-between gap-2 pointer-events-none">
            <span className="text-white font-black text-sm sm:text-[17px] tracking-tight leading-none uppercase drop-shadow">
              {offerHeadline}
            </span>
          </div>
        </div>

        <div onClick={() => onOpenDetail(product._id)} className="pt-2.5 px-1 cursor-pointer min-w-0 space-y-0.5">
          <h3 className="font-bold text-[15px] sm:text-[17px] text-[#02060C] leading-snug line-clamp-1 group-hover:text-[#FF5200] transition-colors">
            {product.name}
          </h3>
          <div className="flex items-center gap-1.5 text-[12px] sm:text-[13px] font-bold text-[#02060C]">
            <span className="w-[17px] h-[17px] rounded-full bg-[#1BA672] text-white inline-flex items-center justify-center text-[10px] shrink-0">
              ★
            </span>
            <span>{rating}</span>
            <span>•</span>
            <span>{etaMins} mins</span>
            {product.unitLabel && (
              <>
                <span className="opacity-45">•</span>
                <span className="font-semibold text-[#02060C]/70 truncate">{product.unitLabel}</span>
              </>
            )}
          </div>
          <p className="text-[12px] sm:text-[13px] text-[#02060C]/60 truncate">
            {product.category}
            {product.store?.name || product.brand ? ` · ${product.store?.name || product.brand}` : ''}
          </p>
        </div>
      </div>

      <div className="px-1 pt-2.5 flex items-center justify-between gap-2">
        <div className="whitespace-nowrap flex items-baseline gap-1.5">
          <span className="font-extrabold text-[15px] sm:text-[17px] text-[#02060C]">₹{product.sellingPrice}</span>
          {product.mrp > product.sellingPrice && (
            <span className="text-xs line-through text-[#02060C]/45">₹{product.mrp}</span>
          )}
        </div>

        <button
          type="button"
          disabled={unavailable || cartPending}
          onClick={() => onAddToCart(product._id, '', product)}
          className={`px-3 sm:px-4 py-1.5 min-h-[36px] rounded-lg border text-xs font-extrabold uppercase tracking-wide inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 whitespace-nowrap active:scale-95 transition-all ${
            added
              ? 'bg-[#1BA672] border-[#1BA672] text-white shadow-sm'
              : 'bg-white border-[#D4D5D9] text-[#1BA672] hover:bg-[#1BA672] hover:text-white hover:border-[#1BA672] shadow-xs'
          }`}
          title="Add to cart"
        >
          {cartPending ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Adding</span>
            </>
          ) : added ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>Added</span>
            </>
          ) : (
            <>
              <ShoppingCart className="w-3.5 h-3.5" />
              <span>
                {product.availabilityStatus === 'SELLER_OFFLINE'
                  ? 'Offline'
                  : product.availabilityStatus === 'UNAVAILABLE'
                  ? 'N/A'
                  : product.availableStock <= 0
                  ? 'Out'
                  : 'Add to Cart'}
              </span>
            </>
          )}
        </button>
      </div>
    </div>
  );
});

function CustomerExperience({ onSwitchPortal }) {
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
  const initialCatalogCache = useMemo(() => getInstantCache('catalog:sort=popular&page=1&limit=16'), []);
  const [stores, setStores] = useState(() => initialDiscoveryCache?.stores || []);
  const [selectedStoreId, setSelectedStoreId] = useState('');
  const [categories, setCategories] = useState(
    () => (initialDiscoveryCache?.categories?.length ? initialDiscoveryCache.categories : bootstrapCatalog?.categories || [])
  );
  const [activeCategory, setActiveCategory] = useState('ALL');
  const [products, setProducts] = useState(
    () => (initialCatalogCache?.items?.length ? initialCatalogCache.items : bootstrapCatalog?.catalog?.items || [])
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('popular');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [onlyOffers, setOnlyOffers] = useState(false);
  const [minRating, setMinRating] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [conditionFilter, setConditionFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(
    () => initialCatalogCache?.totalPages || bootstrapCatalog?.catalog?.totalPages || 1
  );
  const [totalCatalogCount, setTotalCatalogCount] = useState(
    () => initialCatalogCache?.total ?? bootstrapCatalog?.catalog?.total ?? 0
  );

  const [cart, setCart] = useState(null);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [addressMenuOpen, setAddressMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const [cartOpen, setCartOpen] = useState(() => window.location.pathname.replace(/\/+$/, '') === '/cart');
  const [paymentReceipt, setPaymentReceipt] = useState(null);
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
  const categoryRailRef = useRef(null);
  const loadMoreSentinelRef = useRef(null);
  const searchInputRef = useRef(null);
  const [toast, setToast] = useState('');
  const [loadingDiscovery, setLoadingDiscovery] = useState(
    () => !(initialDiscoveryCache?.categories?.length || bootstrapCatalog?.categories?.length)
  );
  const [discoveryError, setDiscoveryError] = useState('');
  const [loadingProducts, setLoadingProducts] = useState(
    () => !(initialCatalogCache?.items?.length || bootstrapCatalog?.catalog?.items?.length)
  );
  const [loadingMoreProducts, setLoadingMoreProducts] = useState(false);
  const [isRefreshingProducts, setIsRefreshingProducts] = useState(false);
  const [productsError, setProductsError] = useState('');

  const showDiscoverySkeleton = useDelayedLoading(loadingDiscovery, stores.length > 0 && categories.length > 0, 120);
  const showProductsSkeleton = useDelayedLoading(loadingProducts, products.length > 0, 120);

  const toggleFavoriteStore = useCallback((storeId) => {
    setFavoriteStoreIds((prev) => (prev.includes(storeId) ? prev.filter((id) => id !== storeId) : [...prev, storeId]));
  }, []);

  const scrollRail = (ref, delta) => {
    if (ref?.current) {
      ref.current.scrollBy({ left: delta, behavior: 'smooth' });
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
      'payment-success': '/payment-success',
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
        setSortMenuOpen(false);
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
      setSortMenuOpen(false);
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

  const toastTimerRef = useRef(null);
  const skipInitialWishlistFetchRef = useRef(false);

  const wishlistIdSet = useMemo(
    () => new Set((user?.wishlist || []).map((id) => String(id))),
    [user?.wishlist]
  );

  const showToast = (msg) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      toastTimerRef.current = null;
      setToast('');
    }, 3200);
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
        let u;
        let notifData = null;
        let wishlistData = null;
        if (token) {
          const [meRes, notifRes, wishRes] = await Promise.allSettled([
            api.get('/auth/me'),
            api.get('/notifications'),
            api.get('/customer/wishlist'),
          ]);
          if (meRes.status !== 'fulfilled') throw meRes.reason;
          u = meRes.value.data.data.user;
          if (notifRes.status === 'fulfilled') notifData = notifRes.value.data?.data;
          if (wishRes.status === 'fulfilled') wishlistData = wishRes.value.data?.data;
        } else {
          const meRes = await api.get('/auth/me');
          u = meRes.data.data.user;
          const [notifRes, wishRes] = await Promise.allSettled([
            api.get('/notifications'),
            api.get('/customer/wishlist'),
          ]);
          if (notifRes.status === 'fulfilled') notifData = notifRes.value.data?.data;
          if (wishRes.status === 'fulfilled') wishlistData = wishRes.value.data?.data;
        }
        if (Array.isArray(wishlistData)) {
          skipInitialWishlistFetchRef.current = true;
          setWishlistProducts(wishlistData);
        }
        syncUserAndAddressState(u);
        setUnreadNotifs(notifData?.unreadCount || 0);
        setNotifications(notifData?.notifications || []);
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
    if (onlyOffers) params.set('onlyOffers', 'true');
    if (minRating) params.set('minRating', minRating);
    if (minPrice.trim()) params.set('minPrice', minPrice.trim());
    if (maxPrice.trim()) params.set('maxPrice', maxPrice.trim());
    if (conditionFilter !== 'ALL') params.set('condition', conditionFilter);
    params.set('sort', sortBy);
    params.set('page', String(page));
    params.set('limit', '16');

    const queryStr = params.toString();
    const cacheKey = `catalog:${queryStr}`;
    const entry = !forceRefresh ? getCacheEntry(cacheKey, DEFAULT_STALE_MS) : null;
    const targetPage = page;
    const mergePageItems = (incomingItems) => {
      const nextList = incomingItems || [];
      if (targetPage <= 1) {
        setProducts(nextList);
        return;
      }
      setProducts((prev) => {
        const incomingById = new Map(nextList.map((item) => [String(item._id), item]));
        const updatedPrev = prev.map((existing) => incomingById.get(String(existing._id)) || existing);
        const existingIds = new Set(prev.map((item) => String(item._id)));
        const appended = nextList.filter((item) => !existingIds.has(String(item._id)));
        return [...updatedPrev, ...appended];
      });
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
    } else if (targetPage > 1) {
      setLoadingMoreProducts(true);
      setProductsError('');
    } else if (products.length > 0) {
      setIsRefreshingProducts(true);
      setProductsError('');
    } else {
      setLoadingProducts(true);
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
      if (!entry?.data && targetPage === 1 && products.length === 0) {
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
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!user?.id) return undefined;
    const token = localStorage.getItem('waynemart_customer_token');
    if (!token) return undefined;
    let active = true;
    let socketInstance = null;
    let socketMod = null;

    const onNewNotif = (notif) => {
      if (!notif?._id) return;
      setNotifications((prev) =>
        prev.some((n) => String(n._id) === String(notif._id)) ? prev : [notif, ...prev].slice(0, 40)
      );
      if (!notif.isRead) setUnreadNotifs((c) => c + 1);
      if (notif.title) showToast(`${notif.title}${notif.body ? ` — ${notif.body}` : ''}`);
    };

    import('./lib/socket.js').then((mod) => {
      if (!active) return;
      socketMod = mod;
      socketInstance = mod.acquireCustomerSocket(token);
      socketInstance?.on('notification:new', onNewNotif);
    });

    return () => {
      active = false;
      if (socketInstance && socketMod) {
        socketInstance.off('notification:new', onNewNotif);
        socketMod.releaseCustomerSocket(socketInstance);
      }
    };
  }, [user?.id]);

  useEffect(() => {
    fetchDiscovery();
    fetchCart();
    if (user?.id) {
      if (skipInitialWishlistFetchRef.current) {
        skipInitialWishlistFetchRef.current = false;
      } else {
        fetchWishlistProducts();
      }
    }
  }, [coords.lat, coords.lng, user?.id, selectedAddress?._id, selectedAddress?.city]);

  const prevFilterSigRef = useRef('');

  useEffect(() => {
    const filterSig = `${selectedStoreId}|${activeCategory}|${searchQuery}|${sortBy}|${inStockOnly}|${onlyOffers}|${minRating}|${minPrice}|${maxPrice}|${conditionFilter}`;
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
  }, [selectedStoreId, activeCategory, searchQuery, sortBy, inStockOnly, onlyOffers, minRating, minPrice, maxPrice, conditionFilter, page]);

  useEffect(() => {
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || tab !== 'shop') return undefined;
    if (loadingProducts || loadingMoreProducts || productsError || page >= totalPages) return undefined;
    if (typeof IntersectionObserver !== 'function') return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setPage((prev) => (prev < totalPages ? prev + 1 : prev));
        }
      },
      { rootMargin: '420px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [tab, loadingProducts, loadingMoreProducts, productsError, page, totalPages, products.length]);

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
      if (typeof res.data?.data?.unreadCount === 'number') {
        setUnreadNotifs(res.data.data.unreadCount);
      }
    } catch {
      // ignore notification sync error
    }
  };

  const handleSelectNotification = (notif) => {
    setNotifOpen(false);
    const type = String(notif?.eventType || '').toUpperCase();
    if (type.includes('ORDER') || type.includes('DISPATCH') || type.includes('DELIVERY') || type.includes('REFUND')) {
      navigateTab('orders');
    } else {
      navigateTab('account');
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

  const addressLabelTitle = selectedAddress?.label
    ? selectedAddress.label === 'HOME'
      ? 'Home'
      : selectedAddress.label === 'WORK'
      ? 'Work'
      : 'Other'
    : 'Other';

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
    <div className="min-h-screen bg-white text-[#02060C]">
      <header
        className="sticky top-0 z-40 bg-white border-b border-[#F0F0F5]"
        style={{ boxShadow: '0 15px 40px -20px rgba(40, 44, 63, 0.15)' }}
      >
        <div className="max-w-[1260px] mx-auto px-3 sm:px-6 h-[68px] sm:h-20 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-7 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => navigateTab('shop')}
              className="flex items-center gap-2.5 shrink-0 cursor-pointer group"
              title="WayneMart Home"
            >
              <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-[#FF5200] text-white flex items-center justify-center font-extrabold text-lg sm:text-xl shadow-xs group-hover:scale-105 transition-transform">
                W
              </div>
              <span className="hidden xl:inline font-extrabold text-lg tracking-tight text-[#02060C] group-hover:text-[#FF5200] transition-colors">
                WayneMart
              </span>
            </button>

            <div className="relative flex-1 min-w-0 max-w-fit" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => {
                  setCategoryMenuOpen(false);
                  setSortMenuOpen(false);
                  setNotifOpen(false);
                  setSignInMenuOpen(false);
                  setAccountMenuOpen(false);
                  setAddressMenuOpen((v) => !v);
                }}
                aria-expanded={addressMenuOpen}
                aria-haspopup="menu"
                className="group flex items-center gap-1.5 sm:gap-2 py-1 cursor-pointer max-w-full overflow-hidden text-left"
                title={`${addressLabelTitle}: ${addressDisplayText}`}
              >
                <span className="text-[12px] sm:text-sm font-extrabold text-[#02060C] border-b-2 border-[#02060C] pb-0.5 group-hover:text-[#FF5200] group-hover:border-[#FF5200] transition-colors shrink-0">
                  {addressLabelTitle}
                </span>
                <span className="text-[11px] sm:text-[13px] text-[#02060C]/60 group-hover:text-[#02060C]/85 truncate min-w-0">
                  {addressDisplayText}
                </span>
                <ChevronDown className="w-4 h-4 text-[#FF5200] shrink-0" />
              </button>
              {addressMenuOpen && renderAddressDropdown('left-0')}
            </div>
          </div>

          <nav className="flex items-center gap-2.5 sm:gap-5 xl:gap-8 shrink-0 text-[#3D4152] font-semibold text-[13px] sm:text-[14px] xl:text-[15px]">
            <div className="hidden lg:block relative" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => {
                  setAddressMenuOpen(false);
                  setSortMenuOpen(false);
                  setNotifOpen(false);
                  setSignInMenuOpen(false);
                  setAccountMenuOpen(false);
                  setCategoryMenuOpen((v) => !v);
                }}
                className="inline-flex items-center gap-2 hover:text-[#FF5200] transition-colors cursor-pointer whitespace-nowrap"
              >
                <ShoppingBag className="w-[18px] h-[18px]" />
                <span>Aisles</span>
                <span className="text-[9px] font-extrabold text-[#FF5200] -mt-2">25</span>
              </button>
              {categoryMenuOpen && (
                <div className="absolute right-0 top-full mt-3 w-64 max-h-96 overflow-y-auto rounded-2xl p-2 shadow-2xl border border-[#E2E2E7] bg-white z-50 text-[#02060C]">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCategory('ALL');
                      setCategoryMenuOpen(false);
                      navigateTab('shop');
                      setTimeout(() => document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' }), 60);
                    }}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-extrabold hover:bg-[#F4F5F7] cursor-pointer"
                  >
                    All Quick Commerce Categories
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setActiveCategory(cat.id);
                        setCategoryMenuOpen(false);
                        navigateTab('shop');
                        setTimeout(() => document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' }), 60);
                      }}
                      className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold hover:bg-[#F4F5F7] cursor-pointer truncate ${
                        activeCategory === cat.id ? 'text-[#FF5200] font-bold bg-[#FFF2EB]' : ''
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                navigateTab('shop');
                setTimeout(() => {
                  document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' });
                  searchInputRef.current?.focus();
                }, 80);
              }}
              className="inline-flex items-center gap-2 hover:text-[#FF5200] transition-colors cursor-pointer whitespace-nowrap"
              title="Search products and categories"
            >
              <Search className="w-[18px] h-[18px]" />
              <span className="hidden sm:inline">Search</span>
            </button>

            <button
              type="button"
              onClick={() => (user ? navigateTab('wishlist') : openAuthPage('login', { type: 'tab', tab: 'wishlist' }))}
              className="hidden md:inline-flex items-center gap-2 hover:text-[#FF5200] transition-colors cursor-pointer whitespace-nowrap relative"
              title="Saved Wishlist"
            >
              <Heart className="w-[18px] h-[18px]" />
              <span>Offers &amp; Saved</span>
              {user && (user.wishlist?.length || 0) > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#FF5200] text-white leading-none">
                  {user.wishlist.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (user) navigateTab('orders');
                else document.querySelector('footer')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="hidden xl:inline-flex items-center gap-2 hover:text-[#FF5200] transition-colors cursor-pointer whitespace-nowrap"
              title={user ? 'Track Orders' : 'Help & Concierge'}
            >
              {user ? <Package className="w-[18px] h-[18px]" /> : <HelpCircle className="w-[18px] h-[18px]" />}
              <span>{user ? 'Orders' : 'Help'}</span>
            </button>

            {user ? (
              <div className="flex items-center gap-2 relative" onClick={(e) => e.stopPropagation()}>
                <NotificationBell
                  open={notifOpen}
                  onToggle={() => {
                    setAddressMenuOpen(false);
                    setCategoryMenuOpen(false);
                    setSortMenuOpen(false);
                    setAccountMenuOpen(false);
                    setNotifOpen((v) => !v);
                  }}
                  onClose={() => setNotifOpen(false)}
                  notifications={notifications}
                  unreadCount={unreadNotifs}
                  onMarkRead={handleMarkNotifRead}
                  onMarkAllRead={() => handleMarkNotifRead('all')}
                  onSelectNotification={handleSelectNotification}
                />

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setAddressMenuOpen(false);
                      setCategoryMenuOpen(false);
                      setSortMenuOpen(false);
                      setNotifOpen(false);
                      setAccountMenuOpen((v) => !v);
                    }}
                    aria-expanded={accountMenuOpen}
                    aria-haspopup="menu"
                    className="inline-flex items-center gap-1.5 hover:text-[#FF5200] transition-colors cursor-pointer whitespace-nowrap"
                    title="Customer Account Menu"
                  >
                    {user.avatar ? (
                      <img
                        src={resolveMediaUrl(user.avatar)}
                        alt=""
                        className="w-6 h-6 rounded-full object-cover border border-[#E2E2E7]"
                      />
                    ) : (
                      <UserIcon className="w-[18px] h-[18px]" />
                    )}
                    <span className="hidden sm:inline max-w-[96px] truncate">{user.name?.split(' ')[0] || 'Account'}</span>
                    <ChevronDown className="w-3.5 h-3.5 opacity-75" />
                  </button>

                  {accountMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full mt-3 w-64 max-w-[calc(100vw-2rem)] rounded-2xl p-2 shadow-2xl border border-[#E2E2E7] bg-white z-50 space-y-1 text-[#02060C]"
                    >
                      <div className="px-3 py-2 border-b border-[#F0F0F5] flex items-center gap-2.5">
                        {user.avatar ? (
                          <img
                            src={resolveMediaUrl(user.avatar)}
                            alt=""
                            className="w-8 h-8 rounded-full object-cover border border-[#E2E2E7] shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-[#FFF2EB] text-[#FF5200] text-xs font-extrabold flex items-center justify-center shrink-0">
                            {(user.name || 'U').charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold truncate">{user.name}</div>
                          <div className="text-[10px] opacity-65 truncate">{user.email}</div>
                        </div>
                      </div>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          navigateTab('account');
                          setTimeout(() => {
                            document.getElementById('customer-profile-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }, 80);
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold hover:bg-[#F4F5F7] flex items-center gap-2 cursor-pointer"
                      >
                        <UserIcon className="w-3.5 h-3.5 text-[#FF5200]" /> Edit Profile &amp; Preferences
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => navigateTab('account')}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold hover:bg-[#F4F5F7] flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <UserIcon className="w-3.5 h-3.5 opacity-75" /> Club &amp; Wallet
                        </span>
                        <span className="text-[10px] font-extrabold text-[#1BA672]">₹{user.walletBalance ?? 0}</span>
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => navigateTab('orders')}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold hover:bg-[#F4F5F7] flex items-center gap-2 cursor-pointer"
                      >
                        <Package className="w-3.5 h-3.5 opacity-75" /> Track Orders
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => navigateTab('wishlist')}
                        className="w-full text-left px-3 py-2 rounded-xl text-xs font-bold hover:bg-[#F4F5F7] flex items-center justify-between cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <Heart className="w-3.5 h-3.5 opacity-75" /> Saved Wishlist
                        </span>
                        <span className="text-[10px] font-extrabold opacity-70">{user.wishlist?.length || 0}</span>
                      </button>

                      <div className="pt-1 mt-1 border-t border-[#F0F0F5]">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setAccountMenuOpen(false);
                            handleLogout();
                          }}
                          className="w-full text-left px-3 py-2 rounded-xl text-xs font-extrabold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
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
                    setSortMenuOpen(false);
                    setNotifOpen(false);
                    setAccountMenuOpen(false);
                    setSignInMenuOpen((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 hover:text-[#FF5200] transition-colors cursor-pointer whitespace-nowrap"
                  aria-expanded={signInMenuOpen}
                  aria-haspopup="menu"
                >
                  <UserIcon className="w-[18px] h-[18px]" />
                  <span>Sign In</span>
                </button>
                {signInMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full mt-3 w-64 rounded-2xl p-2 shadow-2xl border border-[#E2E2E7] bg-white z-50 space-y-1 text-[#02060C]"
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
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-[#FFF2EB] transition-colors cursor-pointer"
                        >
                          <span className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 bg-[#FF5200] text-white">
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
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-2 hover:text-[#FF5200] transition-colors cursor-pointer whitespace-nowrap"
              title="Open Bag"
            >
              <span
                className={`inline-flex items-center justify-center min-w-[24px] h-[22px] px-1.5 rounded text-xs font-extrabold leading-none ${
                  (cart?.totalItemsCount || 0) > 0
                    ? 'bg-[#1BA672] text-white'
                    : 'border-2 border-[#3D4152] text-[#3D4152]'
                }`}
              >
                {cart?.totalItemsCount || 0}
              </span>
              <span className="hidden sm:inline">Cart</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden w-9 h-9 rounded-xl border border-[#E2E2E7] flex items-center justify-center cursor-pointer shrink-0 text-[#02060C]"
              aria-label="Open menu"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </nav>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden max-w-md mx-auto mx-3 mb-3 rounded-2xl p-4 shadow-2xl border border-[#E2E2E7] bg-white space-y-3 max-h-[75vh] overflow-y-auto text-[#02060C]">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setMobileMenuOpen(false);
                navigateTab('shop');
                setTimeout(() => document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' }), 60);
              }}
              className="flex items-center gap-2 bg-[#F0F0F5] rounded-xl px-3 py-2"
            >
              <Search className="w-3.5 h-3.5 opacity-60" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products & aisles..."
                className="bg-transparent text-xs outline-none flex-1 min-w-0"
              />
              <button type="submit" className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-[#FF5200] text-white cursor-pointer">
                Go
              </button>
            </form>
            <div className="grid grid-cols-2 gap-2">
              {['shop', 'orders', 'wishlist', 'account'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    if (t !== 'shop' && !user) openAuthPage('login', { type: 'tab', tab: t });
                    else navigateTab(t);
                  }}
                  className="px-3 py-2 rounded-xl text-xs font-bold capitalize border cursor-pointer"
                  style={{
                    backgroundColor: tab === t ? '#FF5200' : '#F8F8FB',
                    color: tab === t ? '#fff' : '#02060C',
                    borderColor: tab === t ? '#FF5200' : '#E2E2E7',
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
            {categories.length > 0 && (
              <div className="pt-1 border-t border-[#F0F0F5]">
                <div className="text-[10px] font-bold uppercase opacity-60 mb-1.5">Browse Aisles</div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCategory('ALL');
                      setMobileMenuOpen(false);
                      navigateTab('shop');
                      setTimeout(() => document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' }), 60);
                    }}
                    className="px-2.5 py-1 rounded-full text-[11px] font-semibold border border-[#E2E2E7] cursor-pointer"
                  >
                    All
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setActiveCategory(cat.id);
                        setMobileMenuOpen(false);
                        navigateTab('shop');
                        setTimeout(() => document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' }), 60);
                      }}
                      className="px-2.5 py-1 rounded-full text-[11px] font-semibold border border-[#E2E2E7] cursor-pointer"
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {user ? (
              <div className="pt-2 border-t border-[#F0F0F5]">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full py-2.5 min-h-[44px] rounded-xl text-xs font-extrabold text-white bg-rose-600 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" /> Logout
                </button>
              </div>
            ) : (
              <div className="pt-2 border-t border-[#F0F0F5] space-y-2">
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
                      className="px-3 py-2 rounded-xl text-[11px] font-bold border border-[#E2E2E7] bg-[#F8F8FB] text-center cursor-pointer"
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
                  className="w-full py-2.5 min-h-[44px] rounded-xl text-xs font-extrabold text-white bg-[#FF5200] flex items-center justify-center cursor-pointer"
                >
                  Create Customer Account
                </a>
              </div>
            )}
          </div>
        )}
      </header>

      <NotificationToast message={toast} onDismiss={() => setToast('')} />

      <div className="relative z-20 pb-24 pt-4 sm:pt-6 bg-white">
        <main className="max-w-[1220px] mx-auto px-4 sm:px-6 space-y-8 sm:space-y-10">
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
          ) : tab === 'payment-success' && user && paymentReceipt ? (
            <Suspense fallback={<OrdersListSkeleton />}>
              <PaymentSuccessView
                receipt={paymentReceipt}
                onTrackOrders={() => navigateTab('orders')}
                onContinueShopping={() => navigateTab('shop')}
              />
            </Suspense>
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
              <section className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-[20px] sm:text-[24px] font-extrabold tracking-tight text-[#02060C]">
                    What&apos;s on your mind?
                  </h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => scrollRail(categoryRailRef, -340)}
                      aria-label="Scroll categories left"
                      className="w-8 h-8 rounded-full bg-[#E2E2E7] hover:bg-[#D5D5DC] flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <ChevronLeft className="w-4 h-4 text-[#02060C]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollRail(categoryRailRef, 340)}
                      aria-label="Scroll categories right"
                      className="w-8 h-8 rounded-full bg-[#E2E2E7] hover:bg-[#D5D5DC] flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <ChevronRight className="w-4 h-4 text-[#02060C]" />
                    </button>
                  </div>
                </div>

                {showDiscoverySkeleton ? (
                  <CategoryStripSkeleton count={8} />
                ) : (
                  <div
                    ref={categoryRailRef}
                    className="flex items-start gap-4 sm:gap-7 overflow-x-auto pb-2 scrollbar-none snap-x"
                  >
                    <button
                      type="button"
                      onClick={() => setActiveCategory('ALL')}
                      className="group flex flex-col items-center gap-2 min-w-[82px] sm:min-w-[106px] text-center cursor-pointer shrink-0 snap-start"
                    >
                      <div
                        className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full flex items-center justify-center bg-[#FFF2EB] transition-transform duration-200 group-hover:scale-105 ${
                          activeCategory === 'ALL' ? 'ring-2 ring-[#FF5200] ring-offset-2' : ''
                        }`}
                      >
                        <ShoppingBag className="w-8 h-8 sm:w-9 sm:h-9 text-[#FF5200]" />
                      </div>
                      <span
                        className={`text-[12px] sm:text-[14px] leading-snug ${
                          activeCategory === 'ALL' ? 'font-extrabold text-[#FF5200]' : 'font-semibold text-[#02060C]/80'
                        }`}
                      >
                        All Categories
                      </span>
                    </button>

                    {categories.map((cat) => {
                      const vis = CATEGORY_VISUAL_MAP[cat.id] || { bg: '#F4F5F7', fg: '#02060C', Icon: ShoppingBag };
                      const IconComp = vis.Icon;
                      const isActive = activeCategory === cat.id;
                      const catImg = cat.image ? optimizeImageUrl(cat.image, 260, 76) : '';
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onMouseEnter={() => prefetchPopularCategories(api, [cat.id], '')}
                          onClick={() => setActiveCategory(isActive ? 'ALL' : cat.id)}
                          className="group flex flex-col items-center gap-2 min-w-[82px] sm:min-w-[106px] text-center cursor-pointer shrink-0 snap-start"
                        >
                          <div
                            className={`relative w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden flex items-center justify-center transition-transform duration-200 group-hover:scale-105 ${
                              isActive ? 'ring-2 ring-[#FF5200] ring-offset-2' : ''
                            }`}
                            style={{ backgroundColor: vis.bg }}
                          >
                            <IconComp className="w-8 h-8" style={{ color: vis.fg }} />
                            {catImg && (
                              <img
                                src={catImg}
                                alt={cat.name}
                                width={96}
                                height={96}
                                loading="lazy"
                                decoding="async"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                }}
                                className="absolute inset-0 w-full h-full object-cover"
                              />
                            )}
                          </div>
                          <span
                            className={`text-[12px] sm:text-[14px] leading-snug line-clamp-2 max-w-[104px] ${
                              isActive ? 'font-extrabold text-[#FF5200]' : 'font-semibold text-[#02060C]/80'
                            }`}
                          >
                            {cat.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              <hr className="border-[#F0F0F5]" />

              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-[20px] sm:text-[24px] font-extrabold tracking-tight text-[#02060C]">
                    Top Quick Commerce stores{selectedAddress?.city ? ` in ${selectedAddress.city}` : ''}
                  </h2>
                  <div className="flex items-center gap-2">
                    {selectedStoreId && (
                      <button
                        type="button"
                        onClick={() => setSelectedStoreId('')}
                        className="px-3 py-1 rounded-full text-xs font-bold border border-[#FF5200] text-[#FF5200] hover:bg-[#FFF2EB] cursor-pointer"
                      >
                        Reset Store
                      </button>
                    )}
                    {stores.length > 0 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setViewAllStores((v) => !v)}
                          className="text-xs font-bold text-[#FF5200] hover:underline mr-1 cursor-pointer"
                        >
                          {viewAllStores ? 'Carousel View' : 'View All'}
                        </button>
                        {!viewAllStores && (
                          <>
                            <button
                              type="button"
                              onClick={() => scrollRail(storeRailRef, -320)}
                              aria-label="Scroll stores left"
                              className="w-8 h-8 rounded-full bg-[#E2E2E7] hover:bg-[#D5D5DC] flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <ChevronLeft className="w-4 h-4 text-[#02060C]" />
                            </button>
                            <button
                              type="button"
                              onClick={() => scrollRail(storeRailRef, 320)}
                              aria-label="Scroll stores right"
                              className="w-8 h-8 rounded-full bg-[#E2E2E7] hover:bg-[#D5D5DC] flex items-center justify-center cursor-pointer transition-colors"
                            >
                              <ChevronRight className="w-4 h-4 text-[#02060C]" />
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {discoveryError && stores.length === 0 ? (
                  <ApiErrorBanner message={discoveryError} onRetry={() => fetchDiscovery(true)} compact />
                ) : showDiscoverySkeleton ? (
                  <StoreStripSkeleton count={4} />
                ) : stores.length === 0 ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      document.getElementById('live-catalog')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="rounded-2xl border border-[#E2E2E7] bg-[#F8F8FB] p-3 sm:p-4 flex items-center gap-3"
                  >
                    <Search className="w-5 h-5 text-[#FF5200] shrink-0 ml-1" />
                    <input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search for groceries, fresh produce, brands or stores..."
                      className="bg-transparent text-sm text-[#02060C] placeholder:text-[#02060C]/50 outline-none flex-1 min-w-0 font-medium"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="p-1.5 rounded-full hover:bg-[#E2E2E7] text-[#02060C]/60 cursor-pointer shrink-0"
                        title="Clear Search"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="submit"
                      className="px-4 sm:px-5 py-2.5 rounded-xl bg-[#FF5200] hover:bg-[#E04800] text-white text-xs sm:text-sm font-extrabold cursor-pointer shrink-0 transition-colors"
                    >
                      Search
                    </button>
                  </form>
                ) : (
                  <>
                    <div
                      ref={storeRailRef}
                      className={
                        viewAllStores
                          ? 'grid sm:grid-cols-2 lg:grid-cols-4 gap-6'
                          : 'flex gap-6 overflow-x-auto pb-2 scrollbar-none snap-x'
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
                    {!viewAllStores && stores.length > 1 && (
                      <div className="flex justify-center pt-1">
                        <div className="flex items-center gap-1 bg-[#E2E2E7] rounded-full p-0.5">
                          <span className="w-4 h-1 rounded-full bg-[#FF5200]" />
                          <span className="w-3 h-1 rounded-full bg-transparent" />
                        </div>
                      </div>
                    )}
                  </>
                )}
              </section>

              <hr className="border-[#F0F0F5]" />

              <section id="live-catalog" className="scroll-mt-24 space-y-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h1 className="text-[20px] sm:text-[24px] font-extrabold tracking-tight text-[#02060C]">
                    {activeCategory === 'ALL'
                      ? `Products with online express delivery${selectedAddress?.city ? ` in ${selectedAddress.city}` : ''}`
                      : `${activeCategory} — Express Delivery`}
                  </h1>
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#02060C]/60">
                    {isRefreshingProducts && (
                      <span className="inline-flex items-center gap-1 text-[#FF5200]">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Updating
                      </span>
                    )}
                    <span>{totalCatalogCount} products</span>
                  </div>
                </div>

                <div className="sticky top-[68px] sm:top-20 z-30 bg-white/95 backdrop-blur-xs py-2.5 border-b border-[#F0F0F5]">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 overflow-x-auto scrollbar-none py-0.5 flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => setMobileFilterOpen(true)}
                        className={`h-9 px-3.5 rounded-full border text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors shrink-0 ${
                          inStockOnly || minPrice || maxPrice || conditionFilter !== 'ALL' || activeCategory !== 'ALL'
                            ? 'bg-[#3D4152] text-white border-[#3D4152]'
                            : 'bg-white text-[#02060C]/90 border-[#E2E2E7] hover:border-[#02060C]'
                        }`}
                      >
                        <span>Filter</span>
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                      </button>

                      <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => setSortMenuOpen((v) => !v)}
                          className={`h-9 px-3.5 rounded-full border text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                            sortBy !== 'popular'
                              ? 'bg-[#3D4152] text-white border-[#3D4152]'
                              : 'bg-white text-[#02060C]/90 border-[#E2E2E7] hover:border-[#02060C]'
                          }`}
                        >
                          <span>
                            {sortBy === 'popular'
                              ? 'Sort By'
                              : sortBy === 'newest'
                              ? 'Newest'
                              : sortBy === 'price_asc'
                              ? 'Price: Low to High'
                              : sortBy === 'price_desc'
                              ? 'Price: High to Low'
                              : sortBy === 'discount'
                              ? 'Best Offers'
                              : 'Top Rated'}
                          </span>
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>
                        {sortMenuOpen && (
                          <div className="absolute left-0 top-full mt-2 w-52 rounded-2xl p-2 shadow-2xl border border-[#E2E2E7] bg-white z-50 space-y-1 text-[#02060C]">
                            {[
                              { id: 'popular', label: 'Popularity (Default)' },
                              { id: 'newest', label: 'Newest Arrivals' },
                              { id: 'price_asc', label: 'Price: Low to High' },
                              { id: 'price_desc', label: 'Price: High to Low' },
                              { id: 'discount', label: 'Best Discounts' },
                              { id: 'rating', label: 'Top Rated' },
                            ].map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setSortBy(opt.id);
                                  setSortMenuOpen(false);
                                }}
                                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between cursor-pointer ${
                                  sortBy === opt.id ? 'bg-[#FFF2EB] text-[#FF5200] font-bold' : 'hover:bg-[#F4F5F7]'
                                }`}
                              >
                                <span>{opt.label}</span>
                                {sortBy === opt.id && <Check className="w-3.5 h-3.5 text-[#FF5200]" />}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setInStockOnly((v) => !v)}
                        className={`h-9 px-3.5 rounded-full border text-[13px] font-semibold whitespace-nowrap cursor-pointer transition-colors shrink-0 ${
                          inStockOnly
                            ? 'bg-[#02060C] text-white border-[#02060C]'
                            : 'bg-white text-[#02060C]/90 border-[#E2E2E7] hover:border-[#02060C]'
                        }`}
                      >
                        In Stock Only
                      </button>

                      <button
                        type="button"
                        onClick={() => setMinRating((v) => (v === '4' ? '' : '4'))}
                        className={`h-9 px-3.5 rounded-full border text-[13px] font-semibold whitespace-nowrap cursor-pointer transition-colors shrink-0 ${
                          minRating === '4'
                            ? 'bg-[#02060C] text-white border-[#02060C]'
                            : 'bg-white text-[#02060C]/90 border-[#E2E2E7] hover:border-[#02060C]'
                        }`}
                      >
                        Ratings 4.0+
                      </button>

                      <button
                        type="button"
                        onClick={() => setOnlyOffers((v) => !v)}
                        className={`h-9 px-3.5 rounded-full border text-[13px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors shrink-0 ${
                          onlyOffers
                            ? 'bg-[#FF5200] text-white border-[#FF5200]'
                            : 'bg-white text-[#02060C]/90 border-[#E2E2E7] hover:border-[#02060C]'
                        }`}
                      >
                        <BadgePercent className="w-3.5 h-3.5" />
                        <span>Offers</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setMaxPrice((v) => (v === '150' ? '' : '150'))}
                        className={`h-9 px-3.5 rounded-full border text-[13px] font-semibold whitespace-nowrap cursor-pointer transition-colors shrink-0 ${
                          maxPrice === '150'
                            ? 'bg-[#02060C] text-white border-[#02060C]'
                            : 'bg-white text-[#02060C]/90 border-[#E2E2E7] hover:border-[#02060C]'
                        }`}
                      >
                        Under ₹150
                      </button>

                      {(activeCategory !== 'ALL' ||
                        searchQuery ||
                        selectedStoreId ||
                        inStockOnly ||
                        onlyOffers ||
                        minRating ||
                        minPrice ||
                        maxPrice ||
                        conditionFilter !== 'ALL' ||
                        sortBy !== 'popular') && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveCategory('ALL');
                            setSearchQuery('');
                            setSelectedStoreId('');
                            setInStockOnly(false);
                            setOnlyOffers(false);
                            setMinRating('');
                            setMinPrice('');
                            setMaxPrice('');
                            setConditionFilter('ALL');
                            setSortBy('popular');
                          }}
                          className="h-9 px-3.5 rounded-full border border-[#FF5200]/40 bg-[#FFF2EB] text-[#FF5200] text-[13px] font-bold whitespace-nowrap cursor-pointer shrink-0"
                        >
                          Clear All
                        </button>
                      )}
                    </div>

                    <form
                      onSubmit={(e) => e.preventDefault()}
                      className="hidden md:flex items-center bg-[#F0F0F5] rounded-xl px-3.5 py-2 w-64 lg:w-80 shrink-0"
                    >
                      <input
                        ref={searchInputRef}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search for products and brands..."
                        className="bg-transparent text-[13px] text-[#02060C] placeholder:text-[#02060C]/50 outline-none flex-1 min-w-0"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          className="opacity-60 hover:opacity-100 cursor-pointer mr-1.5 shrink-0"
                          title="Clear Search"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <Search className="w-4 h-4 text-[#02060C]/60 shrink-0" />
                    </form>
                  </div>
                </div>

                {productsError ? (
                  <ApiErrorBanner message={productsError} onRetry={() => fetchProducts(true)} />
                ) : showProductsSkeleton ? (
                  <ProductGridSkeleton count={8} />
                ) : products.length === 0 && !loadingProducts ? (
                  <div className="rounded-2xl border border-[#E2E2E7] bg-[#F8F8FB] p-12 text-center min-h-[320px] flex flex-col items-center justify-center">
                    <Package className="w-10 h-10 mx-auto mb-2 opacity-40" />
                    <p className="font-bold text-[#02060C]">No matching products found</p>
                    <p className="text-xs text-[#02060C]/65 mt-1">Try clearing filters or searching another keyword.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-7 sm:gap-x-7 sm:gap-y-9 min-h-[320px]">
                    {products.map((product, idx) => (
                      <ProductCard
                        key={product._id}
                        product={product}
                        priority={idx < 4}
                        wished={wishlistIdSet.has(String(product._id))}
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

                {loadingMoreProducts && (
                  <div className="pt-4">
                    <ProductGridSkeleton count={4} />
                  </div>
                )}

                <div ref={loadMoreSentinelRef} className="h-4 w-full" aria-hidden="true" />

                {page < totalPages && !loadingProducts && (
                  <div className="flex flex-col items-center gap-2 pt-2">
                    <button
                      type="button"
                      disabled={loadingMoreProducts}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="px-6 py-2.5 rounded-xl border border-[#E2E2E7] bg-white hover:border-[#FF5200] hover:text-[#FF5200] text-xs font-extrabold text-[#02060C] cursor-pointer disabled:opacity-50 transition-colors"
                    >
                      {loadingMoreProducts
                        ? 'Loading more products...'
                        : `Show More Products (${products.length} of ${totalCatalogCount})`}
                    </button>
                  </div>
                )}

                {page >= totalPages && products.length > 0 && !loadingProducts && (
                  <div className="text-center text-xs font-semibold text-[#02060C]/50 pt-2">
                    Showing all {products.length} WayneMart products
                  </div>
                )}
              </section>
            </>
          )}
        </main>

        <div className="cv-auto">
          <Suspense fallback={<div className="min-h-[320px]" />}>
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
            className="fixed inset-0 z-50 flex items-end md:items-center md:justify-center bg-black/50 backdrop-blur-xs"
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full md:max-w-lg rounded-t-[28px] md:rounded-[28px] p-5 sm:p-6 safe-pb space-y-4 max-h-[85vh] overflow-y-auto bg-white text-[#02060C] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-[#F0F0F5] pb-3">
                <h3 className="text-xl font-extrabold">Filter &amp; Sort Products</h3>
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen(false)}
                  className="w-9 h-9 rounded-full flex items-center justify-center bg-[#F4F5F7] hover:bg-[#E2E2E7] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold block mb-1">Min Price (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={minPrice}
                    onChange={(e) => setMinPrice(e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl text-xs border border-[#E2E2E7]"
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
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl text-xs border border-[#E2E2E7]"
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
                      className="min-h-[36px] px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-colors"
                      style={{
                        backgroundColor: conditionFilter === cond ? '#FF5200' : '#FFFFFF',
                        color: conditionFilter === cond ? '#fff' : '#02060C',
                        borderColor: conditionFilter === cond ? '#FF5200' : '#E2E2E7',
                      }}
                    >
                      {cond === 'ALL' ? 'All' : cond}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label className="flex items-center justify-between p-3 rounded-xl border border-[#E2E2E7] bg-[#F8F8FB] min-h-[44px] cursor-pointer">
                  <span className="text-xs font-bold">In-Stock Products Only</span>
                  <input type="checkbox" checked={inStockOnly} onChange={(e) => setInStockOnly(e.target.checked)} className="w-4 h-4 accent-[#FF5200]" />
                </label>
                <label className="flex items-center justify-between p-3 rounded-xl border border-[#E2E2E7] bg-[#F8F8FB] min-h-[44px] cursor-pointer">
                  <span className="text-xs font-bold">Discounted Offers Only</span>
                  <input type="checkbox" checked={onlyOffers} onChange={(e) => setOnlyOffers(e.target.checked)} className="w-4 h-4 accent-[#FF5200]" />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveCategory('ALL');
                    setSearchQuery('');
                    setSelectedStoreId('');
                    setInStockOnly(false);
                    setOnlyOffers(false);
                    setMinRating('');
                    setMinPrice('');
                    setMaxPrice('');
                    setConditionFilter('ALL');
                    setSortBy('popular');
                    setMobileFilterOpen(false);
                  }}
                  className="min-h-[44px] py-2.5 rounded-xl text-xs font-bold border border-[#E2E2E7] bg-white hover:bg-[#F4F5F7] cursor-pointer"
                >
                  Reset All
                </button>
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen(false)}
                  className="min-h-[44px] py-2.5 rounded-xl text-xs font-extrabold text-white bg-[#FF5200] hover:bg-[#E04800] cursor-pointer"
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
            onCheckoutComplete={(receipt) => {
              setPaymentReceipt(receipt || null);
              navigateTab(receipt ? 'payment-success' : 'orders');
              showToast(
                receipt?.paymentMethod === 'COD'
                  ? 'Order placed successfully!'
                  : 'Payment verified & order confirmed!'
              );
            }}
            onRequireAuth={() => openAuthPage('login', { type: 'cart' })}
          />
        </Suspense>
      )}
    </div>
  );
}

function UnifiedShell() {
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

  return (
    <div className="relative min-h-screen bg-white overflow-x-clip">
      {notice && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full text-xs font-bold bg-[#02060C] text-white shadow-2xl">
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
