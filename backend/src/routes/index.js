const router = require('express').Router();
const mongoose = require('mongoose');
const authenticate = require('../middleware/authenticate');
const asyncHandler = require('../utils/asyncHandler');
const { aiLimiter } = require('../middleware/rateLimiters');
const { sendMessage } = require('../controllers/chatController');
const { getSummary } = require('../controllers/dashboardController');
const { listModels } = require('../services/specialistModelService');

// Health check used by UptimeRobot to keep the Render instance awake.
router.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'LumenDx API', database: mongoose.connection.readyState === 1 ? 'connected' : 'connecting', time: new Date().toISOString() });
});

// Public catalogue of the deep-learning models bundled with this deployment.
router.get('/models', (req, res) => res.json({ models: listModels() }));

router.use('/auth', require('./authRoutes'));
router.use('/patients', authenticate, require('./patientRoutes'));
router.use('/images', authenticate, require('./imageRoutes'));
router.use('/analyses', authenticate, require('./analysisRoutes'));
router.get('/dashboard', authenticate, asyncHandler(getSummary));
router.post('/chat', authenticate, aiLimiter, asyncHandler(sendMessage));

module.exports = router;
