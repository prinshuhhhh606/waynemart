function parseSellerRegistrationForm(req, res, next) {
  if (!req.is('multipart/form-data')) return next();
  try {
    if (typeof req.body.address === 'string') req.body.address = JSON.parse(req.body.address);
    for (const key of ['lat', 'lng']) {
      if (req.body[key] !== undefined && req.body[key] !== '') req.body[key] = Number(req.body[key]);
      else delete req.body[key];
    }
    return next();
  } catch {
    return res.status(400).json({ success: false, message: 'Invalid seller registration form data.', code: 'INVALID_SELLER_FORM' });
  }
}

module.exports = { parseSellerRegistrationForm };
