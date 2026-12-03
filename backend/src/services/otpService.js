const crypto = require('crypto');
const env = require('../config/env');
const Otp = require('../models/Otp');
const ApiError = require('../utils/ApiError');
const { sendEmail } = require('./emailService');
const { otpEmail } = require('./emailTemplates');

const OTP_TTL_MINUTES = 10;
const RESEND_COOLDOWN_SECONDS = 45;
const MAX_ATTEMPTS = 5;

const hashCode = (email, purpose, code) =>
  crypto.createHmac('sha256', env.jwtSecret).update(`${email}:${purpose}:${code}`).digest('hex');

async function issueOtp({ email, name, purpose }) {
  const existing = await Otp.findOne({ email, purpose }).sort({ createdAt: -1 });
  if (existing && Date.now() - existing.createdAt.getTime() < RESEND_COOLDOWN_SECONDS * 1000) {
    const wait = Math.ceil(RESEND_COOLDOWN_SECONDS - (Date.now() - existing.createdAt.getTime()) / 1000);
    throw new ApiError(429, `Please wait ${wait}s before requesting another code`);
  }

  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await Otp.deleteMany({ email, purpose });
  await Otp.create({
    email,
    purpose,
    codeHash: hashCode(email, purpose, code),
    expiresAt: new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000),
  });

  const message = otpEmail({ name, code, purpose, expiresInMinutes: OTP_TTL_MINUTES });
  await sendEmail({ to: email, toName: name, ...message });
}

async function verifyOtp({ email, purpose, code }) {
  const record = await Otp.findOne({ email, purpose }).sort({ createdAt: -1 });
  if (!record || record.expiresAt < new Date()) {
    throw ApiError.badRequest('The code has expired. Please request a new one.');
  }
  if (record.attempts >= MAX_ATTEMPTS) {
    await record.deleteOne();
    throw ApiError.badRequest('Too many incorrect attempts. Please request a new code.');
  }

  const expected = Buffer.from(record.codeHash, 'hex');
  const actual = Buffer.from(hashCode(email, purpose, String(code || '').trim()), 'hex');
  if (!crypto.timingSafeEqual(expected, actual)) {
    record.attempts += 1;
    await record.save();
    throw ApiError.badRequest(`Incorrect code. ${MAX_ATTEMPTS - record.attempts} attempt(s) left.`);
  }
  await Otp.deleteMany({ email, purpose });
}

module.exports = { issueOtp, verifyOtp };
