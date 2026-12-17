const Inventory = require('../models/Inventory');
const InventoryLog = require('../models/InventoryLog');
const Product = require('../models/Product');
const Warehouse = require('../models/Warehouse');
const { sendSuccess, sendError } = require('../views/apiResponseView');
const { adjustStock } = require('../services/inventoryService');
const { getDemandAndInventoryForecast } = require('../services/analyticsService');

async function getStoreInventory(req, res, next) {
  try {
    const storeId = req.store._id;
    const [products, logs] = await Promise.all([
      Product.find({ store: storeId }).sort({ availableStock: 1 }).lean(),
      InventoryLog.find({ store: storeId }).populate('product', 'name sku').sort({ createdAt: -1 }).limit(50).lean(),
    ]);

    const now = new Date();
    const thirtyDaysLater = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const lowStockAlerts = products.filter((p) => p.availableStock > 0 && p.availableStock <= p.minStockAlert);
    const outOfStockAlerts = products.filter((p) => p.availableStock <= 0);
    const expiryAlerts = products.filter((p) => p.expiryDate && new Date(p.expiryDate) <= thirtyDaysLater);
    const totalValuation = products.reduce((sum, p) => sum + p.availableStock * p.sellingPrice, 0);

    return sendSuccess(res, {
      data: {
        products,
        lowStockAlerts,
        outOfStockAlerts,
        expiryAlerts,
        totalValuation: Number(totalValuation.toFixed(2)),
        history: logs,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateStock(req, res, next) {
  try {
    const { productId, delta, actionType = 'MANUAL_ADJUSTMENT', reason = '', batchNumber = '' } = req.body;
    const result = await adjustStock({
      storeId: req.store._id,
      productId,
      delta: Number(delta),
      actionType,
      reason,
      batchNumber,
      userId: req.user._id,
    });
    return sendSuccess(res, { message: 'Inventory updated atomically', data: result });
  } catch (err) {
    return next(err);
  }
}

async function getInventoryForecast(req, res, next) {
  try {
    const forecast = await getDemandAndInventoryForecast(req.store._id);
    return sendSuccess(res, { data: forecast });
  } catch (err) {
    return next(err);
  }
}

async function getWarehouses(req, res, next) {
  try {
    const filter = req.store ? { $or: [{ linkedStore: req.store._id }, { linkedStore: null }] } : {};
    const warehouses = await Warehouse.find(filter).populate('linkedStore', 'name').sort({ createdAt: -1 });
    return sendSuccess(res, { data: warehouses });
  } catch (err) {
    return next(err);
  }
}

async function createWarehouse(req, res, next) {
  try {
    const wh = await Warehouse.create({
      ...req.body,
      linkedStore: req.body.linkedStore || req.store?._id || null,
      manager: req.user._id,
    });
    return sendSuccess(res, { status: 201, message: 'Warehouse created', data: wh });
  } catch (err) {
    return next(err);
  }
}

async function recordWarehouseGrn(req, res, next) {
  try {
    const { warehouseId } = req.params;
    const { poNumber, items = [] } = req.body;
    const wh = await Warehouse.findById(warehouseId);
    if (!wh) return sendError(res, { status: 404, message: 'Warehouse not found', code: 'WAREHOUSE_NOT_FOUND' });

    const grnNumber = `GRN-${Date.now().toString().slice(-6)}`;
    wh.grns.push({ grnNumber, poNumber, receivedBy: req.user._id, items });

    for (const item of items) {
      if (wh.linkedStore && item.product && item.receivedQty > 0) {
        await adjustStock({
          storeId: wh.linkedStore,
          productId: item.product,
          delta: Number(item.receivedQty),
          actionType: 'GRN_RECEIPT',
          reason: `GRN ${grnNumber} (${poNumber || 'Direct'})`,
          batchNumber: item.batchNumber || '',
          userId: req.user._id,
        });
      }
    }

    await wh.save();
    return sendSuccess(res, { status: 201, message: `GRN ${grnNumber} recorded & stock updated`, data: wh });
  } catch (err) {
    return next(err);
  }
}

async function transferBranchStock(req, res, next) {
  try {
    const { fromStoreId, toStoreId, productId, quantity } = req.body;
    if (String(fromStoreId) === String(toStoreId)) {
      return sendError(res, { status: 400, message: 'Source and target store must differ', code: 'INVALID_TRANSFER' });
    }

    await adjustStock({
      storeId: fromStoreId,
      productId,
      delta: -Math.abs(Number(quantity)),
      actionType: 'TRANSFER_OUT',
      reason: `Transferred to branch ${toStoreId}`,
      userId: req.user._id,
    });

    const sourceProduct = await Product.findById(productId).lean();
    if (sourceProduct) {
      let destProduct = await Product.findOne({ store: toStoreId, sku: sourceProduct.sku });
      if (!destProduct) {
        destProduct = await Product.create({
          store: toStoreId,
          globalProduct: sourceProduct.globalProduct,
          name: sourceProduct.name,
          brand: sourceProduct.brand,
          category: sourceProduct.category,
          sellingPrice: sourceProduct.sellingPrice,
          mrp: sourceProduct.mrp,
          sku: sourceProduct.sku,
          unitLabel: sourceProduct.unitLabel,
          images: sourceProduct.images,
          availableStock: 0,
        });
      }
      await adjustStock({
        storeId: toStoreId,
        productId: destProduct._id,
        delta: Math.abs(Number(quantity)),
        actionType: 'TRANSFER_IN',
        reason: `Received from branch ${fromStoreId}`,
        userId: req.user._id,
      });
    }

    return sendSuccess(res, { message: 'Branch-to-branch stock transfer completed' });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getStoreInventory,
  updateStock,
  getInventoryForecast,
  getWarehouses,
  createWarehouse,
  recordWarehouseGrn,
  transferBranchStock,
};
