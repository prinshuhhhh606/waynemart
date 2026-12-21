const dns = require('node:dns');
const fs = require('node:fs');
const path = require('node:path');
const { connectDB, disconnectDB } = require('../config/db');
const CityZone = require('../models/CityZone');
const CityLaunch = require('../models/CityLaunch');
const Store = require('../models/Store');
const User = require('../models/User');
const Product = require('../models/Product');
const GlobalProduct = require('../models/GlobalProduct');
const Inventory = require('../models/Inventory');
const { invalidateCatalogCaches, cacheDel } = require('../config/redis');
const { buildQuickCommerceCatalog } = require('../seed/quickCommerceCatalog');
const { QUICK_CATEGORIES } = require('../controllers/quickCommerceController');
const { addProductAvailability } = require('../services/productVisibilityService');

if (process.platform === 'win32') {
  dns.setServers(['8.8.8.8', '8.8.4.4']);
}

const PRINCE_SELLER = {
  name: 'Prince Rathore',
  email: 'pr452935@gmail.com',
  defaultPassword: 'Password@123',
  preferredPhone: '9826045293',
};

async function ensureUniqueSellerPhone(preferredPhone) {
  const taken = await User.findOne({ phone: preferredPhone }).select('_id email').lean();
  if (!taken || taken.email === PRINCE_SELLER.email) return preferredPhone;
  for (let i = 0; i < 10; i++) {
    const candidate = `98260452${String(94 + i).slice(-2)}`;
    const exists = await User.findOne({ phone: candidate }).select('_id').lean();
    if (!exists) return candidate;
  }
  return `9826${String(Date.now()).slice(-6)}`;
}

async function ensurePrinceRathoreStore() {
  const adminUser =
    (await User.findOne({ role: { $in: ['SUPER_ADMIN', 'ADMIN'] } }).sort({ createdAt: 1 }).lean()) ||
    (await User.findOne({}).lean());

  let zone =
    (await CityZone.findOne({ zoneCode: 'BLR-IND', isActive: true })) ||
    (await CityZone.findOne({ isActive: true }).sort({ createdAt: 1 }));

  if (!zone) {
    zone = await CityZone.create({
      city: 'Bengaluru',
      state: 'Karnataka',
      zoneName: 'Indiranagar 100ft Cluster',
      zoneCode: 'BLR-IND',
      pincodes: ['560038', '560008', '560075'],
      center: { type: 'Point', coordinates: [77.6408, 12.9784] },
      radiusKm: 10,
      pricingRules: { baseDeliveryFee: 25, perKmFee: 5, freeDeliveryMinOrder: 499, handlingFee: 5, platformFee: 9 },
      isActive: true,
    });
  }

  const cityKey = `${String(zone.city).trim().toLowerCase()}|${String(zone.state || 'Karnataka').trim().toLowerCase()}`;
  await CityLaunch.updateOne(
    { cityKey },
    {
      $set: {
        city: zone.city,
        state: zone.state || 'Karnataka',
        cityKey,
        isQuickCommerceActive: true,
        maxDeliveryRadiusKm: Math.max(10, Number(zone.radiusKm || 10)),
      },
    },
    { upsert: true }
  );

  let createdNewUser = false;
  let princeUser = await User.findOne({ email: PRINCE_SELLER.email });
  if (!princeUser) {
    const uniquePhone = await ensureUniqueSellerPhone(PRINCE_SELLER.preferredPhone);
    princeUser = await User.create({
      name: PRINCE_SELLER.name,
      email: PRINCE_SELLER.email,
      phone: uniquePhone,
      password: PRINCE_SELLER.defaultPassword,
      role: 'SELLER',
      sellerApprovalStatus: 'APPROVED',
      isActive: true,
      isEmailVerified: true,
      isPhoneVerified: true,
    });
    createdNewUser = true;
  } else {
    princeUser.name = PRINCE_SELLER.name;
    princeUser.role = 'SELLER';
    princeUser.sellerApprovalStatus = 'APPROVED';
    princeUser.isActive = true;
    princeUser.isEmailVerified = true;
    princeUser.isPhoneVerified = true;
    await princeUser.save();
  }

  const zoneCoords =
    Array.isArray(zone.center?.coordinates) && zone.center.coordinates.length === 2
      ? zone.center.coordinates
      : [77.6408, 12.9784];

  let princeStore =
    (await Store.findOne({ owner: princeUser._id })) ||
    (await Store.findOne({ slug: 'waynemart-prince-rathore-hub' }));

  if (!princeStore) {
    princeStore = await Store.create({
      owner: princeUser._id,
      storeType: 'SELLER_STORE',
      name: "Prince Rathore's WayneMart Superstore",
      slug: 'waynemart-prince-rathore-hub',
      description: 'Complete 25-category Quick Commerce dark store & neighbourhood express hub.',
      storeCategory: 'Multi-Category',
      ownerDetails: {
        fullName: PRINCE_SELLER.name,
        phone: princeUser.phone,
        email: PRINCE_SELLER.email,
        mobileVerified: true,
        emailVerified: true,
      },
      address: {
        line1: '100 Feet Road, HAL 2nd Stage, Indiranagar',
        city: zone.city,
        state: zone.state || 'Karnataka',
        pincode: zone.pincodes?.[0] || '560038',
      },
      cityZone: zone._id,
      location: { type: 'Point', coordinates: zoneCoords },
      addressVerified: true,
      serviceRadiusKm: 12,
      prepTimeMinutes: 6,
      deliveryTimeMinutes: 12,
      minOrderValue: 49,
      supportsMedicines: true,
      isPaused: false,
      status: 'ACTIVE',
      ratingAverage: 4.9,
      ratingCount: 420,
    });
  } else {
    princeStore.owner = princeUser._id;
    princeStore.storeCategory = 'Multi-Category';
    princeStore.status = 'ACTIVE';
    princeStore.isPaused = false;
    princeStore.supportsMedicines = true;
    princeStore.addressVerified = true;
    princeStore.cityZone = princeStore.cityZone || zone._id;
    if (!Array.isArray(princeStore.location?.coordinates) || princeStore.location.coordinates.length !== 2) {
      princeStore.location = { type: 'Point', coordinates: zoneCoords };
    }
    await princeStore.save();
  }

  return { adminUser, princeUser, princeStore, zone, createdNewUser };
}

