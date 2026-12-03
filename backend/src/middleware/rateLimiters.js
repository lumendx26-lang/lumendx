const rateLimit = require('express-rate-limit');

const make = (windowMinutes, limit, message) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { message },
  });

module.exports = {
  apiLimiter: make(15, 1000, 'Too many requests. Please slow down.'),
  authLimiter: make(15, 40, 'Too many authentication attempts. Try again in a few minutes.'),
  otpLimiter: make(15, 10, 'Too many OTP requests. Try again in 15 minutes.'),
  aiLimiter: make(1, 20, 'Too many AI requests. Please wait a moment.'),
};
