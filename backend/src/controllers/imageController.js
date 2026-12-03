const MedicalImage = require('../models/MedicalImage');
const Analysis = require('../models/Analysis');
const Patient = require('../models/Patient');
const ApiError = require('../utils/ApiError');
const { MODALITIES, ROLES } = require('../utils/roles');
const { serialisePatient } = require('../utils/privacy');
const { assessImageQuality, assertTwoDimensionalImage } = require('../services/imageQualityService');
const { saveBuffer, streamToResponse, deleteFile } = require('../services/storageService');
const { getAccessibleImage, patientScopeFilter } = require('../services/accessService');

const ANALYSIS_SUMMARY_FIELDS = 'isNormal primaryFinding overallSeverityScore engineMode createdAt progression.direction progression.progressionType';

function serialiseImage(image, user) {
  const plain = image.toObject ? image.toObject() : image;
  return {
    ...plain,
    patient: plain.patient?.patientCode ? serialisePatient(plain.patient, user) : plain.patient,
    uploadedBy: plain.uploadedBy?.fullName ? { _id: plain.uploadedBy._id, fullName: plain.uploadedBy.fullName, role: plain.uploadedBy.role } : plain.uploadedBy,
  };
}

exports.uploadImage = async (req, res) => {
  const { patientId, modality, bodyPart, clinicalNotes, studyDate } = req.body;
  if (!req.file) throw ApiError.badRequest('Please choose an image file to upload');
  if (!patientId) throw ApiError.badRequest('Please select a patient first');
  if (String(req.body.patientDetailsVerified) !== 'true') {
    throw ApiError.badRequest('Please confirm that you have verified the patient details');
  }
  if (!MODALITIES[modality]) throw ApiError.badRequest('Please choose the image type (X-Ray, CT, MRI or Ultrasound)');

  const patient = await Patient.findById(patientId);
  if (!patient) throw ApiError.notFound('Patient not found');

  const metadata = await assertTwoDimensionalImage(req.file.buffer);
  const quality = await assessImageQuality(req.file.buffer, modality);
  const fileId = await saveBuffer(req.file.buffer, req.file.originalname, req.file.mimetype, {
    patient: patient._id,
    kind: 'scan',
  });

  const image = await MedicalImage.create({
    patient: patient._id,
    modality,
    bodyPart,
    clinicalNotes,
    studyDate: studyDate ? new Date(studyDate) : new Date(),
    fileId,
    originalFileName: req.file.originalname,
    mimeType: req.file.mimetype,
    sizeBytes: req.file.size,
    width: metadata.width,
    height: metadata.height,
    uploadedBy: req.user._id,
    patientDetailsVerified: true,
    verifiedAt: new Date(),
    quality,
  });
  await image.populate([{ path: 'patient' }, { path: 'uploadedBy', select: 'fullName role' }]);
  res.status(201).json({ image: serialiseImage(image, req.user) });
};

exports.listImages = async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(60, Number(req.query.limit) || 24);
  const filter = { ...patientScopeFilter(req.user) };
  if (req.query.patientId && req.user.role !== ROLES.PATIENT) filter.patient = req.query.patientId;
  if (req.query.modality && MODALITIES[req.query.modality]) filter.modality = req.query.modality;

  const [images, total] = await Promise.all([
    MedicalImage.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('patient')
      .populate('uploadedBy', 'fullName role')
      .populate('latestAnalysis', ANALYSIS_SUMMARY_FIELDS),
    MedicalImage.countDocuments(filter),
  ]);
  res.json({ images: images.map((img) => serialiseImage(img, req.user)), total, page, pages: Math.ceil(total / limit) });
};

exports.getImage = async (req, res) => {
  const image = await getAccessibleImage(req.user, req.params.id);
  await image.populate('latestAnalysis', ANALYSIS_SUMMARY_FIELDS);
  res.json({ image: serialiseImage(image, req.user) });
};

exports.getImageFile = async (req, res) => {
  const image = await getAccessibleImage(req.user, req.params.id);
  const extension = (image.originalFileName || '').split('.').pop() || 'png';
  const downloadName = `${image.patient.patientCode}_${image.modality}_${image.studyDate.toISOString().slice(0, 10)}.${extension}`;
  await streamToResponse(image.fileId, res, { downloadName, inline: req.query.download !== '1' });
};

exports.deleteImage = async (req, res) => {
  const image = await getAccessibleImage(req.user, req.params.id);
  if (String(image.uploadedBy._id) !== String(req.user._id)) {
    throw ApiError.forbidden('Only the clinician who uploaded this image can delete it');
  }
  const analyses = await Analysis.find({ image: image._id }).select('heatmapFileId');
  await Promise.all(analyses.map((a) => deleteFile(a.heatmapFileId)));
  await Analysis.deleteMany({ image: image._id });
  await deleteFile(image.fileId);
  await image.deleteOne();
  res.json({ message: 'Image deleted' });
};
