export function getPortalUrl(target) {
  if (target === 'customer') {
    return (
      import.meta.env.VITE_CUSTOMER_URL ||
      (import.meta.env.DEV ? 'http://localhost:5173' : 'https://waynemart-customer.vercel.app')
    );
  }
  if (target === 'seller') {
    return (
      import.meta.env.VITE_SELLER_URL ||
      (import.meta.env.DEV ? 'http://localhost:5174' : 'https://waynemart-seller.vercel.app')
    );
  }
  if (target === 'delivery') {
    return (
      import.meta.env.VITE_DELIVERY_URL ||
      (import.meta.env.DEV ? 'http://localhost:5175' : 'https://waynemart-delivery.vercel.app')
    );
  }
  if (target === 'admin') {
    return (
      import.meta.env.VITE_ADMIN_URL ||
      (import.meta.env.DEV ? 'http://localhost:5176' : 'https://waynemart.vercel.app')
    );
  }
  return '';
}

export function navigateToExternalPortal(target, tokens) {
  const url = getPortalUrl(target);
  if (!url) return false;
  if (target === 'customer') {
    window.location.assign(url);
    return true;
  }
  let finalUrl = url;
  if (tokens?.accessToken) {
    const payload = btoa(
      encodeURIComponent(JSON.stringify({ t: tokens.accessToken, r: tokens.refreshToken || '' }))
    );
    finalUrl = `${url.replace(/\/+$/, '')}/#sso=${payload}`;
  }
  window.location.assign(finalUrl);
  return true;
}
