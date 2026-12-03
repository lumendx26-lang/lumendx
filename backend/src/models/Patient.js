const mongoose = require('mongoose');
const Counter = require('./Counter');

const patientSchema = new mongoose.Schema(
  {
    patientCode: { type: String, unique: true, index: true },
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    dateOfBirth: Date,
    gender: { type: String, enum: ['male', 'female', 'other', 'unspecified'], default: 'unspecified' },
    email: { type: String, lowercase: true, trim: true, index: true },
    phone: { type: String, trim: true },
    address: { type: String, trim: true, maxlength: 300 },
    bloodGroup: { type: String, trim: true, maxlength: 5 },
    medicalHistory: { type: String, trim: true, maxlength: 3000 },
    allergies: { type: String, trim: true, maxlength: 500 },
    linkedUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

patientSchema.index({ fullName: 'text' });

patientSchema.pre('save', async function assignPatientCode(next) {
  if (!this.patientCode) {
    const sequence = await Counter.next('patient');
    this.patientCode = `LDX-${String(sequence).padStart(6, '0')}`;
  }
  next();
});

module.exports = mongoose.model('Patient', patientSchema);
