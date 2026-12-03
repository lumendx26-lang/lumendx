import { capitalise, formatDate, initials } from '../../utils/formatters';

export default function PatientSummaryCard({ patient, compact = false }) {
  const rows = [
    ['Patient ID', patient.patientCode],
    ['Age', patient.age != null ? `${patient.age} years` : '—'],
    ['Gender', capitalise(patient.gender) || '—'],
    ['Blood group', patient.bloodGroup || '—'],
  ];
  if (!patient.isAnonymised) {
    rows.push(['Date of birth', formatDate(patient.dateOfBirth)], ['Phone', patient.phone || '—'], ['Email', patient.email || '—']);
  }

  return (
    <div className={`patient-card ${compact ? 'compact' : ''}`}>
      <div className="patient-card-header">
        <div className="avatar avatar-lg">{patient.isAnonymised ? '#' : initials(patient.fullName)}</div>
        <div>
          <h3>{patient.fullName}</h3>
          <span className="muted">Registered {formatDate(patient.createdAt)}</span>
        </div>
      </div>
      <dl className="detail-grid">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {!compact && !patient.isAnonymised && (patient.medicalHistory || patient.allergies) && (
        <div className="patient-notes">
          {patient.medicalHistory && (
            <p>
              <strong>Medical history:</strong> {patient.medicalHistory}
            </p>
          )}
          {patient.allergies && (
            <p>
              <strong>Allergies:</strong> {patient.allergies}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
