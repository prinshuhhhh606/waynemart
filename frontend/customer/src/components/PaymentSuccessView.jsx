import React from 'react';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  ShieldCheck,
  Package,
  MapPin,
  ArrowRight,
  ShoppingBag,
  Clock,
  Receipt,
  Sparkles,
} from 'lucide-react';

export function PaymentSuccessView({ receipt, onTrackOrders, onContinueShopping }) {
  if (!receipt) return null;

  const { checkoutGroupId, orders = [], payment, paymentMethod, selectedAddress, paidAt } = receipt;
  const isOnlinePaid = paymentMethod !== 'COD' || payment?.status === 'CAPTURED';
  const totalAmount =
    payment?.amount ??
    orders.reduce((sum, ord) => sum + Number(ord.priceSnapshot?.grandTotal || 0), 0);

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-3xl mx-auto py-4 sm:py-8 space-y-5"
    >
      <div className="themed-card rounded-[32px] overflow-hidden border border-[#E2E2E7] shadow-xl bg-white text-[#02060C]">
        <div className="p-6 sm:p-8 bg-gradient-to-br from-[#0D3B2E] via-[#13513E] to-[#1BA672] text-white text-center space-y-3">
          <motion.div
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 18 }}
            className="w-16 h-16 mx-auto rounded-full bg-white/20 backdrop-blur flex items-center justify-center shadow-lg"
          >
            <CheckCircle2 className="w-9 h-9 text-white" />
          </motion.div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-[11px] font-extrabold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" />
            {isOnlinePaid ? 'Online Payment Successful' : 'Order Confirmed'}
          </div>
          <h1 className="font-editorial text-3xl sm:text-4xl font-bold leading-tight">
            {isOnlinePaid ? `₹${totalAmount} Paid Successfully!` : 'Your Express Order is Placed!'}
          </h1>
          <p className="text-xs sm:text-sm text-white/85 max-w-md mx-auto">
            {orders.length} store order(s) confirmed and sent to nearby WayneMart hub(s) for rapid packing.
          </p>
        </div>

        <div className="p-5 sm:p-7 space-y-5">
          <div className="grid sm:grid-cols-2 gap-3 text-xs">
            <div className="p-4 rounded-2xl bg-[#F8F9FB] border border-[#E8EAF0] space-y-1.5">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#3D4152]/65 flex items-center gap-1.5">
                <Receipt className="w-3.5 h-3.5 text-[#1BA672]" /> Payment Receipt
              </div>
              <div className="flex justify-between gap-2">
                <span className="opacity-70">Status</span>
                <span className="font-extrabold text-[#1BA672]">
                  {payment?.status === 'CAPTURED' ? 'PAID & VERIFIED' : paymentMethod === 'COD' ? 'CASH ON DELIVERY' : 'CONFIRMED'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="opacity-70">Method</span>
                <span className="font-bold">{payment?.method || paymentMethod || 'RAZORPAY'}</span>
              </div>
              {payment?.gatewayPaymentId && (
                <div className="flex justify-between gap-2">
                  <span className="opacity-70">Payment ID</span>
                  <span className="font-mono font-bold truncate max-w-[170px]">{payment.gatewayPaymentId}</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span className="opacity-70">Checkout Ref</span>
                <span className="font-mono font-bold">{checkoutGroupId}</span>
              </div>
              {paidAt && (
                <div className="flex justify-between gap-2">
                  <span className="opacity-70">Time</span>
                  <span className="font-semibold">{new Date(paidAt).toLocaleString()}</span>
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-[#F8F9FB] border border-[#E8EAF0] space-y-1.5">
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#3D4152]/65 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#FF5200]" /> Delivery Destination
              </div>
              {selectedAddress ? (
                <>
                  <div className="font-extrabold text-sm">
                    {selectedAddress.recipientName || 'Customer'}{' '}
                    <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#FFF2EB] text-[#FF5200] font-bold ml-1">
                      {selectedAddress.label || 'HOME'}
                    </span>
                  </div>
                  <p className="opacity-80 leading-relaxed">
                    {[
                      selectedAddress.houseNumber,
                      selectedAddress.street || selectedAddress.line1,
                      selectedAddress.area || selectedAddress.line2,
                      selectedAddress.city,
                      selectedAddress.state,
                      selectedAddress.pincode,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                  {selectedAddress.phone && <div className="text-[11px] opacity-70">Mobile: {selectedAddress.phone}</div>}
                </>
              ) : (
                <p className="opacity-75">Delivering to your confirmed checkout address.</p>
              )}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#3D4152]/70 flex items-center gap-1.5">
              <Package className="w-4 h-4 text-[#FF5200]" /> Order Breakdown ({orders.length})
            </div>
            <div className="space-y-2.5">
              {orders.map((ord) => (
                <div
                  key={ord._id}
                  className="p-4 rounded-2xl border border-[#E2E2E7] flex flex-wrap items-center justify-between gap-3 bg-white"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-sm">#{ord.orderNumber}</span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        {ord.status}
                      </span>
                      {ord.deliveryOtp && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 inline-flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" /> Delivery OTP: {ord.deliveryOtp}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#3D4152]">
                      {ord.store?.name || 'WayneMart Store'} • {ord.items?.length || 0} item(s)
                      {ord.estimatedMinutes ? (
                        <span className="inline-flex items-center gap-1 ml-2 font-semibold text-[#1BA672]">
                          <Clock className="w-3 h-3" /> ~{ord.estimatedMinutes} mins
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-base font-extrabold">₹{ord.priceSnapshot?.grandTotal ?? 0}</div>
                    <div className="text-[10px] font-bold text-[#1BA672]">
                      {isOnlinePaid ? 'PAID' : ord.paymentStatus || 'CONFIRMED'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={onTrackOrders}
              className="flex-1 py-3.5 px-5 rounded-full text-sm font-extrabold text-white bg-[#02060C] hover:bg-black/85 flex items-center justify-center gap-2 cursor-pointer shadow-lg"
            >
              Track Live Order <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onContinueShopping}
              className="flex-1 py-3.5 px-5 rounded-full text-sm font-extrabold border border-[#D4D6DE] bg-[#F4F5F7] hover:bg-[#E8EAEE] text-[#02060C] flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" /> Continue Shopping
            </button>
          </div>
        </div>
      </div>
    </motion.section>
  );
}
