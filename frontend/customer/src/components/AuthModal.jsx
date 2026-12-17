import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Lock, Mail, User, Phone, Sparkles, Store, Bike, ShieldCheck, ShoppingBag, KeyRound } from 'lucide-react';
import axios from 'axios';
import { api, API_BASE } from '../lib/api.js';

const ROLE_OPTIONS = [
  { id: 'CUSTOMER', label: 'Customer', demoEmail: 'customer@waynemart.com', icon: ShoppingBag },
  { id: 'SELLER', label: 'Seller', demoEmail: 'seller@waynemart.com', icon: Store },
  { id: 'DELIVERY_PARTNER', label: 'Delivery', demoEmail: 'delivery@waynemart.com', icon: Bike },
  { id: 'ADMIN', label: 'Admin', demoEmail: 'admin@waynemart.com', icon: ShieldCheck },
];

export function AuthModal({ open, onClose, initialRole = 'CUSTOMER', onSuccess }) {
  const [mode, setMode] = useState('login');
  const [selectedRole, setSelectedRole] = useState(initialRole);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('customer@waynemart.com');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('Password@123');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [referralCode, setReferralCode] = useState('');

  const [storeName, setStoreName] = useState('');
  const [storeAddress, setStoreAddress] = useState('');
  const [storeCity, setStoreCity] = useState('');
  const [storeState, setStoreState] = useState('');
  const [storePincode, setStorePincode] = useState('');

  const [vehicleType, setVehicleType] = useState('EV_SCOOTER');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [licenceNumber, setLicenceNumber] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setSelectedRole(initialRole);
    const preset = ROLE_OPTIONS.find((r) => r.id === initialRole);
    if (open && preset && mode === 'login') {
      setEmail(preset.demoEmail);
      setPassword('Password@123');
    }
  }, [initialRole, open]);

  useEffect(() => {
    if (!open) {
      setError('');
      setStatusNote('');
      return;
    }
    setError('');
    setStatusNote('');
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
  }, [open, onClose]);

  const handleRoleSelect = (role, demoEmail) => {
    setSelectedRole(role);
    setError('');
    setStatusNote('');
    if (role === 'ADMIN') {
      setMode('login');
    }
    if (mode === 'login') {
      setEmail(demoEmail);
      setPassword('Password@123');
    }
  };

  const resolvePortalFromRole = (role) => {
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
    const [tokKey, refKey] = keyMap[portal];
    localStorage.setItem(tokKey, accessToken);
    localStorage.setItem(refKey, refreshToken);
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
        if (name.trim().length < 2) {
          setError('Full name must be at least 2 characters.');
          setLoading(false);
          return;
        }
        if (selectedRole !== 'CUSTOMER' && phone.replace(/\D/g, '').length < 10) {
          setError('Valid 10-digit mobile number is required for Seller/Delivery onboarding.');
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
        selectedRole === 'ADMIN'
          ? 'admin'
          : selectedRole === 'SELLER'
          ? 'seller'
          : selectedRole === 'DELIVERY_PARTNER'
          ? 'delivery'
          : undefined;

      let res;
      if (mode === 'login') {
        res = await api.post('/auth/login', {
          identifier: rawIdentifier,
          password,
          ...(loginPortal ? { portal: loginPortal } : {}),
        });
      } else if (selectedRole === 'SELLER') {
        if (storeName.trim() && (!storeAddress.trim() || !storeCity.trim() || !/^\d{6}$/.test(storePincode.trim()))) {
          setError('Please enter your store street address, city, and valid 6-digit PIN code.');
          setLoading(false);
          return;
        }
        res = await api.post('/auth/register-seller', {
          name: name.trim(),
          email: rawIdentifier,
          phone: cleanPhone,
          password,
          ...(storeName.trim()
            ? {
                storeName: storeName.trim(),
                storeCategory: 'Multi-Category',
                address: {
                  line1: storeAddress.trim(),
                  street: storeAddress.trim(),
                  city: storeCity.trim(),
                  state: storeState.trim(),
                  pincode: storePincode.trim(),
                },
              }
            : {}),
        });
      } else if (selectedRole === 'DELIVERY_PARTNER') {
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

      if (mode === 'register' && targetPortal === 'delivery' && vehicleNumber.trim()) {
        await axios.post(
          `${API_BASE}/delivery/register`,
          {
            fullName: name.trim() || user.name,
            phone: cleanPhone || '9999999999',
            email: rawIdentifier,
            vehicleType,
            vehicleNumber: vehicleNumber.trim().toUpperCase(),
            drivingLicenceNumber: licenceNumber.trim() || 'KA01-2026-0001',
          },
          { headers: { Authorization: `Bearer ${accessToken}` } }
        );
      }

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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 overflow-y-auto"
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
                className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/15 flex items-center justify-center hover:bg-white/25 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <span className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-widest px-3 py-1 rounded-full bg-white/15 mb-3">
                <Sparkles className="w-3 h-3" /> WayneMart Unified Portal Access
              </span>
              <h2 className="font-editorial text-3xl font-bold leading-tight">
                {mode === 'login'
                  ? 'Sign In to Any Panel'
                  : mode === 'forgot'
                  ? 'Recover Password'
                  : mode === 'reset'
                  ? 'Set New Password'
                  : `Register as ${selectedRole.replace('_', ' ')}`}
              </h2>
              <p className="text-xs text-white/75 mt-1">
                Customer, Seller &amp; Delivery Partner accounts route directly into their live workspace.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="p-6 -mt-4 rounded-t-[26px] space-y-3.5" style={{ backgroundColor: 'var(--bg-card)' }}>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider opacity-65 mb-1.5">Select Account Role</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {ROLE_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = selectedRole === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleRoleSelect(opt.id, opt.demoEmail)}
                        className="py-2 px-1 rounded-2xl border text-[11px] font-bold flex flex-col items-center gap-1 cursor-pointer transition-all"
                        style={{
                          backgroundColor: active ? 'var(--bg-accent)' : 'var(--bg-elevated)',
                          color: active ? '#fff' : 'var(--text-primary)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex gap-2 p-1 rounded-full" style={{ backgroundColor: 'var(--bg-pill-soft)' }}>
                {['login', 'register']
                  .filter((m) => selectedRole !== 'ADMIN' || m === 'login')
                  .map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setMode(m);
                        setError('');
                      }}
                      className="flex-1 py-1.5 rounded-full text-xs font-bold capitalize transition-all cursor-pointer"
                      style={{
                        backgroundColor: mode === m ? 'var(--bg-accent)' : 'transparent',
                        color: mode === m ? 'var(--text-on-accent)' : 'var(--text-primary)',
                      }}
                    >
                      {m === 'login' ? 'Sign In' : 'Register'}
                    </button>
                  ))}
              </div>

              {error && <div className="text-xs px-3 py-2 rounded-xl bg-red-100 text-red-800 font-medium">{error}</div>}
              {statusNote && <div className="text-xs px-3 py-2 rounded-xl bg-emerald-100 text-emerald-900 font-medium">{statusNote}</div>}

              {mode === 'register' && (
                <>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3.5 top-3 opacity-50" />
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Full Name"
                      className="w-full pl-10 pr-4 py-2.5 rounded-2xl text-sm border outline-none"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                  <div className="relative">
                    <Phone className="w-4 h-4 absolute left-3.5 top-3 opacity-50" />
                    <input
                      required={selectedRole !== 'CUSTOMER'}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Mobile Number"
                      className="w-full pl-10 pr-4 py-2.5 rounded-2xl text-sm border outline-none"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                </>
              )}

              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3.5 top-3 opacity-50" />
                <input
                  required
                  type={mode === 'login' ? 'text' : 'email'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={mode === 'login' ? 'Email or registered phone number' : 'Email address'}
                  className="w-full pl-10 pr-4 py-2.5 rounded-2xl text-sm border outline-none"
                  style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                />
              </div>

              {(mode === 'login' || mode === 'register') && (
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-3 opacity-50" />
                  <input
                    required
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Password"
                    className="w-full pl-10 pr-4 py-2.5 rounded-2xl text-sm border outline-none"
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
                    className="text-[11px] font-bold opacity-75 hover:opacity-100 underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              {mode === 'reset' && (
                <>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 absolute left-3.5 top-3 opacity-50" />
                    <input
                      required
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      placeholder="6-digit Reset Code"
                      className="w-full pl-10 pr-4 py-2.5 rounded-2xl text-sm border outline-none"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3.5 top-3 opacity-50" />
                    <input
                      required
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New Password (min 6 characters)"
                      className="w-full pl-10 pr-4 py-2.5 rounded-2xl text-sm border outline-none"
                      style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                </>
              )}

              {mode === 'register' && selectedRole === 'CUSTOMER' && (
                <input
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value)}
                  placeholder="Referral code (optional, earns ₹50)"
                  className="w-full px-4 py-2.5 rounded-2xl text-sm border outline-none"
                  style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                />
              )}

              {mode === 'register' && selectedRole === 'SELLER' && (
                <div className="p-3 rounded-2xl space-y-2 border" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                  <div className="text-[11px] font-bold uppercase opacity-70">Store Quick Setup (Optional)</div>
                  <input
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder="Store / Brand Name"
                    className="w-full px-3 py-2 rounded-xl text-xs border bg-white"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      value={storeAddress}
                      onChange={(e) => setStoreAddress(e.target.value)}
                      placeholder="Shop / Street Address"
                      className="px-3 py-2 rounded-xl text-xs border bg-white sm:col-span-2"
                    />
                    <input
                      value={storeCity}
                      onChange={(e) => setStoreCity(e.target.value)}
                      placeholder="City"
                      className="px-3 py-2 rounded-xl text-xs border bg-white"
                    />
                    <input
                      value={storeState}
                      onChange={(e) => setStoreState(e.target.value)}
                      placeholder="State"
                      className="px-3 py-2 rounded-xl text-xs border bg-white"
                    />
                    <input
                      maxLength={6}
                      value={storePincode}
                      onChange={(e) => setStorePincode(e.target.value.replace(/\D/g, ''))}
                      placeholder="6-Digit PIN Code"
                      className="px-3 py-2 rounded-xl text-xs border bg-white sm:col-span-2"
                    />
                  </div>
                </div>
              )}

              {mode === 'register' && selectedRole === 'DELIVERY_PARTNER' && (
                <div className="p-3 rounded-2xl space-y-2 border" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                  <div className="text-[11px] font-bold uppercase opacity-70">Rider Vehicle Setup (Optional)</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <select
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value)}
                      className="px-3 py-2 rounded-xl text-xs border bg-white"
                    >
                      <option value="EV_SCOOTER">EV Scooter</option>
                      <option value="BIKE">Motorbike</option>
                      <option value="CYCLE">Cycle</option>
                      <option value="MINI_VAN">Mini Van</option>
                    </select>
                    <input
                      value={vehicleNumber}
                      onChange={(e) => setVehicleNumber(e.target.value)}
                      placeholder="Vehicle No. (KA01...)"
                      className="px-3 py-2 rounded-xl text-xs border bg-white"
                    />
                  </div>
                  <input
                    value={licenceNumber}
                    onChange={(e) => setLicenceNumber(e.target.value)}
                    placeholder="Driving Licence No."
                    className="w-full px-3 py-2 rounded-xl text-xs border bg-white"
                  />
                </div>
              )}

              <motion.button
                whileTap={{ scale: 0.98 }}
                disabled={loading}
                type="submit"
                className="w-full py-3 rounded-full text-sm font-bold tracking-wide transition-colors cursor-pointer"
                style={{ backgroundColor: 'var(--bg-noir)', color: '#fff' }}
              >
                {loading
                  ? 'Authenticating...'
                  : mode === 'forgot'
                  ? 'Send 6-Digit Reset Code'
                  : mode === 'reset'
                  ? 'Reset Password'
                  : mode === 'login'
                  ? `Sign In as ${selectedRole.replace('_', ' ')}`
                  : `Register ${selectedRole.replace('_', ' ')} Account`}
              </motion.button>

              {(mode === 'forgot' || mode === 'reset') && (
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="w-full text-center text-xs font-bold opacity-70 hover:opacity-100 cursor-pointer"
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
