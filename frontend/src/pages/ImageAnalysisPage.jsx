import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Download, FileDown, Flame, RefreshCcw, ScanSearch, Trash2, Image as ImageIcon, Columns2 } from 'lucide-react';
import { analysisApi, imageApi } from '../api/lumenApi';
import useProtectedFileUrl from '../hooks/useProtectedFileUrl';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { ModalityBadge } from '../components/common/Badges';
import { PageLoader, Spinner, EmptyState } from '../components/common/Feedback';
import QualityGate from '../components/analysis/QualityGate';
import AnalysisResults from '../components/analysis/AnalysisResults';
import { MODALITIES, isClinicalRole } from '../constants/appConstants';
import { formatBytes, formatDate, saveBlob } from '../utils/formatters';

const ANALYSIS_STEPS = ['Checking image quality', 'Running AI model', 'Generating heat map', 'Comparing with previous studies', 'Searching similar cases'];

function AnalysisProgress() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, ANALYSIS_STEPS.length - 1)), 3500);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="analysis-progress">
      <div className="scan-animation">
        <ScanSearch size={34} />
      </div>
      <h3>Analysing image…</h3>
      <ol>
        {ANALYSIS_STEPS.map((label, index) => (
          <li key={label} className={index < step ? 'done' : index === step ? 'active' : ''}>
            {index === step ? <Spinner size={14} /> : <span className="step-dot" />} {label}
          </li>
        ))}
      </ol>
      <small className="muted">This can take up to a minute when the AI service is busy.</small>
    </div>
  );
}

