const router = require('express').Router();
const mongoose = require('mongoose');
const asyncHandler = require('../utils/asyncHandler');
const ApiError = require('../utils/ApiError');
const { aiLimiter } = require('../middleware/rateLimiters');
const analyses = require('../controllers/analysisController');

router.param('imageId', (req, res, next, value) => (mongoose.isValidObjectId(value) ? next() : next(ApiError.badRequest('Invalid image id'))));
router.param('id', (req, res, next, value) => (mongoose.isValidObjectId(value) ? next() : next(ApiError.badRequest('Invalid analysis id'))));

router.post('/image/:imageId', aiLimiter, asyncHandler(analyses.analyseImage));
router.get('/:id', asyncHandler(analyses.getAnalysis));
router.get('/:id/heatmap', asyncHandler(analyses.getHeatmap));
router.get('/:id/report', asyncHandler(analyses.downloadReport));

module.exports = router;
