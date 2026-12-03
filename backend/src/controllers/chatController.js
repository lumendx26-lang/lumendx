const ApiError = require('../utils/ApiError');
const { answerQuestion } = require('../services/chatbotService');
const { loadAccessibleAnalysis } = require('./analysisController');

exports.sendMessage = async (req, res) => {
  const message = String(req.body.message || '').trim();
  if (!message) throw ApiError.badRequest('Please type a question');
  if (message.length > 2000) throw ApiError.badRequest('Question is too long (max 2000 characters)');

  let analysis = null;
  if (req.body.analysisId) {
    try {
      analysis = await loadAccessibleAnalysis(req.user, req.body.analysisId);
    } catch {
      analysis = null; // ignore context the user may not access
    }
  }

  const result = await answerQuestion({ message, history: Array.isArray(req.body.history) ? req.body.history : [], user: req.user, analysis });
  res.json(result);
};
