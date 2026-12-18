const Product = require('../models/Product');
const Inventory = require('../models/Inventory');
const InventoryLog = require('../models/InventoryLog');
const Store = require('../models/Store');
const { sendNotification } = require('./notificationService');
const { invalidateCatalogCaches } = require('../config/redis');

async function logStockChange({
  storeId,
  productId,
  inventoryId = null,
  actionType,
  quantityDelta,
  previousStock,
  newStock,
  reason = '',
  referenceOrderId = null,
  batchNumber = '',
  performedBy = null,
  session = null,
}) {
  const payload = {
    store: storeId,
    product: productId,
    inventory: inventoryId,
    actionType,
    quantityDelta,
    previousStock,
    newStock,
    reason,
    referenceOrderId,
    batchNumber,
    performedBy,
  };
  if (session) {
    await InventoryLog.create([payload], { session });
  } else {
    await InventoryLog.create(payload);
  }
}

/**
 * Atomic inventory reservation during checkout to prevent overselling under concurrency.
 */
async function reserveStockAtomic({ storeId, productId, quantity, orderId = null, userId = null, session = null }) {
  const updated = await Product.findOneAndUpdate(
    {
      _id: productId,
      store: storeId,
      isAvailable: true,
      availableStock: { $gte: quantity },
    },
    {
      $inc: { availableStock: -quantity, reservedStock: quantity },
    },
    { new: true, session }
  );

  if (!updated) {
    const err = new Error('Insufficient stock or product unavailable for one or more items');
    err.status = 409;
    err.code = 'INSUFFICIENT_STOCK';
    throw err;
  }

  if (updated.availableStock === 0 && !updated.isOutOfStock) {
    updated.isOutOfStock = true;
    await updated.save({ session });
  }

  const inv = await Inventory.findOneAndUpdate(
    { store: storeId, product: productId },
    {
      $setOnInsert: { sku: updated.sku, reorderLevel: updated.minStockAlert },
      $set: { quantityOnHand: updated.availableStock },
      $inc: { reservedQuantity: quantity },
    },
    { new: true, upsert: true, session }
  );

  await logStockChange({
    storeId,
    productId,
    inventoryId: inv?._id,
    actionType: 'RESERVE',
    quantityDelta: -quantity,
    previousStock: updated.availableStock + quantity,
    newStock: updated.availableStock,
    reason: 'Reserved at checkout',
    referenceOrderId: orderId,
    performedBy: userId,
    session,
  });

  // Notify seller if low-stock threshold breached
  if (updated.availableStock <= updated.minStockAlert) {
    const store = await Store.findById(storeId).select('owner name').lean();
    if (store?.owner) {
      sendNotification({
        recipientId: store.owner,
        eventType: updated.availableStock === 0 ? 'OUT_OF_STOCK_ALERT' : 'LOW_STOCK_ALERT',
        title: updated.availableStock === 0 ? `Out of stock: ${updated.name}` : `Low stock alert: ${updated.name}`,
        body: `${updated.name} (${updated.sku}) in ${store.name} has ${updated.availableStock} unit(s) remaining.`,
        metadata: { productId: updated._id, storeId, availableStock: updated.availableStock },
      }).catch(() => {});
    }
  }

  invalidateCatalogCaches(updated._id).catch(() => {});
  return updated;
}

/**
 * Commit reserved stock when payment succeeds or COD order is confirmed.
 */
async function confirmReservedDeduction({ storeId, productId, quantity, orderId = null, userId = null, session = null }) {
  const updated = await Product.findOneAndUpdate(
    { _id: productId, store: storeId, reservedStock: { $gte: quantity } },
    { $inc: { reservedStock: -quantity, totalSold: quantity } },
    { new: true, session }
  );

  const inv = await Inventory.findOneAndUpdate(
    { store: storeId, product: productId, reservedQuantity: { $gte: quantity } },
    { $inc: { reservedQuantity: -quantity } },
    { new: true, session }
  );

  if (updated) {
    await logStockChange({
      storeId,
      productId,
      inventoryId: inv?._id,
      actionType: 'DEDUCT_ORDER',
      quantityDelta: -quantity,
      previousStock: updated.availableStock,
      newStock: updated.availableStock,
      reason: 'Confirmed order deduction from reserve',
      referenceOrderId: orderId,
      performedBy: userId,
      session,
    });
  }
  invalidateCatalogCaches(updated._id).catch(() => {});
  return updated;
}

/**
 * Restore stock on eligible cancellation, rejection, or payment failure.
 */
async function restoreStockAtomic({ storeId, productId, quantity, fromReserved = false, reason = 'Order cancelled', orderId = null, userId = null, session = null }) {
  const incUpdate = fromReserved
    ? { availableStock: quantity, reservedStock: -quantity }
    : { availableStock: quantity };

  const updated = await Product.findOneAndUpdate(
    { _id: productId, store: storeId },
    { $inc: incUpdate, $set: { isOutOfStock: false } },
    { new: true, session }
  );

  const invInc = fromReserved
    ? { quantityOnHand: quantity, reservedQuantity: -quantity }
    : { quantityOnHand: quantity };

  const inv = await Inventory.findOneAndUpdate(
    { store: storeId, product: productId },
    { $inc: invInc },
    { new: true, session }
  );

  if (updated) {
    await logStockChange({
      storeId,
      productId,
      inventoryId: inv?._id,
      actionType: fromReserved ? 'RELEASE_RESERVATION' : 'RESTORE_CANCEL',
      quantityDelta: quantity,
      previousStock: Math.max(0, updated.availableStock - quantity),
      newStock: updated.availableStock,
      reason,
      referenceOrderId: orderId,
      performedBy: userId,
      session,
    });
  }
  invalidateCatalogCaches(updated._id).catch(() => {});
  return updated;
}

/**
 * Manual stock update by seller/warehouse clerk.
 */
async function adjustStock({ storeId, productId, delta, actionType = 'MANUAL_ADJUSTMENT', reason = '', batchNumber = '', userId = null }) {
  const product = await Product.findOne({ _id: productId, store: storeId });
  if (!product) {
    const err = new Error('Product not found for this store');
    err.status = 404;
    throw err;
  }

  const prev = product.availableStock;
  const next = Math.max(0, prev + Number(delta));
  const actualDelta = next - prev;

  product.availableStock = next;
  product.isOutOfStock = next === 0;
  await product.save();

  const inv = await Inventory.findOneAndUpdate(
    { store: storeId, product: productId },
    {
      $setOnInsert: { sku: product.sku, reorderLevel: product.minStockAlert },
      $set: { quantityOnHand: next, lastCountedAt: new Date() },
      ...(actionType === 'DAMAGED' ? { $inc: { damagedQuantity: Math.abs(actualDelta) } } : {}),
    },
    { new: true, upsert: true }
  );

  await logStockChange({
    storeId,
    productId,
    inventoryId: inv._id,
    actionType,
    quantityDelta: actualDelta,
    previousStock: prev,
    newStock: next,
    reason,
    batchNumber,
    performedBy: userId,
  });

  invalidateCatalogCaches(product._id).catch(() => {});
  return { product, inventory: inv };
}

module.exports = {
  reserveStockAtomic,
  confirmReservedDeduction,
  restoreStockAtomic,
  adjustStock,
  logStockChange,
};
