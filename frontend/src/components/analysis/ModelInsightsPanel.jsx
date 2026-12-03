import { Cpu, CheckCircle2, AlertTriangle, MinusCircle } from 'lucide-react';

const AGREEMENT = {
  agree: { icon: CheckCircle2, label: 'Consensus: specialist model and vision AI agree', tone: 'positive' },
  partial: { icon: MinusCircle, label: 'Partial agreement between specialist model and vision AI', tone: 'neutral' },
  disagree: { icon: AlertTriangle, label: 'Specialist model and vision AI disagree — review carefully', tone: 'negative' },
  'not-applicable': { icon: Cpu, label: 'Specialist model was the only AI engine for this analysis', tone: 'neutral' },
};

/** Shows the output distribution of the specialist deep-learning model used for this study. */
export default function ModelInsightsPanel({ insights }) {
  if (!insights?.modelName) return null;
  const agreement = AGREEMENT[insights.agreement] || AGREEMENT['not-applicable'];
  const Icon = agreement.icon;

  return (
    <div className="model-insights">
      <div className="model-insights-head">
        <div>
          <strong>{insights.modelName}</strong>
          <small>
            {insights.architecture}
            {insights.accuracy ? ` · test accuracy ${(insights.accuracy * 100).toFixed(1)}%` : ''}
            {insights.macroAuc ? ` · AUC ${insights.macroAuc.toFixed(3)}` : ''}
          </small>
        </div>
      </div>
      <div className="model-predictions">
        {insights.predictions?.map((p) => (
          <div key={p.label} className="model-prediction">
            <span>{p.label}</span>
            <div className="meter-track">
              <div className={`meter-fill ${p.normal ? 'success' : ''}`} style={{ width: `${Math.min(100, p.probability)}%` }} />
            </div>
            <strong>{p.probability}%</strong>
          </div>
        ))}
      </div>
      <div className={`agreement-chip tone-${agreement.tone}`}>
        <Icon size={16} /> {agreement.label}
      </div>
    </div>
  );
}
