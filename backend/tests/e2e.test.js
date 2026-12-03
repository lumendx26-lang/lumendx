/**
 * End-to-end test of the LumenDx API against an in-memory MongoDB.
 * Emails are captured instead of sent; AI providers are disabled so the specialist
 * CNN + offline engines are exercised deterministically.
 *
 * Run: npm test
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { MongoMemoryServer } = require('mongodb-memory-server');

const CHEST = fs.readFileSync(path.join(__dirname, 'fixtures', 'chest-xray.jpg'));
const sentEmails = [];
let mongo;
let server;
let base;
let mongoose;

before(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri('lumendx_test');
  process.env.JWT_SECRET = 'test-secret';
  process.env.AI_PROVIDER_ORDER = 'none';
  process.env.NODE_ENV = 'test';

  const emailService = require('../src/services/emailService');
  emailService.sendEmail = async (message) => {
    sentEmails.push(message);
    return { delivered: true };
  };

  mongoose = require('mongoose');
  await mongoose.connect(process.env.MONGODB_URI);
  const app = require('../src/app');
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  server?.close();
  await mongoose?.disconnect();
  await mongo?.stop();
});

// ------------------------------------------------------------------ helpers
async function api(method, url, { token, body, form, raw } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(base + url, { method, headers, body: form || (body ? JSON.stringify(body) : undefined) });
  if (raw) return response;
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
}

const lastOtp = (email) => {
  const message = [...sentEmails].reverse().find((m) => m.to === email);
  return message.text.match(/Your code: (\d{6})/)[1];
};

// The OTP resend cool-down is 45 s; tests reset it by clearing stored OTPs where needed.
const clearOtps = () => mongoose.connection.collection('otps').deleteMany({});

async function signUp(fullName, email, role, password = 'Passw0rd!') {
  let res = await api('POST', '/auth/register', { body: { fullName, email, password, role } });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  res = await api('POST', '/auth/verify-email', { body: { email, otp: lastOtp(email) } });
  assert.equal(res.status, 200, JSON.stringify(res.data));
  return res.data;
}

async function upload(token, patientId, image, extra = {}) {
  const form = new FormData();
  form.append('patientId', patientId);
  form.append('patientDetailsVerified', extra.verified ?? 'true');
  form.append('modality', extra.modality ?? 'xray');
  form.append('bodyPart', extra.bodyPart ?? 'Chest PA');
  if (extra.studyDate) form.append('studyDate', extra.studyDate);
  form.append('image', new Blob([image], { type: 'image/jpeg' }), 'scan.jpg');
  return api('POST', '/images', { token, form });
}

const ctx = {};

// ------------------------------------------------------------------ tests
test('health and model catalogue', async () => {
  const health = await api('GET', '/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'ok');
  const models = await api('GET', '/models');
  assert.ok(models.data.models.some((m) => m.id === 'chest_xray'), 'chest model bundled');
});

test('sign-up requires email OTP; wrong OTP rejected', async () => {
  await api('POST', '/auth/register', { body: { fullName: 'Dr Asha Rao', email: 'doc@test.io', password: 'Passw0rd!', role: 'doctor' } });
  const wrong = await api('POST', '/auth/verify-email', { body: { email: 'doc@test.io', otp: '000000' } });
  assert.equal(wrong.status, 400);
  const unverifiedLogin = await api('POST', '/auth/login', { body: { email: 'doc@test.io', password: 'Passw0rd!' } });
  assert.equal(unverifiedLogin.status, 403);
  assert.equal(unverifiedLogin.data.details.code, 'EMAIL_NOT_VERIFIED');
  const ok = await api('POST', '/auth/verify-email', { body: { email: 'doc@test.io', otp: lastOtp('doc@test.io') } });
  assert.equal(ok.status, 200);
  ctx.doctor = ok.data.token;
});

test('validation: weak password and duplicate email', async () => {
  const weak = await api('POST', '/auth/register', { body: { fullName: 'X', email: 'x@test.io', password: 'short', role: 'doctor' } });
  assert.equal(weak.status, 400);
  const dup = await api('POST', '/auth/register', { body: { fullName: 'X', email: 'doc@test.io', password: 'Passw0rd!', role: 'doctor' } });
  assert.equal(dup.status, 409);
});

test('login without OTP; wrong password rejected', async () => {
  const bad = await api('POST', '/auth/login', { body: { email: 'doc@test.io', password: 'nope12345' } });
  assert.equal(bad.status, 401);
  const good = await api('POST', '/auth/login', { body: { email: 'doc@test.io', password: 'Passw0rd!' } });
  assert.equal(good.status, 200);
  assert.ok(good.data.token);
});

test('forgot password via email OTP', async () => {
  await clearOtps();
  const unknown = await api('POST', '/auth/forgot-password', { body: { email: 'ghost@test.io' } });
  assert.equal(unknown.status, 200, 'no account enumeration');
  await api('POST', '/auth/forgot-password', { body: { email: 'doc@test.io' } });
  const reset = await api('POST', '/auth/reset-password', { body: { email: 'doc@test.io', otp: lastOtp('doc@test.io'), newPassword: 'NewPassw0rd' } });
  assert.equal(reset.status, 200);
  const old = await api('POST', '/auth/login', { body: { email: 'doc@test.io', password: 'Passw0rd!' } });
  assert.equal(old.status, 401);
  const fresh = await api('POST', '/auth/login', { body: { email: 'doc@test.io', password: 'NewPassw0rd' } });
  assert.equal(fresh.status, 200);
  ctx.doctor = fresh.data.token;
});

test('doctor registers patients with generated IDs', async () => {
  const a = await api('POST', '/patients', { token: ctx.doctor, body: { fullName: 'Ravi Kumar', email: 'ravi@test.io', gender: 'male', dateOfBirth: '1980-05-01' } });
  assert.equal(a.status, 201);
  assert.match(a.data.patient.patientCode, /^LDX-\d{6}$/);
  ctx.patientA = a.data.patient;
  const b = await api('POST', '/patients', { token: ctx.doctor, body: { fullName: 'Meena Iyer', gender: 'female' } });
  ctx.patientB = b.data.patient;
  const search = await api('GET', '/patients?search=Ravi', { token: ctx.doctor });
  assert.equal(search.data.patients.length, 1);
});

test('upload requires verification tick, valid type and 2-D image', async () => {
  const unverified = await upload(ctx.doctor, ctx.patientA._id, CHEST, { verified: 'false' });
  assert.equal(unverified.status, 400);
  const noType = await upload(ctx.doctor, ctx.patientA._id, CHEST, { modality: 'pet' });
  assert.equal(noType.status, 400);
  const ok = await upload(ctx.doctor, ctx.patientA._id, CHEST, { studyDate: '2026-01-10' });
  assert.equal(ok.status, 201, JSON.stringify(ok.data));
  assert.equal(ok.data.image.quality.passed, true);
  ctx.image1 = ok.data.image;
});

test('blurry image: quality gate, then analyse anyway', async () => {
  const blurry = await sharp(CHEST).blur(12).jpeg().toBuffer();
  const res = await upload(ctx.doctor, ctx.patientB._id, blurry);
  assert.equal(res.status, 201);
  assert.equal(res.data.image.quality.passed, false);
  assert.ok(res.data.image.quality.blurPercent > 55);
  const blocked = await api('POST', `/analyses/image/${res.data.image._id}`, { token: ctx.doctor, body: {} });
  assert.equal(blocked.status, 422);
  assert.equal(blocked.data.details.code, 'QUALITY_CHECK_FAILED');
  const forced = await api('POST', `/analyses/image/${res.data.image._id}`, { token: ctx.doctor, body: { force: true } });
  assert.equal(forced.status, 201);
  assert.equal(forced.data.analysis.qualityOverridden, true);
});

test('analysis with specialist CNN: findings, heat map, report', async () => {
  const res = await api('POST', `/analyses/image/${ctx.image1._id}`, { token: ctx.doctor, body: {} });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  const a = res.data.analysis;
  ctx.analysis1 = a;
  assert.equal(a.engineMode, 'specialist');
  assert.match(a.modelInsights.modelName, /TorchXRayVision/);
  assert.ok(a.findings.length > 0 && a.findings[0].confidence > 0);
  assert.ok(a.findings[0].region, 'Grad-CAM region present');
  assert.equal(a.progression.direction, 'baseline');
  assert.ok(a.explanations.patient && a.explanations.radiologist, 'clinicians get all explanations');

  const heat = await api('GET', `/analyses/${a._id}/heatmap`, { token: ctx.doctor, raw: true });
  assert.equal(heat.status, 200);
  assert.equal(heat.headers.get('content-type'), 'image/png');

  const pdf = await api('GET', `/analyses/${a._id}/report?download=1`, { token: ctx.doctor, raw: true });
  assert.equal(pdf.status, 200);
  const bytes = Buffer.from(await pdf.arrayBuffer());
  assert.equal(bytes.subarray(0, 4).toString(), '%PDF');
  assert.ok(bytes.length > 50000);

  const cached = await api('POST', `/analyses/image/${ctx.image1._id}`, { token: ctx.doctor, body: {} });
  assert.equal(cached.data.cached, true);
});

test('brain MRI uses the trained LumenDx model', async () => {
  const mri = fs.readFileSync(path.join(__dirname, 'fixtures', 'brain-mri-glioma.jpg'));
  const up = await upload(ctx.doctor, ctx.patientB._id, mri, { modality: 'mri', bodyPart: 'Brain axial T1' });
  assert.equal(up.status, 201);
  const res = await api('POST', `/analyses/image/${up.data.image._id}`, { token: ctx.doctor, body: {} });
  assert.equal(res.status, 201, JSON.stringify(res.data));
  assert.match(res.data.analysis.modelInsights.modelName, /Brain/);
  assert.equal(res.data.analysis.primaryFinding, 'Glioma');
});

test('follow-up study shows disease progression', async () => {
  const followUp = await sharp(CHEST).modulate({ brightness: 1.05 }).jpeg().toBuffer();
  const up = await upload(ctx.doctor, ctx.patientA._id, followUp, { studyDate: '2026-03-10' });
  const res = await api('POST', `/analyses/image/${up.data.image._id}`, { token: ctx.doctor, body: {} });
  assert.equal(res.status, 201);
  const p = res.data.analysis.progression;
  assert.equal(p.hasBaseline, true);
  assert.ok(['improved', 'worsened', 'stable', 'new', 'resolved'].includes(p.direction));
  assert.ok(['positive', 'negative', 'neutral'].includes(p.progressionType));
  assert.equal(typeof p.changePercent, 'number');
  const timeline = await api('GET', `/patients/${ctx.patientA._id}/timeline`, { token: ctx.doctor });
  assert.equal(timeline.data.timeline.length, 2);
});

test('similar cases across patients are anonymous', async () => {
  const c = await api('POST', '/patients', { token: ctx.doctor, body: { fullName: 'Third Person' } });
  const up = await upload(ctx.doctor, c.data.patient._id, CHEST);
  const res = await api('POST', `/analyses/image/${up.data.image._id}`, { token: ctx.doctor, body: {} });
  const s = res.data.analysis.similarCases;
  assert.equal(s.found, true);
  assert.ok(s.count >= 1);
  assert.ok(!s.message.includes('Ravi') && !s.message.includes(ctx.patientA.patientCode), 'no identity leaked');
});

test('patient account links to record and sees only own data', async () => {
  const session = await signUp('Ravi Kumar', 'ravi@test.io', 'patient');
  ctx.patient = session.token;
  assert.equal(String(session.user.patientRecord), String(ctx.patientA._id), 'linked by email');
  const list = await api('GET', '/images', { token: ctx.patient });
  assert.ok(list.data.images.length >= 2);
  assert.ok(list.data.images.every((img) => img.patient._id === ctx.patientA._id));
  const other = await api('GET', `/patients/${ctx.patientB._id}`, { token: ctx.patient });
  assert.equal(other.status, 403);
  const tryUpload = await upload(ctx.patient, ctx.patientA._id, CHEST);
  assert.equal(tryUpload.status, 403);
  const analysis = await api('GET', `/analyses/${ctx.analysis1._id}`, { token: ctx.patient });
  assert.ok(analysis.data.analysis.explanationForYou);
  assert.deepEqual(Object.keys(analysis.data.analysis.explanations), ['patient']);
});

test('medical student sees de-identified data and cannot upload', async () => {
  const session = await signUp('Student One', 'student@test.io', 'medical_student');
  const list = await api('GET', '/patients', { token: session.token });
  assert.ok(list.data.patients.every((p) => p.isAnonymised && !p.email && p.fullName.startsWith('Anonymised')));
  const byName = await api('GET', '/patients?search=Ravi', { token: session.token });
  assert.equal(byName.data.patients.length, 0, 'cannot search by name');
  const tryUpload = await upload(session.token, ctx.patientA._id, CHEST);
  assert.equal(tryUpload.status, 403);
  const pdf = await api('GET', `/analyses/${ctx.analysis1._id}/report`, { token: session.token, raw: true });
  assert.equal(pdf.status, 200);
});

test('chatbot answers (offline mode without AI providers)', async () => {
  const res = await api('POST', '/chat', { token: ctx.doctor, body: { message: 'What does the heat map show?', analysisId: ctx.analysis1._id } });
  assert.equal(res.status, 200);
  assert.ok(res.data.reply.length > 20);
});

test('dashboard, profile update and image deletion by uploader only', async () => {
  const dash = await api('GET', '/dashboard', { token: ctx.doctor });
  assert.ok(dash.data.stats.images >= 4);
  const profile = await api('PUT', '/auth/me', { token: ctx.doctor, body: { specialization: 'Pulmonology' } });
  assert.equal(profile.data.user.specialization, 'Pulmonology');

  const radiologist = await signUp('Rad One', 'rad@test.io', 'radiologist');
  const notOwner = await api('DELETE', `/images/${ctx.image1._id}`, { token: radiologist.token });
  assert.equal(notOwner.status, 403);
  const owner = await api('DELETE', `/images/${ctx.image1._id}`, { token: ctx.doctor });
  assert.equal(owner.status, 200);
  const gone = await api('GET', `/images/${ctx.image1._id}`, { token: ctx.doctor });
  assert.equal(gone.status, 404);
});
