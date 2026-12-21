const dns = require('node:dns');
const { connectDB, disconnectDB } = require('../config/db');
const Store = require('../models/Store');
const User = require('../models/User');
const Product = require('../models/Product');
const GlobalProduct = require('../models/GlobalProduct');
const Inventory = require('../models/Inventory');
const { invalidateCatalogCaches, cacheDel } = require('../config/redis');
const { buildQuickCommerceCatalog } = require('../seed/quickCommerceCatalog');

if (process.platform === 'win32') {
  dns.setServers(['8.8.8.8', '8.8.4.4']);
}

async function syncQuickCommerceCatalog() {
  await connectDB();
  try {
    let activeStores = await Store.find({ status: 'ACTIVE' }).sort({ createdAt: 1 }).lean();
    if (!activeStores.length) {
      activeStores = await Store.find({}).sort({ createdAt: 1 }).lean();
    }
    if (!activeStores.length) {
      throw new Error('No Store records exist in database yet. Start server once or run seedIfEmpty first.');
    }

    const adminUser =
      (await User.findOne({ role: { $in: ['SUPER_ADMIN', 'ADMIN'] } }).sort({ createdAt: 1 }).lean()) ||
      (await User.findOne({}).lean());

    const roastery = activeStores[0];
    const freshHub = activeStores[1] || activeStores[0];
    const wellnessHub = activeStores[2] || activeStores[0];

    // Ensure main storefront hubs accept filtering across all 25 Quick Commerce categories
    await Store.updateMany(
      { _id: { $in: [roastery._id, freshHub._id, wellnessHub._id] } },
      { $set: { storeCategory: 'Multi-Category' } }
    );

    const catalogInputs = buildQuickCommerceCatalog({
      roasteryId: roastery._id,
      freshHubId: freshHub._id,
      wellnessHubId: wellnessHub._id,
    });

    // Replace previous catalog products cleanly while preserving users, stores, riders, zones & orders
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
            reason: 'Quick Commerce 25-category catalog sync',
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

    await Promise.all([
      invalidateCatalogCaches().catch(() => {}),
      cacheDel('categories:v1').catch(() => {}),
      cacheDel('categories:v2').catch(() => {}),
    ]);

    const distinctCats = new Set(products.map((p) => p.category));
    console.log(
      `[Catalog Sync] Replaced catalog with ${products.length} published products across ${distinctCats.size} categories.`
    );
    return { productsCount: products.length, categoriesCount: distinctCats.size };
  } finally {
    await disconnectDB();
  }
}

syncQuickCommerceCatalog().catch((err) => {
  console.error('[Catalog Sync Error]', err.message);
  process.exit(1);
});
