const mongoose = require('mongoose');
const { MODALITIES } = require('../utils/roles');

const qualitySchema = new mongoose.Schema(
  {
    blurPercent: Number,
    sharpnessScore: Number,
    brightness: Number,
    contrast: Number,
    passed: Boolean,
    issues: [String],
  },
  { _id: false }
);

const medicalImageSchema = new mongoose.Schema(
  {
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    modality: { type: String, enum: Object.keys(MODALITIES), required: true },
    bodyPart: { type: String, trim: true, maxlength: 80 },
    clinicalNotes: { type: String, trim: true, maxlength: 2000 },
    studyDate: { type: Date, default: Date.now },
    fileId: { type: mongoose.Schema.Types.ObjectId, required: true },
    originalFileName: String,
    mimeType: String,
    sizeBytes: Number,
    width: Number,
    height: Number,
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    patientDetailsVerified: { type: Boolean, required: true },
    verifiedAt: Date,
    quality: qualitySchema,
    latestAnalysis: { type: mongoose.Schema.Types.ObjectId, ref: 'Analysis' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('MedicalImage', medicalImageSchema);
