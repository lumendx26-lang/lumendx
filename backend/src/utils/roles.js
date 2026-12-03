const ROLES = Object.freeze({
  DOCTOR: 'doctor',
  RADIOLOGIST: 'radiologist',
  PATIENT: 'patient',
  MEDICAL_STUDENT: 'medical_student',
  RESEARCHER: 'researcher',
});

const ALL_ROLES = Object.values(ROLES);
const CLINICAL_ROLES = [ROLES.DOCTOR, ROLES.RADIOLOGIST];
const ANONYMISED_ROLES = [ROLES.MEDICAL_STUDENT, ROLES.RESEARCHER];

const ROLE_LABELS = {
  doctor: 'Doctor',
  radiologist: 'Radiologist',
  patient: 'Patient',
  medical_student: 'Medical Student',
  researcher: 'Researcher',
};

const MODALITIES = Object.freeze({
  xray: 'X-Ray',
  ct: 'CT Scan',
  mri: 'MRI Scan',
  ultrasound: 'Ultrasound',
});

const isClinical = (user) => CLINICAL_ROLES.includes(user?.role);
const isAnonymised = (user) => ANONYMISED_ROLES.includes(user?.role);

module.exports = { ROLES, ALL_ROLES, CLINICAL_ROLES, ANONYMISED_ROLES, ROLE_LABELS, MODALITIES, isClinical, isAnonymised };
