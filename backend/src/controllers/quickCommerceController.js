const Store = require('../models/Store');
const Product = require('../models/Product');
const Review = require('../models/Review');
const CityZone = require('../models/CityZone');
const PlatformConfig = require('../models/PlatformConfig');
const { sendSuccess, sendError } = require('../views/apiResponseView');
const { parseOptionalCoordinates } = require('../services/addressValidationService');
const { haversineDistanceKm } = require('../services/pricingService');
const { PUBLIC_PRODUCT_FILTER, isProductPubliclyVisible, addProductAvailability, getPublicStoreIds } = require('../services/productVisibilityService');
const { cacheGet, cacheSet } = require('../config/redis');
const { getCustomerDeliveryCoverage, getStoreDeliveryCoverage } = require('../services/cityLaunchService');
const { computeRouteStats } = require('../services/trackingService');

const QUICK_CATEGORIES = [
  { id: 'Fruits & Vegetables', name: 'Fruits & Vegetables', tagline: 'Fresh apples, bananas & daily farm harvest', icon: 'apple' },
  { id: 'Dairy, Bread & Eggs', name: 'Dairy, Bread & Eggs', tagline: 'Morning milk, brown bread & farm eggs', icon: 'milk' },
  { id: 'Atta, Rice & Dal', name: 'Atta, Rice & Dal', tagline: 'Whole wheat atta, aged basmati & dals', icon: 'wheat' },
  { id: 'Masala & Cooking Essentials', name: 'Masala & Cooking Essentials', tagline: 'Spices, haldi, iodised salt & pantry basics', icon: 'flame' },
  { id: 'Snacks & Munchies', name: 'Snacks & Munchies', tagline: 'Chips, namkeen & crunchy bites', icon: 'popcorn' },
  { id: 'Biscuits, Chocolates & Sweets', name: 'Biscuits, Chocolates & Sweets', tagline: 'Tea biscuits, chocolates & sweet treats', icon: 'cookie' },
  { id: 'Cold Drinks & Beverages', name: 'Cold Drinks & Beverages', tagline: 'Chilled colas, fizz & fruit juices', icon: 'cup-soda' },
  { id: 'Breakfast & Instant Food', name: 'Breakfast & Instant Food', tagline: 'Noodles, corn flakes & rolled oats', icon: 'utensils-crossed' },
  { id: 'Personal Care', name: 'Personal Care', tagline: 'Soap bars, hair wash & oral care', icon: 'sparkles' },
  { id: 'Beauty & Cosmetics', name: 'Beauty & Cosmetics', tagline: 'Lipstick, kajal & daily skin care', icon: 'palette' },
  { id: 'Baby Care & Kids', name: 'Baby Care & Kids', tagline: 'Diapers, baby lotion & gentle wipes', icon: 'baby' },
  { id: 'Cleaning & Household', name: 'Cleaning & Household', tagline: 'Detergents, toilet & floor disinfectants', icon: 'spray-can' },
  { id: 'Home & Kitchen', name: 'Home & Kitchen', tagline: 'Bottles, containers & cookware', icon: 'cooking-pot' },
  { id: 'Pooja & Religious', name: 'Pooja & Religious', tagline: 'Agarbatti, camphor & prayer essentials', icon: 'sun' },
  { id: 'Stationery & Office', name: 'Stationery & Office', tagline: 'Notebooks, pens & office supplies', icon: 'book-open' },
  { id: 'Electronics & Accessories', name: 'Electronics & Accessories', tagline: 'Earphones, fast chargers & power banks', icon: 'headphones' },
  { id: 'Health & Wellness', name: 'Health & Wellness', tagline: 'Thermometers, ORS & first aid kits', icon: 'heart-pulse' },
  { id: 'Pet Supplies', name: 'Pet Supplies', tagline: 'Dog food, cat meals & pet litter', icon: 'paw-print' },
  { id: 'Meat, Fish & Seafood', name: 'Meat, Fish & Seafood', tagline: 'Fresh curry-cut chicken, rohu & prawns', icon: 'drumstick' },
  { id: 'Frozen Foods', name: 'Frozen Foods', tagline: 'Crispy fries, green peas & veg momos', icon: 'snowflake' },
  { id: 'Clothing & Fashion', name: 'Clothing & Fashion', tagline: 'Cotton tees, leggings & everyday socks', icon: 'shirt' },
  { id: 'Home Improvement & Hardware', name: 'Home Improvement & Hardware', tagline: 'LED bulbs, tools & extension boards', icon: 'lightbulb' },
  { id: 'Sports & Fitness', name: 'Sports & Fitness', tagline: 'Yoga mats, resistance bands & jump ropes', icon: 'dumbbell' },
  { id: 'Toys & Games', name: 'Toys & Games', tagline: 'Building blocks, RC cars & soft plush toys', icon: 'gamepad-2' },
  { id: 'Automobile Essentials', name: 'Automobile Essentials', tagline: 'Air fresheners, cloths & bike phone mounts', icon: 'car' },
];

