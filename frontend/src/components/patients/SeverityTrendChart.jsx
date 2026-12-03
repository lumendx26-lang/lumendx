import { useNavigate } from 'react-router-dom';
import { MODALITIES } from '../../constants/appConstants';
import { formatDate } from '../../utils/formatters';

const WIDTH = 720;
const HEIGHT = 240;
const PAD = { top: 20, right: 24, bottom: 36, left: 40 };

/** Line chart of severity score over time, one line per modality. */
export default function SeverityTrendChart({ timeline }) {
  const navigate = useNavigate();
  if (!timeline.length) return null;

  const times = timeline.map((t) => new Date(t.studyDate || t.analysedAt).getTime());
  const minT = Math.min(...times);
  const maxT = Math.max(...times);
  const x = (t) => PAD.left + (maxT === minT ? (WIDTH - PAD.left - PAD.right) / 2 : ((t - minT) / (maxT - minT)) * (WIDTH - PAD.left - PAD.right));
  const y = (score) => PAD.top + (1 - score / 100) * (HEIGHT - PAD.top - PAD.bottom);

  const series = Object.keys(MODALITIES)
    .map((modality) => ({
      modality,
      points: timeline
        .filter((t) => t.modality === modality)
        .map((t) => ({ ...t, px: x(new Date(t.studyDate || t.analysedAt).getTime()), py: y(t.severityScore || 0) }))
        .sort((a, b) => a.px - b.px),
    }))
    .filter((s) => s.points.length);

  return (
    <div className="trend-chart">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Severity score over time">
        {[0, 25, 50, 75, 100].map((tick) => (
          <g key={tick}>
            <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(tick)} y2={y(tick)} className="grid-line" />
            <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end" className="axis-label">
              {tick}
            </text>
          </g>
        ))}
        {series.map(({ modality, points }) => (
          <g key={modality}>
            <polyline points={points.map((p) => `${p.px},${p.py}`).join(' ')} fill="none" stroke={MODALITIES[modality].color} strokeWidth="2.5" strokeLinejoin="round" />
            {points.map((p) => (
              <g key={p.analysisId} className="chart-point" onClick={() => navigate(`/scans/${p.imageId}`)}>
                <circle cx={p.px} cy={p.py} r="6" fill="#fff" stroke={MODALITIES[modality].color} strokeWidth="2.5" />
                <title>{`${formatDate(p.studyDate)} · ${MODALITIES[modality].label}\nScore ${p.severityScore} · ${p.primaryFinding}`}</title>
              </g>
            ))}
          </g>
        ))}
        <text x={PAD.left} y={HEIGHT - 10} className="axis-label">
          {formatDate(minT)}
        </text>
        <text x={WIDTH - PAD.right} y={HEIGHT - 10} textAnchor="end" className="axis-label">
          {formatDate(maxT)}
        </text>
      </svg>
      <div className="chart-legend">
        {series.map(({ modality }) => (
          <span key={modality}>
            <i style={{ background: MODALITIES[modality].color }} /> {MODALITIES[modality].label}
          </span>
        ))}
        <span className="muted">Severity score: 0 = normal · 100 = critical</span>
      </div>
    </div>
  );
}
