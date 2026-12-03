const mongoose = require('mongoose');
const { ALL_ROLES } = require('../utils/roles');

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ALL_ROLES, required: true },
    isVerified: { type: Boolean, default: false },
    phone: { type: String, trim: true },
    organization: { type: String, trim: true, maxlength: 160 },
    specialization: { type: String, trim: true, maxlength: 120 },
    licenseNumber: { type: String, trim: true, maxlength: 60 },
    patientRecord: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient' },
    lastLoginAt: Date,
  },
  { timestamps: true }
);

userSchema.methods.toSafeJSON = function toSafeJSON() {
  return {
    _id: this._id,
    fullName: this.fullName,
    email: this.email,
    role: this.role,
    isVerified: this.isVerified,
    phone: this.phone,
    organization: this.organization,
    specialization: this.specialization,
    licenseNumber: this.licenseNumber,
    patientRecord: this.patientRecord,
    lastLoginAt: this.lastLoginAt,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
