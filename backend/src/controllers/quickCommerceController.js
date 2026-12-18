const Store = require('../models/Store');
const Product = require('../models/Product');
const Review = require('../models/Review');
const CityZone = require('../models/CityZone');
const PlatformConfig = require('../models/PlatformConfig');
const { sendSuccess, sendError } = require('../views/apiResponseView');
const { parseOptionalCoordinates } = require('../services/addressValidationService');
const { haversineDistanceKm } = require('../services/pricingService');
const { PUBLIC_PRODUCT_FILTER, isProductPubliclyVisible, getActiveStoreIds } = require('../services/productVisibilityService');
const { cacheGet, cacheSet } = require('../config/redis');

const QUICK_CATEGORIES = [
  { id: 'Groceries', name: 'Groceries', tagline: 'Staples, rice, oils & grains', icon: 'wheat' },
  { id: 'Fruits & Vegetables', name: 'Fruits & Vegetables', tagline: 'Farm-fresh daily harvest', icon: 'apple' },
  { id: 'Dairy & Bakery', name: 'Dairy & Bakery', tagline: 'Morning milk, artisan breads & cheese', icon: 'milk' },
  { id: 'Snacks & Beverages', name: 'Snacks & Beverages', tagline: 'Cold brew, chips & refreshments', icon: 'coffee' },
  { id: 'Personal Care', name: 'Personal Care', tagline: 'Skin, bath & wellness essentials', icon: 'sparkles' },
  { id: 'Household Essentials', name: 'Household Essentials', tagline: 'Cleaners, paper & home care', icon: 'home' },
  { id: 'Medicines', name: 'Medicines', tagline: 'OTC care from licensed pharmacies', icon: 'pill' },
];

const LIST_PRODUCT_PROJECTION =
  'name brand sku slug category subCategory condition unitLabel images sellingPrice mrp discountPercent gstPercent availableStock minStockAlert isAvailable isOutOfStock isFeatured store ratingAverage ratingCount totalSold viewsCount variants expiryDate';

async function getCategories(_req, res) {
  res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  const cached = await cacheGet('categories:v1');
  if (cached) {
    return sendSuccess(res, { data: cached });
  }
  const cfg = await PlatformConfig.findOne({ key: 'GLOBAL' }).select('featureFlags.medicinesEnabled').lean();
  const medicinesEnabled = cfg?.featureFlags?.medicinesEnabled !== false;
  const list = medicinesEnabled ? QUICK_CATEGORIES : QUICK_CATEGORIES.filter((c) => c.id !== 'Medicines');
  await cacheSet('categories:v1', list, 60);
  return sendSuccess(res, { data: list });
}

