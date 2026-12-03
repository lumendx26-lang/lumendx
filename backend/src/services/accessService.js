const MedicalImage = require('../models/MedicalImage');
const Patient = require('../models/Patient');
const ApiError = require('../utils/ApiError');
const { ROLES } = require('../utils/roles');

/** Patients can only see their own record; every other role may view (students/researchers de-identified). */
function canAccessPatient(user, patientId) {
  if (user.role !== ROLES.PATIENT) return true;
  return Boolean(user.patientRecord) && String(user.patientRecord) === String(patientId);
}

function patientScopeFilter(user) {
  if (user.role === ROLES.PATIENT) return { patient: user.patientRecord || null };
  return {};
}

async function getAccessiblePatient(user, patientId) {
  if (!canAccessPatient(user, patientId)) throw ApiError.forbidden('You can only access your own records');
  const patient = await Patient.findById(patientId);
  if (!patient) throw ApiError.notFound('Patient not found');
  return patient;
}

async function getAccessibleImage(user, imageId) {
  const image = await MedicalImage.findById(imageId).populate('patient').populate('uploadedBy', 'fullName role');
  if (!image) throw ApiError.notFound('Image not found');
  if (!canAccessPatient(user, image.patient._id)) throw ApiError.forbidden('You can only access your own images');
  return image;
}

module.exports = { canAccessPatient, patientScopeFilter, getAccessiblePatient, getAccessibleImage };
