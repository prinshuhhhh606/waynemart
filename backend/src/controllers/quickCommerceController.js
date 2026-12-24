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
const { getCustomerDeliveryCoverage } = require('../services/cityLaunchService');
const { computeRouteStats } = require('../services/trackingService');
const { cityKey, pointInGeometry, zoneContainsCoordinates } = require('../services/storeZoneService');
const { QUICK_COMMERCE_IMAGES } = require('../seed/quickCommerceCatalog');

const QUICK_CATEGORIES = [
  { id: 'Fruits & Vegetables', name: 'Fruits & Vegetables', tagline: 'Fresh apples, bananas & daily farm harvest', icon: 'apple', image: QUICK_COMMERCE_IMAGES.apple },
  { id: 'Dairy, Bread & Eggs', name: 'Dairy, Bread & Eggs', tagline: 'Morning milk, brown bread & farm eggs', icon: 'milk', image: QUICK_COMMERCE_IMAGES.amul_milk },
  { id: 'Atta, Rice & Dal', name: 'Atta, Rice & Dal', tagline: 'Whole wheat atta, aged basmati & dals', icon: 'wheat', image: QUICK_COMMERCE_IMAGES.basmati_rice },
  { id: 'Masala & Cooking Essentials', name: 'Masala & Cooking Essentials', tagline: 'Spices, haldi, iodised salt & pantry basics', icon: 'flame', image: QUICK_COMMERCE_IMAGES.garam_masala },
  { id: 'Snacks & Munchies', name: 'Snacks & Munchies', tagline: 'Chips, namkeen & crunchy bites', icon: 'popcorn', image: QUICK_COMMERCE_IMAGES.lays_chips },
  { id: 'Biscuits, Chocolates & Sweets', name: 'Biscuits, Chocolates & Sweets', tagline: 'Tea biscuits, chocolates & sweet treats', icon: 'cookie', image: QUICK_COMMERCE_IMAGES.dairy_milk },
  { id: 'Cold Drinks & Beverages', name: 'Cold Drinks & Beverages', tagline: 'Chilled colas, fizz & fruit juices', icon: 'cup-soda', image: QUICK_COMMERCE_IMAGES.coca_cola },
  { id: 'Breakfast & Instant Food', name: 'Breakfast & Instant Food', tagline: 'Noodles, corn flakes & rolled oats', icon: 'utensils-crossed', image: QUICK_COMMERCE_IMAGES.maggi },
  { id: 'Personal Care', name: 'Personal Care', tagline: 'Soap bars, hair wash & oral care', icon: 'sparkles', image: QUICK_COMMERCE_IMAGES.dove_soap },
  { id: 'Beauty & Cosmetics', name: 'Beauty & Cosmetics', tagline: 'Lipstick, kajal & daily skin care', icon: 'palette', image: QUICK_COMMERCE_IMAGES.lakme_lipstick },
  { id: 'Baby Care & Kids', name: 'Baby Care & Kids', tagline: 'Diapers, baby lotion & gentle wipes', icon: 'baby', image: QUICK_COMMERCE_IMAGES.diapers },
  { id: 'Cleaning & Household', name: 'Cleaning & Household', tagline: 'Detergents, toilet & floor disinfectants', icon: 'spray-can', image: QUICK_COMMERCE_IMAGES.surf_excel },
  { id: 'Home & Kitchen', name: 'Home & Kitchen', tagline: 'Bottles, containers & cookware', icon: 'cooking-pot', image: QUICK_COMMERCE_IMAGES.pressure_cooker },
  { id: 'Pooja & Religious', name: 'Pooja & Religious', tagline: 'Agarbatti, camphor & prayer essentials', icon: 'sun', image: QUICK_COMMERCE_IMAGES.agarbatti },
  { id: 'Stationery & Office', name: 'Stationery & Office', tagline: 'Notebooks, pens & office supplies', icon: 'book-open', image: QUICK_COMMERCE_IMAGES.notebook },
  { id: 'Electronics & Accessories', name: 'Electronics & Accessories', tagline: 'Earphones, fast chargers & power banks', icon: 'headphones', image: QUICK_COMMERCE_IMAGES.earphones },
  { id: 'Health & Wellness', name: 'Health & Wellness', tagline: 'Thermometers, ORS & first aid kits', icon: 'heart-pulse', image: QUICK_COMMERCE_IMAGES.first_aid },
  { id: 'Pet Supplies', name: 'Pet Supplies', tagline: 'Dog food, cat meals & pet litter', icon: 'paw-print', image: QUICK_COMMERCE_IMAGES.dog_food },
  { id: 'Meat, Fish & Seafood', name: 'Meat, Fish & Seafood', tagline: 'Fresh curry-cut chicken, rohu & prawns', icon: 'drumstick', image: QUICK_COMMERCE_IMAGES.chicken },
  { id: 'Frozen Foods', name: 'Frozen Foods', tagline: 'Crispy fries, green peas & veg momos', icon: 'snowflake', image: QUICK_COMMERCE_IMAGES.french_fries },
  { id: 'Clothing & Fashion', name: 'Clothing & Fashion', tagline: 'Cotton tees, leggings & everyday socks', icon: 'shirt', image: QUICK_COMMERCE_IMAGES.tshirt },
  { id: 'Home Improvement & Hardware', name: 'Home Improvement & Hardware', tagline: 'LED bulbs, tools & extension boards', icon: 'lightbulb', image: QUICK_COMMERCE_IMAGES.led_bulb },
  { id: 'Sports & Fitness', name: 'Sports & Fitness', tagline: 'Yoga mats, resistance bands & jump ropes', icon: 'dumbbell', image: QUICK_COMMERCE_IMAGES.yoga_mat },
  { id: 'Toys & Games', name: 'Toys & Games', tagline: 'Building blocks, RC cars & soft plush toys', icon: 'gamepad-2', image: QUICK_COMMERCE_IMAGES.rc_car },
  { id: 'Automobile Essentials', name: 'Automobile Essentials', tagline: 'Air fresheners, cloths & bike phone mounts', icon: 'car', image: QUICK_COMMERCE_IMAGES.car_freshener },
];