async function getNearbyStores(req, res, next) {
  try {
    res.set('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    const validCoords = parseOptionalCoordinates(req.query.lat, req.query.lng);
    const radiusKm = Number(req.query.radiusKm ?? 15);
    const category = req.query.category || '';
    const city = req.query.city || '';

    const cacheKey = validCoords
      ? `nearby:${validCoords[1].toFixed(3)}:${validCoords[0].toFixed(3)}:${radiusKm}:${category}:${city}`
      : `nearby:browse:${category}:${city}`;
    const cached = await cacheGet(cacheKey);
    if (cached) {
      return sendSuccess(res, { data: cached });
    }

    const query = {
      status: 'ACTIVE',
    };
    if (validCoords) {
      query.location = {
        $nearSphere: {
          $geometry: { type: 'Point', coordinates: validCoords },
          $maxDistance: radiusKm * 1000,
        },
      };
    }
    if (category && category !== 'ALL') {
      query.$or = [{ storeCategory: category }, { storeCategory: 'Multi-Category' }];
    }
    if (city) {
      query['address.city'] = new RegExp(city, 'i');
    }

    const stores = await Store.find(query)
      .select('-bankDetails -documents.panNumber')
      .limit(20)
      .lean();

    const enriched = stores.map((store) => {
      const hasStoreCoords = Array.isArray(store.location?.coordinates) && store.location.coordinates.length === 2;
      if (!validCoords || !hasStoreCoords) {
        return {
          ...store,
          distanceKm: null,
          etaMinutes: store.deliveryTimeMinutes || store.prepTimeMinutes || 15,
          isServiceable: null,
        };
      }
      const distanceKm = haversineDistanceKm(validCoords, store.location.coordinates);
      const etaMinutes = Math.max(8, (store.prepTimeMinutes || 8) + Math.round(distanceKm * 2.5));
      const isServiceable = distanceKm <= (store.serviceRadiusKm || 8) + 2;
      return {
        ...store,
        distanceKm,
        etaMinutes,
        isServiceable,
      };
    });

    await cacheSet(cacheKey, enriched, 30);
    return sendSuccess(res, { data: enriched });
  } catch (err) {
    return next(err);
  }
}

async function getProducts(req, res, next) {
  try {
    const {
      storeId,
      category,
      search,
      inStockOnly,
      minPrice,
      maxPrice,
      sort = 'popular',
      page = 1,
      limit = 24,
    } = req.query;

    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(48, Math.max(1, Number(limit) || 24));
    const condition = req.query.condition || 'ALL';
    const cacheKey = `products:${storeId || 'all'}:${category || 'ALL'}:${
      search ? encodeURIComponent(search.trim().toLowerCase()) : ''
    }:${inStockOnly || ''}:${minPrice || ''}:${maxPrice || ''}:${condition}:${sort}:${pageNum}:${limitNum}`;

    res.set('Cache-Control', 'public, max-age=15, stale-while-revalidate=45');
    const cached = await cacheGet(cacheKey);
    if (cached) {
      return sendSuccess(res, cached);
    }

    const filter = { ...PUBLIC_PRODUCT_FILTER };
    if (storeId) {
      const storeActive = await Store.exists({ _id: storeId, status: 'ACTIVE', isPaused: false });
      if (!storeActive) {
        const emptyPayload = {
          data: [],
          meta: { total: 0, page: pageNum, limit: limitNum, totalPages: 0 },
        };
        await cacheSet(cacheKey, emptyPayload, 15);
        return sendSuccess(res, emptyPayload);
      }
      filter.store = storeId;
    } else {
      const activeStoreIds = await getActiveStoreIds();
      filter.store = { $in: activeStoreIds };
    }
    if (category && category !== 'ALL') filter.category = category;
    if (inStockOnly === 'true') filter.availableStock = { $gt: 0 };
    if (minPrice || maxPrice) {
      filter.sellingPrice = {};
      if (minPrice) filter.sellingPrice.$gte = Number(minPrice);
      if (maxPrice) filter.sellingPrice.$lte = Number(maxPrice);
    }

    if (search && search.trim()) {
      const tokens = search
        .trim()
        .toLowerCase()
        .replace(/under\s*₹?\d+/gi, '')
        .trim()
        .split(/\s+/)
        .filter((t) => t.length > 1);
      if (tokens.length) {
        filter.$or = [
          { name: { $regex: tokens.join('|'), $options: 'i' } },
          { brand: { $regex: tokens.join('|'), $options: 'i' } },
          { category: { $regex: tokens.join('|'), $options: 'i' } },
          { tags: { $in: tokens.map((t) => new RegExp(t, 'i')) } },
        ];
      }
      // Natural-language helper: e.g. "snacks under 100"
      const priceMatch = search.match(/under\s*₹?\s*(\d+)/i);
      if (priceMatch) {
        filter.sellingPrice = { ...(filter.sellingPrice || {}), $lte: Number(priceMatch[1]) };
      }
    }

    const sortMap = {
      popular: { totalSold: -1, ratingAverage: -1 },
      newest: { createdAt: -1 },
      price_asc: { sellingPrice: 1 },
      price_desc: { sellingPrice: -1 },
      discount: { discountPercent: -1 },
      rating: { ratingAverage: -1 },
    };
    if (condition !== 'ALL') {
      filter.condition = condition;
    }

    const skip = (pageNum - 1) * limitNum;
    const products = await Product.find(filter)
      .select(LIST_PRODUCT_PROJECTION)
      .populate('store', 'name slug deliveryTimeMinutes storeCategory address isPaused ratingAverage')
      .sort(sortMap[sort] || sortMap.popular)
      .skip(skip)
      .limit(limitNum)
      .lean();
    const total = skip === 0 && products.length < limitNum ? products.length : await Product.countDocuments(filter);

    const payload = {
      data: products,
      meta: { total, page: pageNum, limit: limitNum, totalPages: Math.ceil(total / limitNum) },
    };
    await cacheSet(cacheKey, payload, 20);
    return sendSuccess(res, payload);
  } catch (err) {
    return next(err);
  }
}

async function getProductDetails(req, res, next) {
  try {
    res.set('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    const detailCacheKey = `product:${req.params.id}`;
    const cachedDetail = await cacheGet(detailCacheKey);
    if (cachedDetail) {
      Product.updateOne({ _id: req.params.id }, { $inc: { viewsCount: 1 } }).catch(() => {});
      return sendSuccess(res, { data: cachedDetail });
    }

    const product = await Product.findById(req.params.id)
      .populate('store', 'name slug address deliveryTimeMinutes prepTimeMinutes ratingAverage isPaused status minOrderValue')
      .populate('frequentlyBoughtWith', 'name images sellingPrice mrp unitLabel availableStock store approvalStatus publicationStatus isPublished isAvailable')
      .lean();

    if (!isProductPubliclyVisible(product, product?.store)) {
      return sendError(res, { status: 404, message: 'Product is not available or pending Admin approval', code: 'PRODUCT_NOT_FOUND' });
    }

    Product.updateOne({ _id: product._id }, { $inc: { viewsCount: 1 } }).catch(() => {});
    product.viewsCount = (product.viewsCount || 0) + 1;

    const activeStoreIds = await getActiveStoreIds();
    const publicFrequentlyBought = (product.frequentlyBoughtWith || []).filter((item) =>
      isProductPubliclyVisible(item)
    );
    product.frequentlyBoughtWith = publicFrequentlyBought;

    const [reviews, recommendations, sameProductOtherSellers] = await Promise.all([
      Review.find({ product: product._id }).populate('customer', 'name').sort({ createdAt: -1 }).limit(10).lean(),
      Product.find({
        category: product.category,
        _id: { $ne: product._id },
        store: { $in: activeStoreIds },
        ...PUBLIC_PRODUCT_FILTER,
        availableStock: { $gt: 0 },
      })
        .select(LIST_PRODUCT_PROJECTION)
        .populate('store', 'name deliveryTimeMinutes')
        .limit(6)
        .lean(),
      product.globalProduct
        ? Product.find({
            globalProduct: product.globalProduct,
            _id: { $ne: product._id },
            store: { $in: activeStoreIds },
            ...PUBLIC_PRODUCT_FILTER,
          })
            .select(LIST_PRODUCT_PROJECTION)
            .populate('store', 'name deliveryTimeMinutes')
            .lean()
        : [],
    ]);

    const detailData = {
      product,
      reviews,
      outOfStockOrSimilarRecommendations: recommendations,
      otherSellerListings: sameProductOtherSellers,
    };
    await cacheSet(detailCacheKey, detailData, 20);
    return sendSuccess(res, { data: detailData });
  } catch (err) {
    return next(err);
  }
}

async function getServiceableZones(_req, res, next) {
  try {
    res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    const cached = await cacheGet('zones:active:v1');
    if (cached) {
      return sendSuccess(res, { data: cached });
    }
    const zones = await CityZone.find({ isActive: true }).sort({ city: 1 }).lean();
    await cacheSet('zones:active:v1', zones, 60);
    return sendSuccess(res, { data: zones });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getCategories,
  getNearbyStores,
  getProducts,
  getProductDetails,
  getServiceableZones,
};
