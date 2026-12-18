const Product = require('../models/Product');
const GlobalProduct = require('../models/GlobalProduct');
const Inventory = require('../models/Inventory');
const User = require('../models/User');
const { sendSuccess, sendError } = require('../views/apiResponseView');
const { sendNotification } = require('../services/notificationService');
const { recordAudit } = require('../services/auditService');
const { invalidateCatalogCaches } = require('../config/redis');

const PROTECTED_APPROVAL_KEYS = [
  'approvalStatus',
  'publicationStatus',
  'isPublished',
  'approvedBy',
  'approvedAt',
  'rejectedBy',
  'rejectedAt',
  'moderationReason',
  'moderationHistory',
  'submittedAt',
  'totalSold',
  'viewsCount',
  'ratingAverage',
  'ratingCount',
];

const COMPLIANCE_REAPPROVAL_FIELDS = [
  'name',
  'description',
  'category',
  'subcategory',
  'brand',
  'modelName',
  'condition',
  'productType',
  'defectNotes',
  'images',
  'videoUrl',
  'specifications',
  'tags',
];

function normalizeEnumToken(val, fallback) {
  if (!val) return fallback;
  return String(val).trim().toUpperCase().replace(/[\s-]+/g, '_');
}

function stripProtectedFields(obj) {
  const clean = { ...obj };
  for (const k of PROTECTED_APPROVAL_KEYS) {
    delete clean[k];
  }
  return clean;
}

function serializeComparable(val) {
  if (val instanceof Map) {
    return JSON.stringify(Object.fromEntries(val.entries()));
  }
  if (Array.isArray(val)) {
    return JSON.stringify(val.map((item) => String(item)));
  }
  if (val && typeof val === 'object') {
    return JSON.stringify(val);
  }
  return String(val ?? '');
}

async function notifyAdminsNewPendingProduct({ product, store, sellerUser, isReapproval = false }) {
  try {
    const reviewers = await User.find({
      role: { $in: ['ADMIN', 'SUPER_ADMIN', 'CATALOGUE_MANAGER', 'SELLER_ADMIN'] },
      isActive: true,
    })
      .select('_id')
      .lean();

    await Promise.all(
      reviewers.map((rev) =>
        sendNotification({
          recipientId: rev._id,
          eventType: 'PRODUCT_PENDING_APPROVAL',
          title: isReapproval
            ? `Re-approval Needed: "${product.name}"`
            : `New Product Pending Approval: "${product.name}"`,
          body: `${store.name} submitted "${product.name}" (${product.category}) for review before publishing.`,
          metadata: { productId: product._id, storeId: store._id },
        }).catch(() => {})
      )
    );

    await recordAudit({
      actor: sellerUser._id,
      actorRole: sellerUser.role,
      action: isReapproval ? 'PRODUCT_RESUBMITTED_FOR_APPROVAL' : 'PRODUCT_SUBMITTED_FOR_APPROVAL',
      resourceType: 'Product',
      resourceId: product._id,
      details: { storeId: store._id, category: product.category, sku: product.sku },
    });
  } catch {
    // non-fatal notification dispatch
  }
}

