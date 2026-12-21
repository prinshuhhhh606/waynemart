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
      description: 'Sourdough loaves, cold-pressed juices, premium snacks & household essentials.',
      storeCategory: 'Dairy & Bakery',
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
      description: 'Licensed OTC wellness, personal care & daily hygiene delivered discreetly in 15 mins.',
      storeCategory: 'Medicines',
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

  const catalogInputs = [
    // Store 1: Atelier Fresh & Roast
    {
      store: storeRoastery._id,
      name: 'Single Origin Arabica Cold Brew Reserve',
      brand: 'Makiavelix Roasters',
      category: 'Snacks & Beverages',
      subcategory: 'Artisan Coffee',
      description: 'Slow-steeped Chikmagalur Arabica cold brew with cocoa and caramel notes.',
      images: ['https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=800&q=80', 'https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=800&q=80'],
      sellingPrice: 165,
      mrp: 195,
      sku: 'SWY-CB-001',
      unitLabel: '330 ml',
      availableStock: 42,
      minStockAlert: 10,
      totalSold: 185,
      tags: ['coffee', 'cold brew', 'drinks', 'mocha'],
    },
    {
      store: storeRoastery._id,
      name: 'Organic Hass Avocados (Pack of 2)',
      brand: 'WayneMart Farms',
      category: 'Fruits & Vegetables',
      subcategory: 'Exotic Fruits',
      description: 'Ready-to-eat buttery Hass avocados handpicked from Coorg orchards.',
      images: ['https://images.unsplash.com/photo-1523049673857-eb18f1d7b578?auto=format&fit=crop&w=800&q=80'],
      sellingPrice: 189,
      mrp: 240,
      sku: 'SWY-FV-002',
      unitLabel: '2 pcs (~360g)',
      availableStock: 26,
      minStockAlert: 8,
      totalSold: 210,
      tags: ['avocado', 'fruits', 'organic', 'fresh'],
    },
    {
      store: storeRoastery._id,
      name: 'Farm-Fresh A2 Gir Cow Milk',
      brand: 'Veda Dairy',
      category: 'Dairy & Bakery',
      subcategory: 'Fresh Milk',
      description: 'Unprocessed A2 milk delivered chilled in glass bottles within hours of milking.',
      images: ['https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=800&q=80'],
      sellingPrice: 95,
      mrp: 110,
      sku: 'SWY-DB-003',
      unitLabel: '1 Litre',
      availableStock: 35,
      minStockAlert: 10,
      expiryDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000),
      totalSold: 340,
      tags: ['milk', 'dairy', 'a2', 'morning'],
    },
    {
      store: storeRoastery._id,
      name: 'Aged Basmati Royal Grain Rice',
      brand: 'Heritage Harvest',
      category: 'Groceries',
      subcategory: 'Rice & Grains',
      description: '24-month aged extra-long-grain Himalayan basmati rice.',
      images: ['https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=800&q=80'],
      sellingPrice: 289,
      mrp: 350,
      sku: 'SWY-GR-004',
      unitLabel: '2 kg',
      variants: [
        { label: '1 kg', weightGrams: 1000, sku: 'SWY-GR-004-1K', mrp: 185, sellingPrice: 149, stock: 25 },
        { label: '2 kg', weightGrams: 2000, sku: 'SWY-GR-004-2K', mrp: 350, sellingPrice: 289, stock: 30 },
      ],
      availableStock: 55,
      minStockAlert: 12,
      totalSold: 142,
      tags: ['rice', 'basmati', 'groceries', 'staples'],
    },
    {
      store: storeRoastery._id,
      name: 'Fresh Strawberries & Blueberries Duo',
      brand: 'Mahabaleshwar Select',
      category: 'Fruits & Vegetables',
      subcategory: 'Fresh Berries',
      description: 'Crisp antioxidant-rich berries packed fresh every dawn.',
      images: ['https://images.unsplash.com/photo-1464965911861-746a04b4bca6?auto=format&fit=crop&w=800&q=80'],
      sellingPrice: 215,
      mrp: 265,
      sku: 'SWY-FV-005',
      unitLabel: '250 g',
      availableStock: 6, // intentionally low stock for alert testing!
      minStockAlert: 10,
      expiryDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
      totalSold: 190,
      tags: ['berries', 'strawberry', 'fruits'],
    },
    {
      store: storeRoastery._id,
      name: 'Cold-Pressed Extra Virgin Olive Oil',
      brand: 'Solis Mediterranean',
      category: 'Groceries',
      subcategory: 'Cooking Oils',
      description: 'First-press cold-extracted olive oil ideal for salads and sautéing.',
      images: ['https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=800&q=80'],
      sellingPrice: 549,
      mrp: 699,
      sku: 'SWY-GR-006',
      unitLabel: '500 ml',
      availableStock: 22,
      minStockAlert: 6,
      totalSold: 98,
      tags: ['oil', 'olive oil', 'groceries'],
    },
    {
      store: storeRoastery._id,
      name: 'Himalayan Pink Rock Salt & Black Pepper Mill Set',
      brand: 'WayneMart Pantry',
      category: 'Groceries',
      subcategory: 'Spices',
      description: 'Coarse mineral-rich pink salt paired with Tellicherry peppercorns.',
      images: ['https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&q=80'],
      sellingPrice: 179,
      mrp: 220,
      sku: 'SWY-GR-007',
      unitLabel: '2 x 100 g',
      availableStock: 31,
      minStockAlert: 8,
      totalSold: 84,
      tags: ['salt', 'spices', 'groceries'],
    },
    {
      store: storeRoastery._id,
      name: 'Botanical Eucalyptus Surface Mist & Cleaner',
      brand: 'PureNest',
      category: 'Household Essentials',
      subcategory: 'Surface Care',
      description: 'Plant-derived disinfectant spray safe for kitchen counters and marble.',
      images: ['https://images.unsplash.com/photo-1585421514738-01798e348b17?auto=format&fit=crop&w=800&q=80'],
      sellingPrice: 199,
      mrp: 249,
      sku: 'SWY-HE-008',
      unitLabel: '500 ml',
      availableStock: 29,
      minStockAlert: 8,
      totalSold: 112,
      tags: ['cleaner', 'household', 'spray'],
    },
    // Store 2: Velvet Pantry & Bakehouse
    {
      store: storeFreshHub._id,
      name: 'French Butter Croissant & Pain au Chocolat Box',
      brand: 'Velvet Bakehouse',
      category: 'Dairy & Bakery',
      subcategory: 'Artisan Pastries',
      description: '27-layer laminated croissants baked with Normandy cultured butter.',
      images: ['https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=800&q=80'],
      sellingPrice: 245,
      mrp: 290,
      sku: 'VLV-DB-101',
      unitLabel: 'Box of 4',
      availableStock: 18,
      minStockAlert: 5,
      totalSold: 276,
      tags: ['croissant', 'bakery', 'pastry', 'breakfast'],
    },
    {
      store: storeFreshHub._id,
      name: 'Dark Chocolate Hazelnut Espresso Gelato',
      brand: 'Velvet Creamery',
      category: 'Snacks & Beverages',
      subcategory: 'Ice Creams',
      description: '70% Belgian dark chocolate infused with roasted espresso & Piedmont hazelnuts.',
      images: ['https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=800&q=80'],
      sellingPrice: 320,
      mrp: 380,
      sku: 'VLV-SB-102',
      unitLabel: '500 ml Tub',
      availableStock: 20,
      minStockAlert: 5,
      totalSold: 195,
      tags: ['gelato', 'chocolate', 'snacks', 'dessert'],
    },
    {
      store: storeFreshHub._id,
      name: 'Country Sourdough Boule Loaf',
      brand: 'Velvet Bakehouse',
      category: 'Dairy & Bakery',
      subcategory: 'Artisan Bread',
      description: '36-hour naturally fermented rustic sourdough with blistered crust.',
      images: ['https://images.unsplash.com/photo-1585478259715-876acc5be8eb?auto=format&fit=crop&w=800&q=80'],
      sellingPrice: 149,
      mrp: 175,
      sku: 'VLV-DB-103',
      unitLabel: '450 g',
      availableStock: 24,
      minStockAlert: 6,
      totalSold: 164,
      tags: ['sourdough', 'bread', 'bakery'],
    },
    {
      store: storeFreshHub._id,
      name: 'Sea Salt Truffle Kettle Chips',
      brand: 'Crisp Atelier',
      category: 'Snacks & Beverages',
      subcategory: 'Gourmet Chips',
      description: 'Hand-cooked kettle potato crisps dusted with black truffle oil & sea salt.',
      images: ['https://images.unsplash.com/photo-1566478989037-eec170784d0b?auto=format&fit=crop&w=800&q=80'],
      sellingPrice: 89,
      mrp: 110,
      sku: 'VLV-SB-104',
      unitLabel: '120 g',
      availableStock: 45,
      minStockAlert: 10,
      totalSold: 230,
      tags: ['chips', 'snacks', 'truffle'],
    },
    // Store 3: Wellness & Care Apothecary
    {
      store: storeCarePharma._id,
      name: 'Niacinamide + Hyaluronic Hydrating Serum',
      brand: 'Velvet Botanics',
      category: 'Personal Care',
      subcategory: 'Skincare',
      description: '10% Niacinamide barrier repair serum for glass-skin hydration.',
      images: ['https://images.unsplash.com/photo-1620916566398-39f1143ab7be?auto=format&fit=crop&w=800&q=80'],
      sellingPrice: 499,
      mrp: 649,
      sku: 'APTH-PC-201',
      unitLabel: '30 ml',
      availableStock: 30,
      minStockAlert: 8,
      totalSold: 140,
      tags: ['serum', 'skincare', 'personal care'],
    },
    {
      store: storeCarePharma._id,
      name: 'Cedarwood & Amber Hand Wash',
      brand: 'Noir Botanics',
      category: 'Personal Care',
      subcategory: 'Bath & Body',
      description: 'Sulfate-free botanical hand wash with cedarwood & warm amber.',
      images: ['https://images.unsplash.com/photo-1556228720-195a672e8a03?auto=format&fit=crop&w=800&q=80'],
      sellingPrice: 249,
      mrp: 299,
      sku: 'APTH-PC-202',
      unitLabel: '300 ml',
      availableStock: 28,
      minStockAlert: 8,
      totalSold: 88,
      tags: ['hand wash', 'personal care'],
    },
    {
      store: storeCarePharma._id,
      name: 'Electrolyte Hydration ORS + Vitamin C Sachets',
      brand: 'CareFirst OTC',
      category: 'Medicines',
      subcategory: 'Hydration & Immunity',
      description: 'WHO-formula oral rehydration electrolytes with zinc and vitamin C (Pack of 10).',
      images: ['https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=800&q=80'],
      sellingPrice: 140,
      mrp: 160,
      sku: 'APTH-MD-203',
      unitLabel: '10 Sachets',
      availableStock: 60,
      minStockAlert: 15,
      expiryDate: new Date(Date.now() + 240 * 24 * 60 * 60 * 1000),
      totalSold: 175,
      tags: ['ors', 'hydration', 'medicines', 'otc'],
    },
    {
      store: storeCarePharma._id,
      name: 'Digital Rapid Infrared Thermometer',
      brand: 'CareFirst OTC',
      category: 'Medicines',
      subcategory: 'First Aid & Devices',
      description: '1-second contactless fever reading with backlit OLED display.',
      images: ['https://images.unsplash.com/photo-1583947215259-38e31be8751f?auto=format&fit=crop&w=800&q=80'],
      sellingPrice: 899,
      mrp: 1299,
      sku: 'APTH-MD-204',
      unitLabel: '1 Device',
      availableStock: 14,
      minStockAlert: 4,
      totalSold: 62,
      tags: ['thermometer', 'medicines', 'care'],
    },
  ];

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
