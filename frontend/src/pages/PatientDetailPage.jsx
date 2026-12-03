import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Pencil, UploadCloud, Images, LineChart } from 'lucide-react';
import { imageApi, patientApi } from '../api/lumenApi';
import { useAuth } from '../context/AuthContext';
import PatientSummaryCard from '../components/patients/PatientSummaryCard';
import PatientFormModal from '../components/patients/PatientFormModal';
import SeverityTrendChart from '../components/patients/SeverityTrendChart';
import ScanCard from '../components/images/ScanCard';
import { PageLoader, EmptyState } from '../components/common/Feedback';
import { MODALITIES, ROLES, isClinicalRole } from '../constants/appConstants';

export default function PatientDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [patient, setPatient] = useState(null);
  const [images, setImages] = useState([]);
  const [timeline, setTimeline] = useState([]);
  const [modality, setModality] = useState('');
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [{ patient: p }, { images: imgs }, { timeline: t }] = await Promise.all([
        patientApi.get(id),
        imageApi.list({ patientId: id, limit: 60 }),
        patientApi.timeline(id),
      ]);
      setPatient(p);
      setImages(imgs);
      setTimeline(t);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <PageLoader label="Loading patient record…" />;
  if (!patient) return <EmptyState title="Patient not found" />;

  const filtered = modality ? images.filter((img) => img.modality === modality) : images;
  const clinical = isClinicalRole(user.role);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{user.role === ROLES.PATIENT ? 'My health record' : patient.fullName}</h1>
          <p className="muted">
            {patient.patientCode} · {images.length} scan{images.length === 1 ? '' : 's'} · {timeline.length} analys{timeline.length === 1 ? 'is' : 'es'}
          </p>
        </div>
        {clinical && (
          <div className="header-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setEditing(true)}>
              <Pencil size={17} /> Edit
            </button>
            <Link to={`/upload?patientId=${patient._id}`} className="btn btn-primary">
              <UploadCloud size={18} /> Upload scan
            </Link>
          </div>
        )}
      </div>

      <div className="patient-layout">
        <PatientSummaryCard patient={patient} />
        <section className="card">
          <div className="card-header">
            <h2>
              <LineChart size={19} /> Severity trend
            </h2>
          </div>
          {timeline.length ? (
            <SeverityTrendChart timeline={timeline} />
          ) : (
            <EmptyState icon={LineChart} title="No analyses yet" message="Analyse scans to track disease progression over time." />
          )}
        </section>
      </div>

      <section className="card">
        <div className="card-header">
          <h2>
            <Images size={19} /> Scans
          </h2>
          <div className="segmented small">
            <button type="button" className={!modality ? 'active' : ''} onClick={() => setModality('')}>
              All
            </button>
            {Object.entries(MODALITIES).map(([key, info]) => (
              <button type="button" key={key} className={modality === key ? 'active' : ''} onClick={() => setModality(key)}>
                {info.label}
              </button>
            ))}
          </div>
        </div>
        {filtered.length ? (
          <div className="scan-grid">
            {filtered.map((img) => (
              <ScanCard key={img._id} image={img} />
            ))}
          </div>
        ) : (
          <EmptyState icon={Images} title="No scans" message="No scans match this filter." />
        )}
      </section>

      {editing && (
        <PatientFormModal
          patient={patient}
          onClose={() => setEditing(false)}
          onSaved={(updated) => {
            setPatient(updated);
            setEditing(false);
          }}
        />
      )}
    </div>
  );
}