async function syncQuickCommerceCatalog() {
  await connectDB();
  try {
    const { adminUser, princeUser, princeStore, createdNewUser } = await ensurePrinceRathoreStore();

    // Ensure all 250 Quick Commerce catalog items belong to Prince Rathore's approved active store
    const catalogInputs = buildQuickCommerceCatalog({
      primaryStoreId: princeStore._id,
    });

    await Promise.all([
      Inventory.deleteMany({}),
      GlobalProduct.deleteMany({}),
      Product.deleteMany({}),
    ]);

    const nowTs = new Date();
    const globalDocs = await GlobalProduct.create(
      catalogInputs.map((item, idx) => ({
        name: item.name,
        slug: `${item.sku.toLowerCase()}-${idx + 1}`,
        brand: item.brand,
        category: item.category,
        subcategory: item.subcategory,
        description: item.description,
        images: item.images,
        standardBarcode: `8902026${String(idx + 1).padStart(5, '0')}`,
      }))
    );

    const products = await Product.create(
      catalogInputs.map((item, idx) => ({
        ...item,
        approvalStatus: 'APPROVED',
        publicationStatus: 'PUBLISHED',
        isPublished: true,
        isAvailable: true,
        submittedAt: nowTs,
        approvedBy: adminUser?._id || null,
        approvedAt: nowTs,
        moderationHistory: [
          {
            status: 'APPROVED',
            reason: 'Quick Commerce 25-category (250 products) catalog sync for Prince Rathore',
            actor: adminUser?._id || null,
            actorRole: adminUser?.role || 'SUPER_ADMIN',
            at: nowTs,
          },
        ],
        globalProduct: globalDocs[idx]?._id || null,
      }))
    );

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

    // Export static SWR bootstrap snapshot (top 16 popular products + 25 categories) for 0ms customer paint
    const top16 = await Product.find({ store: princeStore._id, isPublished: true, isDeleted: { $ne: true } })
      .populate({
        path: 'store',
        select: 'name slug deliveryTimeMinutes storeCategory address isPaused status ratingAverage',
      })
      .sort({ totalSold: -1, ratingAverage: -1 })
      .limit(16)
      .lean();

    const bootstrapPayload = {
      generatedAt: nowTs.toISOString(),
      categories: QUICK_CATEGORIES,
      catalog: {
        items: top16.map((p) => addProductAvailability(p, p.store)),
        total: products.length,
        totalPages: Math.ceil(products.length / 16),
      },
    };
    const bootstrapOutPath = path.resolve(__dirname, '../../../frontend/customer/src/lib/bootstrapCatalog.json');
    fs.writeFileSync(bootstrapOutPath, JSON.stringify(bootstrapPayload, null, 2), 'utf8');

    await Promise.all([
      invalidateCatalogCaches().catch(() => {}),
      cacheDel('categories:v1').catch(() => {}),
      cacheDel('categories:v2').catch(() => {}),
      cacheDel('categories:v3').catch(() => {}),
      cacheDel('products:all:ALL:::::::ALL:popular:1:16').catch(() => {}),
    ]);

    const distinctCats = new Set(products.map((p) => p.category));
    console.log(
      `[Catalog Sync] Synced ${products.length} published products across ${distinctCats.size} categories for Seller ${princeUser.name} (${princeUser.email}, passwordCreated=${createdNewUser ? 'Password@123' : 'UNCHANGED'}, store=${princeStore.name}).`
    );
    return {
      productsCount: products.length,
      categoriesCount: distinctCats.size,
      sellerEmail: princeUser.email,
      storeId: String(princeStore._id),
      bootstrapOutPath,
    };
  } finally {
    await disconnectDB();
  }
}

syncQuickCommerceCatalog().catch((err) => {
  console.error('[Catalog Sync Error]', err);
  process.exit(1);
});
