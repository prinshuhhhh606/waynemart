const crypto = require('crypto');
const path = require('path');
const DeliveryPartner = require('../models/DeliveryPartner');
const DeliveryAssignment = require('../models/DeliveryAssignment');
const QuickOrder = require('../models/QuickOrder');
const FleetVehicle = require('../models/FleetVehicle');
const Settlement = require('../models/Settlement');
const User = require('../models/User');
const { sendSuccess, sendError, presentOrderForRole } = require('../views/apiResponseView');
const { respondToAssignment, isPartnerKycEligible, hasVerifiedDeliveryKyc } = require('../services/dispatchService');
const env = require('../config/env');
const { privateDeliveryUploadsDir } = require('../middleware/upload');
const { sendPrivateDocumentFile } = require('../services/documentSecurityService');
const { createLedgerEntry } = require('../services/paymentService');
const { sendNotification } = require('../services/notificationService');
const { emitDomainEvent, recordAudit } = require('../services/auditService');
const {
  isValidCoordinates,
  updateOrderTrackingTelemetry,
  computeRouteStats,
  reverseGeocodeWithMapbox,
} = require('../services/trackingService');
const { parseOptionalCoordinates, hasValidGeoPoint } = require('../services/addressValidationService');
const { haversineDistanceKm } = require('../services/pricingService');
const {
  PREFERRED_GPS_ACCURACY_METERS,
  validateLiveGpsInput,
  applyPartnerGpsReading,
  buildPartnerLocationState,
} = require('../services/gpsTelemetryHelper');

function sha256(val) {
  return crypto.createHash('sha256').update(String(val)).digest('hex');
}

let ioInstance = null;
function setDeliverySocketIo(io) {
  ioInstance = io;
}

const DELIVERY_DOCUMENT_FIELDS = {
  governmentId: 'governmentIdUrl',
  drivingLicence: 'drivingLicenceUrl',
  vehicleRegistration: 'vehicleRegistrationUrl',
  vehicleInsurance: 'vehicleInsuranceUrl',
};

async function submitDeliveryDocuments(req, res, next) {
  try {
    const partner = req.deliveryPartner;
    const files = req.files || {};
    const uploaded = Object.entries(DELIVERY_DOCUMENT_FIELDS).filter(([field]) => files[field]?.[0]);
    if (!uploaded.length) return sendError(res, { status: 400, message: 'Choose at least one KYC or vehicle document to upload.', code: 'DOCUMENT_REQUIRED' });
    for (const [field, schemaField] of uploaded) {
      partner.documents[schemaField] = files[field][0].filename;
      const expiryField = `${field}ExpiryDate`;
      if (req.body[expiryField]) partner.documents[expiryField] = new Date(req.body[expiryField]);
    }
    partner.documents.verified = false;
    partner.documents.verificationStatus = 'PENDING';
    partner.documents.rejectionReason = '';
    partner.status = 'PENDING_VERIFICATION';
    partner.isOnline = false;
    await partner.save();
    return sendSuccess(res, { message: 'Documents uploaded securely and sent to Admin for verification.', data: { verificationStatus: partner.documents.verificationStatus, status: partner.status } });
  } catch (err) {
    return next(err);
  }
}

async function getDeliveryDocument(req, res, next) {
  try {
    const schemaField = DELIVERY_DOCUMENT_FIELDS[req.params.documentType];
    if (!schemaField) return sendError(res, { status: 400, message: 'Unknown delivery document type.', code: 'INVALID_DOCUMENT_TYPE' });
    const partner = req.deliveryPartner;
    const storedFilename = partner.documents?.[schemaField];
    if (!storedFilename) return sendError(res, { status: 404, message: 'Document not found.', code: 'DOCUMENT_NOT_FOUND' });
    return sendPrivateDocumentFile(res, next, {
      rootDir: privateDeliveryUploadsDir,
      filename: storedFilename,
      notFoundMessage: 'Document not found.',
    });
  } catch (err) {
    return next(err);
  }
}

