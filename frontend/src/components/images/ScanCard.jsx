import { Link } from 'react-router-dom';
import { CalendarDays, User } from 'lucide-react';
import { imageApi } from '../../api/lumenApi';
import useProtectedFileUrl from '../../hooks/useProtectedFileUrl';
import { ModalityBadge, ResultBadge } from '../common/Badges';
import { Spinner } from '../common/Feedback';
import { formatDate } from '../../utils/formatters';

export default function ScanCard({ image }) {
  const { url, error } = useProtectedFileUrl(() => imageApi.file(image._id), [image._id]);
  return (
    <Link to={`/scans/${image._id}`} className="scan-card">
      <div className="scan-thumb">
        {url && <img src={url} alt={`${image.modality} scan`} loading="lazy" />}
        {!url && !error && <Spinner />}
        {error && <span className="muted small">Preview unavailable</span>}
        <div className="scan-thumb-badges">
          <ModalityBadge modality={image.modality} />
        </div>
      </div>
      <div className="scan-card-body">
        <div className="scan-card-title">
          <strong>{image.bodyPart || 'Unspecified region'}</strong>
          <ResultBadge analysis={image.latestAnalysis} />
        </div>
        {image.patient && (
          <span className="scan-meta">
            <User size={14} /> {image.patient.fullName} · {image.patient.patientCode}
          </span>
        )}
        <span className="scan-meta">
          <CalendarDays size={14} /> {formatDate(image.studyDate)}
        </span>
      </div>
    </Link>
  );
}