const LIST_PRODUCT_PROJECTION =
  'name brand sku slug category subCategory condition unitLabel images sellingPrice mrp discountPercent gstPercent availableStock minStockAlert isAvailable isOutOfStock isFeatured store ratingAverage ratingCount totalSold viewsCount variants expiryDate approvalStatus publicationStatus isPublished isDeleted';

async function getCategories(_req, res) {
  res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  const cached = await cacheGet('categories:v3');
  if (cached) {
    return sendSuccess(res, { data: cached });
  }
  const cfg = await PlatformConfig.findOne({ key: 'GLOBAL' }).select('featureFlags.medicinesEnabled').lean();
  const medicinesEnabled = cfg?.featureFlags?.medicinesEnabled !== false;
  const list = medicinesEnabled ? QUICK_CATEGORIES : QUICK_CATEGORIES.filter((c) => c.id !== 'Medicines');
  await cacheSet('categories:v3', list, 60);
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
      .select('-bankDetails -documents')
      .limit(40)
      .lean();

    const zoneIds = Array.from(new Set(stores.map((s) => s.cityZone).filter(Boolean).map(String)));
    const activeZones = zoneIds.length
      ? await CityZone.find({ _id: { $in: zoneIds }, isActive: true }).lean()
      : [];
    const zoneById = new Map(activeZones.map((z) => [String(z._id), z]));
    const launchCityKey = cityKey(launch.city, launch.state);

    const eligibleStores = [];
    for (const store of stores) {
      if (store.owner?.isActive === false || (store.owner?.sellerApprovalStatus && store.owner.sellerApprovalStatus !== 'APPROVED')) continue;
      const coords = store?.location?.coordinates;
      if (!Array.isArray(coords) || coords.length !== 2) continue;
      if (launch.boundary && !pointInGeometry(launch.boundary, coords)) continue;
      const zone = store.cityZone ? zoneById.get(String(store.cityZone)) : null;
      if (!zone || cityKey(zone.city, zone.state) !== launchCityKey || !zoneContainsCoordinates(zone, coords)) continue;
      const distanceKm = haversineDistanceKm(validCoords, coords);
      const storeRadiusKm = Math.min(radiusKm, Number(store.serviceRadiusKm || radiusKm));
      if (distanceKm > storeRadiusKm) continue;
      eligibleStores.push({ store, distanceKm, storeRadiusKm });
    }

    eligibleStores.sort((a, b) => a.distanceKm - b.distanceKm);
    const enriched = await Promise.all(eligibleStores.slice(0, 20).map(async ({ store, distanceKm, storeRadiusKm }, index) => {
      const route = index < 8
        ? await Promise.race([
            computeRouteStats(store.location.coordinates, validCoords).catch(() => null),
            new Promise((resolve) => setTimeout(() => resolve(null), 1200)),
          ])
        : null;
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
      onlyOffers,
      minRating,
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
    }:${inStockOnly || ''}:${onlyOffers || ''}:${minRating || ''}:${minPrice || ''}:${maxPrice || ''}:${condition}:${sort}:${pageNum}:${limitNum}`;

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
    if (onlyOffers === 'true') filter.discountPercent = { $gt: 0 };
    if (minRating && Number.isFinite(Number(minRating)) && Number(minRating) > 0) {
      filter.ratingAverage = { $gte: Number(minRating) };
    }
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
    const productsQuery = Product.find(filter)
      .select(LIST_PRODUCT_PROJECTION)
      .populate({ path: 'store', select: 'name slug deliveryTimeMinutes storeCategory address isPaused status ratingAverage owner', populate: { path: 'owner', select: 'sellerApprovalStatus isActive' } })
      .sort(sortMap[sort] || sortMap.popular)
      .skip(skip)
      .limit(limitNum)
      .lean();
    const [products, countedTotal] = await Promise.all([
      productsQuery,
      skip > 0 ? Product.countDocuments(filter) : Promise.resolve(null),
    ]);
    const total = countedTotal !== null
      ? countedTotal
      : products.length < limitNum
      ? products.length
      : await Product.countDocuments(filter);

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
  QUICK_CATEGORIES,
  getCategories,
  getNearbyStores,
  getProducts,
  getProductDetails,
  getServiceableZones,
};