async function getDeliveryHistory(req, res, next) {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const filter = { deliveryPartner: req.deliveryPartner._id };
    const status = String(req.query.status || 'ALL').toUpperCase();
    if (status !== 'ALL') {
      if (!['DELIVERED', 'CANCELLED'].includes(status)) return sendError(res, { status: 400, message: 'History status must be DELIVERED, CANCELLED or ALL.', code: 'INVALID_HISTORY_STATUS' });
      filter.status = status;
    } else filter.status = { $in: ['DELIVERED', 'CANCELLED'] };
    if (req.query.search) filter.orderNumber = { $regex: String(req.query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    if (req.query.from || req.query.to) {
      filter.createdAt = {};
      if (req.query.from) filter.createdAt.$gte = new Date(req.query.from);
      if (req.query.to) filter.createdAt.$lte = new Date(req.query.to);
    }
    const [total, orders] = await Promise.all([
      QuickOrder.countDocuments(filter),
      QuickOrder.find(filter)
        .select('orderNumber status store deliveryAddress.line1 deliveryAddress.city deliveryAddress.location priceSnapshot.deliveryFeeEarning deliveredAt updatedAt createdAt timeline')
        .populate('store', 'name address')
        .sort({ deliveredAt: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);
    return sendSuccess(res, { data: { items: orders.map((order) => presentOrderForRole(order, 'DELIVERY_PARTNER')), page, limit, total, totalPages: Math.ceil(total / limit) } });
  } catch (err) {
    return next(err);
  }
}

async function registerDeliveryPartner(req, res, next) {
  try {
    const {
      fullName,
      phone,
      email,
      profilePhoto = '',
      governmentIdType = 'AADHAAR',
      governmentIdNumber = '',
      drivingLicenceNumber = '',
      vehicleType = 'BIKE',
      vehicleNumber,
      bankDetails = {},
      lat,
      lng,
      accuracy,
    } = req.body || {};

    const cleanEmail = String(email || req.user.email || '').trim().toLowerCase();
    const cleanPhone = String(phone || req.user.phone || '').trim();
    const cleanVehicle = vehicleNumber ? String(vehicleNumber).trim().toUpperCase() : '';
    const cleanLicence = String(drivingLicenceNumber || '').trim();
    const cleanGovtNum = String(governmentIdNumber || '').trim();
    const accuracyThreshold = env.deliveryGpsAccuracyThresholdMeters;
    const hasInitialAccuracy = accuracy !== undefined && accuracy !== null && accuracy !== '';
    let initialGpsCheck = null;
    let initialCoords = null;
    if (lat !== undefined && lng !== undefined && lat !== null && lng !== null) {
      if (hasInitialAccuracy) {
        initialGpsCheck = validateLiveGpsInput({
          lat,
          lng,
          accuracy,
          capturedAt: req.body?.capturedAt ?? req.body?.timestamp,
          gracePeriodMs: env.deliveryGpsGracePeriodMs,
          acceptedLimitMeters: accuracyThreshold,
        });
        if (!initialGpsCheck.ok) {
          return sendError(res, {
            status: 400,
            message: initialGpsCheck.message,
            code: initialGpsCheck.code,
          });
        }
      } else {
        initialCoords = parseOptionalCoordinates(lat, lng);
      }
    }

    const existing = await DeliveryPartner.findOne({ user: req.user._id });

    // Check uniqueness conflicts against OTHER partners before creating or completing profile
    const conflictOr = [];
    if (cleanEmail) conflictOr.push({ email: cleanEmail });
    if (cleanPhone) conflictOr.push({ phone: cleanPhone });
    if (cleanVehicle) conflictOr.push({ vehicleNumber: cleanVehicle });
    if (cleanLicence) conflictOr.push({ 'documents.drivingLicenceNumber': cleanLicence });
    if (conflictOr.length) {
      const conflictPartner = await DeliveryPartner.findOne({
        ...(existing ? { _id: { $ne: existing._id } } : { user: { $ne: req.user._id } }),
        $or: conflictOr,
      }).lean();
      if (conflictPartner) {
        if (cleanVehicle && conflictPartner.vehicleNumber === cleanVehicle) {
          return sendError(res, {
            status: 409,
            message: 'This vehicle number is already registered with another delivery partner.',
            code: 'VEHICLE_NUMBER_EXISTS',
          });
        }
        if (cleanLicence && conflictPartner.documents?.drivingLicenceNumber === cleanLicence) {
          return sendError(res, {
            status: 409,
            message: 'This driving licence number is already registered with another delivery partner.',
            code: 'LICENCE_EXISTS',
          });
        }
        if (cleanPhone && conflictPartner.phone === cleanPhone) {
          return sendError(res, {
            status: 409,
            message: 'This mobile number is already registered with another delivery partner.',
            code: 'PHONE_EXISTS',
          });
        }
        return sendError(res, {
          status: 409,
          message: 'This email is already registered with another delivery partner.',
          code: 'EMAIL_EXISTS',
        });
      }
    }

    if (cleanVehicle) {
      const fleetTaken = await FleetVehicle.findOne({ vehicleNumber: cleanVehicle }).lean();
      if (fleetTaken?.assignedPartner && (!existing || String(fleetTaken.assignedPartner) !== String(existing._id))) {
        return sendError(res, {
          status: 409,
          message: 'This vehicle number is already assigned to another fleet partner.',
          code: 'VEHICLE_NUMBER_EXISTS',
        });
      }
    }

    if (existing) {
      // Complete only missing/incomplete fields without duplicating the profile
      const updatedFields = [];
      if (!existing.fullName && (fullName || req.user.name)) {
        existing.fullName = String(fullName || req.user.name).trim();
        updatedFields.push('fullName');
      }
      if (!existing.phone && cleanPhone) {
        existing.phone = cleanPhone;
        updatedFields.push('phone');
      }
      if (!existing.vehicleNumber && cleanVehicle) {
        existing.vehicleNumber = cleanVehicle;
        updatedFields.push('vehicleNumber');
      }
      if (!existing.documents?.drivingLicenceNumber && cleanLicence) {
        existing.documents.drivingLicenceNumber = cleanLicence;
        updatedFields.push('drivingLicenceNumber');
      }
      if (
        (!existing.documents?.governmentIdNumberMasked ||
          ['XXXX0000', 'XXXX1234'].includes(existing.documents.governmentIdNumberMasked)) &&
        cleanGovtNum
      ) {
        existing.documents.governmentIdType = governmentIdType || existing.documents.governmentIdType;
        existing.documents.governmentIdNumberMasked = `XXXX${cleanGovtNum.slice(-4)}`;
        updatedFields.push('governmentIdNumberMasked');
      }
      const acct = String(bankDetails?.accountNumber || '').trim();
      if (
        (!existing.bankDetails?.accountNumberMasked || existing.bankDetails.accountNumberMasked === 'XXXX0000') &&
        acct.length > 4
      ) {
        existing.bankDetails.accountHolder = bankDetails.accountHolder || existing.fullName;
        existing.bankDetails.accountNumberMasked = `XXXX${acct.slice(-4)}`;
        if (bankDetails.ifscCode) existing.bankDetails.ifscCode = bankDetails.ifscCode;
        if (bankDetails.upiId) existing.bankDetails.upiId = bankDetails.upiId;
        updatedFields.push('bankDetails');
      }
      if (initialGpsCheck?.ok) {
        applyPartnerGpsReading({
          partner: existing,
          coords: initialGpsCheck.coords,
          accuracyMeters: initialGpsCheck.accuracy,
          source: 'REGISTRATION',
          acceptedLimitMeters: accuracyThreshold,
        });
        updatedFields.push('currentLocation');
      } else if (!hasValidGeoPoint(existing.currentLocation) && initialCoords) {
        existing.currentLocation = { type: 'Point', coordinates: initialCoords };
        existing.locationUpdatedAt = new Date();
        existing.gpsPermissionGranted = true;
        updatedFields.push('currentLocation');
      }
      if (updatedFields.length) await existing.save();

      if (existing.vehicleNumber) {
        await FleetVehicle.findOneAndUpdate(
          { vehicleNumber: existing.vehicleNumber },
          {
            $setOnInsert: {
              vehicleNumber: existing.vehicleNumber,
              vehicleType: existing.vehicleType,
              assignedPartner: existing._id,
              ownershipType: 'PARTNER_OWNED',
            },
          },
          { upsert: true }
        );
      }

      if (req.user.role === 'CUSTOMER') {
        await User.findByIdAndUpdate(req.user._id, { role: 'DELIVERY_PARTNER' });
      }

      return sendSuccess(res, {
        status: 200,
        message: updatedFields.length
          ? 'Incomplete delivery partner details updated. Redirecting to dashboard.'
          : 'Existing delivery partner profile loaded. Redirecting to dashboard.',
        data: {
          ...existing.toObject(),
          partner: existing.toObject(),
          alreadyRegistered: true,
          updatedFields,
        },
      });
    }

    const acct = String(bankDetails?.accountNumber || '').trim();
    const resolvedVehicleNumber =
      cleanVehicle || `KA01SW${Math.floor(1000 + Math.random() * 9000)}`;
    const partner = new DeliveryPartner({
      user: req.user._id,
      fullName: String(fullName || req.user.name || '').trim(),
      phone: cleanPhone || '9999999999',
      email: cleanEmail,
      profilePhoto,
      documents: {
        governmentIdType,
        governmentIdNumberMasked: cleanGovtNum ? `XXXX${cleanGovtNum.slice(-4)}` : 'XXXX1234',
        drivingLicenceNumber: cleanLicence,
        verified: false,
      },
      vehicleType,
      vehicleNumber: resolvedVehicleNumber,
      bankDetails: {
        accountHolder: bankDetails?.accountHolder || req.user.name,
        accountNumberMasked: acct.length > 4 ? `XXXX${acct.slice(-4)}` : 'XXXX0000',
        ifscCode: bankDetails?.ifscCode || '',
        upiId: bankDetails?.upiId || '',
      },
      ...(initialCoords
        ? {
            currentLocation: { type: 'Point', coordinates: initialCoords },
            locationUpdatedAt: new Date(),
            gpsPermissionGranted: true,
          }
        : {}),
      status: 'PENDING_VERIFICATION',
    });
    if (initialGpsCheck?.ok) {
      applyPartnerGpsReading({
        partner,
        coords: initialGpsCheck.coords,
        accuracyMeters: initialGpsCheck.accuracy,
        source: 'REGISTRATION',
        acceptedLimitMeters: accuracyThreshold,
      });
    }
    await partner.save();

    await FleetVehicle.findOneAndUpdate(
      { vehicleNumber: partner.vehicleNumber },
      {
        $setOnInsert: {
          vehicleNumber: partner.vehicleNumber,
          vehicleType: partner.vehicleType,
          assignedPartner: partner._id,
          ownershipType: 'PARTNER_OWNED',
        },
      },
      { upsert: true }
    );

    if (req.user.role === 'CUSTOMER') {
      await User.findByIdAndUpdate(req.user._id, { role: 'DELIVERY_PARTNER' });
    }

    await recordAudit({
      actor: req.user._id,
      actorRole: 'DELIVERY_PARTNER',
      action: 'DELIVERY_PARTNER_REGISTERED',
      resourceType: 'DeliveryPartner',
      resourceId: partner._id,
    });

    return sendSuccess(res, {
      status: 201,
      message: 'Delivery partner registration submitted for verification',
      data: partner,
    });
  } catch (err) {
    return next(err);
  }
}

async function getDeliveryDashboard(req, res, next) {
  try {
    const partner = req.deliveryPartner || (await DeliveryPartner.findOne({ user: req.user._id }));
    if (!partner) {
      return sendSuccess(res, {
        message: 'Complete your delivery partner onboarding details to activate your profile.',
        data: {
          needsOnboarding: true,
          partner: null,
          runtime: {
            deliveryTestMode: env.deliveryTestMode,
            kycVerified: false,
            kycTestModeBypass: false,
            preferredAccuracyMeters: PREFERRED_GPS_ACCURACY_METERS,
            gpsAccuracyThresholdMeters: env.deliveryGpsAccuracyThresholdMeters,
            gpsAcquisitionWindowMs: env.deliveryGpsAcquisitionWindowMs,
            gpsGracePeriodMs: env.deliveryGpsGracePeriodMs,
            mapboxConfigured: Boolean(env.mapboxApiKey),
            mapboxPublicToken: env.mapboxPublicToken,
            nodeEnv: env.nodeEnv,
          },
          kpis: {
            isOnline: false,
            status: 'NOT_REGISTERED',
            totalDeliveries: 0,
            availableRequests: 0,
            pendingRequests: 0,
            activeDeliveries: 0,
            todayDeliveries: 0,
            cancelledDeliveries: 0,
            averageDeliveryMinutes: 0,
            customerRating: 0,
            customerRatingCount: 0,
            completedDeliveries: 0,
            todayEarnings: 0,
            weeklyEarnings: 0,
            weeklyDeliveries: 0,
            totalEarnings: 0,
            walletBalance: 0,
            codCollectedPending: 0,
            gpsVerified: false,
            kycVerified: false,
            kycStatus: 'NOT_SUBMITTED',
          },
          availableRequests: [],
          activeDeliveries: [],
          deliveryHistory: [],
          settlements: [],
        },
      });
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const weekStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [offeredAssignments, activeOrders, historyOrders, settlements, todaySummary, weekSummary] = await Promise.all([
      DeliveryAssignment.find({
        currentCandidate: partner._id,
        status: 'OFFERED',
        currentOfferExpiresAt: { $gt: new Date() },
      })
        .select({
          dispatchCode: 1,
          dispatchRound: 1,
          currentOfferId: 1,
          order: 1,
          store: 1,
          currentOfferExpiresAt: 1,
          kycTestModeActive: 1,
          attempts: { $slice: -1 },
        })
        .populate({
          path: 'order',
          select: 'orderNumber priceSnapshot.deliveryFeeEarning priceSnapshot.deliveryFee deliveryAddress createdAt preferredVehicleType estimatedMinutes',
        })
        .populate('store', 'name address location')
        .lean(),
      QuickOrder.find({
        deliveryPartner: partner._id,
        status: { $in: ['READY_FOR_PICKUP', 'PICKED_UP', 'OUT_FOR_DELIVERY'] },
      })
        .select(
          'orderNumber status estimatedMinutes priceSnapshot.grandTotal priceSnapshot.deliveryFeeEarning deliveryAddress.line1 deliveryAddress.city deliveryAddress.location deliveryAddress.phone deliveryAddress.contactlessDelivery store paymentMethod trackingMeta.trackingPhase trackingMeta.routePolyline trackingMeta.routeProvider trackingMeta.riderToStoreKm trackingMeta.riderToStoreEtaMin trackingMeta.riderToCustomerKm trackingMeta.riderToCustomerEtaMin trackingMeta.lastLocationUpdatedAt createdAt'
        )
        .populate('store', 'name address location phone')
        .sort({ createdAt: -1 })
        .lean(),
      QuickOrder.find({
        deliveryPartner: partner._id,
        status: { $in: ['DELIVERED', 'CANCELLED'] },
      })
        .select(
          'orderNumber status store deliveryAddress.line1 priceSnapshot.deliveryFeeEarning deliveredAt updatedAt createdAt'
        )
        .populate('store', 'name address')
        .sort({ deliveredAt: -1, createdAt: -1 })
        .limit(40)
        .lean(),
      Settlement.find({ deliveryPartner: partner._id }).sort({ createdAt: -1 }).limit(10).lean(),
      QuickOrder.aggregate([
        { $match: { deliveryPartner: partner._id, status: 'DELIVERED', deliveredAt: { $gte: todayStart } } },
        { $group: { _id: null, count: { $sum: 1 }, earnings: { $sum: '$priceSnapshot.deliveryFeeEarning' } } },
      ]),
      QuickOrder.aggregate([
        { $match: { deliveryPartner: partner._id, status: 'DELIVERED', deliveredAt: { $gte: weekStart } } },
        { $group: { _id: null, count: { $sum: 1 }, earnings: { $sum: '$priceSnapshot.deliveryFeeEarning' } } },
      ]),
    ]);
    const todayTotals = todaySummary[0] || { count: 0, earnings: 0 };
    const weekTotals = weekSummary[0] || { count: 0, earnings: 0 };
    const kycVerified = hasVerifiedDeliveryKyc(partner);
    const locationState = buildPartnerLocationState(
      partner,
      env.deliveryGpsGracePeriodMs,
      env.deliveryGpsAccuracyThresholdMeters
    );
    const gpsVerified = Boolean(
      partner.gpsPermissionGranted &&
        hasValidGeoPoint(partner.currentLocation) &&
        !locationState.gpsIsStale &&
        Number.isFinite(Number(partner.lastLocationAccuracy)) &&
        Number(partner.lastLocationAccuracy) <= env.deliveryGpsAccuracyThresholdMeters
    );

    const activeDashCoords =
      locationState?.latestGpsReading?.coordinates ||
      locationState?.lastVerifiedLocation?.coordinates ||
      partner.currentLocation?.coordinates ||
      null;
    const resolvedAddress =
      env.mapboxApiKey && isValidCoordinates(activeDashCoords)
        ? await reverseGeocodeWithMapbox(activeDashCoords[1], activeDashCoords[0]).catch(() => null)
        : null;

    return sendSuccess(res, {
      data: {
        needsOnboarding: false,
        partner,
        runtime: {
          deliveryTestMode: env.deliveryTestMode,
          kycVerified,
          kycTestModeBypass: Boolean(env.deliveryTestMode && partner.status === 'ACTIVE' && !kycVerified),
          preferredAccuracyMeters: PREFERRED_GPS_ACCURACY_METERS,
          gpsAccuracyThresholdMeters: env.deliveryGpsAccuracyThresholdMeters,
          gpsAcquisitionWindowMs: env.deliveryGpsAcquisitionWindowMs,
          gpsGracePeriodMs: env.deliveryGpsGracePeriodMs,
          mapboxConfigured: Boolean(env.mapboxApiKey),
          mapboxPublicToken: env.mapboxPublicToken,
          nodeEnv: env.nodeEnv,
        },
        locationState: resolvedAddress ? { ...locationState, resolvedAddress } : locationState,
        kpis: {
          isOnline: partner.isOnline,
          accountStatus: partner.status,
          kycVerified,
          kycStatus: partner.documents?.verificationStatus || 'NOT_SUBMITTED',
          gpsVerified,
          availableRequests: offeredAssignments.length,
          pendingRequests: offeredAssignments.length,
          activeDeliveries: activeOrders.length,
          totalDeliveries: (partner.metrics?.completedDeliveries || 0) + activeOrders.length,
          todayDeliveries: todayTotals.count,
          cancelledDeliveries: partner.metrics.cancelledCount || 0,
          averageDeliveryMinutes: partner.metrics.avgDeliveryMinutes || 0,
          customerRating: partner.metrics.ratingAverage || 0,
          customerRatingCount: partner.metrics.ratingCount || 0,
          completedDeliveries: partner.metrics.completedDeliveries,
          todayEarnings: Number(Number(todayTotals.earnings).toFixed(2)),
          weeklyEarnings: Number(Number(weekTotals.earnings).toFixed(2)),
          weeklyDeliveries: weekTotals.count,
          totalEarnings: partner.totalEarnings || 0,
          walletBalance: partner.walletBalance,
          codCollectedPending: partner.codCollectedPending,
        },
        availableRequests: offeredAssignments.map((assignment) => {
          const latestAttempt = assignment.attempts?.[assignment.attempts.length - 1];
          const round = Number(assignment.dispatchRound || latestAttempt?.round || 1);
          const offerId = String(latestAttempt?.offerId || assignment.currentOfferId || '');
          return {
            ...assignment,
            assignmentId: assignment._id,
            dispatchRound: round,
            offerId,
          };
        }),
        activeDeliveries: activeOrders.map((o) => presentOrderForRole(o, 'DELIVERY_PARTNER')),
        deliveryHistory: historyOrders.map((o) => presentOrderForRole(o, 'DELIVERY_PARTNER')),
        settlements,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getDeliveryStatus(req, res, next) {
  try {
    const partner = req.deliveryPartner || (await DeliveryPartner.findOne({ user: req.user._id }).lean());
    if (!partner) {
      return sendSuccess(res, {
        data: {
          isRegistered: false,
          needsOnboarding: true,
          status: 'NOT_REGISTERED',
          isOnline: false,
          kycVerified: false,
          deliveryTestMode: env.deliveryTestMode,
          gpsAccuracyThresholdMeters: env.deliveryGpsAccuracyThresholdMeters,
          gpsAcquisitionWindowMs: env.deliveryGpsAcquisitionWindowMs,
          mapboxConfigured: Boolean(env.mapboxApiKey),
          mapboxPublicToken: env.mapboxPublicToken,
          gpsPermissionGranted: Boolean(partner?.gpsPermissionGranted),
          currentLocation: null,
          locationUpdatedAt: null,
          lastLocationAccuracy: null,
          activeDeliveriesCount: 0,
        },
      });
    }
    const kycVerified = hasVerifiedDeliveryKyc(partner);
    const locationState = buildPartnerLocationState(
      partner,
      env.deliveryGpsGracePeriodMs,
      env.deliveryGpsAccuracyThresholdMeters
    );
    return sendSuccess(res, {
      data: {
        isRegistered: true,
        needsOnboarding: false,
        partnerId: partner._id,
        status: partner.status,
        isOnline: partner.isOnline,
        kycVerified,
        kycStatus: partner.documents?.verificationStatus || 'NOT_SUBMITTED',
        kycTestModeBypass: Boolean(env.deliveryTestMode && partner.status === 'ACTIVE' && !kycVerified),
        deliveryTestMode: env.deliveryTestMode,
        preferredAccuracyMeters: PREFERRED_GPS_ACCURACY_METERS,
        gpsAccuracyThresholdMeters: env.deliveryGpsAccuracyThresholdMeters,
        gpsAcquisitionWindowMs: env.deliveryGpsAcquisitionWindowMs,
        gpsGracePeriodMs: env.deliveryGpsGracePeriodMs,
        mapboxConfigured: Boolean(env.mapboxApiKey),
        mapboxPublicToken: env.mapboxPublicToken,
        gpsPermissionGranted: Boolean(partner.gpsPermissionGranted),
        currentLocation: partner.currentLocation || null,
        locationUpdatedAt: partner.locationUpdatedAt || null,
        lastLocationAccuracy: partner.lastLocationAccuracy ?? null,
        ...locationState,
        activeDeliveriesCount: partner.activeOrderCount || (partner.activeOrderIds?.length || 0),
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateDeliveryLocation(req, res, next) {
  // Never switch availability automatically when only posting GPS coordinates
  req.body = { ...(req.body || {}), isOnline: undefined };
  return toggleOnlineAndHeartbeat(req, res, next);
}

async function toggleOnlineAndHeartbeat(req, res, next) {
  try {
    const partner = req.deliveryPartner;
    const {
      riderId,
      isOnline,
      lat,
      lng,
      accuracy,
      heading,
      speedKmh,
      shiftSchedule,
      gpsPermissionGranted,
      source,
      manualFallback,
    } = req.body || {};
    if (riderId !== undefined && riderId !== null && String(riderId).trim() !== '' && String(riderId) !== String(partner._id)) {
      return sendError(res, {
        status: 403,
        message: 'riderId does not match the authenticated delivery partner',
        code: 'RIDER_ID_MISMATCH',
      });
    }
    const now = new Date();
    partner.lastHeartbeatAt = now;

    if (manualFallback === true || source === 'MANUAL_FALLBACK') {
      const manualCoords = parseOptionalCoordinates(lat, lng);
      if (!manualCoords) {
        return sendError(res, {
          status: 400,
          message: 'Valid manual latitude and longitude are required.',
          code: 'INVALID_COORDINATES',
        });
      }
      partner.gpsPermissionGranted = false;
      partner.isOnline = false;
      partner.locationSource = 'MANUAL_FALLBACK';
      partner.gpsConfidenceLevel = 'MANUAL';
      partner.latestGpsReading = {
        coordinates: manualCoords,
        accuracy: null,
        confidence: 'MANUAL',
        source: 'MANUAL_FALLBACK',
        capturedAt: now,
      };
      await partner.save();
      const locationState = buildPartnerLocationState(
        partner,
        env.deliveryGpsGracePeriodMs,
        env.deliveryGpsAccuracyThresholdMeters
      );
      return sendSuccess(res, {
        message: 'Manual fallback location saved. Enable browser GPS permission to receive live auto-dispatch requests.',
        data: {
          isOnline: false,
          gpsPermissionGranted: false,
          gpsDispatchEligible: false,
          preferredAccuracyMeters: PREFERRED_GPS_ACCURACY_METERS,
          accuracyThresholdMeters: env.deliveryGpsAccuracyThresholdMeters,
          ...locationState,
        },
      });
    }

    if (gpsPermissionGranted === false) {
      partner.gpsPermissionGranted = false;
      partner.isOnline = false;
      await partner.save();
      if (ioInstance) {
        const denyPayload = {
          partnerId: partner._id,
          fullName: partner.fullName,
          status: partner.status,
          isOnline: false,
          coordinates: partner.currentLocation?.coordinates,
          lastLocationAccuracy: partner.lastLocationAccuracy,
          updatedAt: partner.locationUpdatedAt,
        };
        ioInstance.to('admin:ops').emit('fleet:location_update', denyPayload);
        ioInstance.to('admin:ops').emit('delivery:availability_changed', denyPayload);
      }
      console.warn('[Delivery GPS]', JSON.stringify({
        partnerId: String(partner._id),
        latitude: partner.currentLocation?.coordinates?.[1] ?? null,
        longitude: partner.currentLocation?.coordinates?.[0] ?? null,
        accuracyMeters: partner.lastLocationAccuracy,
        gpsLastUpdatedAt: partner.locationUpdatedAt,
        isOnline: false,
        transitionReason: 'browser location permission denied; rider set offline',
      }));
      const locationState = buildPartnerLocationState(
        partner,
        env.deliveryGpsGracePeriodMs,
        env.deliveryGpsAccuracyThresholdMeters
      );
      return sendSuccess(res, {
        message: 'GPS permission denied; use manual location fallback or allow location access.',
        data: {
          isOnline: false,
          gpsPermissionGranted: false,
          gpsDispatchEligible: false,
          ...locationState,
        },
      });
    }

    const accuracyThreshold = env.deliveryGpsAccuracyThresholdMeters;
    let gpsAccuracyDispatchEligible = true;
    let hasGpsAccuracyReading = false;
    let reportedAccuracy = null;
    let readingClassification = null;

    if (lat !== undefined || lng !== undefined || accuracy !== undefined) {
      const gpsCheck = validateLiveGpsInput({
        lat,
        lng,
        accuracy,
        heading,
        speedKmh,
        capturedAt: req.body?.capturedAt ?? req.body?.timestamp,
        gracePeriodMs: env.deliveryGpsGracePeriodMs,
        acceptedLimitMeters: accuracyThreshold,
      });
      if (!gpsCheck.ok) {
        return sendError(res, {
          status: 400,
          message: gpsCheck.message,
          code: gpsCheck.code,
        });
      }

      reportedAccuracy = gpsCheck.accuracy;
      hasGpsAccuracyReading = true;
      readingClassification = applyPartnerGpsReading({
        partner,
        coords: gpsCheck.coords,
        accuracyMeters: gpsCheck.accuracy,
        source: source || (isOnline !== undefined ? 'AVAILABILITY_TOGGLE' : 'BROWSER_SYNC'),
        heading,
        speedKmh,
        now,
        acceptedLimitMeters: accuracyThreshold,
      });
      gpsAccuracyDispatchEligible = readingClassification.isDispatchEligible;
    }

    if (isOnline !== undefined) {
      if (isOnline && (partner.status !== 'ACTIVE' || !isPartnerKycEligible(partner))) {
        return sendError(res, {
          status: 403,
          message:
            partner.status !== 'ACTIVE'
              ? `Cannot go online while status is ${partner.status}`
              : 'Delivery partner verification is required before going online.',
          code: partner.status !== 'ACTIVE' ? 'PARTNER_NOT_ACTIVE' : 'PARTNER_NOT_VERIFIED',
        });
      }
      if (isOnline && gpsAccuracyDispatchEligible && !isValidCoordinates(partner.currentLocation?.coordinates)) {
        return sendError(res, {
          status: 400,
          message: 'Valid GPS coordinates are required before going online',
          code: 'INVALID_COORDINATES',
        });
      }
      if (isOnline && !hasGpsAccuracyReading) {
        return sendError(res, {
          status: 400,
          message: 'A fresh GPS fix with accuracy in meters is required to go online.',
          code: 'GPS_FIX_REQUIRED',
        });
      }
      if (isOnline === false) partner.isOnline = false;
      else if (gpsAccuracyDispatchEligible) partner.isOnline = true;
    }

    if (shiftSchedule) {
      partner.shiftSchedule = { ...partner.shiftSchedule, ...shiftSchedule };
    }

    await partner.save();
    console.info('[Delivery GPS]', JSON.stringify({
      partnerId: String(partner._id),
      latitude: lat === undefined ? partner.currentLocation?.coordinates?.[1] : Number(lat),
      longitude: lng === undefined ? partner.currentLocation?.coordinates?.[0] : Number(lng),
      accuracyMeters: reportedAccuracy ?? partner.lastLocationAccuracy,
      confidence: readingClassification?.confidence || partner.gpsConfidenceLevel,
      source: readingClassification?.source || partner.locationSource,
      gpsLastUpdatedAt: partner.locationUpdatedAt,
      heartbeatAt: partner.lastHeartbeatAt,
      isOnline: partner.isOnline,
      transitionReason: !gpsAccuracyDispatchEligible
        ? `weak GPS (${reportedAccuracy}m > ${accuracyThreshold}m); retained previous verified location`
        : isOnline === false
        ? 'partner chose offline'
        : `${readingClassification?.confidence || 'GOOD'} GPS stored`,
    }));

    // Update live route, distances & ETA for every active order assigned to this rider
    if (partner.activeOrderIds?.length && isValidCoordinates(partner.currentLocation?.coordinates)) {
      const activeOrders = await QuickOrder.find({
        _id: { $in: partner.activeOrderIds },
        status: { $nin: ['DELIVERED', 'CANCELLED', 'REJECTED'] },
      }).populate('store', 'location name address prepTimeMinutes');

      for (const activeOrder of activeOrders) {
        await updateOrderTrackingTelemetry({
          order: activeOrder,
          riderCoords: partner.currentLocation.coordinates,
          updatedAt: partner.locationUpdatedAt,
        }).catch(() => {});
      }
    }

    if (ioInstance) {
      const broadcastPayload = {
        partnerId: partner._id,
        fullName: partner.fullName,
        status: partner.status,
        isOnline: partner.isOnline,
        kycVerified: hasVerifiedDeliveryKyc(partner),
        kycTestModeBypass: Boolean(env.deliveryTestMode && partner.status === 'ACTIVE' && !hasVerifiedDeliveryKyc(partner)),
        lastLocationAccuracy: partner.lastLocationAccuracy,
        gpsConfidenceLevel: partner.gpsConfidenceLevel,
        locationSource: partner.locationSource,
        coordinates: partner.currentLocation?.coordinates,
        updatedAt: partner.locationUpdatedAt,
      };
      ioInstance.to('admin:ops').emit('fleet:location_update', broadcastPayload);
      if (isOnline !== undefined || gpsPermissionGranted === false) {
        ioInstance.to('admin:ops').emit('delivery:availability_changed', broadcastPayload);
        ioInstance.to(`delivery:${partner._id}`).emit('delivery:availability_changed', broadcastPayload);
      }
    }

    const locationState = buildPartnerLocationState(partner, env.deliveryGpsGracePeriodMs, accuracyThreshold);
    const activeCoordsForGeocode =
      locationState?.latestGpsReading?.coordinates ||
      partner.currentLocation?.coordinates ||
      null;
    const resolvedAddress =
      env.mapboxApiKey && isValidCoordinates(activeCoordsForGeocode)
        ? await reverseGeocodeWithMapbox(activeCoordsForGeocode[1], activeCoordsForGeocode[0]).catch(() => null)
        : null;
    return sendSuccess(res, {
      message: readingClassification?.statusMessage || 'Partner status & GPS updated',
      data: {
        isOnline: partner.isOnline,
        gpsDispatchEligible: gpsAccuracyDispatchEligible,
        reportedAccuracyMeters: reportedAccuracy,
        preferredAccuracyMeters: PREFERRED_GPS_ACCURACY_METERS,
        accuracyThresholdMeters: accuracyThreshold,
        deliveryTestMode: env.deliveryTestMode,
        kycTestModeBypass: Boolean(env.deliveryTestMode && partner.status === 'ACTIVE' && !hasVerifiedDeliveryKyc(partner)),
        mapboxConfigured: Boolean(env.mapboxApiKey),
        mapboxPublicToken: env.mapboxPublicToken,
        resolvedAddress,
        currentLocation: partner.currentLocation,
        locationUpdatedAt: partner.locationUpdatedAt,
        lastLocationAccuracy: partner.lastLocationAccuracy,
        ...locationState,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function ackAssignmentReceipt(req, res, next) {
  try {
    const now = new Date();
    const updated = await DeliveryAssignment.findOneAndUpdate(
      {
        _id: req.params.assignmentId,
        currentCandidate: req.deliveryPartner._id,
        status: 'OFFERED',
      },
      {
        $set: {
          requestReceivedResult: 'RECEIVED',
          requestReceivedAt: now,
        },
      },
      { new: true }
    );
    if (!updated) {
      return sendError(res, { status: 404, message: 'Active offer not found', code: 'OFFER_NOT_FOUND' });
    }
    if (updated.attempts?.length) {
      const lastAttempt = updated.attempts[updated.attempts.length - 1];
      if (String(lastAttempt.partner) === String(req.deliveryPartner._id) && lastAttempt.status === 'OFFERED') {
        lastAttempt.receivedAt = lastAttempt.receivedAt || now;
        await updated.save();
      }
    }
    if (ioInstance) {
      ioInstance.to('admin:ops').emit('dispatch:monitor_update', {
        assignmentId: updated._id,
        orderId: updated.order,
        requestReceivedResult: 'RECEIVED',
        requestReceivedAt: now,
      });
    }
    return sendSuccess(res, { message: 'Request receipt recorded', data: { assignmentId: updated._id, receivedAt: now } });
  } catch (err) {
    return next(err);
  }
}

async function respondAssignment(req, res, next) {
  try {
    const { decision, rejectionReason } = req.body;
    if (!['ACCEPT', 'REJECT'].includes(decision)) {
      return sendError(res, { status: 400, message: 'Decision must be ACCEPT or REJECT', code: 'INVALID_DECISION' });
    }
    const result = await respondToAssignment({
      assignmentId: req.params.assignmentId,
      partnerId: req.deliveryPartner._id,
      decision,
      rejectionReason,
    });
    return sendSuccess(res, {
      message: decision === 'ACCEPT' ? 'Delivery accepted! Navigate to store for pickup.' : 'Delivery offer rejected',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function markArrivedAtStore(req, res, next) {
  try {
    const partner = req.deliveryPartner;
    const order = await QuickOrder.findOne({
      _id: req.params.orderId,
      deliveryPartner: partner._id,
      status: 'READY_FOR_PICKUP',
    }).populate('store', 'location name owner status addressVerified');
    if (!order) {
      return sendError(res, { status: 404, message: 'Assigned pickup order not found', code: 'ORDER_NOT_FOUND' });
    }

    const storeCoords = order.store?.location?.coordinates;
    const riderCoords = partner.currentLocation?.coordinates;
    if (
      order.store?.status !== 'ACTIVE' ||
      !order.store.addressVerified ||
      !hasValidGeoPoint(order.store?.location) ||
      !isValidCoordinates(riderCoords) ||
      !partner.locationUpdatedAt ||
      Date.now() - new Date(partner.locationUpdatedAt).getTime() > 2 * 60 * 1000
    ) {
      return sendError(res, {
        status: 409,
        message: 'Verified store and live rider GPS coordinates are required',
        code: 'GPS_REQUIRED',
      });
    }
    if (haversineDistanceKm(storeCoords, riderCoords) > 0.25) {
      return sendError(res, {
        status: 409,
        message: 'Move within 250 metres of the store to mark arrival',
        code: 'RIDER_NOT_AT_STORE',
      });
    }

    if (order.trackingMeta?.trackingPhase === 'RIDER_ARRIVED_AT_SELLER') {
      return sendSuccess(res, { message: 'Arrival already recorded', data: { orderId: order._id } });
    }

    const arrivedAt = new Date();
    const updatedOrder = await QuickOrder.findOneAndUpdate(
      {
        _id: order._id,
        deliveryPartner: partner._id,
        status: 'READY_FOR_PICKUP',
        'trackingMeta.trackingPhase': { $ne: 'RIDER_ARRIVED_AT_SELLER' },
      },
      {
        $set: { 'trackingMeta.trackingPhase': 'RIDER_ARRIVED_AT_SELLER' },
        $push: {
          timeline: {
            status: 'RIDER_ARRIVED_AT_SELLER',
            note: `Delivery partner arrived at ${order.store.name}`,
            actorRole: 'DELIVERY_PARTNER',
            actorId: req.user._id,
            timestamp: arrivedAt,
          },
        },
      },
      { new: true }
    );
    if (!updatedOrder) {
      return sendError(res, {
        status: 409,
        message: 'Pickup state changed before arrival could be recorded',
        code: 'PICKUP_STATE_CHANGED',
      });
    }

    const payload = {
      orderId: updatedOrder._id,
      orderNumber: updatedOrder.orderNumber,
      status: updatedOrder.status,
      trackingPhase: 'RIDER_ARRIVED_AT_SELLER',
      arrivedAt,
    };
    if (ioInstance) {
      ioInstance.to(`order:${updatedOrder._id}`).emit('delivery:pickup:arrived', payload);
      ioInstance.to(`store:${order.store._id}`).emit('delivery:pickup:arrived', payload);
      ioInstance.to(`store:${order.store._id}`).emit('order:updated', payload);
    }
    sendNotification({
      recipientId: order.store.owner,
      eventType: 'RIDER_ARRIVED_AT_STORE',
      title: `Rider arrived for #${order.orderNumber}`,
      body: `The delivery partner has arrived at ${order.store.name} for pickup.`,
      metadata: { orderId: order._id },
    }).catch(() => {});

    return sendSuccess(res, { message: 'Store arrival recorded', data: payload });
  } catch (err) {
    return next(err);
  }
}

async function verifyPickup(req, res, next) {
  try {
    const { otp } = req.body;
    const order = await QuickOrder.findOne({ _id: req.params.orderId, deliveryPartner: req.deliveryPartner._id }).populate(
      'store',
      'location status addressVerified'
    );
    if (!order) {
      return sendError(res, { status: 404, message: 'Assigned order not found', code: 'ORDER_NOT_FOUND' });
    }
    if (['OUT_FOR_DELIVERY', 'DELIVERED'].includes(order.status)) {
      return sendError(res, { status: 409, message: 'Order pickup already verified', code: 'ALREADY_PICKED_UP' });
    }
    if (order.status !== 'READY_FOR_PICKUP') {
      return sendError(res, { status: 409, message: 'Order is not ready for pickup', code: 'INVALID_PICKUP_STATE' });
    }
    if (order.trackingMeta?.trackingPhase !== 'RIDER_ARRIVED_AT_SELLER') {
      return sendError(res, {
        status: 409,
        message: 'Mark arrival at the store before verifying pickup',
        code: 'RIDER_NOT_AT_STORE',
      });
    }
    if (
      order.store?.status !== 'ACTIVE' ||
      !order.store.addressVerified ||
      !hasValidGeoPoint(order.store.location) ||
      !isValidCoordinates(req.deliveryPartner.currentLocation?.coordinates) ||
      !req.deliveryPartner.locationUpdatedAt ||
      Date.now() - new Date(req.deliveryPartner.locationUpdatedAt).getTime() > 2 * 60 * 1000 ||
      haversineDistanceKm(order.store.location.coordinates, req.deliveryPartner.currentLocation.coordinates) > 0.25
    ) {
      return sendError(res, {
        status: 409,
        message: 'A fresh rider GPS fix within 250 metres of the verified store is required',
        code: 'RIDER_NOT_AT_STORE',
      });
    }
    if (!otp || !String(otp).trim()) {
      return sendError(res, { status: 400, message: 'Store pickup OTP is required', code: 'OTP_REQUIRED' });
    }

    const entered = String(otp).trim();
    const expectedHash = order.pickupOtpHash || (order.pickupOtp ? sha256(order.pickupOtp) : '');
    if (!expectedHash) {
      return sendError(res, {
        status: 409,
        message: 'Pickup OTP is not configured for this order',
        code: 'PICKUP_OTP_NOT_CONFIGURED',
      });
    }
    if (sha256(entered) !== expectedHash) {
      return sendError(res, { status: 400, message: 'Invalid pickup OTP', code: 'INVALID_PICKUP_OTP' });
    }

    order.status = 'OUT_FOR_DELIVERY';
    order.fulfilmentStage = 'HANDOVER_DONE';
    order.pickupVerifiedAt = new Date();
    if (!order.trackingMeta) order.trackingMeta = {};
    order.trackingMeta.trackingPhase = 'ON_THE_WAY';
    order.timeline.push({
      status: 'PICKED_UP',
      note: 'Order picked up from store & out for delivery',
      actorRole: 'DELIVERY_PARTNER',
      actorId: req.user._id,
    });
    await order.save();

    if (req.deliveryPartner.currentLocation?.coordinates) {
      await updateOrderTrackingTelemetry({
        order,
        riderCoords: req.deliveryPartner.currentLocation.coordinates,
      }).catch(() => {});
    }

    await emitDomainEvent({
      eventType: 'ORDER_PICKED_UP',
      aggregateType: 'QuickOrder',
      aggregateId: order._id,
      payload: { partnerId: req.deliveryPartner._id },
    });

    if (ioInstance) {
      const storeRoomId = order.store?._id || order.store;
      const payload = {
        orderId: order._id,
        status: order.status,
        pickupVerifiedAt: order.pickupVerifiedAt,
        trackingMeta: order.trackingMeta,
      };
      ioInstance.to(`order:${order._id}`).emit('order:status_updated', payload);
      ioInstance.to(`order:${order._id}`).emit('ORDER_PICKED_UP', payload);
      ioInstance.to(`order:${order._id}`).emit('delivery:pickup:verified', payload);
      if (storeRoomId) {
        ioInstance.to(`store:${storeRoomId}`).emit('order:updated', payload);
        ioInstance.to(`store:${storeRoomId}`).emit('delivery:pickup:verified', payload);
      }
      ioInstance.to(`delivery:${req.deliveryPartner._id}`).emit('delivery:pickup:verified', payload);
    }

    sendNotification({
      recipientId: order.customer,
      eventType: 'OUT_FOR_DELIVERY',
      title: `Out for delivery: #${order.orderNumber}`,
      body: `${req.deliveryPartner.fullName} picked up your order and is on the way. Share Delivery OTP on arrival.`,
      metadata: { orderId: order._id },
    }).catch(() => {});

    return sendSuccess(res, {
      message: 'Pickup verified; order is now OUT_FOR_DELIVERY',
      data: presentOrderForRole(order, 'DELIVERY_PARTNER'),
    });
  } catch (err) {
    return next(err);
  }
}

async function confirmDelivery(req, res, next) {
  try {
    const { otp, deliveryProofImage = '', codCollected = false } = req.body;
    const partner = req.deliveryPartner;
    const order = await QuickOrder.findOne({ _id: req.params.orderId, deliveryPartner: partner._id });
    if (!order) {
      return sendError(res, { status: 404, message: 'Assigned order not found', code: 'ORDER_NOT_FOUND' });
    }
    if (order.status === 'DELIVERED') {
      return sendError(res, { status: 409, message: 'Order already delivered', code: 'ALREADY_DELIVERED' });
    }
    if (!['OUT_FOR_DELIVERY', 'PICKED_UP'].includes(order.status)) {
      return sendError(res, { status: 400, message: 'Order must be picked up before delivery', code: 'INVALID_STATE' });
    }

    const requiresOtp = !order.deliveryAddress?.contactlessDelivery;
    if (requiresOtp) {
      if ((order.deliveryOtpAttempts || 0) >= 5) {
        return sendError(res, {
          status: 429,
          message: 'Maximum OTP attempts reached. Customer must tap Resend OTP.',
          code: 'OTP_ATTEMPTS_EXCEEDED',
        });
      }
      if (order.deliveryOtpExpiresAt && Date.now() > new Date(order.deliveryOtpExpiresAt).getTime()) {
        return sendError(res, {
          status: 400,
          message: 'Delivery OTP expired. Ask customer to resend OTP.',
          code: 'OTP_EXPIRED',
        });
      }
      const entered = String(otp || '').trim();
      const expectedHash = order.deliveryOtpHash || (order.deliveryOtp ? sha256(order.deliveryOtp) : '');
      if (!entered || (expectedHash && sha256(entered) !== expectedHash)) {
        order.deliveryOtpAttempts = (order.deliveryOtpAttempts || 0) + 1;
        await order.save();
        return sendError(res, {
          status: 400,
          message: `Invalid customer delivery OTP (${5 - order.deliveryOtpAttempts} attempts left)`,
          code: 'INVALID_DELIVERY_OTP',
        });
      }
    }

    order.status = 'DELIVERED';
    order.deliveredAt = new Date();
    order.deliveryProofImage = deliveryProofImage;
    if (!order.trackingMeta) order.trackingMeta = {};
    order.trackingMeta.trackingPhase = 'DELIVERED';
    order.trackingMeta.riderToCustomerKm = 0;
    order.trackingMeta.riderToCustomerEtaMin = 0;
    if (order.paymentMethod === 'COD' && codCollected) {
      order.paymentStatus = 'COD_COLLECTED';
      partner.codCollectedPending += order.priceSnapshot.grandTotal;
      await createLedgerEntry({
        order: order._id,
        deliveryPartner: partner._id,
        entryType: 'COD_COLLECTION',
        direction: 'DEBIT',
        amount: order.priceSnapshot.grandTotal,
        description: `COD collected for ${order.orderNumber}`,
      });
    }

    order.timeline.push({
      status: 'DELIVERED',
      note: 'Order delivered cleanly to customer after OTP verification',
      actorRole: 'DELIVERY_PARTNER',
      actorId: req.user._id,
    });
    await order.save();

    const earning = order.priceSnapshot?.deliveryFeeEarning || 35;
    partner.activeOrderCount = Math.max(0, partner.activeOrderCount - 1);
    partner.activeOrderIds = (partner.activeOrderIds || []).filter((id) => String(id) !== String(order._id));
    partner.metrics.completedDeliveries += 1;
    partner.walletBalance += earning;
    partner.totalEarnings += earning;
    await partner.save();

    await DeliveryAssignment.findOneAndUpdate({ order: order._id }, { $set: { status: 'COMPLETED' } });

    await createLedgerEntry({
      order: order._id,
      deliveryPartner: partner._id,
      entryType: 'DELIVERY_EARNING',
      direction: 'CREDIT',
      amount: earning,
      description: `Delivery fee earned for ${order.orderNumber}`,
    });

    await emitDomainEvent({
      eventType: 'ORDER_DELIVERED',
      aggregateType: 'QuickOrder',
      aggregateId: order._id,
      payload: { partnerId: partner._id, earning },
    });

    if (ioInstance) {
      const storeRoomId = order.store?._id || order.store;
      const deliveredPayload = {
        orderId: order._id,
        status: 'DELIVERED',
        deliveredAt: order.deliveredAt,
        trackingMeta: order.trackingMeta,
      };
      ioInstance.to(`order:${order._id}`).emit('order:status_updated', deliveredPayload);
      if (storeRoomId) {
        ioInstance.to(`store:${storeRoomId}`).emit('order:updated', deliveredPayload);
        ioInstance.to(`store:${storeRoomId}`).emit('order:status_updated', deliveredPayload);
      }
      ioInstance.to(`delivery:${partner._id}`).emit('order:status_updated', deliveredPayload);
    }

    sendNotification({
      recipientId: order.customer,
      eventType: 'ORDER_DELIVERED',
      title: `Delivered: #${order.orderNumber}`,
      body: 'Your WayneMart order has arrived! Rate your store & delivery experience.',
      metadata: { orderId: order._id },
    }).catch(() => {});

    return sendSuccess(res, {
      message: `Delivery completed! ₹${earning} added to partner wallet.`,
      data: { order: presentOrderForRole(order, 'DELIVERY_PARTNER'), earning },
    });
  } catch (err) {
    return next(err);
  }
}

async function reportDeliveryIssue(req, res, next) {
  try {
    const { reason, notes = '', action = 'ISSUE' } = req.body;
    const partner = req.deliveryPartner;
    const order = await QuickOrder.findOne({ _id: req.params.orderId, deliveryPartner: partner._id });
    if (!order) return sendError(res, { status: 404, message: 'Order not found', code: 'ORDER_NOT_FOUND' });

    await DeliveryAssignment.findOneAndUpdate(
      { order: order._id },
      {
        $set: {
          status: action === 'RETURN_TO_STORE' ? 'RETURN_TO_STORE' : 'FAILED',
          issueReport: { reported: true, reason, notes, reportedAt: new Date() },
        },
      }
    );

    if (action === 'RETURN_TO_STORE') {
      order.dispatchStatus = 'FAILED_RETURN_TO_STORE';
      partner.activeOrderCount = Math.max(0, partner.activeOrderCount - 1);
      partner.activeOrderIds = (partner.activeOrderIds || []).filter((id) => String(id) !== String(order._id));
      await partner.save();
    }

    order.timeline.push({
      status: action === 'RETURN_TO_STORE' ? 'RETURN_TO_STORE' : 'DELIVERY_ISSUE',
      note: `${reason}: ${notes}`,
      actorRole: 'DELIVERY_PARTNER',
      actorId: req.user._id,
    });
    await order.save();

    return sendSuccess(res, { message: 'Delivery issue logged and escalated to Ops Admin', data: order });
  } catch (err) {
    return next(err);
  }
}

async function getMapboxReverseGeocode(req, res, next) {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!isValidCoordinates([lng, lat])) {
      return sendError(res, {
        status: 400,
        message: 'Valid latitude and longitude are required for Mapbox address lookup.',
        code: 'INVALID_COORDINATES',
      });
    }
    const resolved = await reverseGeocodeWithMapbox(lat, lng);
    return sendSuccess(res, {
      data: {
        lat,
        lng,
        mapboxConfigured: Boolean(env.mapboxApiKey),
        resolvedAddress: resolved,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function getMapboxRoute(req, res, next) {
  try {
    const fromCoords = [Number(req.query.fromLng), Number(req.query.fromLat)];
    const toCoords = [Number(req.query.toLng), Number(req.query.toLat)];
    if (!isValidCoordinates(fromCoords) || !isValidCoordinates(toCoords)) {
      return sendError(res, {
        status: 400,
        message: 'Valid origin and destination coordinates are required.',
        code: 'INVALID_COORDINATES',
      });
    }
    const route = await computeRouteStats(fromCoords, toCoords);
    return sendSuccess(res, {
      data: {
        mapboxConfigured: Boolean(env.mapboxApiKey),
        route: route || null,
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  setDeliverySocketIo,
  registerDeliveryPartner,
  submitDeliveryDocuments,
  getDeliveryDocument,
  getDeliveryDashboard,
  getDeliveryStatus,
  getDeliveryHistory,
  toggleOnlineAndHeartbeat,
  updateDeliveryLocation,
  getMapboxReverseGeocode,
  getMapboxRoute,
  ackAssignmentReceipt,
  respondAssignment,
  markArrivedAtStore,
  verifyPickup,
  confirmDelivery,
  reportDeliveryIssue,
};
