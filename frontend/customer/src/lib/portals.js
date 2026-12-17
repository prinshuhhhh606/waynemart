export function getPortalUrl(target) {
  if (target === 'customer') {
    return import.meta.env.VITE_CUSTOMER_URL || '/';
  }
  if (target === 'seller') {
    return import.meta.env.VITE_SELLER_URL || (import.meta.env.DEV ? 'http://localhost:5174' : '');
  }
  if (target === 'delivery') {
    return import.meta.env.VITE_DELIVERY_URL || (import.meta.env.DEV ? 'http://localhost:5175' : '');
  }
  if (target === 'admin') {
    return import.meta.env.VITE_ADMIN_URL || (import.meta.env.DEV ? 'http://localhost:5176' : '');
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
