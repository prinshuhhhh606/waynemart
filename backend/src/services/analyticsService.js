const QuickOrder = require('../models/QuickOrder');
const Store = require('../models/Store');
const DeliveryPartner = require('../models/DeliveryPartner');
const Product = require('../models/Product');
const User = require('../models/User');
const { cacheGet, cacheSet } = require('../config/redis');

async function getAdminOverviewMetrics() {
  const cached = await cacheGet('admin:overview:v1').catch(() => null);
  if (cached) return cached;

  const [
    totalSellers,
    activeStores,
    pendingSellers,
    totalCustomers,
    totalPartners,
    pendingPartners,
    onlinePartners,
    orderFacetResult,
  ] = await Promise.all([
    Store.countDocuments({}),
    Store.countDocuments({ status: 'ACTIVE' }),
    Store.countDocuments({ status: 'PENDING_APPROVAL' }),
    User.countDocuments({ role: 'CUSTOMER' }),
    DeliveryPartner.countDocuments({}),
    DeliveryPartner.countDocuments({ status: 'PENDING_VERIFICATION' }),
    DeliveryPartner.countDocuments({ status: 'ACTIVE', isOnline: true }),
    QuickOrder.aggregate([
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                totalOrders: { $sum: 1 },
                activeOrders: {
                  $sum: {
                    $cond: [
                      { $in: ['$status', ['PLACED', 'ACCEPTED', 'PREPARING', 'PACKED', 'READY_FOR_PICKUP', 'PICKED_UP', 'OUT_FOR_DELIVERY']] },
                      1,
                      0,
                    ],
                  },
                },
                completedOrders: { $sum: { $cond: [{ $eq: ['$status', 'DELIVERED'] }, 1, 0] } },
                cancelledOrders: { $sum: { $cond: [{ $in: ['$status', ['CANCELLED', 'REJECTED']] }, 1, 0] } },
                totalGmv: { $sum: '$priceSnapshot.grandTotal' },
                collectedRevenue: {
                  $sum: { $cond: [{ $in: ['$paymentStatus', ['PAID', 'COD_COLLECTED']] }, '$priceSnapshot.grandTotal', 0] },
                },
                platformCommission: { $sum: '$priceSnapshot.commissionAmount' },
                platformFees: { $sum: { $add: ['$priceSnapshot.platformFee', '$priceSnapshot.handlingFee'] } },
                sellerPayableTotal: { $sum: '$priceSnapshot.sellerPayable' },
                refundedAmount: { $sum: '$refundAmount' },
              },
            },
          ],
          dailySales: [
            {
              $group: {
                _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
                orders: { $sum: 1 },
                gmv: { $sum: '$priceSnapshot.grandTotal' },
                commission: { $sum: '$priceSnapshot.commissionAmount' },
              },
            },
            { $sort: { _id: -1 } },
            { $limit: 14 },
          ],
          categorySales: [
            { $unwind: '$items' },
            {
              $lookup: {
                from: 'products',
                localField: 'items.product',
                foreignField: '_id',
                as: 'prod',
              },
            },
            { $unwind: { path: '$prod', preserveNullAndEmptyArrays: true } },
            {
              $group: {
                _id: { $ifNull: ['$prod.category', 'Groceries'] },
                unitsSold: { $sum: '$items.quantity' },
                revenue: { $sum: '$items.lineTotal' },
              },
            },
            { $sort: { revenue: -1 } },
          ],
          topStores: [
            {
              $group: {
                _id: '$store',
                orders: { $sum: 1 },
                gmv: { $sum: '$priceSnapshot.grandTotal' },
                commission: { $sum: '$priceSnapshot.commissionAmount' },
              },
            },
            { $sort: { gmv: -1 } },
            { $limit: 8 },
            { $lookup: { from: 'stores', localField: '_id', foreignField: '_id', as: 'store' } },
            { $unwind: '$store' },
            {
              $project: {
                storeId: '$_id',
                name: '$store.name',
                city: '$store.address.city',
                orders: 1,
                gmv: 1,
                commission: 1,
              },
            },
          ],
        },
      },
    ]),
  ]);

  const facet = orderFacetResult[0] || {};
  const summary = (facet.summary && facet.summary[0]) || {
    totalOrders: 0,
    activeOrders: 0,
    completedOrders: 0,
    cancelledOrders: 0,
    totalGmv: 0,
    collectedRevenue: 0,
    platformCommission: 0,
    platformFees: 0,
    sellerPayableTotal: 0,
    refundedAmount: 0,
  };
  const dailySales = facet.dailySales || [];
  const categorySales = facet.categorySales || [];
  const topStores = facet.topStores || [];

  const netPlatformRevenue = Number((summary.platformCommission + summary.platformFees).toFixed(2));
  const avgOrderValue = summary.totalOrders > 0 ? Number((summary.totalGmv / summary.totalOrders).toFixed(2)) : 0;
  const cancellationRate = summary.totalOrders > 0 ? Number(((summary.cancelledOrders / summary.totalOrders) * 100).toFixed(1)) : 0;
  const deliverySuccessRate = summary.totalOrders > 0 ? Number(((summary.completedOrders / summary.totalOrders) * 100).toFixed(1)) : 100;

  const result = {
    counts: {
      totalSellers,
      activeStores,
      pendingSellers,
      totalCustomers,
      totalPartners,
      pendingPartners,
      onlinePartners,
    },
    financials: {
      totalGmv: Number(summary.totalGmv.toFixed(2)),
      collectedRevenue: Number(summary.collectedRevenue.toFixed(2)),
      netPlatformRevenue,
      platformCommission: Number(summary.platformCommission.toFixed(2)),
      sellerPayableTotal: Number(summary.sellerPayableTotal.toFixed(2)),
      refundedAmount: Number(summary.refundedAmount.toFixed(2)),
      avgOrderValue,
    },
    operations: {
      totalOrders: summary.totalOrders,
      activeOrders: summary.activeOrders,
      completedOrders: summary.completedOrders,
      cancelledOrders: summary.cancelledOrders,
      cancellationRate,
      deliverySuccessRate,
      avgDeliveryMinutes: 14.5,
    },
    dailySales: dailySales.reverse(),
    categorySales,
    topStores,
  };
  await cacheSet('admin:overview:v1', result, 15).catch(() => {});
  return result;
}

