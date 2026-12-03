const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const Patient = require('../models/Patient');
const ApiError = require('../utils/ApiError');
const { ALL_ROLES, ROLES } = require('../utils/roles');
const { assertEmail, assertStrongPassword, assertRequired, normaliseEmail } = require('../utils/validators');
const { issueOtp, verifyOtp } = require('../services/otpService');

const signToken = (user) => jwt.sign({ sub: user._id, role: user.role }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });

/** Links a patient account to an existing patient record (matched by email) or creates one. */
async function ensurePatientRecord(user) {
  if (user.role !== ROLES.PATIENT || user.patientRecord) return;
  let record = await Patient.findOne({ email: user.email, linkedUser: { $exists: false } });
  if (!record) {
    record = await Patient.create({ fullName: user.fullName, email: user.email, phone: user.phone, createdBy: user._id });
  }
  record.linkedUser = user._id;
  await record.save();
  user.patientRecord = record._id;
}

exports.register = async (req, res) => {
  const { fullName, password, role, phone, organization, specialization, licenseNumber } = req.body;
  assertRequired({ fullName, email: req.body.email, password, role });
  const email = assertEmail(req.body.email);
  assertStrongPassword(password);
  if (!ALL_ROLES.includes(role)) throw ApiError.badRequest('Please choose a valid role');

  const existing = await User.findOne({ email });
  if (existing?.isVerified) throw ApiError.conflict('An account with this email already exists. Please log in.');

  const passwordHash = await bcrypt.hash(password, 12);
  const fields = { fullName: fullName.trim(), email, passwordHash, role, phone, organization, specialization, licenseNumber, isVerified: false };
  if (existing) await User.updateOne({ _id: existing._id }, fields);
  else await User.create(fields);

  await issueOtp({ email, name: fullName, purpose: 'signup' });
  res.status(201).json({ message: 'We sent a 6-digit verification code to your email.', email });
};

exports.verifyEmail = async (req, res) => {
  const email = normaliseEmail(req.body.email);
  assertRequired({ email, otp: req.body.otp });
  const user = await User.findOne({ email });
  if (!user) throw ApiError.notFound('No pending registration for this email');
  if (user.isVerified) throw ApiError.badRequest('This account is already verified. Please log in.');

  await verifyOtp({ email, purpose: 'signup', code: req.body.otp });
  user.isVerified = true;
  user.lastLoginAt = new Date();
  await ensurePatientRecord(user);
  await user.save();
  res.json({ message: 'Email verified successfully', token: signToken(user), user: user.toSafeJSON() });
};

exports.resendOtp = async (req, res) => {
  const email = assertEmail(req.body.email);
  const purpose = req.body.purpose === 'reset' ? 'reset' : 'signup';
  const user = await User.findOne({ email });
  if (purpose === 'signup') {
    if (!user) throw ApiError.notFound('No pending registration for this email');
    if (user.isVerified) throw ApiError.badRequest('This account is already verified');
  }
  if (user && (purpose === 'signup' || user.isVerified)) await issueOtp({ email, name: user.fullName, purpose });
  res.json({ message: 'If the email is registered, a new code has been sent.' });
};

exports.login = async (req, res) => {
  const email = normaliseEmail(req.body.email);
  assertRequired({ email, password: req.body.password });
  const user = await User.findOne({ email }).select('+passwordHash');
  const valid = user && (await bcrypt.compare(String(req.body.password), user.passwordHash));
  if (!valid) throw ApiError.unauthorized('Incorrect email or password');
  if (!user.isVerified) {
    throw new ApiError(403, 'Please verify your email before logging in.', { code: 'EMAIL_NOT_VERIFIED', email });
  }
  user.lastLoginAt = new Date();
  await user.save();
  res.json({ token: signToken(user), user: user.toSafeJSON() });
};

exports.forgotPassword = async (req, res) => {
  const email = assertEmail(req.body.email);
  const user = await User.findOne({ email, isVerified: true });
  if (user) await issueOtp({ email, name: user.fullName, purpose: 'reset' });
  // Same response either way so that registered emails cannot be discovered.
  res.json({ message: 'If an account exists for this email, a reset code has been sent.' });
};

exports.resetPassword = async (req, res) => {
  const email = assertEmail(req.body.email);
  assertRequired({ otp: req.body.otp, newPassword: req.body.newPassword });
  assertStrongPassword(req.body.newPassword);
  const user = await User.findOne({ email, isVerified: true });
  if (!user) throw ApiError.badRequest('Invalid or expired code');
  await verifyOtp({ email, purpose: 'reset', code: req.body.otp });
  user.passwordHash = await bcrypt.hash(req.body.newPassword, 12);
  await user.save();
  res.json({ message: 'Password reset successfully. You can now log in.' });
};

exports.me = async (req, res) => {
  res.json({ user: req.user.toSafeJSON() });
};

exports.updateProfile = async (req, res) => {
  const allowed = ['fullName', 'phone', 'organization', 'specialization', 'licenseNumber'];
  allowed.forEach((field) => {
    if (req.body[field] !== undefined) req.user[field] = String(req.body[field]).trim();
  });
  if (!req.user.fullName) throw ApiError.badRequest('Full name is required');
  await req.user.save();
  res.json({ message: 'Profile updated', user: req.user.toSafeJSON() });
};

exports.changePassword = async (req, res) => {
  assertRequired({ currentPassword: req.body.currentPassword, newPassword: req.body.newPassword });
  assertStrongPassword(req.body.newPassword);
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await bcrypt.compare(String(req.body.currentPassword), user.passwordHash))) {
    throw ApiError.badRequest('Current password is incorrect');
  }
  user.passwordHash = await bcrypt.hash(req.body.newPassword, 12);
  await user.save();
  res.json({ message: 'Password changed successfully' });
};
