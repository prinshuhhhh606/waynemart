import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, CreditCard, Wallet, Building2, Lock, X, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';

export function RazorpayTestModal({
  open,
  payment,
  checkoutGroupId,
  preferredMethod = 'RAZORPAY',
  user,
  onConfirmTestSuccess,
  onCancel,
}) {
  const [selectedRail, setSelectedRail] = useState(
    preferredMethod === 'CARD' ? 'CARD' : preferredMethod === 'UPI' ? 'UPI' : 'UPI'
  );
  const [upiId, setUpiId] = useState('success@razorpay');
  const [processing, setProcessing] = useState(false);
  const [simError, setSimError] = useState('');

  if (!open || !payment) return null;

  const handlePaySuccess = async () => {
    setProcessing(true);
    setSimError('');
    try {
      await onConfirmTestSuccess({
        gatewayOrderId: payment.gatewayOrderId,
        gatewayPaymentId: `pay_test_${Date.now()}`,
        signature: 'DEV_VERIFIED_SIGNATURE',
      });
    } catch (err) {
      setSimError(err?.response?.data?.message || err?.message || 'Test payment verification failed');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rzp-test-title"
    >
      <motion.div
        initial={{ y: 20, opacity: 0, scale: 0.97 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        className="w-full max-w-md rounded-[28px] overflow-hidden shadow-2xl border border-[#E2E2E7] bg-white text-[#02060C]"
      >
        <div className="p-5 bg-[#072654] text-white flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400 text-[#02060C] uppercase tracking-wider">
                Razorpay Test Mode
              </span>
              <span className="text-[11px] opacity-75">{checkoutGroupId}</span>
            </div>
            <h3 id="rzp-test-title" className="text-lg font-extrabold tracking-tight">
              WayneMart Express Checkout
            </h3>
            <p className="text-xs opacity-80">
              Paying for {user?.name || 'Customer'} ({user?.email || ''})
            </p>
          </div>
          <button
            type="button"
            disabled={processing}
            onClick={onCancel}
            aria-label="Cancel payment"
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-4 rounded-2xl bg-[#F4F7FB] border border-[#DCE5F2] flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#3D4152]/70">Total Payable</div>
              <div className="text-2xl font-extrabold text-[#02060C]">₹{payment.amount}</div>
            </div>
            <div className="text-right text-[11px] text-[#3D4152]">
              <div className="font-bold flex items-center justify-end gap-1 text-emerald-700">
                <ShieldCheck className="w-3.5 h-3.5" /> 256-bit Secured
              </div>
              <div className="opacity-70 font-mono text-[10px]">{payment.gatewayOrderId}</div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#3D4152]/70">
              Select Test Payment Method
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'UPI', label: 'Test UPI', Icon: Wallet },
                { id: 'CARD', label: 'Test Card', Icon: CreditCard },
                { id: 'NETBANKING', label: 'Netbanking', Icon: Building2 },
              ].map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSelectedRail(id);
                    setSimError('');
                  }}
                  className={`p-2.5 rounded-xl border text-xs font-bold flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                    selectedRail === id
                      ? 'bg-[#072654] text-white border-[#072654]'
                      : 'bg-[#FAFAFC] text-[#02060C] border-[#E2E2E7] hover:bg-[#F4F5F7]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {selectedRail === 'UPI' && (
            <div className="p-3.5 rounded-2xl bg-[#FAFAFC] border border-[#E2E2E7] space-y-2 text-xs">
              <label className="block font-bold text-[#3D4152]">Test UPI ID</label>
              <input
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#D4D6DE] bg-white text-xs font-semibold outline-none"
                placeholder="success@razorpay"
              />
              <p className="text-[11px] text-[#3D4152]/75 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                Instant test approval enabled for UPI ID <code className="font-mono">success@razorpay</code>.
              </p>
            </div>
          )}

          {selectedRail === 'CARD' && (
            <div className="p-3.5 rounded-2xl bg-[#FAFAFC] border border-[#E2E2E7] space-y-1.5 text-xs">
              <div className="flex justify-between font-bold">
                <span>Visa Test Card</span>
                <span className="font-mono">4111 •••• •••• 1111</span>
              </div>
              <div className="text-[11px] text-[#3D4152]/75">Expiry: 12/29 • CVV: 123 (Razorpay Sandbox)</div>
            </div>
          )}

          {selectedRail === 'NETBANKING' && (
            <div className="p-3.5 rounded-2xl bg-[#FAFAFC] border border-[#E2E2E7] text-xs">
              <div className="font-bold">HDFC / ICICI / SBI Test Bank</div>
              <div className="text-[11px] text-[#3D4152]/75 mt-0.5">Simulates instant bank authorization callback.</div>
            </div>
          )}

          {simError && (
            <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{simError}</span>
            </div>
          )}

          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={processing}
              onClick={handlePaySuccess}
              className="w-full py-3.5 rounded-full text-sm font-extrabold text-white bg-[#FF5200] hover:bg-[#e54800] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-lg"
            >
              {processing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Verifying Payment...
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" /> Pay ₹{payment.amount} Now (Test Success)
                </>
              )}
            </button>

            <div className="flex items-center justify-between gap-2 text-[11px]">
              <button
                type="button"
                disabled={processing}
                onClick={() => setSimError('Simulated payment decline. Try again or pay via Cash on Delivery.')}
                className="font-bold text-rose-600 hover:underline cursor-pointer"
              >
                Simulate Failure
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={onCancel}
                className="font-bold text-[#3D4152]/75 hover:underline cursor-pointer"
              >
                Cancel &amp; Pay Later
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
