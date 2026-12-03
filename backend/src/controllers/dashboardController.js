const Patient = require('../models/Patient');
const MedicalImage = require('../models/MedicalImage');
const Analysis = require('../models/Analysis');
const { ROLES } = require('../utils/roles');
const { serialisePatient } = require('../utils/privacy');

exports.getSummary = async (req, res) => {
  const isPatient = req.user.role === ROLES.PATIENT;
  const scope = isPatient ? { patient: req.user.patientRecord || null } : {};

  const [patients, images, analyses, abnormal, byModality, recentImages] = await Promise.all([
    isPatient ? Promise.resolve(1) : Patient.countDocuments(),
    MedicalImage.countDocuments(scope),
    Analysis.countDocuments(scope),
    Analysis.countDocuments({ ...scope, isNormal: false }),
    MedicalImage.aggregate([{ $match: scope }, { $group: { _id: '$modality', count: { $sum: 1 } } }]),
    MedicalImage.find(scope)
      .sort({ createdAt: -1 })
      .limit(6)
      .populate('patient')
      .populate('latestAnalysis', 'isNormal primaryFinding overallSeverityScore'),
  ]);

  res.json({
    stats: { patients, images, analyses, abnormal },
    byModality: Object.fromEntries(byModality.map((m) => [m._id, m.count])),
    recentImages: recentImages.map((img) => ({
      _id: img._id,
      modality: img.modality,
      bodyPart: img.bodyPart,
      createdAt: img.createdAt,
      quality: img.quality,
      patient: serialisePatient(img.patient, req.user),
      latestAnalysis: img.latestAnalysis,
    })),
  });
};