const LIST_PRODUCT_PROJECTION =
  'name brand sku slug category subCategory condition unitLabel images sellingPrice mrp discountPercent gstPercent availableStock minStockAlert isAvailable isOutOfStock isFeatured store ratingAverage ratingCount totalSold viewsCount variants expiryDate approvalStatus publicationStatus isPublished isDeleted';

async function getCategories(_req, res) {
  res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  const cached = await cacheGet('categories:v2');
  if (cached) {
    return sendSuccess(res, { data: cached });
  }
  const cfg = await PlatformConfig.findOne({ key: 'GLOBAL' }).select('featureFlags.medicinesEnabled').lean();
  const medicinesEnabled = cfg?.featureFlags?.medicinesEnabled !== false;
  const list = medicinesEnabled ? QUICK_CATEGORIES : QUICK_CATEGORIES.filter((c) => c.id !== 'Medicines');
  await cacheSet('categories:v2', list, 60);
  return sendSuccess(res, { data: list });
}

async function getNearbyStores(req, res, next) {
  try {
    res.set('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    const validCoords = parseOptionalCoordinates(req.query.lat, req.query.lng);
    if (!validCoords) return sendError(res, { status: 400, message: 'Choose your delivery location on the map or enable GPS to find deliverable stores.', code: 'CUSTOMER_GPS_REQUIRED' });
    const category = req.query.category || '';
    const city = req.query.city || '';
    const { launch, zone: customerZone } = await getCustomerDeliveryCoverage({ coordinates: validCoords, city, state: req.query.state || '' });

    const radiusKm = Number(launch.maxDeliveryRadiusKm || 10);
    const cacheKey = `nearby:${validCoords[1].toFixed(3)}:${validCoords[0].toFixed(3)}:${radiusKm}:${category}:${launch._id}:${customerZone._id}`;
    const cached = await cacheGet(cacheKey);
    if (cached) {
      return sendSuccess(res, { data: cached });
    }

    const query = {
      status: 'ACTIVE',
      isPaused: false,
      cityZone: { $exists: true },
      'address.city': new RegExp(`^${String(launch.city).trim().replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}$`, 'i'),
      location: {
        $nearSphere: {
          $geometry: { type: 'Point', coordinates: validCoords },
          $maxDistance: radiusKm * 1000,
        },
      },
    };
    if (category && category !== 'ALL') {
      query.$or = [{ storeCategory: category }, { storeCategory: 'Multi-Category' }];
    }
    const stores = await Store.find(query)
      .populate('owner', 'sellerApprovalStatus isActive')
      .select('-bankDetails -documents.panNumber')
      .limit(40)
      .lean();

    const eligibleStores = [];
    for (const store of stores) {
      if (store.owner?.isActive === false || (store.owner?.sellerApprovalStatus && store.owner.sellerApprovalStatus !== 'APPROVED')) continue;
      try {
        const storeCoverage = await getStoreDeliveryCoverage(store);
        if (String(storeCoverage.launch._id) !== String(launch._id)) continue;
        const distanceKm = haversineDistanceKm(validCoords, store.location.coordinates);
        const storeRadiusKm = Math.min(radiusKm, Number(store.serviceRadiusKm || radiusKm));
        if (distanceKm > storeRadiusKm) continue;
        eligibleStores.push({ store, distanceKm, storeRadiusKm });
      } catch { /* Inactive city/zone or invalid store GPS is not deliverable. */ }
    }
    const enriched = await Promise.all(eligibleStores.slice(0, 20).map(async ({ store, distanceKm, storeRadiusKm }) => {
      const route = await computeRouteStats(store.location.coordinates, validCoords).catch(() => null);
      return {
        ...store,
        distanceKm,
        roadDistanceKm: route?.distanceKm ?? null,
        etaMinutes: route?.etaMinutes ?? null,
        routeProvider: route?.provider || null,
        maxDeliveryDistanceKm: storeRadiusKm,
        city: launch.city,
        isServiceable: true,
      };
    }));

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
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 24));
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
      const publicStoreIds = await getPublicStoreIds({ _id: storeId });
      if (!publicStoreIds.length) {
        const emptyPayload = {
          data: [],
          meta: { total: 0, page: pageNum, limit: limitNum, totalPages: 0 },
        };
        await cacheSet(cacheKey, emptyPayload, 15);
        return sendSuccess(res, emptyPayload);
      }
      filter.store = { $in: publicStoreIds };
    } else {
      const publicStoreIds = await getPublicStoreIds();
      filter.store = { $in: publicStoreIds };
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
      .populate({ path: 'store', select: 'name slug deliveryTimeMinutes storeCategory address isPaused status ratingAverage owner', populate: { path: 'owner', select: 'sellerApprovalStatus isActive' } })
      .sort(sortMap[sort] || sortMap.popular)
      .skip(skip)
      .limit(limitNum)
      .lean();
    const total = skip === 0 && products.length < limitNum ? products.length : await Product.countDocuments(filter);

    const payload = {
      data: products.map((product) => addProductAvailability(product, product.store)),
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
      .populate({ path: 'store', select: 'name slug address deliveryTimeMinutes prepTimeMinutes ratingAverage isPaused status minOrderValue owner', populate: { path: 'owner', select: 'sellerApprovalStatus isActive' } })
      .populate({ path: 'frequentlyBoughtWith', select: 'name images sellingPrice mrp unitLabel availableStock store approvalStatus publicationStatus isPublished isAvailable', populate: { path: 'store', select: 'name status isPaused owner', populate: { path: 'owner', select: 'sellerApprovalStatus isActive' } } })
      .lean();

    if (!isProductPubliclyVisible(product, product?.store)) {
      return sendError(res, { status: 404, message: 'Product is not available or pending Admin approval', code: 'PRODUCT_NOT_FOUND' });
    }

    Product.updateOne({ _id: product._id }, { $inc: { viewsCount: 1 } }).catch(() => {});
    product.viewsCount = (product.viewsCount || 0) + 1;

    const publicFrequentlyBought = (product.frequentlyBoughtWith || []).filter((item) =>
      isProductPubliclyVisible(item, item.store)
    ).map((item) => addProductAvailability(item, item.store));
    product.frequentlyBoughtWith = publicFrequentlyBought;

    const publicStoreIds = await getPublicStoreIds();

    const [reviews, recommendations, sameProductOtherSellers] = await Promise.all([
      Review.find({ product: product._id }).populate('customer', 'name').sort({ createdAt: -1 }).limit(10).lean(),
      Product.find({
        category: product.category,
        _id: { $ne: product._id },
        store: { $in: publicStoreIds },
        ...PUBLIC_PRODUCT_FILTER,
      })
        .select(LIST_PRODUCT_PROJECTION)
        .populate({ path: 'store', select: 'name deliveryTimeMinutes status isPaused owner', populate: { path: 'owner', select: 'sellerApprovalStatus isActive' } })
        .limit(6)
        .lean(),
      product.globalProduct
        ? Product.find({
            globalProduct: product.globalProduct,
            _id: { $ne: product._id },
            store: { $in: publicStoreIds },
            ...PUBLIC_PRODUCT_FILTER,
          })
            .select(LIST_PRODUCT_PROJECTION)
            .populate({ path: 'store', select: 'name deliveryTimeMinutes status isPaused owner', populate: { path: 'owner', select: 'sellerApprovalStatus isActive' } })
            .lean()
        : [],
    ]);

    const detailData = {
      product: addProductAvailability(product, product.store),
      reviews,
      outOfStockOrSimilarRecommendations: recommendations.map((item) => addProductAvailability(item, item.store)),
      otherSellerListings: sameProductOtherSellers.map((item) => addProductAvailability(item, item.store)),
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
