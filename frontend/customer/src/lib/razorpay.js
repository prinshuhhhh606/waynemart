let razorpayScriptPromise = null;

export function loadRazorpayScript() {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => {
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
}

export async function openRazorpayCheckout({
  keyId,
  amountRupees,
  gatewayOrderId,
  checkoutGroupId,
  user,
  paymentMethod = 'RAZORPAY',
}) {
  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) {
    throw new Error('Unable to load Razorpay Checkout SDK. Check your internet connection or use Test Sandbox.');
  }

  return new Promise((resolve, reject) => {
    const methodPrefill =
      paymentMethod === 'UPI' ? { method: 'upi' } : paymentMethod === 'CARD' ? { method: 'card' } : undefined;

    const rzp = new window.Razorpay({
      key: keyId,
      amount: Math.round(Number(amountRupees || 0) * 100),
      currency: 'INR',
      name: 'WayneMart Quick Commerce',
      description: `Express Order ${checkoutGroupId || ''}`,
      order_id: gatewayOrderId,
      prefill: {
        name: user?.name || '',
        email: user?.email || '',
        contact: user?.phone || '',
        ...(methodPrefill || {}),
      },
      theme: { color: '#FF5200' },
      handler: (response) => {
        resolve({
          gatewayOrderId: response.razorpay_order_id || gatewayOrderId,
          gatewayPaymentId: response.razorpay_payment_id,
          signature: response.razorpay_signature,
        });
      },
      modal: {
        ondismiss: () => {
          reject(new Error('Razorpay payment popup closed before completion.'));
        },
      },
    });

    rzp.on('payment.failed', (resp) => {
      const reason = resp?.error?.description || 'Razorpay test payment failed';
      reject(new Error(reason));
    });

    rzp.open();
  });
}