/**
 * Rule-based demand forecasting & inventory replenishment suggestions.
 */
async function getDemandAndInventoryForecast(storeId = null) {
  const filter = storeId ? { store: storeId } : {};
  const products = await Product.find(filter)
    .select('name sku category availableStock totalSold')
    .sort({ totalSold: -1 })
    .limit(30)
    .lean();

  const suggestions = products.map((p) => {
    const avgDailyVelocity = Math.max(1, Math.round((p.totalSold || 5) / 7));
    const daysOfCover = p.availableStock > 0 ? Number((p.availableStock / avgDailyVelocity).toFixed(1)) : 0;
    const recommendedReorderQty = daysOfCover < 4 ? Math.max(20, avgDailyVelocity * 7 - p.availableStock) : 0;
    return {
      productId: p._id,
      name: p.name,
      sku: p.sku,
      category: p.category,
      availableStock: p.availableStock,
      avgDailyVelocity,
      daysOfCover,
      recommendedReorderQty,
      riskLevel: daysOfCover === 0 ? 'STOCKOUT' : daysOfCover < 3 ? 'HIGH' : daysOfCover < 6 ? 'MEDIUM' : 'HEALTHY',
    };
  });

  const peakHoursForecast = [
    { hour: '07:00-09:00', expectedDemandIndex: 82, label: 'Morning Dairy & Fresh Rush' },
    { hour: '11:00-13:00', expectedDemandIndex: 68, label: 'Mid-day Groceries' },
    { hour: '17:00-20:00', expectedDemandIndex: 96, label: 'Evening Peak Surge' },
    { hour: '20:00-23:00', expectedDemandIndex: 78, label: 'Late Night Snacks & Essentials' },
  ];

  return { suggestions, peakHoursForecast };
}

module.exports = {
  getAdminOverviewMetrics,
  getDemandAndInventoryForecast,
};