async function getSellerProducts(req, res, next) {
  try {
    const storeIds = req.sellerStoreIds?.length ? req.sellerStoreIds : [req.store._id];
    const baseFilter = req.query.storeId ? { store: req.store._id } : { store: { $in: storeIds } };
    const filter = { ...baseFilter };

    if (req.query.category && req.query.category !== 'ALL') {
      filter.category = req.query.category;
    }
    if (req.query.status && req.query.status !== 'ALL') {
      if (req.query.status === 'PENDING' || req.query.status === 'PENDING_APPROVAL') {
        filter.approvalStatus = { $in: ['PENDING', 'PENDING_APPROVAL'] };
      } else if (req.query.status === 'PUBLISHED') {
        filter.approvalStatus = 'APPROVED';
        filter.isPublished = true;
      } else {
        filter.approvalStatus = req.query.status;
      }
    }

    const [products, allForCounts] = await Promise.all([
      Product.find(filter)
        .populate('approvedBy', 'name role')
        .populate('rejectedBy', 'name role')
        .sort({ createdAt: -1 }),
      Product.find(baseFilter).select('approvalStatus isPublished publicationStatus').lean(),
    ]);

    const counts = {
      total: allForCounts.length,
      pending: allForCounts.filter((p) => ['PENDING', 'PENDING_APPROVAL'].includes(p.approvalStatus)).length,
      approved: allForCounts.filter((p) => p.approvalStatus === 'APPROVED').length,
      published: allForCounts.filter((p) => p.approvalStatus === 'APPROVED' && p.isPublished === true).length,
      rejected: allForCounts.filter((p) => p.approvalStatus === 'REJECTED').length,
      draft: allForCounts.filter((p) => p.approvalStatus === 'DRAFT').length,
    };

    return sendSuccess(res, { data: products, meta: { counts } });
  } catch (err) {
    return next(err);
  }
}

