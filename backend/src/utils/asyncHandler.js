// Wraps async route handlers so rejected promises reach the error middleware.
module.exports = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
