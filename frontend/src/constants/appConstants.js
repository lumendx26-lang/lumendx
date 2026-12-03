export const APP_NAME = 'LumenDx';
export const APP_TAGLINE = 'Illuminating every scan';

export const ROLES = {
  DOCTOR: 'doctor',
  RADIOLOGIST: 'radiologist',
  PATIENT: 'patient',
  MEDICAL_STUDENT: 'medical_student',
  RESEARCHER: 'researcher',
};

export const ROLE_OPTIONS = [
  { value: 'doctor', label: 'Doctor', description: 'Manage patients, upload & analyse scans' },
  { value: 'radiologist', label: 'Radiologist', description: 'Upload, interpret & report studies' },
  { value: 'patient', label: 'Patient', description: 'View your own scans & reports' },
  { value: 'medical_student', label: 'Medical Student', description: 'Learn from anonymised cases' },
  { value: 'researcher', label: 'Researcher', description: 'Explore anonymised imaging data' },
];

export const ROLE_LABELS = Object.fromEntries(ROLE_OPTIONS.map((r) => [r.value, r.label]));

export const MODALITIES = {
  xray: { label: 'X-Ray', short: 'XR', color: '#2563EB' },
  ct: { label: 'CT Scan', short: 'CT', color: '#0EA5A4' },
  mri: { label: 'MRI Scan', short: 'MR', color: '#7C3AED' },
  ultrasound: { label: 'Ultrasound', short: 'US', color: '#EA580C' },
};

export const SEVERITY_COLORS = {
  none: '#16A34A',
  mild: '#CA8A04',
  moderate: '#EA580C',
  severe: '#DC2626',
};

export const isClinicalRole = (role) => role === ROLES.DOCTOR || role === ROLES.RADIOLOGIST;
export const isAnonymisedRole = (role) => role === ROLES.MEDICAL_STUDENT || role === ROLES.RESEARCHER;
