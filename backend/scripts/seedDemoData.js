/**
 * Seeds LumenDx with demo accounts (one per role), fictional patients and analysed scans.
 *
 *   npm run seed:demo            → creates demo data (skips if it already exists)
 *   npm run seed:demo -- --reset → deletes previous demo data first, then recreates it
 *
 * Uses MONGODB_URI / JWT_SECRET from backend/.env. All patients are fictional; the sample
 * images come from public research datasets (see backend/demo-data/README.md).
 */
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const env = require('../src/config/env');
const User = require('../src/models/User');
const Patient = require('../src/models/Patient');
const MedicalImage = require('../src/models/MedicalImage');
const Analysis = require('../src/models/Analysis');
const { deleteFile } = require('../src/services/storageService');

const DEMO_DOMAIN = 'lumendx.demo';
const DEMO_PASSWORD = 'Demo@1234';
const IMAGES = path.join(__dirname, '..', 'demo-data', 'images');

const USERS = [
  { key: 'doctor', fullName: 'Dr. Ananya Rao', role: 'doctor', organization: 'LumenDx Demo Hospital', specialization: 'Pulmonology', licenseNumber: 'DEMO-MCI-1001' },
  { key: 'radiologist', fullName: 'Dr. Vikram Menon', role: 'radiologist', organization: 'LumenDx Demo Hospital', specialization: 'Diagnostic Radiology', licenseNumber: 'DEMO-MCI-2002' },
  { key: 'patient', fullName: 'Ravi Kumar', role: 'patient' },
  { key: 'student', fullName: 'Priya Sharma', role: 'medical_student', organization: 'LumenDx Demo Medical College' },
  { key: 'researcher', fullName: 'Dr. Arjun Patel', role: 'researcher', organization: 'LumenDx Demo Research Institute' },
];

const PATIENTS = [
  { key: 'ravi', fullName: 'Ravi Kumar', email: `patient@${DEMO_DOMAIN}`, gender: 'male', dateOfBirth: '1978-04-12', bloodGroup: 'B+', phone: '+91 90000 00001', medicalHistory: 'Type 2 diabetes. Persistent cough for 3 weeks.', allergies: 'None known' },
  { key: 'meena', fullName: 'Meena Iyer', gender: 'female', dateOfBirth: '1985-09-30', bloodGroup: 'O+', phone: '+91 90000 00002', medicalHistory: 'Recurrent headaches and blurred vision for 2 months.' },
  { key: 'suresh', fullName: 'Suresh Reddy', gender: 'male', dateOfBirth: '1969-01-05', bloodGroup: 'A+', phone: '+91 90000 00003', medicalHistory: 'Left flank pain, haematuria.' },
  { key: 'lakshmi', fullName: 'Lakshmi Nair', gender: 'female', dateOfBirth: '1990-07-21', bloodGroup: 'AB+', phone: '+91 90000 00004', medicalHistory: 'Palpable lump in the right breast.' },
  { key: 'arun', fullName: 'Arun Das', gender: 'male', dateOfBirth: '1995-11-02', bloodGroup: 'O-', phone: '+91 90000 00005', medicalHistory: 'Follow-up after mild head injury.' },
];

// uploader: who uploads; variant: how the demo follow-up image differs (creates a progression example)
const SCANS = [
  { patient: 'ravi', file: 'chest-xray.jpg', modality: 'xray', bodyPart: 'Chest PA', studyDate: '2026-08-10', uploader: 'doctor', notes: 'Cough and low-grade fever for 3 weeks.' },
  { patient: 'ravi', file: 'chest-xray.jpg', modality: 'xray', bodyPart: 'Chest PA', studyDate: '2026-11-15', uploader: 'radiologist', notes: 'Follow-up after antibiotic course.', variant: 'followup' },
  { patient: 'meena', file: 'brain-mri-glioma.jpg', modality: 'mri', bodyPart: 'Brain axial T1 post-contrast', studyDate: '2026-10-02', uploader: 'radiologist', notes: 'Headaches, rule out space-occupying lesion.' },
  { patient: 'arun', file: 'brain-mri-normal.jpg', modality: 'mri', bodyPart: 'Brain axial T1', studyDate: '2026-10-20', uploader: 'doctor', notes: 'Post-traumatic headache.' },
  { patient: 'suresh', file: 'kidney-ct-stone.jpg', modality: 'ct', bodyPart: 'Kidney / abdomen axial', studyDate: '2026-09-14', uploader: 'radiologist', notes: 'Left flank pain, suspected urolithiasis.' },
  { patient: 'lakshmi', file: 'breast-us-benign.png', modality: 'ultrasound', bodyPart: 'Right breast', studyDate: '2026-11-03', uploader: 'doctor', notes: 'Palpable lump, upper outer quadrant.' },
];

