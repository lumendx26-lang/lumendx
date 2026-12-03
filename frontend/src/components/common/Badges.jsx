import { MODALITIES, ROLE_LABELS, SEVERITY_COLORS } from '../../constants/appConstants';
import { capitalise } from '../../utils/formatters';

export function ModalityBadge({ modality }) {
  const info = MODALITIES[modality] || { label: modality, color: '#64748B' };
  return (
    <span className="badge" style={{ color: info.color, background: `${info.color}14`, borderColor: `${info.color}33` }}>
      {info.label}
    </span>
  );
}

export function SeverityBadge({ severity }) {
  const color = SEVERITY_COLORS[severity] || '#64748B';
  return (
    <span className="badge badge-solid" style={{ background: color }}>
      {capitalise(severity)}
    </span>
  );
}

export function RoleBadge({ role }) {
  return <span className={`badge role-badge role-${role}`}>{ROLE_LABELS[role] || role}</span>;
}

export function ResultBadge({ analysis }) {
  if (!analysis) return <span className="badge badge-muted">Not analysed</span>;
  if (analysis.engineMode === 'offline') return <span className="badge badge-warning">Preliminary</span>;
  return analysis.isNormal ? (
    <span className="badge badge-success">Normal</span>
  ) : (
    <span className="badge badge-danger">Abnormal · {analysis.overallSeverityScore}</span>
  );
}
