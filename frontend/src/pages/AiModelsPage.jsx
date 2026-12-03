import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Cpu, Sparkles, Database, Layers } from 'lucide-react';
import { modelApi } from '../api/lumenApi';
import { ModalityBadge } from '../components/common/Badges';
import { PageLoader, EmptyState } from '../components/common/Feedback';

export default function AiModelsPage() {
  const [models, setModels] = useState(null);

  useEffect(() => {
    modelApi
      .list()
      .then(({ models: list }) => setModels(list))
      .catch((error) => {
        toast.error(error.message);
        setModels([]);
      });
  }, []);

  if (!models) return <PageLoader label="Loading AI models…" />;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>AI models</h1>
          <p className="muted">The deep-learning engines behind every LumenDx analysis.</p>
        </div>
      </div>

      <section className="card engine-explainer">
        <div>
          <Cpu size={22} />
          <strong>1 · Specialist CNN</strong>
          <p>Validated convolutional networks run inside LumenDx. They give calibrated probabilities and a genuine Grad-CAM heat map.</p>
        </div>
        <div>
          <Sparkles size={22} />
          <strong>2 · Vision AI (free LLM providers)</strong>
          <p>A vision language model reads the image together with the CNN output and writes the detailed, role-specific report. It also covers anatomy no CNN is trained for. Groq, Gemini, OpenRouter, GitHub Models, Hugging Face and Cloudflare are tried in turn, so one hitting its limit never stops analysis.</p>
        </div>
        <div>
          <Layers size={22} />
          <strong>3 · Fusion</strong>
          <p>Matching findings are merged into a consensus; disagreements are flagged. If a service is down, the remaining engine keeps the analysis working.</p>
        </div>
      </section>

      {models.length === 0 ? (
        <EmptyState icon={Cpu} title="No specialist models installed" message="Analyses will use the vision AI only." />
      ) : (
        <div className="model-grid">
          {models.map((model) => (
            <article key={model.id} className="card model-card">
              <header>
                <ModalityBadge modality={model.modality} />
                {model.metrics?.accuracy && <span className="badge badge-success">Accuracy {(model.metrics.accuracy * 100).toFixed(1)}%</span>}
                {model.metrics?.macroAuc && <span className="badge badge-muted">AUC {model.metrics.macroAuc.toFixed(3)}</span>}
              </header>
              <h3>{model.name}</h3>
              <p className="muted small">{model.architecture}</p>
              <div className="model-classes">
                {model.classes.map((c) => (
                  <span key={c}>{c}</span>
                ))}
              </div>
              <p className="model-dataset">
                <Database size={15} /> {model.dataset}
              </p>
              <p className="muted small">Used when the body region mentions: {model.keywords.slice(0, 6).join(', ')}…</p>
            </article>
          ))}
        </div>
      )}
      <p className="disclaimer">These models are research-grade and are not regulator-cleared medical devices. Every result must be confirmed by a qualified clinician.</p>
    </div>
  );
}
