const ApiError = require('./ApiError');

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function normaliseEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function assertEmail(email) {
  const value = normaliseEmail(email);
  if (!EMAIL_PATTERN.test(value)) throw ApiError.badRequest('Please enter a valid email address');
  return value;
}

function assertStrongPassword(password) {
  const value = String(password || '');
  if (value.length < 8 || !/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    throw ApiError.badRequest('Password must be at least 8 characters and contain letters and numbers');
  }
  return value;
}

function assertRequired(fields) {
  const missing = Object.entries(fields)
    .filter(([, value]) => value === undefined || value === null || String(value).trim() === '')
    .map(([key]) => key);
  if (missing.length) throw ApiError.badRequest(`Missing required field(s): ${missing.join(', ')}`);
}

function escapeRegex(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = { normaliseEmail, assertEmail, assertStrongPassword, assertRequired, escapeRegex };
