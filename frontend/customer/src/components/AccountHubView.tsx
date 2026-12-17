import React, { useEffect, useState } from 'react';
import { Wallet, Award, Crown, MapPin, MessageSquare, Trash2, Plus, Heart, Download } from 'lucide-react';
import { api } from '../lib/api';
import { Address, ProductItem, UserProfile } from '../types';

interface Props {
  user: UserProfile;
  onUserUpdated: (user: UserProfile) => void;
  selectedAddress: Address | null;
  onSelectAddress: (addr: Address) => void;
  onAddToCart: (productId: string) => void;
  onToggleWishlist?: (productId: string) => Promise<void> | void;
}

export function AccountHubView({ user, onUserUpdated, selectedAddress, onSelectAddress, onAddToCart, onToggleWishlist }: Props) {
  const [walletData, setWalletData] = useState<{
    walletBalance: number;
    loyaltyPoints: number;
    loyaltyTier: string;
    referralCode: string;
    membershipPlan: string;
    coupons: Array<{ _id: string; code: string; title: string; description: string }>;
  } | null>(null);
  const [wishlist, setWishlist] = useState<ProductItem[]>([]);
  const [tickets, setTickets] = useState<Array<{ _id: string; ticketNumber: string; subject: string; status: string; category: string; messages: Array<{ message: string; senderRole: string }> }>>([]);
  const [newAddress, setNewAddress] = useState({ label: 'HOME', line1: '', landmark: '', city: 'Bengaluru', pincode: '560038', lat: 12.9718, lng: 77.6412 });
  const [ticketForm, setTicketForm] = useState({ subject: '', category: 'ORDER_ISSUE', description: '' });
  const [msg, setMsg] = useState('');

  const loadHub = async () => {
    const [wlRes, wishRes, tktRes] = await Promise.all([
      api.get('/customer/wallet-loyalty'),
      api.get('/customer/wishlist'),
      api.get('/support/tickets'),
    ]);
    setWalletData(wlRes.data.data);
    setWishlist(wishRes.data.data || []);
    setTickets(tktRes.data.data || []);
  };

  useEffect(() => {
    loadHub();
  }, []);

  const refreshMe = async () => {
    const res = await api.get('/auth/me');
    onUserUpdated(res.data.data.user);
    await loadHub();
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/customer/addresses', { ...newAddress, isDefault: true });
    setNewAddress({ label: 'HOME', line1: '', landmark: '', city: 'Bengaluru', pincode: '560038', lat: 12.9718, lng: 77.6412 });
    setMsg('Delivery address saved');
    await refreshMe();
  };

  const handleDeleteAddress = async (id: string) => {
    await api.delete(`/customer/addresses/${id}`);
    await refreshMe();
  };

  const handleTopUp = async (amount: number) => {
    await api.post('/customer/wallet/topup', { amount });
    setMsg(`₹${amount} added to WayneMart Wallet`);
    await refreshMe();
  };

  const handleRedeemPoints = async () => {
    try {
      const res = await api.post('/customer/loyalty/redeem', { points: 100 });
      setMsg(res.data.message);
      await refreshMe();
    } catch (err: unknown) {
      setMsg((err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'Need 100+ points');
    }
  };

  const handleMembership = async (plan: string) => {
    await api.post('/customer/membership/subscribe', { plan });
    setMsg(`Membership updated to ${plan}`);
    await refreshMe();
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.post('/support/tickets', ticketForm);
    setTicketForm({ subject: '', category: 'ORDER_ISSUE', description: '' });
    setMsg('Support ticket submitted!');
    await loadHub();
  };

  const handleExportPrivacyData = async () => {
    const res = await api.get('/auth/privacy/export');
    const blob = new Blob([JSON.stringify(res.data.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `waynemart-privacy-export-${user.id}.json`;
    a.click();
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div className="p-3 rounded-2xl text-xs font-bold text-white" style={{ backgroundColor: 'var(--botanical)' }}>
          {msg}
        </div>
      )}

      {/* Wallet, Loyalty & Membership Bento Grid */}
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
            <span className="text-xs font-bold uppercase tracking-wider opacity-70">Loyalty & Referrals</span>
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
          <p className="text-[11px] opacity-75">Zero delivery fees, waived platform fees & VIP coupons</p>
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

      {/* Addresses & Wishlist */}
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
            {(user.addresses || []).map((addr) => (
              <div
                key={addr._id}
                onClick={() => onSelectAddress(addr)}
                className="p-3 rounded-2xl border flex items-center justify-between cursor-pointer"
                style={{
                  backgroundColor: selectedAddress?._id === addr._id ? 'var(--bg-pill-soft)' : 'var(--bg-elevated)',
                  borderColor: selectedAddress?._id === addr._id ? 'var(--bg-accent)' : 'var(--border-subtle)',
                }}
              >
                <div className="text-xs">
                  <span className="font-extrabold uppercase mr-2">{addr.label}</span>
                  <span>{addr.line1}, {addr.city} - {addr.pincode}</span>
                  {addr.landmark && <div className="opacity-70 text-[11px]">Landmark: {addr.landmark}</div>}
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteAddress(addr._id);
                  }}
                  className="p-1.5 rounded-full hover:bg-red-100 text-red-700 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <form onSubmit={handleAddAddress} className="grid grid-cols-2 gap-2 pt-2">
            <input
              required
              placeholder="Street / Apartment Line 1"
              value={newAddress.line1}
              onChange={(e) => setNewAddress({ ...newAddress, line1: e.target.value })}
              className="col-span-2 px-3 py-2 rounded-xl text-xs border"
            />
            <input
              placeholder="Landmark"
              value={newAddress.landmark}
              onChange={(e) => setNewAddress({ ...newAddress, landmark: e.target.value })}
              className="px-3 py-2 rounded-xl text-xs border"
            />
            <input
              required
              placeholder="Pincode"
              value={newAddress.pincode}
              onChange={(e) => setNewAddress({ ...newAddress, pincode: e.target.value })}
              className="px-3 py-2 rounded-xl text-xs border"
            />
            <button type="submit" className="col-span-2 py-2.5 rounded-full text-xs font-bold text-white cursor-pointer" style={{ backgroundColor: 'var(--bg-accent)' }}>
              + Save New Delivery Address
            </button>
          </form>
        </div>

        {/* Wishlist */}
        <div className="themed-card rounded-[28px] p-5 space-y-4">
          <h3 className="font-editorial text-2xl font-bold flex items-center gap-2">
            <Heart className="w-5 h-5 text-red-600" /> Saved Wishlist ({wishlist.length})
          </h3>
          {wishlist.length === 0 ? (
            <p className="text-xs opacity-70">Tap the heart on any product to save it here for instant reorders.</p>
          ) : (
            <div className="space-y-2.5">
              {wishlist.map((p) => (
                <div key={p._id} className="p-2.5 rounded-2xl flex items-center justify-between" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                  <div className="flex items-center gap-2.5">
                    <img src={p.images?.[0]} alt="" className="w-10 h-10 rounded-xl object-cover" />
                    <div>
                      <div className="text-xs font-bold">{p.name}</div>
                      <div className="text-[11px] opacity-70">₹{p.sellingPrice} • {p.store?.name}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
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

      {/* Support Tickets */}
      <div className="themed-card rounded-[28px] p-5 space-y-4">
        <h3 className="font-editorial text-2xl font-bold flex items-center gap-2">
          <MessageSquare className="w-5 h-5" /> Customer Support & Refund Disputes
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
                <div className="flex justify-between font-bold">
                  <span>{t.ticketNumber} • {t.subject}</span>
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