async function createProduct(req, res, next) {
  try {
    const store = req.store;
    const requestedDraft = req.body.approvalStatus === 'DRAFT' || req.body.isDraft === true || req.body.isDraft === 'true';
    const payload = stripProtectedFields(req.body);
    payload.store = store._id;

    if (payload.condition) payload.condition = normalizeEnumToken(payload.condition, 'BRAND_NEW');
    if (payload.productType) payload.productType = normalizeEnumToken(payload.productType, 'NEW');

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

    // Sellers never auto-approve or self-publish products; all submitted listings wait for Admin review
    payload.approvalStatus = requestedDraft ? 'DRAFT' : 'PENDING';
    payload.publicationStatus = 'UNPUBLISHED';
    payload.isPublished = false;
    payload.isAvailable = false;
    payload.moderationReason = '';
    if (!requestedDraft) {
      payload.submittedAt = new Date();
      payload.moderationHistory = [
        {
          status: 'PENDING',
          reason: 'Submitted by seller for Admin review',
          actor: req.user._id,
          actorRole: req.user.role,
          at: payload.submittedAt,
        },
      ];
    }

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

    if (!requestedDraft) {
      await notifyAdminsNewPendingProduct({ product, store, sellerUser: req.user });
    }
    invalidateCatalogCaches(product._id).catch(() => {});

    return sendSuccess(res, {
      status: 201,
      message: requestedDraft
        ? 'Product saved as Draft'
        : 'Product submitted successfully. Waiting for Admin approval.',
      data: product,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateProduct(req, res, next) {
  try {
    // Reject explicit attempts by Sellers to set approval or publication fields
    const forbiddenSellerFields = [];
    if (req.body.approvalStatus === 'APPROVED') forbiddenSellerFields.push('approvalStatus=APPROVED');
    if (req.body.publicationStatus === 'PUBLISHED') forbiddenSellerFields.push('publicationStatus=PUBLISHED');
    if (req.body.isPublished === true || req.body.isPublished === 'true') forbiddenSellerFields.push('isPublished=true');
    if (req.body.approvedBy || req.body.approvedAt || req.body.rejectedBy || req.body.rejectedAt) {
      forbiddenSellerFields.push('moderation metadata');
    }
    if (forbiddenSellerFields.length > 0) {
      return sendError(res, {
        status: 403,
        message: 'Forbidden: Sellers cannot approve or publish products directly. Only Admin/Super Admin can approve listings.',
        code: 'APPROVAL_FORBIDDEN',
      });
    }

    const product = await Product.findOne({ _id: req.params.id, store: req.store._id });
    if (!product) {
      return sendError(res, { status: 404, message: 'Product not found in your store', code: 'PRODUCT_NOT_FOUND' });
    }

    const wasApproved = product.approvalStatus === 'APPROVED';
    const wasRejectedOrDraft = ['REJECTED', 'DRAFT'].includes(product.approvalStatus);

    const editableFields = [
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
      'pickupLocation',
      'deliveryPreferences',
      'expiryDate',
      'batchNumber',
      'tags',
    ];

    let complianceChanged = false;
    for (const key of editableFields) {
      if (req.body[key] === undefined) continue;
      let nextVal = req.body[key];
      if (key === 'condition') nextVal = normalizeEnumToken(nextVal, product.condition);
      if (key === 'productType') nextVal = normalizeEnumToken(nextVal, product.productType);

      if (COMPLIANCE_REAPPROVAL_FIELDS.includes(key)) {
        if (serializeComparable(product[key]) !== serializeComparable(nextVal)) {
          complianceChanged = true;
        }
      }
      product[key] = nextVal;
    }

    // Sellers can only activate availability on an already-approved & published product
    if (req.body.isAvailable === true && product.approvalStatus !== 'APPROVED') {
      product.isAvailable = false;
    }

    const requestedPendingResubmit =
      req.body.submitForApproval === true ||
      req.body.approvalStatus === 'PENDING' ||
      req.body.approvalStatus === 'PENDING_APPROVAL';

    let returnedToPending = false;
    if ((wasApproved && complianceChanged) || (wasRejectedOrDraft && (requestedPendingResubmit || product.approvalStatus === 'REJECTED'))) {
      product.approvalStatus = 'PENDING';
      product.publicationStatus = 'UNPUBLISHED';
      product.isPublished = false;
      product.isAvailable = false;
      product.moderationReason = '';
      product.submittedAt = new Date();
      product.moderationHistory.push({
        status: 'PENDING',
        reason: wasApproved
          ? 'Returned to Pending Approval due to compliance-sensitive edits'
          : 'Resubmitted by seller for Admin approval',
        actor: req.user._id,
        actorRole: req.user.role,
        at: new Date(),
      });
      returnedToPending = true;
    } else if (req.body.approvalStatus === 'DRAFT' && !wasApproved) {
      product.approvalStatus = 'DRAFT';
      product.publicationStatus = 'UNPUBLISHED';
      product.isPublished = false;
      product.isAvailable = false;
    } else if (req.body.approvalStatus === 'PAUSED' && wasApproved) {
      product.isAvailable = false;
    }

    await product.save();

    if (returnedToPending) {
      await notifyAdminsNewPendingProduct({
        product,
        store: req.store,
        sellerUser: req.user,
        isReapproval: wasApproved,
      });
    }

    invalidateCatalogCaches(product._id).catch(() => {});

    return sendSuccess(res, {
      message: returnedToPending
        ? 'Product updated and sent for Admin approval before publishing.'
        : 'Product updated cleanly.',
      data: product,
    });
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
    invalidateCatalogCaches(deleted._id).catch(() => {});
    return sendSuccess(res, { message: 'Product deleted' });
  } catch (err) {
    return next(err);
  }
}

async function bulkImportProducts(req, res, next) {
  try {
    const store = req.store;
    let items = req.body.products || [];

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
    const now = new Date();
    for (const rawItem of items) {
      try {
        const safeItem = stripProtectedFields(rawItem);
        const prod = await Product.findOneAndUpdate(
          { store: store._id, sku: safeItem.sku },
          {
            $set: {
              ...safeItem,
              store: store._id,
              approvalStatus: 'PENDING',
              publicationStatus: 'UNPUBLISHED',
              isPublished: false,
              isAvailable: false,
              submittedAt: now,
            },
          },
          { new: true, upsert: true, runValidators: true }
        );
        created.push(prod);
      } catch (e) {
        errors.push({ sku: rawItem.sku, error: e.message });
      }
    }

    if (created.length > 0) {
      await notifyAdminsNewPendingProduct({ product: created[0], store, sellerUser: req.user });
      invalidateCatalogCaches().catch(() => {});
    }

    return sendSuccess(res, {
      status: 201,
      message: `Bulk imported ${created.length} product(s). Submitted for Admin approval.`,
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
