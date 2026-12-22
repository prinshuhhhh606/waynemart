const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const MAX_GPS_ACCURACY_METERS = 120;
const PRODUCTION_PREFERRED_GPS_ACCURACY_METERS = 50;
const PRODUCTION_GPS_ACCURACY_LIMIT_METERS = MAX_GPS_ACCURACY_METERS;

function getRuntimeNodeEnv() {
  return process.env.NODE_ENV || 'development';
}

function getEffectiveDeliveryTestMode() {
  // Never allow KYC bypass in production
  if (getRuntimeNodeEnv() === 'production') return false;
  return String(process.env.DELIVERY_TEST_MODE || '').trim().toLowerCase() === 'true';
}

function getEffectiveDeliveryGpsThresholdMeters() {
  const rawProd = Number(process.env.DELIVERY_GPS_ACCURACY_THRESHOLD_METERS);
  // Production keeps 50m as preferred target and accepts genuine live readings up to 120m
  // (never allowing legacy =50/100 env overrides or >120m unverified fixes in production)
  if (getRuntimeNodeEnv() === 'production') {
    return Number.isFinite(rawProd) && rawProd >= PRODUCTION_GPS_ACCURACY_LIMIT_METERS
      ? PRODUCTION_GPS_ACCURACY_LIMIT_METERS
      : PRODUCTION_GPS_ACCURACY_LIMIT_METERS;
  }
  const devOverride = Number(
    process.env.DELIVERY_DEV_GPS_ACCURACY_THRESHOLD_METERS || process.env.DELIVERY_GPS_ACCURACY_THRESHOLD_METERS
  );
  if (Number.isFinite(devOverride) && devOverride >= 1) {
    return Math.min(10000, Math.max(PRODUCTION_GPS_ACCURACY_LIMIT_METERS, devOverride));
  }
  return PRODUCTION_GPS_ACCURACY_LIMIT_METERS;
}

const env = {
  get nodeEnv() {
    return getRuntimeNodeEnv();
  },
  port: Number(process.env.PORT || 5000),
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/waynemart_quickcommerce',
  jwtSecret: process.env.JWT_SECRET || 'waynemart_qc_access_secret_dev_2026',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'waynemart_qc_refresh_secret_dev_2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '2h',
  jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
  corsOrigins: Array.from(
    new Set(
      [
        'https://waynemart.vercel.app',
        'https://waynemart-customer.vercel.app',
        'https://waynemart-seller.vercel.app',
        'https://waynemart-delivery.vercel.app',
        'https://waynemart.onrender.com',
        'http://localhost:5173',
        'http://localhost:5174',
        'http://localhost:5175',
        'http://localhost:5176',
        ...(process.env.CORS_ORIGINS || '').split(','),
      ]
        .map((origin) => origin.trim().replace(/\/+$/, ''))
        .filter(Boolean)
    )
  ),
  isOriginAllowed(origin) {
    if (!origin || this.nodeEnv !== 'production') return true;
    const normalized = String(origin).trim().replace(/\/+$/, '');
    if (this.corsOrigins.includes(normalized)) return true;
    return /^https:\/\/waynemart(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(normalized);
  },
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || '',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || 'waynemart_webhook_secret_dev',
  get mapboxApiKey() {
    return String(process.env.MAPBOX_MAPS_API_KEY || process.env.MAPBOX_API_KEY || '').trim();
  },
  get mapboxPublicToken() {
    const key = String(process.env.MAPBOX_MAPS_API_KEY || process.env.MAPBOX_API_KEY || '').trim();
    return key.startsWith('pk.') ? key : '';
  },
  googleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY || '',
  redisUrl: process.env.REDIS_URL || '',
  firebaseServiceAccount: process.env.FIREBASE_SERVICE_ACCOUNT || '',
  defaultCommissionPercent: Number(process.env.DEFAULT_COMMISSION_PERCENT || 12),
  defaultPlatformFee: Number(process.env.DEFAULT_PLATFORM_FEE || 9),
  defaultHandlingFee: Number(process.env.DEFAULT_HANDLING_FEE || 5),
  defaultDeliveryFee: Number(process.env.DEFAULT_DELIVERY_FEE || 29),
  freeDeliveryThreshold: Number(process.env.FREE_DELIVERY_THRESHOLD || 499),
  dispatchAcceptTimeoutSeconds: Number(process.env.DISPATCH_ACCEPT_TIMEOUT_SECONDS || 25),
  get deliveryTestMode() {
    return getEffectiveDeliveryTestMode();
  },
  MAX_GPS_ACCURACY_METERS,
  get deliveryGpsAccuracyThresholdMeters() {
    return getEffectiveDeliveryGpsThresholdMeters();
  },
  get deliveryGpsAcquisitionWindowMs() {
    const raw = Number(process.env.DELIVERY_GPS_ACQUISITION_WINDOW_MS);
    if (Number.isFinite(raw) && raw >= 5000) {
      return Math.min(30000, raw);
    }
    return 30000;
  },
  deliveryGpsGracePeriodMs: Math.max(30000, Number(process.env.DELIVERY_GPS_GRACE_PERIOD_MS) || 120000),
  dispatchRecoveryIntervalMs: Math.min(
    30000,
    Math.max(1000, Number(process.env.DISPATCH_RECOVERY_INTERVAL_MS) || 5000)
  ),
};

module.exports = env;
