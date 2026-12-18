import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Lock, Mail, User, Phone, Sparkles, KeyRound, Loader2 } from 'lucide-react';
import { api } from '../lib/api.js';

const ROLE_OPTIONS = [
  {
    id: 'CUSTOMER',
    label: 'Customer',
    badge: 'WayneMart Customer Account',
    demoEmail: 'customer@waynemart.com',
    subtitle: 'One account for express groceries, orders, wishlist & live delivery tracking.',
    canRegister: true,
  },
  {
    id: 'SELLER',
    label: 'Seller',
    badge: 'WayneMart Seller Studio',
    demoEmail: 'seller@waynemart.com',
    subtitle: 'Manage store catalog, inventory, & incoming express orders.',
    canRegister: true,
  },
  {
    id: 'DELIVERY_PARTNER',
    label: 'Delivery',
    badge: 'WayneMart Rider Companion',
    demoEmail: 'delivery@waynemart.com',
    subtitle: 'Accept nearby 10 KM dispatch requests, pickup & OTP delivery.',
    canRegister: true,
  },
  {
    id: 'ADMIN',
    label: 'Admin',
    badge: 'WayneMart Admin Command',
    demoEmail: 'opsadmin@waynemart.com',
    subtitle: 'Authorized Operations, Seller/Product moderation & Super Admin console.',
    canRegister: false,
  },
];

