const ApiError = require('../utils/ApiError');

// Usage: authorizeRoles('doctor', 'radiologist')
module.exports = (...allowedRoles) => (req, res, next) => {
  if (!req.user || !allowedRoles.includes(req.user.role)) {
    return next(ApiError.forbidden('Your role does not have access to this feature'));
  }
  return next();
};
