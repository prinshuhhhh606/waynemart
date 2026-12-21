const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const CityZone = require('../models/CityZone');
const CityLaunch = require('../models/CityLaunch');
const Store = require('../models/Store');
const GlobalProduct = require('../models/GlobalProduct');
const Product = require('../models/Product');
const Inventory = require('../models/Inventory');
const DeliveryPartner = require('../models/DeliveryPartner');
const FleetVehicle = require('../models/FleetVehicle');
const Coupon = require('../models/Coupon');
const PlatformConfig = require('../models/PlatformConfig');
const Warehouse = require('../models/Warehouse');
const QuickOrder = require('../models/QuickOrder');
const SupportTicket = require('../models/SupportTicket');
const FinancialLedger = require('../models/FinancialLedger');
const { buildQuickCommerceCatalog } = require('./quickCommerceCatalog');

async function ensureDefaultAdminRoles() {
  const existingNormalAdmin = await User.findOne({ email: 'opsadmin@waynemart.com' });
  if (!existingNormalAdmin) {
    await User.create({
      name: 'Neha Kulkarni (Operations Admin)',
      email: 'opsadmin@waynemart.com',
      phone: '9800000009',
      password: 'Password@123',
      role: 'ADMIN',
      isEmailVerified: true,
      isPhoneVerified: true,
    });
  }
  await Product.updateMany(
    { approvalStatus: 'APPROVED', isPublished: { $ne: true } },
    { $set: { publicationStatus: 'PUBLISHED', isPublished: true } }
  );
  await PlatformConfig.findOneAndUpdate(
    { key: 'GLOBAL' },
    { $set: { requireProductApproval: true } }
  );
  // Preserve service only for cities with an already active, zone-assigned
  // store. Merely having a configured zone must not launch a whole city.
  const existingStores = await Store.find({ status: 'ACTIVE', cityZone: { $exists: true, $ne: null } })
    .select('cityZone')
    .populate('cityZone', 'city state isActive')
    .lean();
  const existingCities = new Map(existingStores
    .filter((store) => store.cityZone?.isActive && store.cityZone.city && store.cityZone.state)
    .map((store) => [
      `${String(store.cityZone.city).trim().toLowerCase()}|${String(store.cityZone.state).trim().toLowerCase()}`,
      store.cityZone,
    ]));
  for (const [cityKey, zone] of existingCities) {
    await CityLaunch.updateOne(
      { cityKey },
      { $setOnInsert: { city: zone.city, state: zone.state || '', cityKey, isQuickCommerceActive: true, maxDeliveryRadiusKm: 10 } },
      { upsert: true }
    );
  }
}

