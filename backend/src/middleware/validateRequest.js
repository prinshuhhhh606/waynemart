const { sendError } = require('../views/apiResponseView');

function validateRequest(schema, target = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      return sendError(res, {
        status: 400,
        message: errors[0] ? `${errors[0].path || 'Input'}: ${errors[0].message}` : 'Validation failed',
        code: 'VALIDATION_ERROR',
        errors,
      });
    }
    req[target] = result.data;
    return next();
  };
}

module.exports = { validateRequest };
