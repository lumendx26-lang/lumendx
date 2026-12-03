import { useState } from 'react';
import { Activity, AlertOctagon, BookOpen, Brain, CheckCircle2, ClipboardList, Cpu, Lightbulb, MessageCircleQuestion, Users2, WifiOff } from 'lucide-react';

const SOURCE_LABELS = { consensus: 'CNN + Vision AI', specialist: 'Specialist CNN', 'vision-llm': 'Vision AI', offline: 'Offline screening' };
import { SeverityBadge } from '../common/Badges';
import ProgressionPanel from './ProgressionPanel';
import ModelInsightsPanel from './ModelInsightsPanel';
import { useAuth } from '../../context/AuthContext';
import { useChat } from '../../context/ChatContext';
import { ROLE_LABELS, isClinicalRole } from '../../constants/appConstants';
import { formatDate } from '../../utils/formatters';

function Section({ icon: Icon, title, children, action }) {
  return (
    <section className="result-section">
      <header>
        <h3>
          <Icon size={18} /> {title}
        </h3>
        {action}
      </header>
      {children}
    </section>
  );
}

export default function AnalysisResults({ analysis, selectedFinding, onSelectFinding }) {
  const { user } = useAuth();
  const { ask } = useChat();
  const [audience, setAudience] = useState(user.role);
  const explanation = analysis.explanations?.[audience] || analysis.explanationForYou;
  const AskButton = ({ question }) => (
    <button type="button" className="btn btn-ghost btn-sm" onClick={() => ask(question)}>
      <MessageCircleQuestion size={15} /> Ask Lumi
    </button>
  );

  return (
    <div className="analysis-results">
      {analysis.engineMode === 'specialist' && (
        <div className="alert alert-warning">
          <Cpu size={18} />
          <span>The vision AI was busy, so these results come from the specialist deep-learning model only. Click <strong>Re-analyse</strong> later for the full narrative report.</span>
        </div>
      )}
      {analysis.engineMode === 'offline' && (
        <div className="alert alert-warning">
          <WifiOff size={18} />
          <span>The AI engine was busy, so this is a preliminary offline screening. Click <strong>Re-analyse</strong> for a full AI interpretation.</span>
        </div>
      )}
      {analysis.isMedicalImage === false && (
        <div className="alert alert-danger">
          <AlertOctagon size={18} />
          <span>This does not appear to be a radiological image. Results are not clinically meaningful.</span>
        </div>
      )}

      <div className={`verdict-card ${analysis.isNormal ? 'normal' : 'abnormal'}`}>
        <div className="verdict-icon">{analysis.isNormal ? <CheckCircle2 size={28} /> : <AlertOctagon size={28} />}</div>
        <div className="verdict-text">
          <small>AI result</small>
          <h2>{analysis.isNormal ? 'No significant abnormality detected' : analysis.primaryFinding}</h2>
          <span>
            {analysis.bodyRegion && `${analysis.bodyRegion} · `}
            Analysed {formatDate(analysis.createdAt, true)} · {analysis.engine}
          </span>
        </div>
        <div className="severity-gauge" style={{ '--score': analysis.overallSeverityScore }}>
          <div className="gauge-ring">
            <strong>{analysis.overallSeverityScore}</strong>
          </div>
          <small>Severity score</small>
        </div>
      </div>

      {analysis.findings?.length > 0 && (
        <Section icon={Activity} title={`Detected abnormalities (${analysis.findings.length})`} action={<AskButton question="Explain each finding in this analysis" />}>
          <div className="findings-list">
            {analysis.findings.map((finding, index) => (
              <button
                type="button"
                key={finding.name + index}
                className={`finding-item ${selectedFinding === index ? 'selected' : ''}`}
                onClick={() => onSelectFinding?.(selectedFinding === index ? null : index)}
              >
                <div className="finding-head">
                  <span className="finding-index">{index + 1}</span>
                  <strong>{finding.name}</strong>
                  <SeverityBadge severity={finding.severity} />
                </div>
                {finding.source && <span className={`source-tag source-${finding.source}`}>{SOURCE_LABELS[finding.source]}</span>}
                <div className="confidence-row">
                  <span>Confidence</span>
                  <div className="meter-track">
                    <div className="meter-fill" style={{ width: `${finding.confidence}%` }} />
                  </div>
                  <strong>{finding.confidence}%</strong>
                </div>
                <p className="finding-location">📍 {finding.location}</p>
                <p>{finding.description}</p>
              </button>
            ))}
          </div>
        </Section>
      )}

      {analysis.modelInsights?.modelName && (
        <Section icon={Cpu} title="Specialist deep-learning model" action={<AskButton question="Explain the specialist model output and how reliable it is" />}>
          <ModelInsightsPanel insights={analysis.modelInsights} />
        </Section>
      )}

      <Section icon={ClipboardList} title="Impression">
        <p className="lead-text">{analysis.impression}</p>
      </Section>

      <Section icon={Brain} title={`Explanation for ${ROLE_LABELS[audience]}`} action={<AskButton question="Explain this result in more detail" />}>
        {isClinicalRole(user.role) && (
          <div className="segmented">
            {Object.keys(analysis.explanations || {}).map((key) => (
              <button type="button" key={key} className={audience === key ? 'active' : ''} onClick={() => setAudience(key)}>
                {ROLE_LABELS[key]}
              </button>
            ))}
          </div>
        )}
        <p className="explanation-text">{explanation}</p>
      </Section>

      <div className="grid-2 align-start">
        {analysis.differentialDiagnosis?.length > 0 && (
          <Section icon={Lightbulb} title="Differential diagnosis">
            <ul className="clean-list">
              {analysis.differentialDiagnosis.map((d) => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          </Section>
        )}
        {analysis.recommendations?.length > 0 && (
          <Section icon={ClipboardList} title="Recommendations">
            <ul className="clean-list">
              {analysis.recommendations.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </Section>
        )}
      </div>

      <Section icon={Activity} title="Disease progression" action={<AskButton question="Explain the disease progression for this study" />}>
        <ProgressionPanel progression={analysis.progression} />
      </Section>

      {analysis.similarCases && (
        <Section icon={Users2} title="Similar case insight">
          <div className={`similar-card ${analysis.similarCases.found ? 'found' : ''}`}>
            {analysis.similarCases.found && (
              <div className="similar-count">
                <strong>{analysis.similarCases.count}</strong>
                <small>matching case{analysis.similarCases.count > 1 ? 's' : ''}</small>
              </div>
            )}
            <p>{analysis.similarCases.message}</p>
          </div>
        </Section>
      )}

      {analysis.keyTerms?.length > 0 && (
        <Section icon={BookOpen} title="Key terms explained">
          <dl className="glossary">
            {analysis.keyTerms.map((term) => (
              <div key={term.term}>
                <dt>{term.term}</dt>
                <dd>{term.meaning}</dd>
              </div>
            ))}
          </dl>
        </Section>
      )}

      <p className="disclaimer">
        AI-generated analysis to support clinical decision-making. It is not a diagnosis — findings must be confirmed by a qualified radiologist or physician.
      </p>
    </div>
  );
}