async function removeDemoData() {
  const users = await User.find({ email: new RegExp(`@${DEMO_DOMAIN.replace('.', '\\.')}$`) });
  const userIds = users.map((u) => u._id);
  const patients = await Patient.find({ $or: [{ createdBy: { $in: userIds } }, { linkedUser: { $in: userIds } }] });
  const patientIds = patients.map((p) => p._id);
  const images = await MedicalImage.find({ patient: { $in: patientIds } });
  const analyses = await Analysis.find({ patient: { $in: patientIds } });
  await Promise.all([...images.map((i) => deleteFile(i.fileId)), ...analyses.map((a) => deleteFile(a.heatmapFileId))]);
  await Analysis.deleteMany({ patient: { $in: patientIds } });
  await MedicalImage.deleteMany({ patient: { $in: patientIds } });
  await Patient.deleteMany({ _id: { $in: patientIds } });
  await User.deleteMany({ _id: { $in: userIds } });
  console.log(`Removed previous demo data (${users.length} users, ${patients.length} patients, ${images.length} images)`);
}

async function main() {
  const reset = process.argv.includes('--reset');
  await mongoose.connect(env.mongoUri);
  if (reset) await removeDemoData();
  if (await User.exists({ email: `doctor@${DEMO_DOMAIN}` })) {
    console.log('Demo data already exists. Run with --reset to recreate it.');
    return;
  }

  // 1. Users (already verified - no OTP needed for demo accounts)
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const users = {};
  for (const spec of USERS) {
    const { key, ...fields } = spec;
    users[key] = await User.create({ ...fields, email: `${key}@${DEMO_DOMAIN}`, passwordHash, isVerified: true });
  }

  // 2. Patients (the patient account is linked to Ravi Kumar's record)
  const patients = {};
  for (const spec of PATIENTS) {
    const { key, ...fields } = spec;
    patients[key] = await Patient.create({ ...fields, createdBy: users.doctor._id });
  }
  patients.ravi.linkedUser = users.patient._id;
  await patients.ravi.save();
  users.patient.patientRecord = patients.ravi._id;
  await users.patient.save();
  console.log(`Created ${USERS.length} demo users and ${PATIENTS.length} patients`);

  // 3. Upload and analyse scans through the real API so the full pipeline runs
  const app = require('../src/app');
  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const tokenFor = (user) => jwt.sign({ sub: user._id, role: user.role }, env.jwtSecret, { expiresIn: '1h' });
  const sharp = require('sharp');

  try {
    for (const scan of SCANS) {
      let buffer = fs.readFileSync(path.join(IMAGES, scan.file));
      if (scan.variant === 'followup') buffer = await sharp(buffer).modulate({ brightness: 1.04 }).linear(1.08, -6).jpeg({ quality: 92 }).toBuffer();
      const token = tokenFor(users[scan.uploader]);
      const form = new FormData();
      form.append('patientId', String(patients[scan.patient]._id));
      form.append('patientDetailsVerified', 'true');
      form.append('modality', scan.modality);
      form.append('bodyPart', scan.bodyPart);
      form.append('studyDate', scan.studyDate);
      form.append('clinicalNotes', scan.notes);
      form.append('image', new Blob([buffer], { type: scan.file.endsWith('.png') ? 'image/png' : 'image/jpeg' }), scan.file);

      const uploaded = await fetch(`${base}/images`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form }).then((r) => r.json());
      if (!uploaded.image) throw new Error(`Upload failed: ${JSON.stringify(uploaded)}`);
      const analysed = await fetch(`${base}/analyses/image/${uploaded.image._id}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ force: true }),
      }).then((r) => r.json());
      const a = analysed.analysis;
      console.log(`  ✓ ${scan.patient.padEnd(8)} ${scan.modality.padEnd(10)} → ${a ? `${a.primaryFinding} (score ${a.overallSeverityScore}, ${a.engineMode})` : JSON.stringify(analysed)}`);
    }
  } finally {
    server.close();
  }

  console.log('\nDemo accounts (password for all: %s)', DEMO_PASSWORD);
  USERS.forEach((u) => console.log(`  ${u.role.padEnd(16)} ${u.key}@${DEMO_DOMAIN}`));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