export function AuthModal({ open, onClose, initialMode = 'login', initialRole = 'CUSTOMER', showPortalTabs = false, onSuccess }) {
  const [role, setRole] = useState(() =>
    showPortalTabs && ROLE_OPTIONS.some((r) => r.id === initialRole) ? initialRole : 'CUSTOMER'
  );
  const [mode, setMode] = useState(() => (initialRole === 'ADMIN' ? 'login' : initialMode));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('customer@waynemart.com');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('Password@123');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const roleConfig = ROLE_OPTIONS.find((r) => r.id === role) || ROLE_OPTIONS[0];

  useEffect(() => {
    if (!open) {
      setError('');
      setStatusNote('');
      return;
    }
    const safeRole = showPortalTabs && ROLE_OPTIONS.some((r) => r.id === initialRole) ? initialRole : 'CUSTOMER';
    const safeConfig = ROLE_OPTIONS.find((r) => r.id === safeRole) || ROLE_OPTIONS[0];
    const nextMode = safeConfig.canRegister && initialMode === 'register' ? 'register' : 'login';
    setRole(safeRole);
    setMode(nextMode);
    setError('');
    setStatusNote('');
    if (nextMode === 'login') {
      setEmail(safeConfig.demoEmail);
      setPassword('Password@123');
    } else {
      setEmail('');
      setPassword('');
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, initialMode, initialRole, showPortalTabs, onClose]);

  const handleRoleChange = (nextRole) => {
    const nextConfig = ROLE_OPTIONS.find((r) => r.id === nextRole) || ROLE_OPTIONS[0];
    setRole(nextRole);
    setError('');
    setStatusNote('');
    const nextMode = !nextConfig.canRegister && mode === 'register' ? 'login' : mode;
    if (nextMode !== mode) setMode(nextMode);
    if (nextMode === 'login') {
      const knownDemos = ROLE_OPTIONS.map((r) => r.demoEmail);
      if (!email || knownDemos.includes(email)) {
        setEmail(nextConfig.demoEmail);
      }
      if (!password) setPassword('Password@123');
    }
  };

  const resolvePortalFromRole = (role = 'CUSTOMER') => {
    if (role === 'SELLER' || role === 'SELLER_STAFF') return 'seller';
    if (role === 'DELIVERY_PARTNER') return 'delivery';
    if (role.includes('ADMIN') || role === 'CATALOGUE_MANAGER') return 'admin';
    return 'customer';
  };

  const persistRoleTokens = (portal, accessToken, refreshToken) => {
    const keyMap = {
      customer: ['waynemart_customer_token', 'waynemart_customer_refresh'],
      seller: ['waynemart_seller_token', 'waynemart_seller_refresh'],
      delivery: ['waynemart_delivery_token', 'waynemart_delivery_refresh'],
      admin: ['waynemart_admin_token', 'waynemart_admin_refresh'],
    };
    const [tokKey, refKey] = keyMap[portal] || keyMap.customer;
    localStorage.setItem(tokKey, accessToken);
    localStorage.setItem(refKey, refreshToken);
  };

  const switchTab = (nextMode) => {
    if (nextMode === 'register' && !roleConfig.canRegister) {
      setMode('login');
      return;
    }
    setMode(nextMode);
    setError('');
    setStatusNote('');
    const knownDemos = ROLE_OPTIONS.map((r) => r.demoEmail);
    if (nextMode === 'register') {
      if (knownDemos.includes(email)) setEmail('');
      if (password === 'Password@123') setPassword('');
    } else {
      if (!email) setEmail(roleConfig.demoEmail);
      if (!password) setPassword('Password@123');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setStatusNote('');
    try {
      const rawIdentifier = email.trim();
      const isEmailFormat = /^\S+@\S+\.\S+$/.test(rawIdentifier);
      if (mode === 'login') {
        if (!rawIdentifier || (!isEmailFormat && rawIdentifier.replace(/\D/g, '').length < 8)) {
          setError('Please enter a valid email address or 10-digit mobile number.');
          setLoading(false);
          return;
        }
      } else if (!rawIdentifier || !isEmailFormat) {
        setError('Please enter a valid email address.');
        setLoading(false);
        return;
      }

      if (mode === 'forgot') {
        const res = await api.post('/auth/forgot-password', { email: rawIdentifier });
        const devCode = res.data?.data?.devResetCode || '';
        if (devCode) setResetCode(String(devCode));
        setStatusNote(
          devCode
            ? `Reset code sent! (Dev Preview Code: ${devCode})`
            : 'If this email is registered, a 6-digit password reset code has been sent.'
        );
        setMode('reset');
        setLoading(false);
        return;
      }

      if (mode === 'reset') {
        if (resetCode.trim().length < 4 || newPassword.length < 6) {
          setError('Enter the reset code and a new password (min 6 chars).');
          setLoading(false);
          return;
        }
        await api.post('/auth/reset-password', {
          email: rawIdentifier,
          code: resetCode.trim(),
          newPassword,
        });
        setPassword(newPassword);
        setResetCode('');
        setNewPassword('');
        setStatusNote('Password updated successfully! Sign in with your new password.');
        setMode('login');
        setLoading(false);
        return;
      }

      if (mode === 'register') {
        if (!roleConfig.canRegister) {
          setError('Public registration is not available for Admin accounts.');
          setLoading(false);
          return;
        }
        if (name.trim().length < 2) {
          setError('Full name must be at least 2 characters.');
          setLoading(false);
          return;
        }
        if ((role === 'SELLER' || role === 'DELIVERY_PARTNER') && phone.replace(/\D/g, '').length < 8) {
          setError('Please enter a valid 10-digit mobile number for partner registration.');
          setLoading(false);
          return;
        }
        if (password.length < 6) {
          setError('Password must be at least 6 characters.');
          setLoading(false);
          return;
        }
      }

      const cleanPhone = phone.trim();
      const loginPortal =
        role === 'SELLER' ? 'seller' : role === 'DELIVERY_PARTNER' ? 'delivery' : role === 'ADMIN' ? 'admin' : undefined;

      let res;
      if (mode === 'login') {
        res = await api.post('/auth/login', {
          identifier: rawIdentifier,
          password,
          ...(loginPortal ? { portal: loginPortal } : {}),
        });
      } else if (role === 'SELLER') {
        res = await api.post('/auth/register-seller', {
          name: name.trim(),
          email: rawIdentifier,
          phone: cleanPhone,
          password,
        });
      } else if (role === 'DELIVERY_PARTNER') {
        res = await api.post('/auth/register-delivery', {
          name: name.trim(),
          email: rawIdentifier,
          phone: cleanPhone,
          password,
        });
      } else {
        res = await api.post('/auth/register', {
          name: name.trim(),
          email: rawIdentifier,
          ...(cleanPhone ? { phone: cleanPhone } : {}),
          password,
          ...(referralCode.trim() ? { referralCode: referralCode.trim() } : {}),
        });
      }

      const { user, accessToken, refreshToken } = res.data.data;
      const targetPortal = resolvePortalFromRole(user.role);
      persistRoleTokens(targetPortal, accessToken, refreshToken);

      onSuccess(user, targetPortal, { accessToken, refreshToken });
      onClose();
    } catch (err) {
      const msg = err?.response?.data?.message || 'Authentication failed';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <motion.div
            initial={{ y: 24, opacity: 0, scale: 0.96 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 20, opacity: 0, scale: 0.96 }}
            transition={{ type: 'spring', damping: 24, stiffness: 320 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-[30px] shadow-2xl border border-white/15 my-auto"
            style={{ backgroundColor: 'var(--bg-card)' }}
          >
            <div className="relative p-6 pb-8 text-white" style={{ background: 'linear-gradient(135deg, var(--bg-noir) 0%, var(--bg-nav) 100%)' }}>
              <button
                onClick={onClose}
                aria-label="Close authentication modal"
                className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/15 flex items-center justify-center hover:bg-white/25 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-widest px-3 py-1 rounded-full bg-white/15 mb-3">
                <Sparkles className="w-3 h-3" /> {roleConfig.badge}
              </span>
              <h2 className="font-editorial text-2xl sm:text-3xl font-bold leading-tight">
                {mode === 'forgot'
                  ? 'Recover Password'
                  : mode === 'reset'
                  ? 'Set New Password'
                  : role === 'ADMIN'
                  ? 'Admin Command Sign In'
                  : role === 'SELLER'
                  ? mode === 'register'
                    ? 'Register Seller Account'
                    : 'Seller Studio Sign In'
                  : role === 'DELIVERY_PARTNER'
                  ? mode === 'register'
                    ? 'Register Delivery Account'
                    : 'Delivery Partner Sign In'
                  : mode === 'register'
                  ? 'Create WayneMart Account'
                  : 'Sign In to WayneMart'}
              </h2>
              <p className="text-xs text-white/75 mt-1">{roleConfig.subtitle}</p>
            </div>

            <form onSubmit={handleSubmit} className="p-5 sm:p-6 -mt-4 rounded-t-[26px] space-y-3.5" style={{ backgroundColor: 'var(--bg-card)' }}>
              {showPortalTabs && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-2xl" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                  {ROLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleRoleChange(opt.id)}
                      className="py-1.5 px-2 rounded-xl text-[11px] font-bold transition-all cursor-pointer truncate"
                      style={{
                        backgroundColor: role === opt.id ? 'var(--bg-noir)' : 'transparent',
                        color: role === opt.id ? '#fff' : 'var(--text-primary)',
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}

              {roleConfig.canRegister ? (
                <div className="flex gap-2 p-1 rounded-full" style={{ backgroundColor: 'var(--bg-pill-soft)' }}>
                  {[
                    { id: 'login', label: 'Sign In' },
                    { id: 'register', label: showPortalTabs ? 'Register' : 'Sign Up' },
                  ].map((tabItem) => (
                    <button
                      key={tabItem.id}
                      type="button"
                      onClick={() => switchTab(tabItem.id)}
                      className="flex-1 min-h-[40px] py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer"
                      style={{
                        backgroundColor: mode === tabItem.id ? 'var(--bg-accent)' : 'transparent',
                        color: mode === tabItem.id ? 'var(--text-on-accent)' : 'var(--text-primary)',
                      }}
                    >
                      {tabItem.label}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="px-3 py-2 rounded-xl text-[11px] font-semibold bg-amber-50 border border-amber-200 text-amber-950">
                  Authorized Admin &amp; Super Admin sign-in only. Public registration is disabled.
                </div>
              )}

              {error && <div className="text-xs px-3 py-2 rounded-xl bg-red-100 text-red-800 font-medium">{error}</div>}
              {statusNote && <div className="text-xs px-3 py-2 rounded-xl bg-emerald-100 text-emerald-900 font-medium">{statusNote}</div>}

              {mode === 'register' && (
                <>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50" />
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Full Name *"
                      className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-2xl text-sm border outline-none"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                  <div className="relative">
                    <Phone className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50" />
                    <input
                      required={role === 'SELLER' || role === 'DELIVERY_PARTNER'}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={
                        role === 'SELLER' || role === 'DELIVERY_PARTNER'
                          ? 'Mobile Number * (min 8 digits)'
                          : 'Mobile Number (optional)'
                      }
                      className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-2xl text-sm border outline-none"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                </>
              )}

              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50" />
                <input
                  required
                  type={mode === 'login' ? 'text' : 'email'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={mode === 'login' ? 'Email or registered phone number' : 'Email address *'}
                  className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-2xl text-sm border outline-none"
                  style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                />
              </div>

              {(mode === 'login' || mode === 'register') && (
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50" />
                  <input
                    required
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password *"
                    className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-2xl text-sm border outline-none"
                    style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              )}

              {mode === 'login' && (
                <div className="flex justify-end -mt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setError('');
                      setStatusNote('');
                    }}
                    className="text-[11px] font-bold opacity-75 hover:opacity-100 underline cursor-pointer py-1"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              {mode === 'reset' && (
                <>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50" />
                    <input
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      placeholder="6-digit Reset Code"
                      className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-2xl text-sm border outline-none"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3.5 top-3.5 opacity-50" />
                    <input
                      required
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New Password (min 6 characters)"
                      className="w-full min-h-[44px] pl-10 pr-4 py-2.5 rounded-2xl text-sm border outline-none"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                </>
              )}

              {mode === 'register' && role === 'CUSTOMER' && (
                <input
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value)}
                  placeholder="Referral code (optional, earns ₹50)"
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl text-sm border outline-none"
                  style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                />
              )}

              <motion.button
                whileTap={{ scale: 0.98 }}
                disabled={loading}
                type="submit"
                className="w-full min-h-[46px] py-3 rounded-full text-sm font-bold tracking-wide transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: 'var(--bg-noir)', color: '#fff' }}
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                {loading
                  ? 'Authenticating...'
                  : mode === 'forgot'
                  ? 'Send 6-Digit Reset Code'
                  : mode === 'reset'
                  ? 'Reset Password'
                  : mode === 'login'
                  ? 'Sign In'
                  : 'Create Account'}
              </motion.button>

              {(mode === 'forgot' || mode === 'reset') && (
                <button
                  type="button"
                  onClick={() => switchTab('login')}
                  className="w-full text-center text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer py-1"
                >
                  Back to Sign In
                </button>
              )}
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
