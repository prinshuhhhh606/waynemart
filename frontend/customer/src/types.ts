export interface Address {
  _id: string;
  label: 'HOME' | 'WORK' | 'OTHER';
  recipientName?: string;
  phone?: string;
  line1: string;
  line2?: string;
  landmark?: string;
  city: string;
  state?: string;
  pincode: string;
  deliveryInstructions?: string;
  contactlessPreferred?: boolean;
  isDefault?: boolean;
  location?: { type: string; coordinates: [number, number] };
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: string;
  walletBalance: number;
  loyaltyPoints: number;
  loyaltyTier: string;
  referralCode: string;
  membershipPlan: 'FREE' | 'PREMIUM_MONTHLY' | 'PREMIUM_ANNUAL';
  membershipExpiresAt?: string | null;
  addresses: Address[];
  wishlist: string[];
}

export interface StoreItem {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  storeCategory: string;
  storeType?: string;
  deliveryTimeMinutes: number;
  prepTimeMinutes: number;
  minOrderValue: number;
  ratingAverage: number;
  ratingCount: number;
  isPaused?: boolean;
  distanceKm?: number;
  etaMinutes?: number;
  isServiceable?: boolean;
  address: { line1: string; city: string; pincode: string };
}

export interface ProductVariant {
  _id?: string;
  label: string;
  sku: string;
  mrp: number;
  sellingPrice: number;
  stock: number;
}

export interface ProductItem {
  _id: string;
  store: StoreItem;
  name: string;
  brand: string;
  description: string;
  category: string;
  subcategory: string;
  images: string[];
  sellingPrice: number;
  mrp: number;
  discountPercent: number;
  gstPercent: number;
  sku: string;
  unitLabel: string;
  variants?: ProductVariant[];
  availableStock: number;
  minStockAlert: number;
  isAvailable: boolean;
  isOutOfStock: boolean;
  ratingAverage: number;
  ratingCount: number;
  totalSold: number;
  condition?: string;
  modelName?: string;
  productType?: string;
  defectNotes?: string;
  specifications?: Record<string, string>;
  viewsCount?: number;
}

export interface CartBucket {
  store: StoreItem;
  items: Array<{
    _id: string;
    product: ProductItem;
    quantity: number;
    variantLabel: string;
    allowSubstitution: boolean;
    inStock: boolean;
    priced: { lineTotal: number; unitPrice: number };
  }>;
  meetsMinOrder: boolean;
  freeDeliveryEligible: boolean;
  freeDeliveryRemaining: number;
  couponError?: string | null;
  priceSnapshot: {
    itemSubtotal: number;
    mrpTotal: number;
    productSavings: number;
    deliveryFee: number;
    platformFee: number;
    handlingFee: number;
    gstTotal: number;
    couponCode: string;
    couponDiscount: number;
    walletUsed: number;
    grandTotal: number;
  };
}

export interface CartData {
  totalItemsCount: number;
  storeCount: number;
  couponCode: string;
  deliveryType: 'EXPRESS' | 'SCHEDULED';
  scheduledSlot: string;
  contactlessDelivery: boolean;
  deliveryInstructions: string;
  useWalletBalance: boolean;
  combinedGrandTotal: number;
  combinedSavings: number;
  storeBuckets: CartBucket[];
}

export interface OrderRecord {
  _id: string;
  orderNumber: string;
  checkoutGroupId: string;
  store: StoreItem;
  deliveryPartner?: {
    _id: string;
    fullName: string;
    vehicleType: string;
    vehicleNumber: string;
    phone?: string;
    currentLocation?: { coordinates: [number, number] };
    metrics?: { ratingAverage: number };
  };
  items: Array<{
    _id: string;
    product: string;
    name: string;
    sku: string;
    image: string;
    variantLabel: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    itemStatus: string;
    substitution?: {
      requested: boolean;
      substituteName: string;
      customerApproved: boolean | null;
    };
  }>;
  deliveryAddress: Address;
  deliveryType: string;
  scheduledSlot?: string;
  estimatedMinutes: number;
  priceSnapshot: CartBucket['priceSnapshot'];
  paymentMethod: string;
  paymentStatus: string;
  refundAmount: number;
  status: string;
  dispatchStatus?: string;
  preferredVehicleType?: string;
  deliveryOtp?: string;
  trackingMeta?: {
    trackingPhase?: string;
    lastLocationUpdatedAt?: string;
    riderToStoreKm?: number;
    riderToStoreEtaMin?: number;
    riderToCustomerKm?: number;
    riderToCustomerEtaMin?: number;
    distanceTravelledKm?: number;
    expectedArrivalAt?: string;
    isDelayed?: boolean;
  };
  timeline: Array<{ status: string; note: string; timestamp: string }>;
  storeRating?: { rating?: number; comment?: string };
  deliveryRating?: { rating?: number; comment?: string };
  createdAt: string;
}
