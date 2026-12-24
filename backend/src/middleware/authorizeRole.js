const { sendError } = require('../views/apiResponseView');

const ADMIN_ROLES = [
  'ADMIN',
  'SUPER_ADMIN',
  'OPS_ADMIN',
  'SELLER_ADMIN',
  'DELIVERY_ADMIN',
  'FINANCE_ADMIN',
  'SUPPORT_ADMIN',
  'CATALOGUE_MANAGER',
];

const ROLE_DEFAULT_PERMISSIONS = {
  SUPER_ADMIN: ['*'],
  ADMIN: ['*'],
  OPS_ADMIN: ['MANAGE_DISPATCH', 'VIEW_ORDERS', 'MANAGE_ZONES', 'VIEW_LIVE_MAP', 'MANAGE_DARK_STORES'],
  SELLER_ADMIN: ['APPROVE_SELLERS', 'MANAGE_STORES', 'VIEW_ORDERS'],
  DELIVERY_ADMIN: ['APPROVE_DELIVERY', 'MANAGE_DISPATCH', 'MANAGE_FLEET', 'VIEW_LIVE_MAP'],
  FINANCE_ADMIN: ['MANAGE_SETTLEMENTS', 'APPROVE_REFUNDS', 'VIEW_LEDGER', 'MANAGE_COUPONS', 'VIEW_ANALYTICS'],
  SUPPORT_ADMIN: ['MANAGE_TICKETS', 'APPROVE_REFUNDS', 'VIEW_ORDERS', 'RESOLVE_DISPUTES'],
  CATALOGUE_MANAGER: ['MANAGE_CATALOGUE', 'APPROVE_PRODUCTS', 'MANAGE_CATEGORIES'],
};

function authorizeRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, { status: 401, message: 'Authentication required', code: 'UNAUTHORIZED' });
    }

    const userRole = req.user.role;
    // SUPER_ADMIN and ADMIN satisfy any admin group check if 'ADMIN' is in allowedRoles
    const effectiveMatch =
      allowedRoles.includes(userRole) ||
      (allowedRoles.includes('ADMIN') && ADMIN_ROLES.includes(userRole)) ||
      userRole === 'SUPER_ADMIN';

    if (!effectiveMatch) {
      return sendError(res, {
        status: 403,
        message: `Forbidden: role ${userRole} cannot perform this action`,
        code: 'FORBIDDEN',
      });
    }

    return next();
  };
}

function hasPermission(user, permission) {
  if (!user) return false;
  const rolePerms = ROLE_DEFAULT_PERMISSIONS[user.role] || [];
  const customPerms = user.customPermissions || [];
  return rolePerms.includes('*') || rolePerms.includes(permission) || customPerms.includes(permission);
}

function authorizePermission(permission) {
  return (req, res, next) => {
    if (!req.user) {
      return sendError(res, { status: 401, message: 'Authentication required', code: 'UNAUTHORIZED' });
    }
    if (hasPermission(req.user, permission)) {
      return next();
    }
    return sendError(res, {
      status: 403,
      message: `Missing required permission: ${permission}`,
      code: 'FORBIDDEN',
    });
  };
}

module.exports = {
  ADMIN_ROLES,
  hasPermission,
  authorizeRole,
  authorizePermission,
};
