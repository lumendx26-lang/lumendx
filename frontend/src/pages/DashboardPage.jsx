import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Users, Images, ScanSearch, AlertTriangle, UploadCloud, ArrowRight, GraduationCap, FlaskConical, HeartPulse } from 'lucide-react';
import { dashboardApi } from '../api/lumenApi';
import { useAuth } from '../context/AuthContext';
import { useChat } from '../context/ChatContext';
import { PageLoader, EmptyState } from '../components/common/Feedback';
import { ModalityBadge, ResultBadge } from '../components/common/Badges';
import { MODALITIES, ROLES, isClinicalRole } from '../constants/appConstants';
import { formatDate, shortName } from '../utils/formatters';

const ROLE_INTRO = {
  doctor: { icon: HeartPulse, text: 'Register patients, upload scans and get AI-assisted second opinions with progression tracking.' },
  radiologist: { icon: ScanSearch, text: 'Upload studies, review AI findings and heat maps, and issue professional reports.' },
  patient: { icon: HeartPulse, text: 'View your scans, understand your results in simple language and download your reports.' },
  medical_student: { icon: GraduationCap, text: 'Learn from de-identified real cases with educational explanations of every finding.' },
  researcher: { icon: FlaskConical, text: 'Explore de-identified imaging data with technical explanations and confidence metrics.' },
};

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { ask } = useChat();
  const [data, setData] = useState(null);

  useEffect(() => {
    dashboardApi.summary().then(setData).catch((error) => toast.error(error.message));
  }, []);

  if (!data) return <PageLoader label="Loading dashboard…" />;
  const intro = ROLE_INTRO[user.role];
  const IntroIcon = intro.icon;
  const isPatient = user.role === ROLES.PATIENT;

  const stats = [
    !isPatient && { label: isClinicalRole(user.role) ? 'Patients' : 'Case records', value: data.stats.patients, icon: Users, tone: 'blue' },
    { label: isPatient ? 'My scans' : 'Scans', value: data.stats.images, icon: Images, tone: 'teal' },
    { label: 'Analyses', value: data.stats.analyses, icon: ScanSearch, tone: 'violet' },
    { label: 'Abnormal findings', value: data.stats.abnormal, icon: AlertTriangle, tone: 'orange' },
  ].filter(Boolean);
  const totalByModality = Object.values(data.byModality).reduce((a, b) => a + b, 0) || 1;

  return (
    <div>
      <section className="hero-card">
        <div>
          <span className="eyebrow">{greeting()}</span>
          <h1>{shortName(user.fullName)}, welcome to LumenDx</h1>
          <p>
            <IntroIcon size={17} /> {intro.text}
          </p>
          <div className="hero-actions">
            {isClinicalRole(user.role) && (
              <Link to="/upload" className="btn btn-light">
                <UploadCloud size={18} /> Upload scan
              </Link>
            )}
            <Link to="/scans" className="btn btn-outline-light">
              {isPatient ? 'View my scans' : 'Open scan library'} <ArrowRight size={17} />
            </Link>
            <button type="button" className="btn btn-outline-light" onClick={() => ask('What can I do in LumenDx with my role?')}>
              What can I do here?
            </button>
          </div>
        </div>
      </section>

      <div className="stat-grid">
        {stats.map(({ label, value, icon: Icon, tone }) => (
          <div key={label} className={`stat-card tone-${tone}`}>
            <div className="stat-icon">
              <Icon size={22} />
            </div>
            <div>
              <strong>{value}</strong>
              <span>{label}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="dashboard-grid">
        <section className="card">
          <div className="card-header">
            <h2>Recent scans</h2>
            <Link to="/scans" className="link">
              View all
            </Link>
          </div>
          {data.recentImages.length === 0 ? (
            <EmptyState
              icon={Images}
              title="No scans yet"
              message={isClinicalRole(user.role) ? 'Upload your first scan to get started.' : 'Scans shared with you will appear here.'}
              action={isClinicalRole(user.role) && <Link to="/upload" className="btn btn-primary">Upload scan</Link>}
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Patient</th>
                    <th>Type</th>
                    <th>Region</th>
                    <th>Date</th>
                    <th>Result</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentImages.map((img) => (
                    <tr key={img._id}>
                      <td>
                        <Link to={`/scans/${img._id}`} className="link">
                          {img.patient?.fullName}
                        </Link>
                        <small className="block muted">{img.patient?.patientCode}</small>
                      </td>
                      <td>
                        <ModalityBadge modality={img.modality} />
                      </td>
                      <td>{img.bodyPart || '—'}</td>
                      <td>{formatDate(img.createdAt)}</td>
                      <td>
                        <ResultBadge analysis={img.latestAnalysis} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-header">
            <h2>Scans by modality</h2>
          </div>
          <div className="modality-bars">
            {Object.entries(MODALITIES).map(([key, info]) => {
              const count = data.byModality[key] || 0;
              return (
                <div key={key} className="modality-bar">
                  <div className="modality-bar-head">
                    <span>{info.label}</span>
                    <strong>{count}</strong>
                  </div>
                  <div className="meter-track">
                    <div className="meter-fill" style={{ width: `${(count / totalByModality) * 100}%`, background: info.color }} />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="tip-card">
            <strong>Tip</strong>
            <p>Click the “Ask Lumi” button anytime to get explanations about your reports, findings or how to use the app.</p>
          </div>
        </section>
      </div>
    </div>
  );
}
