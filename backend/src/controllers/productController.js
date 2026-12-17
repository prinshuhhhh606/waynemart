const Product = require('../models/Product');
const GlobalProduct = require('../models/GlobalProduct');
const Inventory = require('../models/Inventory');
const PlatformConfig = require('../models/PlatformConfig');
const { sendSuccess, sendError } = require('../views/apiResponseView');

async function getSellerProducts(req, res, next) {
  try {
    const storeIds = req.sellerStoreIds?.length ? req.sellerStoreIds : [req.store._id];
    const filter = req.query.storeId ? { store: req.store._id } : { store: { $in: storeIds } };
    if (req.query.category && req.query.category !== 'ALL') filter.category = req.query.category;
    if (req.query.status && req.query.status !== 'ALL') filter.approvalStatus = req.query.status;
    const products = await Product.find(filter).sort({ createdAt: -1 });
    return sendSuccess(res, { data: products });
  } catch (err) {
    return next(err);
  }
}

async function createProduct(req, res, next) {
  try {
    const store = req.store;
    const cfg = await PlatformConfig.findOne({ key: 'GLOBAL' }).lean();
    const payload = { ...req.body, store: store._id };

    if (typeof payload.specifications === 'string') {
      try {
        payload.specifications = JSON.parse(payload.specifications);
      } catch {
        payload.specifications = {};
      }
    }
    if (typeof payload.pickupLocation === 'string') {
      try {
        payload.pickupLocation = JSON.parse(payload.pickupLocation);
      } catch {
        delete payload.pickupLocation;
      }
    }
    if (typeof payload.deliveryPreferences === 'string') {
      try {
        payload.deliveryPreferences = JSON.parse(payload.deliveryPreferences);
      } catch {
        delete payload.deliveryPreferences;
      }
    }
    if (typeof payload.images === 'string') {
      payload.images = payload.images.split(',').map((s) => s.trim()).filter(Boolean);
    }

    if (payload.category === 'Medicines' && !store.supportsMedicines) {
      return sendError(res, {
        status: 403,
        message: 'Medicines category requires verified pharmacy license on store',
        code: 'MEDICINES_NOT_ALLOWED',
      });
    }

    // Respect DRAFT or moderation workflow when PlatformConfig.requireProductApproval is enabled
    if (payload.approvalStatus !== 'DRAFT') {
      payload.approvalStatus = cfg?.requireProductApproval ? 'PENDING_APPROVAL' : payload.approvalStatus || 'APPROVED';
    }
    if (payload.approvalStatus === 'DRAFT' || payload.approvalStatus === 'PENDING_APPROVAL') {
      payload.isAvailable = false;
    }

    // Duplicate SKU check within store
    const dup = await Product.findOne({ store: store._id, sku: payload.sku });
    if (dup) {
      return sendError(res, { status: 409, message: `Duplicate SKU ${payload.sku} in your store`, code: 'DUPLICATE_SKU' });
    }

    const uploadedImages = (req.files || []).map((f) => `/uploads/${f.filename}`);
    if (uploadedImages.length) {
      payload.images = [...(payload.images || []), ...uploadedImages];
    }

    const product = await Product.create(payload);
    await Inventory.create({
      store: store._id,
      product: product._id,
      sku: product.sku,
      quantityOnHand: product.availableStock,
      reorderLevel: product.minStockAlert,
    });

    return sendSuccess(res, { status: 201, message: 'Product added to store catalogue', data: product });
  } catch (err) {
    return next(err);
  }
}

async function updateProduct(req, res, next) {
  try {
    const product = await Product.findOne({ _id: req.params.id, store: req.store._id });
    if (!product) {
      return sendError(res, { status: 404, message: 'Product not found in your store', code: 'PRODUCT_NOT_FOUND' });
    }

    const allowed = [
      'name',
      'brand',
      'modelName',
      'description',
      'category',
      'subcategory',
      'condition',
      'productType',
      'defectNotes',
      'specifications',
      'videoUrl',
      'images',
      'sellingPrice',
      'mrp',
      'minNegotiablePrice',
      'acceptOffers',
      'gstPercent',
      'unitLabel',
      'weightGrams',
      'variants',
      'availableStock',
      'minStockAlert',
      'isAvailable',
      'approvalStatus',
      'pickupLocation',
      'deliveryPreferences',
      'expiryDate',
      'batchNumber',
      'tags',
    ];
    for (const key of allowed) {
      if (req.body[key] !== undefined) product[key] = req.body[key];
    }
    await product.save();
    return sendSuccess(res, { message: 'Product updated', data: product });
  } catch (err) {
    return next(err);
  }
}

async function deleteProduct(req, res, next) {
  try {
    const deleted = await Product.findOneAndDelete({ _id: req.params.id, store: req.store._id });
    if (!deleted) {
      return sendError(res, { status: 404, message: 'Product not found in your store', code: 'PRODUCT_NOT_FOUND' });
    }
    await Inventory.deleteOne({ store: req.store._id, product: deleted._id });
    return sendSuccess(res, { message: 'Product deleted' });
  } catch (err) {
    return next(err);
  }
}

async function bulkImportProducts(req, res, next) {
  try {
    const store = req.store;
    let items = req.body.products || [];

    // Support raw CSV text or uploaded CSV file
    if (!items.length && req.body.csvText) {
      const lines = req.body.csvText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const headers = lines[0].split(',').map((h) => h.trim());
      items = lines.slice(1).map((line) => {
        const cols = line.split(',').map((c) => c.trim());
        const obj = {};
        headers.forEach((h, i) => {
          obj[h] = cols[i];
        });
        return {
          name: obj.name,
          category: obj.category || 'Groceries',
          sku: obj.sku,
          sellingPrice: Number(obj.sellingPrice || 99),
          mrp: Number(obj.mrp || 119),
          availableStock: Number(obj.availableStock || 25),
          unitLabel: obj.unitLabel || '1 unit',
        };
      });
    }

    const created = [];
    const errors = [];
    for (const item of items) {
      try {
        const prod = await Product.findOneAndUpdate(
          { store: store._id, sku: item.sku },
          { $set: { ...item, store: store._id } },
          { new: true, upsert: true, runValidators: true }
        );
        created.push(prod);
      } catch (e) {
        errors.push({ sku: item.sku, error: e.message });
      }
    }

    return sendSuccess(res, {
      status: 201,
      message: `Bulk imported ${created.length} product(s)`,
      data: { importedCount: created.length, errors, products: created },
    });
  } catch (err) {
    return next(err);
  }
}

async function getGlobalMasterCatalogue(req, res, next) {
  try {
    const filter = {};
    if (req.query.category && req.query.category !== 'ALL') filter.category = req.query.category;
    if (req.query.search) filter.name = { $regex: req.query.search, $options: 'i' };
    const items = await GlobalProduct.find(filter).sort({ createdAt: -1 }).limit(50);
    return sendSuccess(res, { data: items });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getSellerProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  bulkImportProducts,
  getGlobalMasterCatalogue,
};