async function seedIfEmpty({ forceReset = false } = {}) {
  const existingUsers = await User.countDocuments({});
  if (existingUsers > 0 && !forceReset) {
    await ensureDefaultAdminRoles();
    return { skipped: true };
  }

  if (forceReset) {
    await Promise.all([
      User.deleteMany({}),
      CityZone.deleteMany({}),
      CityLaunch.deleteMany({}),
      Store.deleteMany({}),
      GlobalProduct.deleteMany({}),
      Product.deleteMany({}),
      Inventory.deleteMany({}),
      DeliveryPartner.deleteMany({}),
      FleetVehicle.deleteMany({}),
      Coupon.deleteMany({}),
      PlatformConfig.deleteMany({}),
      Warehouse.deleteMany({}),
      QuickOrder.deleteMany({}),
      SupportTicket.deleteMany({}),
      FinancialLedger.deleteMany({}),
    ]);
  }

  await PlatformConfig.create({
    key: 'GLOBAL',
    defaultCommissionPercent: 12,
    platformFee: 9,
    handlingFee: 5,
    baseDeliveryFee: 29,
    freeDeliveryThreshold: 499,
    requireProductApproval: true,
  });

  const [blrInd, blrKor] = await CityZone.create([
    {
      city: 'Bengaluru',
      state: 'Karnataka',
      zoneName: 'Indiranagar 100ft Cluster',
      zoneCode: 'BLR-IND',
      pincodes: ['560038', '560008', '560075'],
      center: { type: 'Point', coordinates: [77.6408, 12.9784] },
      radiusKm: 10,
      pricingRules: { baseDeliveryFee: 25, perKmFee: 5, freeDeliveryMinOrder: 499, handlingFee: 5, platformFee: 9 },
    },
    {
      city: 'Bengaluru',
      state: 'Karnataka',
      zoneName: 'Koramangala & HSR Cluster',
      zoneCode: 'BLR-KOR',
      pincodes: ['560034', '560095', '560102'],
      center: { type: 'Point', coordinates: [77.6271, 12.9352] },
      radiusKm: 10,
      pricingRules: { baseDeliveryFee: 29, perKmFee: 5, freeDeliveryMinOrder: 499, handlingFee: 5, platformFee: 9 },
    },
  ]);
  await CityLaunch.create({
    city: 'Bengaluru',
    state: 'Karnataka',
    cityKey: 'bengaluru|karnataka',
    isQuickCommerceActive: true,
    maxDeliveryRadiusKm: 10,
    minOrderValue: 99,
    pricingRules: { baseDeliveryFee: 29, perKmFee: 5, freeDeliveryMinOrder: 499, handlingFee: 5, platformFee: 9 },
  });

  const adminUser = await User.create({
    name: 'Aarav Mehta (Super Admin)',
    email: 'admin@waynemart.com',
    phone: '9800000001',
    password: 'Password@123',
    role: 'SUPER_ADMIN',
    isEmailVerified: true,
    isPhoneVerified: true,
  });

  await ensureDefaultAdminRoles();

  const customerUser = await User.create({
    name: 'Ananya Sharma',
    email: 'customer@waynemart.com',
    phone: '9800000002',
    password: 'Password@123',
    role: 'CUSTOMER',
    walletBalance: 450,
    loyaltyPoints: 320,
    loyaltyTier: 'GOLD',
    membershipPlan: 'FREE',
    isEmailVerified: true,
    isPhoneVerified: true,
    addresses: [
      {
        label: 'HOME',
        recipientName: 'Ananya Sharma',
        phone: '9800000002',
        line1: '42, 12th Main Road, HAL 2nd Stage',
        landmark: 'Near CMH Park',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560038',
        deliveryInstructions: 'Leave at security desk if contactless',
        location: { type: 'Point', coordinates: [77.6412, 12.9718] },
        isDefault: true,
      },
      {
        label: 'WORK',
        recipientName: 'Ananya Sharma',
        phone: '9800000002',
        line1: '80ft Road, 4th Block Koramangala',
        landmark: 'Opp Sony Signal',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560034',
        location: { type: 'Point', coordinates: [77.6245, 12.936] },
        isDefault: false,
      },
    ],
  });

  const seller1 = await User.create({
    name: 'Vikramaditya Rao',
    email: 'seller@waynemart.com',
    phone: '9800000003',
    password: 'Password@123',
    role: 'SELLER',
    sellerApprovalStatus: 'APPROVED',
    isEmailVerified: true,
    isPhoneVerified: true,
  });

  const seller2 = await User.create({
    name: 'Meera Nair',
    email: 'seller2@waynemart.com',
    phone: '9800000004',
    password: 'Password@123',
    role: 'SELLER',
    sellerApprovalStatus: 'APPROVED',
    isEmailVerified: true,
    isPhoneVerified: true,
  });

  const riderUser1 = await User.create({
    name: 'Rohan Verma',
    email: 'delivery@waynemart.com',
    phone: '9800000005',
    password: 'Password@123',
    role: 'DELIVERY_PARTNER',
    isEmailVerified: true,
    isPhoneVerified: true,
  });

  const riderUser2 = await User.create({
    name: 'Karthik Reddy',
    email: 'delivery2@waynemart.com',
    phone: '9800000006',
    password: 'Password@123',
    role: 'DELIVERY_PARTNER',
    isEmailVerified: true,
    isPhoneVerified: true,
  });

  const [storeRoastery, storeFreshHub, storeCarePharma] = await Store.create([
    {
      owner: seller1._id,
      storeType: 'DARK_STORE',
      name: 'WayneMart Atelier Fresh & Roast',
      slug: 'waynemart-atelier-fresh-indiranagar',
      description: 'Artisanal coffee brews, gourmet dairy, organic fruits & express pantry staples in 10 mins.',
      storeCategory: 'Multi-Category',
      ownerDetails: { fullName: seller1.name, phone: seller1.phone, email: seller1.email, mobileVerified: true, emailVerified: true },
      address: { line1: '100 Feet Road, Indiranagar', city: 'Bengaluru', state: 'Karnataka', pincode: '560038' },
      cityZone: blrInd._id,
      location: { type: 'Point', coordinates: [77.6408, 12.9784] },
      addressVerified: true,
      serviceRadiusKm: 12,
      prepTimeMinutes: 6,
      deliveryTimeMinutes: 11,
      minOrderValue: 99,
      status: 'ACTIVE',
      documents: { gstNumber: '29AABCS1234F1Z2', fssaiLicense: '11223344556677' },
      ratingAverage: 4.85,
      ratingCount: 312,
    },
    {
      owner: seller2._id,
      storeType: 'SELLER_STORE',
      name: 'Velvet Pantry & Bakehouse',
      slug: 'velvet-pantry-koramangala',
      description: 'Daily dairy, breads, eggs, snacks, beverages & frozen essentials.',
      storeCategory: 'Multi-Category',
      ownerDetails: { fullName: seller2.name, phone: seller2.phone, email: seller2.email, mobileVerified: true, emailVerified: true },
      address: { line1: '1st Cross, 5th Block Koramangala', city: 'Bengaluru', state: 'Karnataka', pincode: '560095' },
      cityZone: blrKor._id,
      location: { type: 'Point', coordinates: [77.6211, 12.9345] },
      addressVerified: true,
      serviceRadiusKm: 12,
      prepTimeMinutes: 8,
      deliveryTimeMinutes: 14,
      minOrderValue: 149,
      status: 'ACTIVE',
      documents: { gstNumber: '29AABCV9876K1Z9', fssaiLicense: '99887766554433' },
      ratingAverage: 4.72,
      ratingCount: 198,
    },
    {
      owner: seller1._id,
      storeType: 'SELLER_STORE',
      name: 'WayneMart Wellness & Care Apothecary',
      slug: 'waynemart-wellness-care-indiranagar',
      description: 'Personal care, cosmetics, baby care, hygiene & wellness essentials delivered in 13 mins.',
      storeCategory: 'Multi-Category',
      supportsMedicines: true,
      drugLicenseNumber: 'KA-BLR-DL-2026-8812',
      ownerDetails: { fullName: seller1.name, phone: seller1.phone, email: seller1.email, mobileVerified: true, emailVerified: true },
      address: { line1: 'CMH Road, Indiranagar', city: 'Bengaluru', state: 'Karnataka', pincode: '560038' },
      cityZone: blrInd._id,
      location: { type: 'Point', coordinates: [77.6388, 12.9789] },
      addressVerified: true,
      serviceRadiusKm: 12,
      prepTimeMinutes: 7,
      deliveryTimeMinutes: 13,
      minOrderValue: 99,
      status: 'ACTIVE',
      documents: { gstNumber: '29AABCS1234F1Z2' },
      ratingAverage: 4.9,
      ratingCount: 145,
    },
  ]);

  const [rider1, rider2] = await DeliveryPartner.create([
    {
      user: riderUser1._id,
      fullName: riderUser1.name,
      phone: riderUser1.phone,
      email: riderUser1.email,
      documents: { governmentIdType: 'AADHAAR', governmentIdNumberMasked: 'XXXX8912', drivingLicenceNumber: 'KA03-20210045123', verified: true },
      vehicleType: 'EV_SCOOTER',
      vehicleNumber: 'KA03EV2045',
      maxBatchCapacity: 3,
      status: 'ACTIVE',
      isOnline: true,
      gpsPermissionGranted: true,
      operatingZones: [blrInd._id, blrKor._id],
      currentLocation: { type: 'Point', coordinates: [77.6401, 12.9772] },
      locationUpdatedAt: new Date(),
      lastLocationAccuracy: 12,
      walletBalance: 640,
      totalEarnings: 14820,
      metrics: { completedDeliveries: 248, offeredCount: 260, acceptedCount: 250, rejectedCount: 10, ratingAverage: 4.91, ratingCount: 184, reliabilityScore: 98 },
    },
    {
      user: riderUser2._id,
      fullName: riderUser2.name,
      phone: riderUser2.phone,
      email: riderUser2.email,
      documents: { governmentIdType: 'AADHAAR', governmentIdNumberMasked: 'XXXX4421', drivingLicenceNumber: 'KA01-20200011223', verified: true },
      vehicleType: 'BIKE',
      vehicleNumber: 'KA01SW9921',
      maxBatchCapacity: 2,
      status: 'ACTIVE',
      isOnline: true,
      gpsPermissionGranted: true,
      operatingZones: [blrInd._id, blrKor._id],
      currentLocation: { type: 'Point', coordinates: [77.6231, 12.9362] },
      locationUpdatedAt: new Date(),
      lastLocationAccuracy: 12,
      walletBalance: 380,
      totalEarnings: 9410,
      metrics: { completedDeliveries: 152, offeredCount: 165, acceptedCount: 156, rejectedCount: 9, ratingAverage: 4.84, ratingCount: 112, reliabilityScore: 95 },
    },
  ]);

  await FleetVehicle.create([
    { vehicleNumber: 'KA03EV2045', vehicleType: 'EV_SCOOTER', assignedPartner: rider1._id, verificationStatus: 'VERIFIED', capacityKg: 30 },
    { vehicleNumber: 'KA01SW9921', vehicleType: 'BIKE', assignedPartner: rider2._id, verificationStatus: 'VERIFIED', capacityKg: 25 },
  ]);

  const catalogInputs = buildQuickCommerceCatalog({
    roasteryId: storeRoastery._id,
    freshHubId: storeFreshHub._id,
    wellnessHubId: storeCarePharma._id,
  });

  const globalProducts = await GlobalProduct.create(
    catalogInputs.slice(0, 6).map((p, idx) => ({
      name: p.name,
      slug: `${p.sku.toLowerCase()}-${idx}`,
      brand: p.brand,
      category: p.category,
      subcategory: p.subcategory,
      description: p.description,
      images: p.images,
      standardBarcode: `89010000${100 + idx}`,
    }))
  );

  const nowTs = new Date();
  const products = await Product.create(
    catalogInputs.map((item, idx) => ({
      ...item,
      approvalStatus: 'APPROVED',
      publicationStatus: 'PUBLISHED',
      isPublished: true,
      isAvailable: true,
      submittedAt: nowTs,
      approvedBy: adminUser._id,
      approvedAt: nowTs,
      moderationHistory: [
        {
          status: 'APPROVED',
          reason: 'Verified catalog seed item',
          actor: adminUser._id,
          actorRole: 'SUPER_ADMIN',
          at: nowTs,
        },
      ],
      globalProduct: globalProducts[idx]?.['_id'] || null,
    }))
  );

  // Link frequentlyBoughtWith across top items
  if (products.length >= 4) {
    await Product.findByIdAndUpdate(products[0]._id, { $set: { frequentlyBoughtWith: [products[2]._id, products[4]._id] } });
    await Product.findByIdAndUpdate(products[8]._id, { $set: { frequentlyBoughtWith: [products[0]._id, products[9]._id] } });
  }

  await Inventory.create(
    products.map((p) => ({
      store: p.store,
      product: p._id,
      sku: p.sku,
      quantityOnHand: p.availableStock,
      reorderLevel: p.minStockAlert,
      costPrice: Math.round(p.sellingPrice * 0.72),
    }))
  );

  await Warehouse.create({
    name: 'Indiranagar Micro-Fulfilment Dark Store #01',
    code: 'WH-BLR-IND01',
    linkedStore: storeRoastery._id,
    city: 'Bengaluru',
    address: '100ft Road, Indiranagar, Bengaluru',
    manager: seller1._id,
    capacityUnits: 25000,
    utilizedUnits: 8420,
    racks: [
      { rackCode: 'CHILL-A', shelves: ['S1', 'S2'], bins: ['CH-A1', 'CH-A2'] },
      { rackCode: 'PANTRY-B', shelves: ['S1', 'S2', 'S3'], bins: ['PB-101', 'PB-102'] },
    ],
    suppliers: [
      { name: 'Coorg Estate Roasters Pvt Ltd', phone: '9988776655', email: 'supply@coorgroast.in', gstin: '29AABCC1111D1Z5', leadTimeDays: 1 },
      { name: 'Sahyadri Fresh Organics', phone: '9988776644', email: 'orders@sahyadrifresh.in', gstin: '29AABCS2222E1Z8', leadTimeDays: 1 },
    ],
  });

  await Coupon.create([
    {
      code: 'WAYNEMART20',
      title: '20% OFF up to ₹150',
      description: 'Save 20% on quick commerce essentials above ₹249',
      discountType: 'PERCENTAGE',
      discountValue: 20,
      maxDiscountAmount: 150,
      minOrderValue: 249,
      validUntil: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    },
    {
      code: 'EXPRESS50',
      title: 'Flat ₹50 OFF',
      description: 'Flat ₹50 instant discount on orders above ₹199',
      discountType: 'FLAT',
      discountValue: 50,
      maxDiscountAmount: 50,
      minOrderValue: 199,
      validUntil: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    },
    {
      code: 'VIP100',
      title: '₹100 OFF for Premium',
      description: 'Exclusive ₹100 savings for WayneMart Premium members',
      discountType: 'FLAT',
      discountValue: 100,
      maxDiscountAmount: 100,
      minOrderValue: 399,
      membershipOnly: true,
      validUntil: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
    },
  ]);

  // Seed 2 realistic historical orders for immediate analytics & tracking preview
  const sampleOrder = await QuickOrder.create({
    orderNumber: 'SWY-904210',
    checkoutGroupId: 'GRP-SEED-001',
    customer: customerUser._id,
    store: storeRoastery._id,
    deliveryPartner: rider1._id,
    items: [
      {
        product: products[0]._id,
        name: products[0].name,
        sku: products[0].sku,
        image: products[0].images[0],
        variantLabel: products[0].unitLabel,
        quantity: 2,
        mrp: products[0].mrp,
        unitPrice: products[0].sellingPrice,
        gstPercent: 5,
        gstAmount: 15.71,
        lineTotal: 330,
      },
      {
        product: products[1]._id,
        name: products[1].name,
        sku: products[1].sku,
        image: products[1].images[0],
        variantLabel: products[1].unitLabel,
        quantity: 1,
        mrp: products[1].mrp,
        unitPrice: products[1].sellingPrice,
        gstPercent: 0,
        gstAmount: 0,
        lineTotal: 189,
      },
    ],
    deliveryAddress: {
      recipientName: customerUser.name,
      phone: customerUser.phone,
      line1: '42, 12th Main Road, HAL 2nd Stage',
      city: 'Bengaluru',
      pincode: '560038',
      location: { type: 'Point', coordinates: [77.6412, 12.9718] },
    },
    priceSnapshot: {
      itemSubtotal: 519,
      mrpTotal: 630,
      productSavings: 111,
      deliveryFee: 0,
      platformFee: 9,
      handlingFee: 5,
      gstTotal: 15.71,
      couponCode: 'EXPRESS50',
      couponDiscount: 50,
      walletUsed: 0,
      grandTotal: 483,
      commissionAmount: 62.28,
      sellerPayable: 456.72,
      deliveryFeeEarning: 38,
    },
    paymentMethod: 'RAZORPAY',
    paymentStatus: 'PAID',
    status: 'DELIVERED',
    fulfilmentStage: 'HANDOVER_DONE',
    dispatchStatus: 'ASSIGNED',
    pickupOtp: '4219',
    deliveryOtp: '8831',
    deliveredAt: new Date(Date.now() - 3600 * 1000),
    timeline: [
      { status: 'PLACED', note: 'Order placed', actorRole: 'CUSTOMER' },
      { status: 'ACCEPTED', note: 'Accepted by store', actorRole: 'SELLER' },
      { status: 'READY_FOR_PICKUP', note: 'Packed & staged', actorRole: 'SELLER' },
      { status: 'DELIVERED', note: 'Delivered in 11 mins', actorRole: 'DELIVERY_PARTNER' },
    ],
  });

  await FinancialLedger.create([
    {
      entryId: 'LDG-SEED-001',
      order: sampleOrder._id,
      store: storeRoastery._id,
      customer: customerUser._id,
      entryType: 'CUSTOMER_PAYMENT',
      direction: 'CREDIT',
      amount: 483,
      description: 'Seeded payment captured for SWY-904210',
    },
    {
      entryId: 'LDG-SEED-002',
      order: sampleOrder._id,
      entryType: 'PLATFORM_COMMISSION',
      direction: 'CREDIT',
      amount: 62.28,
      description: 'Commission for SWY-904210',
    },
    {
      entryId: 'LDG-SEED-003',
      order: sampleOrder._id,
      store: storeRoastery._id,
      entryType: 'SELLER_PAYABLE',
      direction: 'CREDIT',
      amount: 456.72,
      description: 'Seller payable for SWY-904210',
    },
  ]);

  await SupportTicket.create({
    ticketNumber: 'TKT-409120',
    createdBy: customerUser._id,
    creatorRole: 'CUSTOMER',
    relatedOrder: sampleOrder._id,
    relatedStore: storeRoastery._id,
    category: 'ORDER_ISSUE',
    priority: 'LOW',
    status: 'RESOLVED',
    subject: 'Requested eco-friendly paper bag preference',
    description: 'Please prioritize paper packaging on recurring morning cold brew deliveries.',
    resolutionSummary: 'Noted on store fulfilment instructions.',
    messages: [
      { sender: customerUser._id, senderRole: 'CUSTOMER', message: 'Please use paper bags where possible.' },
      { sender: adminUser._id, senderRole: 'SUPER_ADMIN', message: 'Updated store packaging note for your profile!' },
    ],
  });

  return { skipped: false, storesCount: 3, productsCount: products.length };
}

if (require.main === module) {
  if (process.platform === 'win32') {
    require('node:dns').setServers(['8.8.8.8', '8.8.4.4']);
  }
  connectDB()
    .then(() => seedIfEmpty({ forceReset: process.argv.includes('--reset') }))
    .then((res) => {
      console.log('[WayneMart Seed]', res);
      return disconnectDB();
    })
    .catch((err) => {
      console.error('[WayneMart Seed Error]', err);
      process.exit(1);
    });
}

module.exports = { seedIfEmpty };
