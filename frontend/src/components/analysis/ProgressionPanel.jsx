import { TrendingDown, TrendingUp, Minus, Flag, CheckCircle2 } from 'lucide-react';
import { formatDate } from '../../utils/formatters';

const DIRECTION_INFO = {
  improved: { icon: TrendingDown, label: 'Positive progression · Improving', tone: 'positive' },
  resolved: { icon: CheckCircle2, label: 'Positive progression · Resolved', tone: 'positive' },
  worsened: { icon: TrendingUp, label: 'Negative progression · Worsening', tone: 'negative' },
  new: { icon: TrendingUp, label: 'Negative progression · New abnormality', tone: 'negative' },
  stable: { icon: Minus, label: 'Stable · No significant change', tone: 'neutral' },
  baseline: { icon: Flag, label: 'Baseline study', tone: 'neutral' },
};

export default function ProgressionPanel({ progression }) {
  if (!progression) return null;
  const info = DIRECTION_INFO[progression.direction] || DIRECTION_INFO.baseline;
  const Icon = info.icon;

  return (
    <div className={`progression-panel tone-${info.tone}`}>
      <div className="progression-head">
        <div className="progression-icon">
          <Icon size={22} />
        </div>
        <div>
          <strong>{info.label}</strong>
          <p>{progression.summary}</p>
        </div>
        {progression.hasBaseline && (
          <div className="progression-change">
            <span>{progression.changePercent > 0 ? '+' : ''}{progression.changePercent}%</span>
            <small>change in severity</small>
          </div>
        )}
      </div>
      {progression.hasBaseline && (
        <div className="progression-compare">
          <div>
            <small>Previous · {formatDate(progression.previousStudyDate)}</small>
            <div className="meter-track">
              <div className="meter-fill muted" style={{ width: `${progression.previousScore}%` }} />
            </div>
            <strong>{progression.previousScore}/100</strong>
          </div>
          <div>
            <small>Current</small>
            <div className="meter-track">
              <div className="meter-fill" style={{ width: `${progression.currentScore}%` }} />
            </div>
            <strong>{progression.currentScore}/100</strong>
          </div>
        </div>
      )}
      {progression.details?.length > 0 && (
        <ul className="progression-details">
          {progression.details.map((detail) => (
            <li key={detail}>{detail}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
