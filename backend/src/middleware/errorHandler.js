const { sendError } = require('../views/apiResponseView');

function notFoundHandler(req, res) {
  return sendError(res, {
    status: 404,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
    code: 'NOT_FOUND',
  });
}

function errorHandler(err, _req, res, _next) {
  console.error('[Error]', err);

  if (err.code === 11000) {
    const fields = Object.keys(err.keyPattern || {});
    return sendError(res, {
      status: 409,
      message: `Duplicate value for ${fields.join(', ') || 'unique field'}`,
      code: 'DUPLICATE_KEY',
    });
  }

  if (err.name === 'ValidationError') {
    return sendError(res, {
      status: 400,
      message: err.message,
      code: 'MONGOOSE_VALIDATION_ERROR',
    });
  }

  if (err.name === 'MulterError') {
    return sendError(res, {
      status: 400,
      message: err.code === 'LIMIT_FILE_SIZE' ? 'Uploaded file exceeds the 5 MB limit.' : err.message,
      code: 'UPLOAD_ERROR',
    });
  }

  if (err.name === 'CastError') {
    return sendError(res, {
      status: 400,
      message: `Invalid ${err.path}: ${err.value}`,
      code: 'INVALID_ID',
    });
  }

  return sendError(res, {
    status: err.status || 500,
    message: err.message || 'Internal server error',
    code: err.code || 'INTERNAL_ERROR',
  });
}

module.exports = { notFoundHandler, errorHandler };
