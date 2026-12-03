const mongoose = require('mongoose');

const findingSchema = new mongoose.Schema(
  {
    name: String,
    confidence: Number, // 0 - 100
    severity: { type: String, enum: ['none', 'mild', 'moderate', 'severe'], default: 'mild' },
    location: String,
    description: String,
    region: { x: Number, y: Number, width: Number, height: Number }, // normalised 0..1
    source: { type: String, enum: ['vision-llm', 'specialist', 'consensus', 'offline'], default: 'vision-llm' },
  },
  { _id: false }
);

const progressionSchema = new mongoose.Schema(
  {
    hasBaseline: Boolean,
    previousAnalysis: { type: mongoose.Schema.Types.ObjectId, ref: 'Analysis' },
    previousStudyDate: Date,
    previousScore: Number,
    currentScore: Number,
    changePercent: Number,
    direction: { type: String, enum: ['improved', 'worsened', 'stable', 'new', 'resolved', 'baseline'] },
    progressionType: { type: String, enum: ['positive', 'negative', 'neutral'] },
    summary: String,
    details: [String],
  },
  { _id: false }
);

const analysisSchema = new mongoose.Schema(
  {
    image: { type: mongoose.Schema.Types.ObjectId, ref: 'MedicalImage', required: true, index: true },
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    modality: String,
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    engine: String,
    // ai = vision LLM (optionally fused with a specialist CNN), specialist = CNN only, offline = heuristic screening
    engineMode: { type: String, enum: ['ai', 'specialist', 'offline'], default: 'ai' },
    modelInsights: {
      modelId: String,
      modelName: String,
      architecture: String,
      accuracy: Number,
      macroAuc: Number,
      applicability: String,
      isNormal: Boolean,
      agreement: { type: String, enum: ['agree', 'partial', 'disagree', 'not-applicable'] },
      predictions: [{ label: String, probability: Number, normal: Boolean, _id: false }],
    },
    qualityOverridden: Boolean,
    quality: { blurPercent: Number, sharpnessScore: Number, brightness: Number, contrast: Number, passed: Boolean, issues: [String] },
    isMedicalImage: { type: Boolean, default: true },
    bodyRegion: String,
    isNormal: Boolean,
    findings: [findingSchema],
    primaryFinding: String,
    overallSeverityScore: Number, // 0 - 100
    impression: String,
    differentialDiagnosis: [String],
    recommendations: [String],
    imageQualityNotes: String,
    explanations: {
      doctor: String,
      radiologist: String,
      patient: String,
      medical_student: String,
      researcher: String,
    },
    keyTerms: [{ term: String, meaning: String, _id: false }],
    heatmapFileId: mongoose.Schema.Types.ObjectId,
    progression: progressionSchema,
    similarCases: {
      found: Boolean,
      count: Number,
      matchedFinding: String,
      averageSimilarity: Number,
      message: String,
    },
    embedding: { type: [Number], select: false },
    reportNumber: String,
  },
  { timestamps: true }
);

analysisSchema.index({ patient: 1, modality: 1, createdAt: -1 });

module.exports = mongoose.model('Analysis', analysisSchema);
