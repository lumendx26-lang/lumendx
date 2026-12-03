const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const authenticate = require('../middleware/authenticate');
const { authLimiter, otpLimiter } = require('../middleware/rateLimiters');
const auth = require('../controllers/authController');

router.post('/register', otpLimiter, asyncHandler(auth.register));
router.post('/verify-email', authLimiter, asyncHandler(auth.verifyEmail));
router.post('/resend-otp', otpLimiter, asyncHandler(auth.resendOtp));
router.post('/login', authLimiter, asyncHandler(auth.login));
router.post('/forgot-password', otpLimiter, asyncHandler(auth.forgotPassword));
router.post('/reset-password', authLimiter, asyncHandler(auth.resetPassword));

router.get('/me', authenticate, asyncHandler(auth.me));
router.put('/me', authenticate, asyncHandler(auth.updateProfile));
router.put('/me/password', authenticate, asyncHandler(auth.changePassword));

module.exports = router;
