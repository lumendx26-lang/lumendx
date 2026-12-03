import { AlertTriangle, CheckCircle2, Zap } from 'lucide-react';
import { Spinner } from '../common/Feedback';

function Meter({ label, value, suffix = '', danger }) {
  return (
    <div className="quality-meter">
      <div className="quality-meter-head">
        <span>{label}</span>
        <strong className={danger ? 'text-danger' : ''}>
          {value ?? '—'}
          {suffix}
        </strong>
      </div>
      <div className="meter-track">
        <div className={`meter-fill ${danger ? 'danger' : ''}`} style={{ width: `${Math.min(100, value || 0)}%` }} />
      </div>
    </div>
  );
}

/** Displays the pre-analysis quality check. When it fails, offers "Analyse anyway". */
export default function QualityGate({ quality, failed, analysing, onAnalyseAnyway, onCancel }) {
  if (!quality) return null;
  return (
    <div className={`quality-gate ${failed ? 'failed' : 'passed'}`}>
      <div className="quality-gate-header">
        {failed ? <AlertTriangle size={22} /> : <CheckCircle2 size={22} />}
        <div>
          <strong>{failed ? `Image quality below analysis threshold — ${quality.blurPercent}% blurry` : 'Image quality check passed'}</strong>
          <span>{failed ? 'Results may be unreliable. Consider uploading a sharper image.' : 'This image is suitable for AI analysis.'}</span>
        </div>
      </div>
      <div className="quality-meters">
        <Meter label="Blur" value={quality.blurPercent} suffix="%" danger={quality.blurPercent > 55} />
        <Meter label="Sharpness" value={quality.sharpnessScore} suffix="/100" />
        <Meter label="Brightness" value={quality.brightness} suffix="/100" danger={quality.brightness < 5 || quality.brightness > 95} />
        <Meter label="Contrast" value={quality.contrast} suffix="/100" danger={quality.contrast < 13} />
      </div>
      {failed && (
        <>
          <ul className="quality-issues">
            {quality.issues?.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
          <div className="quality-actions">
            <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={analysing}>
              Cancel
            </button>
            <button type="button" className="btn btn-warning" onClick={onAnalyseAnyway} disabled={analysing}>
              {analysing ? <Spinner light /> : <Zap size={17} />} Analyse anyway
            </button>
          </div>
        </>
      )}
    </div>
  );
}
