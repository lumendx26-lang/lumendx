const { isAnonymised } = require('./roles');

function calculateAge(dateOfBirth) {
  if (!dateOfBirth) return null;
  const dob = new Date(dateOfBirth);
  const diff = Date.now() - dob.getTime();
  return Math.max(0, Math.floor(diff / (365.25 * 24 * 3600 * 1000)));
}

/**
 * Returns a patient object safe for the requesting user.
 * Medical students and researchers only ever see de-identified data.
 */
function serialisePatient(patient, user) {
  if (!patient) return null;
  const plain = typeof patient.toObject === 'function' ? patient.toObject() : { ...patient };
  const base = {
    _id: plain._id,
    patientCode: plain.patientCode,
    gender: plain.gender,
    age: calculateAge(plain.dateOfBirth),
    bloodGroup: plain.bloodGroup,
    createdAt: plain.createdAt,
  };
  if (isAnonymised(user)) {
    return { ...base, fullName: `Anonymised Patient ${plain.patientCode}`, isAnonymised: true };
  }
  return {
    ...base,
    fullName: plain.fullName,
    dateOfBirth: plain.dateOfBirth,
    email: plain.email,
    phone: plain.phone,
    address: plain.address,
    medicalHistory: plain.medicalHistory,
    allergies: plain.allergies,
    isAnonymised: false,
  };
}

module.exports = { serialisePatient, calculateAge };
