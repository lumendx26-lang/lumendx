const mongoose = require('mongoose');
const Patient = require('../models/Patient');
const Analysis = require('../models/Analysis');
const MedicalImage = require('../models/MedicalImage');
const ApiError = require('../utils/ApiError');
const { serialisePatient } = require('../utils/privacy');
const { assertRequired, escapeRegex, normaliseEmail } = require('../utils/validators');
const { ROLES, isAnonymised } = require('../utils/roles');
const { getAccessiblePatient } = require('../services/accessService');

const EDITABLE_FIELDS = ['fullName', 'dateOfBirth', 'gender', 'email', 'phone', 'address', 'bloodGroup', 'medicalHistory', 'allergies'];

function pickFields(body) {
  const data = {};
  EDITABLE_FIELDS.forEach((field) => {
    if (body[field] !== undefined && body[field] !== '') data[field] = body[field];
  });
  if (data.email) data.email = normaliseEmail(data.email);
  return data;
}

exports.listPatients = async (req, res) => {
  if (req.user.role === ROLES.PATIENT) {
    const own = await Patient.findById(req.user.patientRecord);
    return res.json({ patients: own ? [serialisePatient(own, req.user)] : [], total: own ? 1 : 0 });
  }

  const search = String(req.query.search || '').trim();
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Number(req.query.limit) || 20);
  const filter = {};
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    // Students and researchers may search by patient ID only - names are confidential.
    filter.$or = isAnonymised(req.user) ? [{ patientCode: pattern }] : [{ patientCode: pattern }, { fullName: pattern }, { email: pattern }];
  }
  const [patients, total] = await Promise.all([
    Patient.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Patient.countDocuments(filter),
  ]);
  const counts = await MedicalImage.aggregate([
    { $match: { patient: { $in: patients.map((p) => p._id) } } },
    { $group: { _id: '$patient', count: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));
  res.json({
    patients: patients.map((p) => ({ ...serialisePatient(p, req.user), imageCount: countMap.get(String(p._id)) || 0 })),
    total,
    page,
    pages: Math.ceil(total / limit),
  });
};

exports.createPatient = async (req, res) => {
  const data = pickFields(req.body);
  assertRequired({ fullName: data.fullName });
  if (data.email && (await Patient.exists({ email: data.email }))) {
    const existing = await Patient.findOne({ email: data.email });
    throw ApiError.conflict(`A patient with this email already exists (${existing.patientCode})`, { patientId: existing._id });
  }
  const patient = await Patient.create({ ...data, createdBy: req.user._id });
  res.status(201).json({ patient: serialisePatient(patient, req.user) });
};

exports.getPatient = async (req, res) => {
  const patient = await getAccessiblePatient(req.user, req.params.id);
  res.json({ patient: serialisePatient(patient, req.user) });
};

exports.updatePatient = async (req, res) => {
  const patient = await getAccessiblePatient(req.user, req.params.id);
  Object.assign(patient, pickFields(req.body));
  await patient.save();
  res.json({ patient: serialisePatient(patient, req.user) });
};

exports.getTimeline = async (req, res) => {
  const patient = await getAccessiblePatient(req.user, req.params.id);
  const analyses = await Analysis.find({ patient: patient._id })
    .sort({ createdAt: 1 })
    .populate('image', 'studyDate modality bodyPart')
    .select('modality overallSeverityScore isNormal primaryFinding createdAt image progression.direction progression.changePercent engineMode');
  res.json({
    timeline: analyses
      .filter((a) => a.image)
      .map((a) => ({
        analysisId: a._id,
        imageId: a.image._id,
        modality: a.modality,
        bodyPart: a.image.bodyPart,
        studyDate: a.image.studyDate,
        analysedAt: a.createdAt,
        severityScore: a.overallSeverityScore,
        isNormal: a.isNormal,
        primaryFinding: a.primaryFinding,
        direction: a.progression?.direction,
        changePercent: a.progression?.changePercent,
        engineMode: a.engineMode,
      })),
  });
};

exports.validateObjectId = (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) return next(ApiError.badRequest('Invalid identifier'));
  return next();
};
