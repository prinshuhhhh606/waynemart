const JSON_OBJECT_FIELDS = ['address', 'ownerDetails', 'documents', 'bankDetails'];

/**
 * Parses JSON-encoded multipart form fields and numeric coordinates safely
 * without leaking parser details on malformed input.
 */
function parseSellerRegistrationForm(req, res, next) {
  if (!req.is('multipart/form-data')) return next();
  try {
    for (const key of JSON_OBJECT_FIELDS) {
      if (typeof req.body[key] === 'string' && req.body[key].trim()) {
        const parsed = JSON.parse(req.body[key]);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return res.status(400).json({
            success: false,
            message: `Field "${key}" must be a valid JSON object.`,
            code: 'INVALID_SELLER_FORM',
          });
        }
        req.body[key] = parsed;
      }
    }

    if (typeof req.body.operatingHours === 'string' && req.body.operatingHours.trim()) {
      const parsedHours = JSON.parse(req.body.operatingHours);
      if (!Array.isArray(parsedHours)) {
        return res.status(400).json({
          success: false,
          message: 'Field "operatingHours" must be a valid JSON array.',
          code: 'INVALID_SELLER_FORM',
        });
      }
      req.body.operatingHours = parsedHours;
    }

    if (typeof req.body.supportsMedicines === 'string') {
      const normalized = req.body.supportsMedicines.trim().toLowerCase();
      if (normalized === 'true') req.body.supportsMedicines = true;
      else if (normalized === 'false') req.body.supportsMedicines = false;
    }

    for (const key of ['lat', 'lng']) {
      if (req.body[key] !== undefined && String(req.body[key]).trim() !== '') {
        const numeric = Number(req.body[key]);
        if (!Number.isFinite(numeric)) {
          return res.status(400).json({
            success: false,
            message: 'Latitude and longitude must be valid numbers.',
            code: 'INVALID_SELLER_FORM',
          });
        }
        req.body[key] = numeric;
      } else {
        delete req.body[key];
      }
    }
    return next();
  } catch {
    return res.status(400).json({ success: false, message: 'Invalid seller registration form data.', code: 'INVALID_SELLER_FORM' });
  }
}

module.exports = { parseSellerRegistrationForm };
