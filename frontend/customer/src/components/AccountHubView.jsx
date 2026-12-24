import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  Wallet,
  Award,
  Crown,
  MapPin,
  MessageSquare,
  Trash2,
  Plus,
  Heart,
  Download,
  Edit3,
  Star,
  User as UserIcon,
  Camera,
  Lock,
  Bell,
  CheckCircle2,
  Eye,
  EyeOff,
} from 'lucide-react';
import { api, resolveMediaUrl } from '../lib/api.js';
import { DEFAULT_STALE_MS, dedupedFetch, getCacheEntry, optimizeImageUrl } from '../lib/fastCache.js';
import { AccountHubSkeleton, ApiErrorBanner, SkeletonBox, useDelayedLoading } from './Skeleton.jsx';
const AddressMapPicker = lazy(() =>
  import('./AddressMapPicker.jsx').then((m) => ({ default: m.AddressMapPicker }))
);

const EMPTY_ACCOUNT_ADDRESS = {
  label: 'HOME',
  recipientName: '',
  phone: '',
  houseNumber: '',
  street: '',
  area: '',
  landmark: '',
  city: '',
  state: '',
  pincode: '',
  lat: null,
  lng: null,
  isDefault: false,
};

export function AccountHubView({
  user,
  onUserUpdated,
  selectedAddress,
  onSelectAddress,
  onAddToCart,
  onToggleWishlist,
}) {
  const cachedHub = getCacheEntry('account:hub', DEFAULT_STALE_MS);
  const [walletData, setWalletData] = useState(() => cachedHub?.data?.walletData || null);
  const [wishlist, setWishlist] = useState(() => cachedHub?.data?.wishlist || []);
  const [tickets, setTickets] = useState(() => cachedHub?.data?.tickets || []);
  const [newAddress, setNewAddress] = useState({
    ...EMPTY_ACCOUNT_ADDRESS,
    recipientName: user?.name || '',
    phone: user?.phone || '',
  });
  const [editingAddressId, setEditingAddressId] = useState(null);
  const [addrError, setAddrError] = useState('');
  const [ticketForm, setTicketForm] = useState({ subject: '', category: 'ORDER_ISSUE', description: '' });
  const [msg, setMsg] = useState('');
  const [loadingHub, setLoadingHub] = useState(() => !cachedHub?.data);
  const [hubError, setHubError] = useState('');
  const hubAbortRef = useRef(null);
  const showSkeleton = useDelayedLoading(loadingHub, Boolean(walletData), 120);

  const [profileForm, setProfileForm] = useState(() => ({
    name: user?.name || '',
    phone: user?.phone || '',
    avatarFile: null,
    avatarPreview: user?.avatar ? resolveMediaUrl(user.avatar) : '',
    removeAvatar: false,
    notificationPreferences: {
      inApp: user?.notificationPreferences?.inApp !== false,
      push: user?.notificationPreferences?.push !== false,
      email: user?.notificationPreferences?.email !== false,
      sms: user?.notificationPreferences?.sms !== false,
      whatsapp: Boolean(user?.notificationPreferences?.whatsapp),
    },
  }));
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');

  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [showPwdFields, setShowPwdFields] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState({ error: '', success: '' });

  useEffect(() => {
    setProfileForm((prev) => ({
      ...prev,
      name: user?.name || '',
      phone: user?.phone || '',
      avatarFile: null,
      avatarPreview: user?.avatar ? resolveMediaUrl(user.avatar) : '',
      removeAvatar: false,
      notificationPreferences: {
        inApp: user?.notificationPreferences?.inApp !== false,
        push: user?.notificationPreferences?.push !== false,
        email: user?.notificationPreferences?.email !== false,
        sms: user?.notificationPreferences?.sms !== false,
        whatsapp: Boolean(user?.notificationPreferences?.whatsapp),
      },
    }));
  }, [user?.id, user?.name, user?.phone, user?.avatar, user?.notificationPreferences]);

  const handleAvatarFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/jpg'].includes(file.type)) {
      setProfileError('Please upload a JPG, PNG, or WebP profile photo.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setProfileError('Profile photo must be smaller than 5 MB.');
      return;
    }
    setProfileError('');
    setProfileForm((prev) => ({
      ...prev,
      avatarFile: file,
      avatarPreview: URL.createObjectURL(file),
      removeAvatar: false,
    }));
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileError('');
    setProfileSuccess('');
    const cleanName = profileForm.name.trim();
    if (cleanName.length < 2) {
      setProfileError('Full name must be at least 2 characters.');
      return;
    }
    setSavingProfile(true);
    try {
      let res;
      if (profileForm.avatarFile) {
        const fd = new FormData();
        fd.append('name', cleanName);
        fd.append('phone', profileForm.phone.trim());
        fd.append('notificationPreferences', JSON.stringify(profileForm.notificationPreferences));
        fd.append('avatar', profileForm.avatarFile);
        res = await api.patch('/customer/profile', fd);
      } else {
        res = await api.patch('/customer/profile', {
          name: cleanName,
          phone: profileForm.phone.trim(),
          ...(profileForm.removeAvatar ? { removeAvatar: true } : {}),
          notificationPreferences: profileForm.notificationPreferences,
        });
      }
      const updatedUser = res.data?.data?.user;
      if (updatedUser) onUserUpdated(updatedUser);
      setProfileSuccess(res.data?.message || 'Profile updated successfully!');
      setMsg('Profile details saved');
    } catch (err) {
      setProfileError(err?.response?.data?.message || 'Could not update profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordMsg({ error: '', success: '' });
    if (passwordForm.newPassword.length < 6) {
      setPasswordMsg({ error: 'New password must be at least 6 characters.', success: '' });
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordMsg({ error: 'New password and confirmation do not match.', success: '' });
      return;
    }
    setSavingPassword(true);
    try {
      const res = await api.patch('/customer/password', {
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPasswordMsg({ error: '', success: res.data?.message || 'Password updated successfully.' });
    } catch (err) {
      setPasswordMsg({ error: err?.response?.data?.message || 'Password update failed.', success: '' });
    } finally {
      setSavingPassword(false);
    }
  };

  const loadHub = async (forceRefresh = false) => {
    hubAbortRef.current?.abort();
    const controller = new AbortController();
    hubAbortRef.current = controller;

    const entry = !forceRefresh ? getCacheEntry('account:hub', DEFAULT_STALE_MS) : null;
    if (entry?.data) {
      setWalletData(entry.data.walletData);
      setWishlist(entry.data.wishlist || []);
      setTickets(entry.data.tickets || []);
      setLoadingHub(false);
      setHubError('');
      if (entry.isFresh) return;
    } else if (!walletData) {
      setLoadingHub(true);
    }
    setHubError('');
    try {
      const data = await dedupedFetch('account:hub', async () => {
        const [wlRes, wishRes, tktRes] = await Promise.all([
          api.get('/customer/wallet-loyalty', { signal: controller.signal }),
          api.get('/customer/wishlist', { signal: controller.signal }),
          api.get('/support/tickets', { signal: controller.signal }),
        ]);
        return {
          walletData: wlRes.data.data,
          wishlist: wishRes.data.data || [],
          tickets: tktRes.data.data || [],
        };
      });
      if (!controller.signal.aborted) {
        setWalletData(data.walletData);
        setWishlist(data.wishlist);
        setTickets(data.tickets);
      }
    } catch (err) {
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') return;
      if (!entry?.data && !walletData) {
        setHubError(err?.response?.data?.message || 'Unable to load your account & loyalty details.');
      }
    } finally {
      if (!controller.signal.aborted) setLoadingHub(false);
    }
  };

  useEffect(() => {
    loadHub();
    return () => hubAbortRef.current?.abort();
  }, []);

  const refreshMe = async () => {
    try {
      const res = await api.get('/auth/me');
      onUserUpdated(res.data.data.user);
      await loadHub(true);
    } catch (err) {
      setMsg(err?.response?.data?.message || 'Unable to refresh account');
    }
  };

  const handleAddAddress = async (e) => {
    e.preventDefault();
    setAddrError('');
    if (
      !newAddress.recipientName.trim() ||
      !newAddress.phone.trim() ||
      !newAddress.houseNumber.trim() ||
      !newAddress.street.trim() ||
      !newAddress.area.trim() ||
      !newAddress.city.trim() ||
      !newAddress.state.trim() ||
      !/^\d{6}$/.test(newAddress.pincode.trim())
    ) {
      setAddrError('Please enter Full Name, 10-digit Mobile, House/Flat No., Street, Area, City, State & 6-digit PIN.');
      return;
    }
    try {
      const payload = {
        label: newAddress.label,
        recipientName: newAddress.recipientName.trim(),
        phone: newAddress.phone.trim(),
        houseNumber: newAddress.houseNumber.trim(),
        street: newAddress.street.trim(),
        area: newAddress.area.trim(),
        landmark: newAddress.landmark.trim(),
        city: newAddress.city.trim(),
        state: newAddress.state.trim(),
        pincode: newAddress.pincode.trim(),
        isDefault: Boolean(newAddress.isDefault),
        ...(newAddress.lat !== null && newAddress.lng !== null
          ? { lat: newAddress.lat, lng: newAddress.lng }
          : editingAddressId
          ? { clearCoordinates: true }
          : {}),
      };
      if (editingAddressId) {
        await api.patch(`/customer/addresses/${editingAddressId}`, payload);
        setMsg('Delivery address updated');
      } else {
        await api.post('/customer/addresses', payload);
        setMsg('Delivery address saved');
      }
      setEditingAddressId(null);
      setNewAddress({ ...EMPTY_ACCOUNT_ADDRESS, recipientName: user?.name || '', phone: user?.phone || '' });
      await refreshMe();
    } catch (err) {
      setAddrError(err?.response?.data?.message || 'Failed to save address');
    }
  };

  const handleEditAddress = (addr) => {
    setEditingAddressId(addr._id);
    setAddrError('');
    setNewAddress({
      label: addr.label || 'HOME',
      recipientName: addr.recipientName || user?.name || '',
      phone: addr.phone || user?.phone || '',
      houseNumber: addr.houseNumber || '',
      street: addr.street || addr.line1 || '',
      area: addr.area || addr.line2 || '',
      landmark: addr.landmark || '',
      city: addr.city || '',
      state: addr.state || '',
      pincode: addr.pincode || '',
      lat: addr.location?.coordinates?.length === 2 ? addr.location.coordinates[1] : null,
      lng: addr.location?.coordinates?.length === 2 ? addr.location.coordinates[0] : null,
      isDefault: Boolean(addr.isDefault),
    });
  };

  const handleSetDefault = async (id) => {
    try {
      await api.patch(`/customer/addresses/${id}/default`);
      setMsg('Default delivery address updated');
      await refreshMe();
    } catch (err) {
      setAddrError(err?.response?.data?.message || 'Unable to update default address');
    }
  };

  const handleDeleteAddress = async (id) => {
    try {
      await api.delete(`/customer/addresses/${id}`);
      await refreshMe();
    } catch (err) {
      setAddrError(err?.response?.data?.message || 'Unable to delete address');
    }
  };

  const handleTopUp = async (amount) => {
    try {
      await api.post('/customer/wallet/topup', { amount });
      setMsg(`₹${amount} added to WayneMart Wallet`);
      await refreshMe();
    } catch (err) {
      setMsg(err?.response?.data?.message || 'Wallet top-up failed');
    }
  };

  const handleRedeemPoints = async () => {
    try {
      const res = await api.post('/customer/loyalty/redeem', { points: 100 });
      setMsg(res.data.message);
      await refreshMe();
    } catch (err) {
      setMsg(err?.response?.data?.message || 'Need 100+ points');
    }
  };

  const handleMembership = async (plan) => {
    try {
      await api.post('/customer/membership/subscribe', { plan });
      setMsg(`Membership updated to ${plan}`);
      await refreshMe();
    } catch (err) {
      setMsg(err?.response?.data?.message || 'Could not update membership plan');
    }
  };

  const handleCreateTicket = async (e) => {
    e.preventDefault();
    try {
      await api.post('/support/tickets', ticketForm);
      setTicketForm({ subject: '', category: 'ORDER_ISSUE', description: '' });
      setMsg('Support ticket submitted!');
      await loadHub(true);
    } catch (err) {
      setMsg(err?.response?.data?.message || 'Unable to submit support ticket');
    }
  };

  const handleExportPrivacyData = async () => {
    try {
      const res = await api.get('/auth/privacy/export');
      const blob = new Blob([JSON.stringify(res.data.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `waynemart-privacy-export-${user.id}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setMsg(err?.response?.data?.message || 'Unable to export data right now');
    }
  };

  if (showSkeleton || (loadingHub && !walletData)) {
    return <AccountHubSkeleton />;
  }
  if (hubError && !walletData) {
    return <ApiErrorBanner message={hubError} onRetry={loadHub} />;
  }

  return (
    <div className="space-y-6">
      {msg && (
        <div className="p-3 rounded-2xl text-xs font-bold text-white flex items-center gap-2" style={{ backgroundColor: 'var(--botanical)' }}>
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      <section id="customer-profile-card" className="themed-card rounded-[28px] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b pb-4" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative w-16 h-16 rounded-2xl overflow-hidden bg-[#FFF2EB] text-[#FF5200] flex items-center justify-center font-extrabold text-xl shrink-0 border border-[#FF5200]/20">
              {profileForm.avatarPreview && !profileForm.removeAvatar ? (
                <img src={profileForm.avatarPreview} alt={user?.name || 'Profile'} className="w-full h-full object-cover" />
              ) : (
                <span>{(user?.name || 'W').slice(0, 2).toUpperCase()}</span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-editorial text-2xl sm:text-3xl font-bold truncate">{user?.name}</h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800">
                  {user?.loyaltyTier || 'BRONZE'} MEMBER
                </span>
              </div>
              <p className="text-xs opacity-70 truncate">
                {user?.email} {user?.phone ? `• ${user.phone}` : '• No mobile added'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowPasswordForm((v) => !v);
              setPasswordMsg({ error: '', success: '' });
            }}
            className="px-4 py-2 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer hover:bg-black/5"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <Lock className="w-3.5 h-3.5" />
            {showPasswordForm ? 'Hide Password Form' : 'Change Password'}
          </button>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4">
          {profileError && (
            <div className="p-3 rounded-xl bg-red-100 text-red-800 text-xs font-semibold">{profileError}</div>
          )}
          {profileSuccess && (
            <div className="p-3 rounded-xl bg-emerald-100 text-emerald-900 text-xs font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{profileSuccess}</span>
            </div>
          )}

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider opacity-70 mb-1">Full Name *</label>
              <div className="relative">
                <UserIcon className="w-3.5 h-3.5 opacity-50 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  required
                  minLength={2}
                  maxLength={80}
                  value={profileForm.name}
                  onChange={(e) => setProfileForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="Your full name"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl text-xs border"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider opacity-70 mb-1">Mobile Number</label>
              <input
                value={profileForm.phone}
                onChange={(e) => setProfileForm((prev) => ({ ...prev, phone: e.target.value.replace(/[^\d+]/g, '').slice(0, 12) }))}
                placeholder="10-digit mobile number"
                className="w-full px-3.5 py-2.5 rounded-xl text-xs border"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider opacity-70 mb-1">Email Address (Verified)</label>
              <input
                readOnly
                disabled
                value={user?.email || ''}
                className="w-full px-3.5 py-2.5 rounded-xl text-xs border opacity-65 cursor-not-allowed bg-black/5"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl border" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border bg-white cursor-pointer hover:bg-black/5">
                <Camera className="w-3.5 h-3.5 text-[#FF5200]" />
                <span>Upload Photo</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleAvatarFileChange} className="hidden" />
              </label>
              {profileForm.avatarPreview && !profileForm.removeAvatar && (
                <button
                  type="button"
                  onClick={() => setProfileForm((prev) => ({ ...prev, avatarFile: null, avatarPreview: '', removeAvatar: true }))}
                  className="px-3 py-2 rounded-full text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  Remove Photo
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold opacity-75 inline-flex items-center gap-1 mr-1">
                <Bell className="w-3.5 h-3.5" /> Alerts:
              </span>
              {[
                { key: 'inApp', label: 'In-App' },
                { key: 'push', label: 'Push' },
                { key: 'email', label: 'Email' },
                { key: 'sms', label: 'SMS' },
                { key: 'whatsapp', label: 'WhatsApp' },
              ].map((pref) => {
                const active = Boolean(profileForm.notificationPreferences?.[pref.key]);
                return (
                  <button
                    key={pref.key}
                    type="button"
                    onClick={() =>
                      setProfileForm((prev) => ({
                        ...prev,
                        notificationPreferences: {
                          ...prev.notificationPreferences,
                          [pref.key]: !active,
                        },
                      }))
                    }
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer border transition-colors ${
                      active ? 'bg-[#02060C] text-white border-[#02060C]' : 'bg-white text-[#3D4152] border-[#E2E2E7]'
                    }`}
                  >
                    {pref.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingProfile}
              className="px-6 py-2.5 rounded-full text-xs font-extrabold text-white cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--bg-accent)' }}
            >
              {savingProfile ? 'Saving Profile...' : 'Save Profile Changes'}
            </button>
          </div>
        </form>

        {showPasswordForm && (
          <form onSubmit={handleChangePassword} className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider opacity-75">Update Account Password</span>
              <button
                type="button"
                onClick={() => setShowPwdFields((v) => !v)}
                className="text-xs font-bold inline-flex items-center gap-1 opacity-70 hover:opacity-100 cursor-pointer"
              >
                {showPwdFields ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showPwdFields ? 'Hide' : 'Show'}
              </button>
            </div>
            {passwordMsg.error && <div className="p-2.5 rounded-xl bg-red-100 text-red-800 text-xs font-semibold">{passwordMsg.error}</div>}
            {passwordMsg.success && <div className="p-2.5 rounded-xl bg-emerald-100 text-emerald-900 text-xs font-semibold">{passwordMsg.success}</div>}
            <div className="grid sm:grid-cols-3 gap-2.5">
              <input
                required
                type={showPwdFields ? 'text' : 'password'}
                placeholder="Current Password *"
                value={passwordForm.currentPassword}
                onChange={(e) => setPasswordForm((prev) => ({ ...prev, currentPassword: e.target.value }))}
                className="px-3.5 py-2.5 rounded-xl text-xs border"
              />
              <input
                required
                minLength={6}
                type={showPwdFields ? 'text' : 'password'}
                placeholder="New Password (min 6) *"
                value={passwordForm.newPassword}
                onChange={(e) => setPasswordForm((prev) => ({ ...prev, newPassword: e.target.value }))}
                className="px-3.5 py-2.5 rounded-xl text-xs border"
              />
              <input
                required
                minLength={6}
                type={showPwdFields ? 'text' : 'password'}
                placeholder="Confirm New Password *"
                value={passwordForm.confirmPassword}
                onChange={(e) => setPasswordForm((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                className="px-3.5 py-2.5 rounded-xl text-xs border"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingPassword}
                className="px-5 py-2 rounded-full text-xs font-extrabold text-white cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: 'var(--bg-noir)' }}
              >
                {savingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        )}
      </section>

      <div className="grid md:grid-cols-3 gap-4">
        <div className="themed-card rounded-[28px] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider opacity-70">WayneMart Wallet</span>
            <Wallet className="w-5 h-5" />
          </div>
          <div className="text-3xl font-extrabold">₹{walletData?.walletBalance ?? user.walletBalance}</div>
          <div className="flex gap-2">
            {[200, 500].map((amt) => (
              <button
                key={amt}
                onClick={() => handleTopUp(amt)}
                className="px-3 py-1.5 rounded-full text-xs font-bold text-white cursor-pointer"
                style={{ backgroundColor: 'var(--bg-accent)' }}
              >
                + ₹{amt}
              </button>
            ))}
          </div>
        </div>

        <div className="themed-card rounded-[28px] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider opacity-70">Loyalty &amp; Referrals</span>
            <Award className="w-5 h-5" />
          </div>
          <div className="text-3xl font-extrabold">
            {walletData?.loyaltyPoints ?? user.loyaltyPoints} <span className="text-xs font-bold opacity-60">PTS ({user.loyaltyTier})</span>
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span>Referral: <strong>{user.referralCode}</strong></span>
            <button onClick={handleRedeemPoints} className="px-3 py-1 rounded-full font-bold border cursor-pointer">
              Redeem 100 pts
            </button>
          </div>
        </div>

        <div className="rounded-[28px] p-5 text-white space-y-3" style={{ background: 'linear-gradient(135deg, var(--bg-noir) 0%, var(--bg-nav) 100%)' }}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider opacity-80">WayneMart Club</span>
            <Crown className="w-5 h-5 text-amber-300" />
          </div>
          <div className="text-xl font-bold">{user.membershipPlan.replace(/_/g, ' ')}</div>
          <p className="text-[11px] opacity-75">Zero delivery fees, waived platform fees &amp; VIP coupons</p>
          <div className="flex gap-2">
            <button
              onClick={() => handleMembership('PREMIUM_MONTHLY')}
              className="px-3 py-1.5 rounded-full text-[11px] font-bold bg-white text-black cursor-pointer"
            >
              Monthly ₹149
            </button>
            <button
              onClick={() => handleMembership('PREMIUM_ANNUAL')}
              className="px-3 py-1.5 rounded-full text-[11px] font-bold bg-amber-300 text-black cursor-pointer"
            >
              Annual ₹999
            </button>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <div className="themed-card rounded-[28px] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-editorial text-2xl font-bold flex items-center gap-2">
              <MapPin className="w-5 h-5" /> Saved Delivery Addresses
            </h3>
            <button onClick={handleExportPrivacyData} className="text-xs font-bold flex items-center gap-1 opacity-75 hover:opacity-100 cursor-pointer">
              <Download className="w-3.5 h-3.5" /> Export My Data
            </button>
          </div>

          <div className="space-y-2">
            {(!user.addresses || user.addresses.length === 0) && (
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-900">
                Please add your delivery address below. No default address is assigned automatically.
              </div>
            )}
            {(user.addresses || []).map((addr) => (
              <div
                key={addr._id}
                onClick={() => onSelectAddress(addr)}
                className="p-3 rounded-2xl border flex items-start justify-between gap-2 cursor-pointer"
                style={{
                  backgroundColor: selectedAddress?._id === addr._id ? 'var(--bg-pill-soft)' : 'var(--bg-elevated)',
                  borderColor: selectedAddress?._id === addr._id ? 'var(--bg-accent)' : 'var(--border-subtle)',
                }}
              >
                <div className="text-xs space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-extrabold uppercase">{addr.label}</span>
                    <span className="font-bold">{addr.recipientName || user.name}</span>
                    {addr.phone && <span className="opacity-70">• {addr.phone}</span>}
                    {addr.isDefault && <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">Default</span>}
                  </div>
                  <div>{addr.line1}, {addr.city}{addr.state ? `, ${addr.state}` : ''} - {addr.pincode}</div>
                  {addr.landmark && <div className="opacity-70 text-[11px]">Landmark: {addr.landmark}</div>}
                  {addr.location?.coordinates?.length === 2 && (
                    <div className="text-[10px] text-emerald-700 font-semibold">
                      GPS: {addr.location.coordinates[1].toFixed(4)}, {addr.location.coordinates[0].toFixed(4)}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {!addr.isDefault && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSetDefault(addr._id);
                      }}
                      title="Set as Default Address"
                      className="p-1.5 rounded-full hover:bg-black/10 cursor-pointer"
                    >
                      <Star className="w-3.5 h-3.5 opacity-65" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleEditAddress(addr);
                    }}
                    title="Edit Address"
                    className="p-1.5 rounded-full hover:bg-black/10 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5 opacity-75" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteAddress(addr._id);
                    }}
                    title="Delete Address"
                    className="p-1.5 rounded-full hover:bg-red-100 text-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddAddress} className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">{editingAddressId ? 'Edit Saved Address' : 'Add New Delivery Address'}</span>
              <div className="flex gap-1.5">
                {['HOME', 'WORK', 'OTHER'].map((lbl) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => setNewAddress({ ...newAddress, label: lbl })}
                    className="px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer"
                    style={{
                      backgroundColor: newAddress.label === lbl ? 'var(--bg-noir)' : 'var(--bg-elevated)',
                      color: newAddress.label === lbl ? '#fff' : 'var(--text-primary)',
                    }}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {addrError && <div className="p-2.5 rounded-xl bg-red-100 text-red-800 text-xs font-semibold">{addrError}</div>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                required
                placeholder="Full Name *"
                value={newAddress.recipientName}
                onChange={(e) => setNewAddress({ ...newAddress, recipientName: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs border"
              />
              <input
                required
                placeholder="Mobile Number *"
                value={newAddress.phone}
                onChange={(e) => setNewAddress({ ...newAddress, phone: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs border"
              />
              <input
                required
                placeholder="House / Flat Number *"
                value={newAddress.houseNumber}
                onChange={(e) => setNewAddress({ ...newAddress, houseNumber: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs border"
              />
              <input
                required
                placeholder="Building / Street *"
                value={newAddress.street}
                onChange={(e) => setNewAddress({ ...newAddress, street: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs border"
              />
              <input
                required
                placeholder="Area / Locality *"
                value={newAddress.area}
                onChange={(e) => setNewAddress({ ...newAddress, area: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs border"
              />
              <input
                placeholder="Landmark"
                value={newAddress.landmark}
                onChange={(e) => setNewAddress({ ...newAddress, landmark: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs border"
              />
              <input
                required
                placeholder="City *"
                value={newAddress.city}
                onChange={(e) => setNewAddress({ ...newAddress, city: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs border"
              />
              <input
                required
                placeholder="State *"
                value={newAddress.state}
                onChange={(e) => setNewAddress({ ...newAddress, state: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs border"
              />
              <input
                required
                maxLength={6}
                placeholder="6-Digit PIN Code *"
                value={newAddress.pincode}
                onChange={(e) => setNewAddress({ ...newAddress, pincode: e.target.value.replace(/\D/g, '') })}
                className="px-3 py-2 rounded-xl text-xs border"
              />
              <label className="flex items-center gap-2 text-xs font-semibold px-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newAddress.isDefault}
                  onChange={(e) => setNewAddress({ ...newAddress, isDefault: e.target.checked })}
                />
                Set as default
              </label>
            </div>

            <Suspense fallback={<SkeletonBox className="h-44 w-full rounded-2xl" />}>
              <AddressMapPicker
                heightClass="h-44"
                lat={newAddress.lat}
                lng={newAddress.lng}
                onChangeCoordinates={(nextLat, nextLng) =>
                  setNewAddress((prev) => ({ ...prev, lat: nextLat, lng: nextLng }))
                }
                onReverseGeocoded={(geo) =>
                  setNewAddress((prev) => ({
                    ...prev,
                    houseNumber: prev.houseNumber || geo.houseNumber || '',
                    street: prev.street || geo.street || '',
                    area: prev.area || geo.area || '',
                    city: geo.city || prev.city,
                    state: geo.state || prev.state,
                    pincode: geo.pincode || prev.pincode,
                  }))
                }
              />
            </Suspense>

            <div className="flex gap-2">
              {editingAddressId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingAddressId(null);
                    setNewAddress({ ...EMPTY_ACCOUNT_ADDRESS, recipientName: user?.name || '', phone: user?.phone || '' });
                  }}
                  className="px-4 py-2.5 rounded-full text-xs font-bold border cursor-pointer"
                >
                  Cancel
                </button>
              )}
              <button type="submit" className="flex-1 py-2.5 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-accent)' }}>
                {editingAddressId ? 'Update Delivery Address' : '+ Save New Delivery Address'}
              </button>
            </div>
          </form>
        </div>

        <div className="themed-card rounded-[28px] p-5 space-y-4">
          <h3 className="font-editorial text-2xl font-bold flex items-center gap-2">
            <Heart className="w-5 h-5 text-red-600" /> Saved Wishlist ({wishlist.length})
          </h3>
          {wishlist.length === 0 ? (
            <p className="text-xs opacity-70">Tap the heart on any product to save it here for instant reorders.</p>
          ) : (
            <div className="space-y-2.5">
              {wishlist.map((p) => (
                <div key={p._id} className="p-2.5 rounded-2xl flex items-center justify-between gap-2" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <img
                      src={optimizeImageUrl(resolveMediaUrl(p.images?.[0]), 120, 75)}
                      alt={p.name || ''}
                      width={40}
                      height={40}
                      loading="lazy"
                      decoding="async"
                      className="w-10 h-10 rounded-xl object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{p.name}</div>
                      <div className="text-[11px] opacity-70 truncate">₹{p.sellingPrice} • {p.store?.name}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {onToggleWishlist && (
                      <button
                        onClick={async () => {
                          await onToggleWishlist(p._id);
                          setWishlist((prev) => prev.filter((item) => item._id !== p._id));
                        }}
                        title="Remove from Wishlist"
                        className="w-8 h-8 rounded-full border text-red-600 flex items-center justify-center cursor-pointer hover:bg-red-50"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => onAddToCart(p._id)}
                      title="Add to Cart"
                      className="w-8 h-8 rounded-full text-white flex items-center justify-center cursor-pointer"
                      style={{ backgroundColor: 'var(--bg-noir)' }}
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="themed-card rounded-[28px] p-5 space-y-4">
        <h3 className="font-editorial text-2xl font-bold flex items-center gap-2">
          <MessageSquare className="w-5 h-5" /> Customer Support &amp; Refund Disputes
        </h3>
        <div className="grid md:grid-cols-2 gap-5">
          <form onSubmit={handleCreateTicket} className="space-y-2.5">
            <select
              value={ticketForm.category}
              onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })}
              className="w-full px-3 py-2 rounded-xl text-xs border"
            >
              <option value="ORDER_ISSUE">Order Issue</option>
              <option value="REFUND_DISPUTE">Refund Dispute</option>
              <option value="DAMAGED_OR_MISSING_ITEM">Damaged / Missing Item</option>
              <option value="DELIVERY_DISPUTE">Delivery Experience</option>
            </select>
            <input
              required
              placeholder="Ticket Subject"
              value={ticketForm.subject}
              onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
              className="w-full px-3 py-2 rounded-xl text-xs border"
            />
            <textarea
              required
              rows={3}
              placeholder="Describe the issue or replacement request..."
              value={ticketForm.description}
              onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
              className="w-full px-3 py-2 rounded-xl text-xs border"
            />
            <button type="submit" className="px-5 py-2.5 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-noir)' }}>
              Raise Support Ticket
            </button>
          </form>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {tickets.map((t) => (
              <div key={t._id} className="p-3 rounded-2xl border text-xs" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                <div className="flex flex-wrap justify-between gap-1.5 font-bold">
                  <span className="min-w-0 break-words">{t.ticketNumber} • {t.subject}</span>
                  <span className="px-2 py-0.5 rounded-full bg-white text-[10px]">{t.status}</span>
                </div>
                <p className="opacity-75 mt-1">{t.messages?.[t.messages.length - 1]?.message}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
