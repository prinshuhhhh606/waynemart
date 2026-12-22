import React, { Suspense, lazy, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  User,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { SkeletonBox } from './Skeleton.jsx';

const AddressMapPicker = lazy(() =>
  import('./AddressMapPicker.jsx').then((m) => ({ default: m.AddressMapPicker }))
);

const STORE_CATEGORIES = [
  'Multi-Category',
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

const ROLE_THEMES = {
  CUSTOMER: {
    badge: 'WayneMart Customer',
    Icon: ShoppingBag,
    loginTitle: 'Welcome back to WayneMart',
    registerTitle: 'Create your Customer account',
    loginSub: 'Shop fresh groceries & daily essentials from nearby local stores with fast doorstep delivery.',
    registerSub: 'Sign up in seconds for express multi-store shopping, wallet rewards, and live doorstep tracking.',
    highlights: [
      'Order from multiple local stores in one express checkout',
      'Live delivery rider map tracking & instant order invoices',
      'Saved delivery addresses, wishlist & referral wallet rewards',
    ],
    accentBg: 'var(--bg-accent)',
    allowRegister: true,
    loginPath: '/login',
    registerPath: '/register',
    demoEmail: 'customer@waynemart.com',
  },
  SELLER: {
    badge: 'WayneMart Seller Studio',
    Icon: Store,
    loginTitle: 'Seller Studio Sign In',
    registerTitle: 'Apply to Become a WayneMart Seller',
    loginSub: 'Manage your store catalog, incoming express orders, inventory & payouts in one place.',
    registerSub: 'Submit your merchant & store details. Our team verifies your store application before going live.',
    highlights: [
      'Dedicated Seller Studio for catalogue, inventory & batch expiry',
      'Automatic 10 KM rider dispatch on Ready-for-Pickup orders',
      'Admin verification workflow ensures buyer trust across every hub',
    ],
    accentBg: 'var(--bg-noir)',
    allowRegister: true,
    loginPath: '/seller/login',
    registerPath: '/seller/register',
    demoEmail: 'seller@waynemart.com',
  },
  DELIVERY_PARTNER: {
    badge: 'WayneMart Rider Companion',
    Icon: Bike,
    loginTitle: 'Delivery Partner Sign In',
    registerTitle: 'Delivery Partner Registration',
    loginSub: 'Go online, accept nearby 10 KM orders, verify OTPs & track daily payout settlements.',
    registerSub: 'Submit your rider & vehicle application for KYC verification and automated dispatch onboarding.',
    highlights: [
      'Transparent per-order payouts, distance bonuses & COD ledger',
      'Real-time 10 KM smart dispatch offers directly to your device',
      'Fast KYC & driving licence verification by Operations team',
    ],
    accentBg: '#c2410c',
    allowRegister: true,
    loginPath: '/delivery/login',
    registerPath: '/delivery/register',
    demoEmail: 'delivery@waynemart.com',
  },
  ADMIN: {
    badge: 'WayneMart Operations Admin',
    Icon: ShieldCheck,
    loginTitle: 'Admin Console Sign In',
    registerTitle: 'Admin Sign In Only',
    loginSub: 'Authorized Operations, Seller Verification, Product Moderation & Dispatch monitoring.',
    registerSub: 'Public admin registration is disabled. Admin accounts are provisioned by authorized administrators.',
    highlights: [
      'Seller store verification, product approval & moderation audit',
      '10 KM dispatch monitoring, manual assignment & SLA alerts',
      'Settlement payouts, zone pricing & support ticket governance',
    ],
    accentBg: '#181412',
    allowRegister: false,
    loginPath: '/admin/login',
    registerPath: '',
    demoEmail: '',
  },
};

function resolvePortalFromRole(userRole = 'CUSTOMER') {
  if (userRole === 'SELLER' || userRole === 'SELLER_STAFF') return 'seller';
  if (userRole === 'DELIVERY_PARTNER') return 'delivery';
  if (userRole.includes('ADMIN') || userRole === 'CATALOGUE_MANAGER') return 'admin';
  return 'customer';
}

function persistRoleTokens(portal, accessToken, refreshToken) {
  const keyMap = {
    customer: ['waynemart_customer_token', 'waynemart_customer_refresh'],
    seller: ['waynemart_seller_token', 'waynemart_seller_refresh'],
    delivery: ['waynemart_delivery_token', 'waynemart_delivery_refresh'],
    admin: ['waynemart_admin_token', 'waynemart_admin_refresh'],
  };
  const [tokKey, refKey] = keyMap[portal] || keyMap.customer;
  localStorage.setItem(tokKey, accessToken);
  localStorage.setItem(refKey, refreshToken);
}

export function RoleAuthPage({
  role = 'CUSTOMER',
  mode = 'login',
  onNavigate,
  onNavigateHome,
  onAuthSuccess,
}) {
  const cfg = ROLE_THEMES[role] || ROLE_THEMES.CUSTOMER;
  const effectiveMode =
    !cfg.allowRegister && mode === 'register'
      ? 'login'
      : ['login', 'register', 'forgot', 'reset'].includes(mode)
      ? mode
      : 'login';

  const [subMode, setSubMode] = useState(effectiveMode);
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [submittedApplication, setSubmittedApplication] = useState(null);

  // Common account fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Seller application fields
  const [sellerForm, setSellerForm] = useState({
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
    gstNumber: '',
    fssaiLicense: '',
  });

  // Delivery partner application fields
  const [deliveryForm, setDeliveryForm] = useState({
    vehicleType: 'EV_SCOOTER',
    vehicleNumber: '',
    governmentIdType: 'AADHAAR',
    governmentIdNumber: '',
    drivingLicenceNumber: '',
    lat: null,
    lng: null,
  });

  useEffect(() => {
    setSubMode(effectiveMode);
    setError('');
    setStatusNote('');
    setSubmittedApplication(null);
    setShowPassword(false);
    setPassword('');
    setEmail('');
  }, [role, effectiveMode]);

  const RoleIcon = cfg.Icon;

  const captureDeliveryGps = () => {
    if (!navigator.geolocation) {
      setError('GPS unavailable in this browser. You can submit and enable GPS inside the Rider app.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDeliveryForm((prev) => ({
          ...prev,
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        }));
        setStatusNote('GPS coordinates captured for delivery onboarding.');
        setError('');
      },
      () => {
        setError('Location permission denied. You can still submit your application manually.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setStatusNote('');

    const rawIdentifier = email.trim();
    const isEmail = /^\S+@\S+\.\S+$/.test(rawIdentifier);

    if (subMode === 'login') {
      if (!rawIdentifier || (!isEmail && (role !== 'CUSTOMER' || rawIdentifier.replace(/\D/g, '').length < 8))) {
        setError(role === 'CUSTOMER' ? 'Enter a valid email address or mobile number.' : 'Enter a valid email address.');
        return;
      }
      if (!password) {
        setError('Please enter your password.');
        return;
      }
    } else if (subMode === 'forgot') {
      if (!isEmail) {
        setError('Please enter a valid registered email address.');
        return;
      }
    } else if (subMode === 'reset') {
      if (resetCode.trim().length < 4 || newPassword.length < 6) {
        setError('Enter the verification code and a new password (min 6 characters).');
        return;
      }
    } else if (subMode === 'register') {
      if (!cfg.allowRegister) {
        setError('Public registration is disabled for Admin accounts.');
        return;
      }
      if (name.trim().length < 2) {
        setError('Full name must be at least 2 characters.');
        return;
      }
      if (!isEmail) {
        setError('Please enter a valid email address.');
        return;
      }
      if ((role === 'SELLER' || role === 'DELIVERY_PARTNER') && phone.replace(/\D/g, '').length < 10) {
        setError('Valid 10-digit mobile number is required for partner registration.');
        return;
      }
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (role === 'SELLER') {
        if (sellerForm.storeName.trim().length < 2) {
          setError('Please enter your Store / Business Name.');
          return;
        }
        if (
          !sellerForm.shopNumber.trim() ||
          !sellerForm.street.trim() ||
          !sellerForm.area.trim() ||
          !sellerForm.city.trim() ||
          !sellerForm.state.trim() ||
          !/^\d{6}$/.test(sellerForm.pincode.trim())
        ) {
          setError('Complete Store Address (Shop/Building No., Street, Area, City, State, and 6-digit PIN Code) is required.');
          return;
        }
      }
      if (role === 'DELIVERY_PARTNER') {
        if (deliveryForm.vehicleNumber.trim().length < 4 || deliveryForm.drivingLicenceNumber.trim().length < 4) {
          setError('Please enter your Vehicle Number and Driving Licence Number.');
          return;
        }
      }
    }

    setLoading(true);
    try {
      if (subMode === 'forgot') {
        const res = await api.post('/auth/forgot-password', { email: rawIdentifier });
        const devCode = res.data?.data?.devResetCode || '';
        if (devCode) setResetCode(String(devCode));
        setStatusNote(
          devCode
            ? `Reset verification code sent! (Dev code: ${devCode})`
            : 'If this email is registered, a 6-digit reset code has been sent.'
        );
        setSubMode('reset');
        return;
      }

      if (subMode === 'reset') {
        await api.post('/auth/reset-password', {
          email: rawIdentifier,
          code: resetCode.trim(),
          newPassword,
        });
        setPassword(newPassword);
        setResetCode('');
        setNewPassword('');
        setStatusNote('Password updated successfully! Sign in with your new password.');
        setSubMode('login');
        return;
      }

      let res;
      if (subMode === 'login') {
        const portal =
          role === 'SELLER' ? 'seller' : role === 'DELIVERY_PARTNER' ? 'delivery' : role === 'ADMIN' ? 'admin' : 'customer';
        res = await api.post('/auth/login', {
          identifier: rawIdentifier,
          password,
          portal,
        });
      } else if (role === 'SELLER') {
        res = await api.post('/auth/register-seller', {
          name: name.trim(),
          email: rawIdentifier,
          phone: phone.trim(),
          password,
          storeName: sellerForm.storeName.trim(),
          storeCategory: sellerForm.storeCategory,
          address: {
            shopNumber: sellerForm.shopNumber.trim(),
            street: sellerForm.street.trim(),
            area: sellerForm.area.trim(),
            landmark: sellerForm.landmark.trim(),
            city: sellerForm.city.trim(),
            state: sellerForm.state.trim(),
            pincode: sellerForm.pincode.trim(),
          },
          ...(sellerForm.lat !== null && sellerForm.lng !== null ? { lat: sellerForm.lat, lng: sellerForm.lng } : {}),
          documents: {
            gstNumber: sellerForm.gstNumber.trim(),
            fssaiLicense: sellerForm.fssaiLicense.trim(),
          },
        });
      } else if (role === 'DELIVERY_PARTNER') {
        res = await api.post('/auth/register-delivery', {
          name: name.trim(),
          email: rawIdentifier,
          phone: phone.trim(),
          password,
          vehicleType: deliveryForm.vehicleType,
          vehicleNumber: deliveryForm.vehicleNumber.trim().toUpperCase(),
          governmentIdType: deliveryForm.governmentIdType,
          governmentIdNumber: deliveryForm.governmentIdNumber.trim(),
          drivingLicenceNumber: deliveryForm.drivingLicenceNumber.trim(),
          ...(deliveryForm.lat !== null && deliveryForm.lng !== null ? { lat: deliveryForm.lat, lng: deliveryForm.lng } : {}),
        });
      } else {
        const cleanPhone = phone.trim();
        res = await api.post('/auth/register', {
          name: name.trim(),
          email: rawIdentifier,
          ...(cleanPhone ? { phone: cleanPhone } : {}),
          password,
          ...(referralCode.trim() ? { referralCode: referralCode.trim() } : {}),
        });
      }

      const { user, store, partner, existingPartner, accessToken, refreshToken } = res.data.data;
      const targetPortal = resolvePortalFromRole(user.role);
      persistRoleTokens(targetPortal, accessToken, refreshToken);

      if (existingPartner && partner?.status === 'ACTIVE') {
        onAuthSuccess?.(user, targetPortal, { accessToken, refreshToken });
        return;
      }

      if (subMode === 'register' && (role === 'SELLER' || role === 'DELIVERY_PARTNER')) {
        setSubmittedApplication({
          role,
          user,
          portal: targetPortal,
          tokens: { accessToken, refreshToken },
          statusLabel: store?.status || partner?.status || 'PENDING_APPROVAL',
          message: res.data.message,
          title: role === 'SELLER' ? store?.name : `${partner?.vehicleType || 'Rider'} (${partner?.vehicleNumber || ''})`,
        });
        return;
      }

      onAuthSuccess?.(user, targetPortal, { accessToken, refreshToken });
    } catch (err) {
      setError(err?.response?.data?.message || 'Authentication failed. Please verify your details.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-5rem)] py-6 sm:py-10 px-3 sm:px-6 flex items-center justify-center">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-5xl rounded-[32px] overflow-hidden shadow-2xl border grid lg:grid-cols-12"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
      >
        <div
          className="lg:col-span-5 p-6 sm:p-9 text-white flex flex-col justify-between gap-6 relative overflow-hidden"
          style={{ background: 'linear-gradient(155deg, var(--bg-noir) 0%, #24140d 55%, var(--bg-nav) 100%)' }}
        >
          <div className="space-y-4 relative z-10">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome?.();
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-bold bg-white/15 hover:bg-white/25 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
            </a>

            <div className="flex items-center gap-3 pt-2">
              <div
                className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg shrink-0"
                style={{ backgroundColor: cfg.accentBg === 'var(--bg-noir)' ? '#ea580c' : 'var(--bg-accent)' }}
              >
                <RoleIcon className="w-6 h-6 text-white" />
              </div>
              <div>
                <span className="text-[11px] font-bold uppercase tracking-widest opacity-80 block">
                  {cfg.badge}
                </span>
                <span className="text-xs font-semibold text-amber-300">WayneMart Platform Security</span>
              </div>
            </div>

            <h1 className="font-editorial text-3xl sm:text-4xl font-bold leading-tight">
              {subMode === 'forgot'
                ? 'Recover Account Access'
                : subMode === 'reset'
                ? 'Set a New Password'
                : subMode === 'register'
                ? cfg.registerTitle
                : cfg.loginTitle}
            </h1>

            <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
              {subMode === 'register' ? cfg.registerSub : cfg.loginSub}
            </p>

            <ul className="space-y-2.5 pt-2 text-xs text-white/85">
              {cfg.highlights.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-4 border-t border-white/15 text-[11px] text-white/70 flex flex-wrap items-center justify-between gap-2 relative z-10">
            <span>Express Doorstep Delivery</span>
            <span>Verified Local Stores</span>
          </div>
        </div>

        <div className="lg:col-span-7 p-6 sm:p-9 flex flex-col justify-center">
          {submittedApplication ? (
            <div className="space-y-5 text-center sm:text-left py-4">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto sm:mx-0">
                <Sparkles className="w-7 h-7" />
              </div>
              <div className="space-y-2">
                <span className="inline-block px-3 py-1 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-900">
                  Status: {submittedApplication.statusLabel}
                </span>
                <h2 className="font-editorial text-3xl font-bold">Application Submitted Successfully</h2>
                <p className="text-sm opacity-80">{submittedApplication.message}</p>
                {submittedApplication.title && (
                  <p className="text-xs font-semibold opacity-75">
                    Submitted Entity: <strong>{submittedApplication.title}</strong> ({submittedApplication.user.email})
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    onAuthSuccess?.(submittedApplication.user, submittedApplication.portal, submittedApplication.tokens)
                  }
                  className="px-6 py-3 rounded-full text-xs font-extrabold text-white inline-flex items-center gap-2 cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-accent)' }}
                >
                  Open {role === 'SELLER' ? 'Seller Studio' : 'Rider App'} <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigateHome?.();
                  }}
                  className="px-6 py-3 rounded-full text-xs font-bold border inline-flex items-center gap-2 cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  Back to Home
                </a>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <div>
                  <h2 className="font-editorial text-2xl font-bold">
                    {subMode === 'forgot'
                      ? 'Password Recovery'
                      : subMode === 'reset'
                      ? 'Reset Password'
                      : subMode === 'register'
                      ? 'Partner & Account Registration'
                      : 'Sign In'}
                  </h2>
                  <p className="text-[11px] opacity-70">
                    {role === 'ADMIN'
                      ? 'Authorized administrative credentials required'
                      : role === 'SELLER'
                      ? 'Seller Store Portal Authentication'
                      : role === 'DELIVERY_PARTNER'
                      ? 'Delivery Fleet Companion Authentication'
                      : 'Customer Marketplace Authentication'}
                  </p>
                </div>

                {cfg.demoEmail && subMode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setEmail(cfg.demoEmail);
                      setPassword('Password@123');
                      setError('');
                    }}
                    className="px-3 py-1.5 rounded-full text-[11px] font-bold border cursor-pointer hover:opacity-80"
                    style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  >
                    Fill Demo Credentials
                  </button>
                )}
              </div>

              {error && (
                <div role="alert" className="text-xs px-3.5 py-2.5 rounded-2xl bg-red-100 text-red-900 font-semibold">
                  {error}
                </div>
              )}
              {statusNote && (
                <div className="text-xs px-3.5 py-2.5 rounded-2xl bg-emerald-100 text-emerald-900 font-semibold">
                  {statusNote}
                </div>
              )}

              {subMode === 'register' && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50" />
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Full Name *"
                      className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-2xl text-xs sm:text-sm border outline-none"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                  <div className="relative">
                    <Phone className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50" />
                    <input
                      required={role !== 'CUSTOMER'}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={role === 'CUSTOMER' ? 'Mobile Number (optional)' : '10-Digit Mobile Number *'}
                      className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-2xl text-xs sm:text-sm border outline-none"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                </div>
              )}

              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50" />
                <input
                  required
                  type={subMode === 'login' && role === 'CUSTOMER' ? 'text' : 'email'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={
                    subMode === 'login' && role === 'CUSTOMER' ? 'Email or Mobile Number *' : 'Email Address *'
                  }
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-2xl text-xs sm:text-sm border outline-none"
                  style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                />
              </div>

              {(subMode === 'login' || subMode === 'register') && (
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50" />
                  <input
                    required
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password *"
                    className="w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-2xl text-xs sm:text-sm border outline-none"
                    style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label="Toggle password visibility"
                    className="absolute right-3 top-2.5 w-8 h-8 rounded-full flex items-center justify-center opacity-60 hover:opacity-100 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              )}

              {subMode === 'register' && role === 'CUSTOMER' && (
                <input
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value)}
                  placeholder="Referral Code (optional — earns ₹50 bonus)"
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl text-xs sm:text-sm border outline-none"
                  style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                />
              )}

              {subMode === 'register' && role === 'SELLER' && (
                <div className="p-4 rounded-2xl border space-y-3" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--bg-accent)' }}>
                    Store Application &amp; Dynamic Location
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    <input
                      required
                      placeholder="Store / Business Name *"
                      value={sellerForm.storeName}
                      onChange={(e) => setSellerForm({ ...sellerForm, storeName: e.target.value })}
                      className="px-3.5 py-2.5 rounded-xl text-xs border bg-white"
                    />
                    <select
                      value={sellerForm.storeCategory}
                      onChange={(e) => setSellerForm({ ...sellerForm, storeCategory: e.target.value })}
                      className="px-3.5 py-2.5 rounded-xl text-xs border bg-white"
                    >
                      {STORE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <input
                      required
                      placeholder="Shop / Building No. *"
                      value={sellerForm.shopNumber}
                      onChange={(e) => setSellerForm({ ...sellerForm, shopNumber: e.target.value })}
                      className="px-3.5 py-2.5 rounded-xl text-xs border bg-white"
                    />
                    <input
                      required
                      placeholder="Street / Road *"
                      value={sellerForm.street}
                      onChange={(e) => setSellerForm({ ...sellerForm, street: e.target.value })}
                      className="px-3.5 py-2.5 rounded-xl text-xs border bg-white"
                    />
                    <input
                      required
                      placeholder="Area / Locality *"
                      value={sellerForm.area}
                      onChange={(e) => setSellerForm({ ...sellerForm, area: e.target.value })}
                      className="px-3.5 py-2.5 rounded-xl text-xs border bg-white"
                    />
                    <input
                      placeholder="Landmark (optional)"
                      value={sellerForm.landmark}
                      onChange={(e) => setSellerForm({ ...sellerForm, landmark: e.target.value })}
                      className="px-3.5 py-2.5 rounded-xl text-xs border bg-white"
                    />
                    <input
                      required
                      placeholder="City *"
                      value={sellerForm.city}
                      onChange={(e) => setSellerForm({ ...sellerForm, city: e.target.value })}
                      className="px-3.5 py-2.5 rounded-xl text-xs border bg-white"
                    />
                    <input
                      required
                      placeholder="State *"
                      value={sellerForm.state}
                      onChange={(e) => setSellerForm({ ...sellerForm, state: e.target.value })}
                      className="px-3.5 py-2.5 rounded-xl text-xs border bg-white"
                    />
                    <input
                      required
                      maxLength={6}
                      placeholder="6-Digit PIN Code *"
                      value={sellerForm.pincode}
                      onChange={(e) => setSellerForm({ ...sellerForm, pincode: e.target.value.replace(/\D/g, '') })}
                      className="px-3.5 py-2.5 rounded-xl text-xs border bg-white"
                    />
                    <input
                      placeholder="GST / FSSAI No. (optional)"
                      value={sellerForm.gstNumber}
                      onChange={(e) => setSellerForm({ ...sellerForm, gstNumber: e.target.value })}
                      className="px-3.5 py-2.5 rounded-xl text-xs border bg-white"
                    />
                  </div>
                  <Suspense fallback={<SkeletonBox className="h-32 w-full rounded-xl" />}>
                    <AddressMapPicker
                      compact
                      heightClass="h-32"
                      lat={sellerForm.lat}
                      lng={sellerForm.lng}
                      onChangeCoordinates={(nextLat, nextLng) =>
                        setSellerForm((prev) => ({ ...prev, lat: nextLat, lng: nextLng }))
                      }
                      onReverseGeocoded={(geo) =>
                        setSellerForm((prev) => ({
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

              {subMode === 'register' && role === 'DELIVERY_PARTNER' && (
                <div className="p-4 rounded-2xl border space-y-3" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--bg-accent)' }}>
                      Vehicle &amp; KYC Verification Application
                    </span>
                    <button
                      type="button"
                      onClick={captureDeliveryGps}
                      className="px-3 py-1 rounded-full text-[11px] font-bold border inline-flex items-center gap-1 cursor-pointer bg-white"
                    >
                      <MapPin className="w-3 h-3 text-emerald-700" />
                      {deliveryForm.lat !== null ? 'GPS Captured' : 'Capture GPS'}
                    </button>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2.5">
                    <select
                      value={deliveryForm.vehicleType}
                      onChange={(e) => setDeliveryForm({ ...deliveryForm, vehicleType: e.target.value })}
                      className="px-3.5 py-2.5 rounded-xl text-xs border bg-white"
                    >
                      <option value="EV_SCOOTER">EV Scooter</option>
                      <option value="BIKE">Motorbike</option>
                      <option value="CYCLE">Cycle</option>
                      <option value="MINI_VAN">Mini Van</option>
                    </select>
                    <input
                      required
                      placeholder="Vehicle Number (e.g. KA01AB1234) *"
                      value={deliveryForm.vehicleNumber}
                      onChange={(e) => setDeliveryForm({ ...deliveryForm, vehicleNumber: e.target.value.toUpperCase() })}
                      className="px-3.5 py-2.5 rounded-xl text-xs border bg-white"
                    />
                    <select
                      value={deliveryForm.governmentIdType}
                      onChange={(e) => setDeliveryForm({ ...deliveryForm, governmentIdType: e.target.value })}
                      className="px-3.5 py-2.5 rounded-xl text-xs border bg-white"
                    >
                      <option value="AADHAAR">Aadhaar Card</option>
                      <option value="PAN">PAN Card</option>
                      <option value="PASSPORT">Passport</option>
                      <option value="VOTER_ID">Voter ID</option>
                    </select>
                    <input
                      required
                      placeholder="Government ID Number *"
                      value={deliveryForm.governmentIdNumber}
                      onChange={(e) => setDeliveryForm({ ...deliveryForm, governmentIdNumber: e.target.value })}
                      className="px-3.5 py-2.5 rounded-xl text-xs border bg-white"
                    />
                    <input
                      required
                      placeholder="Driving Licence Number *"
                      value={deliveryForm.drivingLicenceNumber}
                      onChange={(e) => setDeliveryForm({ ...deliveryForm, drivingLicenceNumber: e.target.value })}
                      className="sm:col-span-2 px-3.5 py-2.5 rounded-xl text-xs border bg-white"
                    />
                  </div>
                </div>
              )}

              {subMode === 'reset' && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="relative">
                    <KeyRound className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50" />
                    <input
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      placeholder="6-Digit Reset Code *"
                      className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-2xl text-xs sm:text-sm border outline-none"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50" />
                    <input
                      required
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New Password (min 6 chars) *"
                      className="w-full min-h-[44px] pl-10 pr-11 py-2.5 rounded-2xl text-xs sm:text-sm border outline-none"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      aria-label="Toggle new password visibility"
                      className="absolute right-3 top-2.5 w-8 h-8 rounded-full flex items-center justify-center opacity-60 hover:opacity-100 cursor-pointer"
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {subMode === 'login' && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setSubMode('forgot');
                      setError('');
                      setStatusNote('');
                    }}
                    className="text-xs font-bold opacity-75 hover:opacity-100 underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] py-3 rounded-full text-sm font-extrabold text-white flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: cfg.accentBg === 'var(--bg-noir)' ? 'var(--bg-noir)' : cfg.accentBg }}
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {loading
                  ? 'Please wait...'
                  : subMode === 'forgot'
                  ? 'Send 6-Digit Reset Code'
                  : subMode === 'reset'
                  ? 'Reset Password'
                  : subMode === 'register'
                  ? role === 'CUSTOMER'
                    ? 'Create Customer Account'
                    : role === 'SELLER'
                    ? 'Submit Seller Application'
                    : 'Submit Delivery Application'
                  : `Sign In as ${role === 'DELIVERY_PARTNER' ? 'Delivery Partner' : role.charAt(0) + role.slice(1).toLowerCase()}`}
              </button>

              <div className="pt-3 border-t flex flex-wrap items-center justify-between gap-2 text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
                {(subMode === 'forgot' || subMode === 'reset') ? (
                  <button
                    type="button"
                    onClick={() => setSubMode('login')}
                    className="font-bold underline cursor-pointer"
                    style={{ color: 'var(--bg-accent)' }}
                  >
                    ← Back to Sign In
                  </button>
                ) : cfg.allowRegister ? (
                  subMode === 'login' ? (
                    <a
                      href={cfg.registerPath}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate?.(cfg.registerPath);
                      }}
                      className="font-bold hover:underline cursor-pointer"
                      style={{ color: 'var(--bg-accent)' }}
                    >
                      New {role === 'DELIVERY_PARTNER' ? 'Delivery Partner' : role === 'SELLER' ? 'Seller' : 'to WayneMart'}? Create account →
                    </a>
                  ) : (
                    <a
                      href={cfg.loginPath}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate?.(cfg.loginPath);
                      }}
                      className="font-bold hover:underline cursor-pointer"
                      style={{ color: 'var(--bg-accent)' }}
                    >
                      Already registered? Sign In →
                    </a>
                  )
                ) : (
                  <span className="text-[11px] opacity-70 font-medium">
                    Admin accounts are provisioned by authorized administrators only.
                  </span>
                )}

                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigateHome?.();
                  }}
                  className="font-bold opacity-75 hover:opacity-100 underline cursor-pointer"
                >
                  Back to Home
                </a>
              </div>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}