export default function ImageAnalysisPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { setActiveAnalysis } = useChat();
  const [image, setImage] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [loading, setLoading] = useState(true);
  const [analysing, setAnalysing] = useState(false);
  const [qualityBlock, setQualityBlock] = useState(null);
  const [view, setView] = useState('original');
  const [selectedFinding, setSelectedFinding] = useState(null);
  const [busyAction, setBusyAction] = useState(null);

  const original = useProtectedFileUrl(() => imageApi.file(id), [id]);
  const heatmap = useProtectedFileUrl(analysis?.heatmapFileId ? () => analysisApi.heatmap(analysis._id) : null, [analysis?._id]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { image: loaded } = await imageApi.get(id);
      setImage(loaded);
      if (loaded.latestAnalysis?._id) {
        const { analysis: full } = await analysisApi.get(loaded.latestAnalysis._id);
        setAnalysis(full);
      }
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (analysis && image) {
      setActiveAnalysis({ id: analysis._id, label: `${MODALITIES[image.modality].label} · ${analysis.primaryFinding}` });
    }
    return () => setActiveAnalysis(null);
  }, [analysis, image, setActiveAnalysis]);

  const runAnalysis = async ({ force = false, reanalyse = false } = {}) => {
    setAnalysing(true);
    try {
      const { analysis: result } = await analysisApi.analyse(id, { force, reanalyse });
      setAnalysis(result);
      setQualityBlock(null);
      setView('heatmap');
      toast.success('Analysis complete');
    } catch (error) {
      if (error.details?.code === 'QUALITY_CHECK_FAILED') setQualityBlock(error.details.quality);
      else toast.error(error.message);
    } finally {
      setAnalysing(false);
    }
  };

  const download = async (kind) => {
    setBusyAction(kind);
    try {
      const code = image.patient.patientCode;
      if (kind === 'image') {
        const ext = (image.originalFileName || 'scan.png').split('.').pop();
        saveBlob(await imageApi.file(id, true), `${code}_${image.modality}.${ext}`);
      } else if (kind === 'heatmap') {
        saveBlob(await analysisApi.heatmap(analysis._id), `${code}_${image.modality}_heatmap.png`);
      } else {
        saveBlob(await analysisApi.report(analysis._id), `LumenDx_Report_${code}_${analysis.reportNumber || analysis._id}.pdf`);
        toast.success('Report downloaded');
      }
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDelete = async () => {
    // eslint-disable-next-line no-alert
    if (!window.confirm('Delete this image and its analysis permanently?')) return;
    try {
      await imageApi.remove(id);
      toast.success('Image deleted');
      navigate('/scans');
    } catch (error) {
      toast.error(error.message);
    }
  };

  if (loading) return <PageLoader label="Loading study…" />;
  if (!image) return <EmptyState title="Image not found" message="It may have been deleted or you do not have access." action={<Link to="/scans" className="btn btn-primary">Back to library</Link>} />;

  const canReanalyse = analysis && (isClinicalRole(user.role) || analysis.engineMode !== 'ai');
  const isUploader = image.uploadedBy?._id === user._id;
  const finding = selectedFinding != null ? analysis?.findings?.[selectedFinding] : null;
  const viewerImage = view === 'heatmap' ? heatmap.url : original.url;

  return (
    <div className="analysis-page">
      <div className="page-header">
        <div>
          <button type="button" className="link-button" onClick={() => navigate(-1)}>
            <ArrowLeft size={16} /> Back
          </button>
          <h1>
            {MODALITIES[image.modality].label} {image.bodyPart && <span className="muted">· {image.bodyPart}</span>}
          </h1>
          <p className="muted">
            <Link to={`/patients/${image.patient._id}`} className="link">
              {image.patient.fullName} ({image.patient.patientCode})
            </Link>{' '}
            · Study date {formatDate(image.studyDate)} · Uploaded by {image.uploadedBy?.fullName}
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-ghost" onClick={() => download('image')} disabled={busyAction === 'image'}>
            {busyAction === 'image' ? <Spinner /> : <Download size={17} />} Image
          </button>
          {analysis && (
            <>
              <button type="button" className="btn btn-ghost" onClick={() => download('heatmap')} disabled={busyAction === 'heatmap'}>
                {busyAction === 'heatmap' ? <Spinner /> : <Flame size={17} />} Heat map
              </button>
              <button type="button" className="btn btn-primary" onClick={() => download('report')} disabled={busyAction === 'report'}>
                {busyAction === 'report' ? <Spinner light /> : <FileDown size={17} />} Download report
              </button>
            </>
          )}
          {isUploader && (
            <button type="button" className="btn btn-ghost danger" onClick={handleDelete} aria-label="Delete image">
              <Trash2 size={17} />
            </button>
          )}
        </div>
      </div>

      <div className="analysis-layout">
        <div className="viewer-column">
          <div className="card viewer-card">
            <div className="viewer-toolbar">
              <ModalityBadge modality={image.modality} />
              <div className="segmented small">
                <button type="button" className={view === 'original' ? 'active' : ''} onClick={() => setView('original')}>
                  <ImageIcon size={15} /> Original
                </button>
                <button type="button" className={view === 'heatmap' ? 'active' : ''} onClick={() => setView('heatmap')} disabled={!analysis}>
                  <Flame size={15} /> Heat map
                </button>
                <button type="button" className={view === 'split' ? 'active' : ''} onClick={() => setView('split')} disabled={!analysis}>
                  <Columns2 size={15} /> Compare
                </button>
              </div>
            </div>
            {view === 'split' ? (
              <div className="viewer-split">
                <div className="viewer-stage">{original.url ? <img src={original.url} alt="Original scan" /> : <Spinner />}</div>
                <div className="viewer-stage">{heatmap.url ? <img src={heatmap.url} alt="AI heat map" /> : <Spinner />}</div>
              </div>
            ) : (
              <div className="viewer-stage">
                {viewerImage ? (
                  <div className="viewer-image-wrap">
                    <img src={viewerImage} alt={view === 'heatmap' ? 'AI heat map' : 'Original scan'} />
                    {finding?.region && (
                      <div
                        className="finding-box"
                        style={{ left: `${finding.region.x * 100}%`, top: `${finding.region.y * 100}%`, width: `${finding.region.width * 100}%`, height: `${finding.region.height * 100}%` }}
                      >
                        <span>{finding.name}</span>
                      </div>
                    )}
                  </div>
                ) : (
                  <Spinner size={28} light />
                )}
              </div>
            )}
            {view !== 'original' && analysis && (
              <div className="heat-legend">
                <span>Low attention</span>
                <div className="heat-gradient" />
                <span>High attention</span>
              </div>
            )}
            <dl className="image-meta">
              <div>
                <dt>Resolution</dt>
                <dd>
                  {image.width} × {image.height}
                </dd>
              </div>
              <div>
                <dt>File size</dt>
                <dd>{formatBytes(image.sizeBytes)}</dd>
              </div>
              <div>
                <dt>Blur</dt>
                <dd>{image.quality?.blurPercent}%</dd>
              </div>
              <div>
                <dt>Quality</dt>
                <dd className={image.quality?.passed ? 'text-success' : 'text-danger'}>{image.quality?.passed ? 'Passed' : 'Below threshold'}</dd>
              </div>
            </dl>
            {image.clinicalNotes && (
              <p className="clinical-notes">
                <strong>Clinical notes:</strong> {image.clinicalNotes}
              </p>
            )}
          </div>
        </div>

        <div className="results-column">
          {analysing && <AnalysisProgress />}

          {!analysing && qualityBlock && (
            <QualityGate quality={qualityBlock} failed analysing={analysing} onAnalyseAnyway={() => runAnalysis({ force: true, reanalyse: Boolean(analysis) })} onCancel={() => setQualityBlock(null)} />
          )}

          {!analysing && !qualityBlock && !analysis && (
            <div className="card analyse-cta">
              <ScanSearch size={40} />
              <h2>Ready for AI analysis</h2>
              <p className="muted">LumenDx will check image quality, detect abnormalities with confidence scores, generate a heat map, compare with previous studies and look for similar anonymised cases.</p>
              <QualityGate quality={image.quality} failed={false} />
              <button type="button" className="btn btn-primary btn-lg" onClick={() => runAnalysis()}>
                <ScanSearch size={19} /> Analyse image
              </button>
            </div>
          )}

          {!analysing && !qualityBlock && analysis && (
            <>
              {canReanalyse && (
                <div className="reanalyse-bar">
                  <span className="muted">Report no. {analysis.reportNumber}</span>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => runAnalysis({ reanalyse: true })}>
                    <RefreshCcw size={15} /> Re-analyse
                  </button>
                </div>
              )}
              <AnalysisResults analysis={analysis} selectedFinding={selectedFinding} onSelectFinding={setSelectedFinding} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
