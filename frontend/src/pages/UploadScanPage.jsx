import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Search, UserPlus, ShieldCheck, UploadCloud, FileImage, X, CheckCircle2 } from 'lucide-react';
import { imageApi, patientApi } from '../api/lumenApi';
import PatientSummaryCard from '../components/patients/PatientSummaryCard';
import PatientFormModal from '../components/patients/PatientFormModal';
import { Spinner } from '../components/common/Feedback';
import { MODALITIES } from '../constants/appConstants';
import { formatBytes } from '../utils/formatters';

const ACCEPTED = 'image/jpeg,image/png,image/webp,image/bmp,image/tiff';

function StepHeader({ number, title, done, active }) {
  return (
    <div className={`step-header ${done ? 'done' : ''} ${active ? 'active' : ''}`}>
      <span className="step-number">{done ? <CheckCircle2 size={18} /> : number}</span>
      <h3>{title}</h3>
    </div>
  );
}

export default function UploadScanPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [patient, setPatient] = useState(null);
  const [verified, setVerified] = useState(false);
  const [modality, setModality] = useState('');
  const [bodyPart, setBodyPart] = useState('');
  const [studyDate, setStudyDate] = useState(new Date().toISOString().slice(0, 10));
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef(null);

  useEffect(() => {
    const preselected = params.get('patientId');
    if (preselected) patientApi.get(preselected).then(({ patient: p }) => setPatient(p)).catch(() => {});
  }, [params]);

  useEffect(() => {
    if (patient) return undefined;
    const handle = setTimeout(async () => {
      setSearching(true);
      try {
        const { patients } = await patientApi.list({ search, limit: 8 });
        setResults(patients);
      } catch (error) {
        toast.error(error.message);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(handle);
  }, [search, patient]);

  useEffect(() => {
    if (!file) return undefined;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const chooseFile = (selected) => {
    if (!selected) return;
    if (!ACCEPTED.split(',').includes(selected.type)) return toast.error('Please choose a 2-D image (JPEG, PNG, WEBP, BMP or TIFF)');
    if (selected.size > 15 * 1024 * 1024) return toast.error('File is larger than 15 MB');
    setFile(selected);
    return undefined;
  };

  const resetPatient = () => {
    setPatient(null);
    setVerified(false);
  };

  const handleUpload = async () => {
    const formData = new FormData();
    formData.append('patientId', patient._id);
    formData.append('patientDetailsVerified', String(verified));
    formData.append('modality', modality);
    formData.append('bodyPart', bodyPart);
    formData.append('studyDate', studyDate);
    formData.append('clinicalNotes', clinicalNotes);
    formData.append('image', file);
    setUploading(true);
    try {
      const { image } = await imageApi.upload(formData);
      toast.success('Scan uploaded successfully');
      navigate(`/scans/${image._id}`);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setUploading(false);
    }
  };

  const canUpload = patient && verified && modality && file && !uploading;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Upload medical scan</h1>
          <p className="muted">Follow the steps to securely attach a 2-D image to the correct patient.</p>
        </div>
      </div>

      <div className="upload-flow">
        {/* Step 1 - choose patient */}
        <section className="card">
          <StepHeader number={1} title="Choose patient" done={Boolean(patient)} active={!patient} />
          {!patient ? (
            <>
              <div className="search-row">
                <div className="search-input">
                  <Search size={18} />
                  <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by patient ID (LDX-000001) or name" autoFocus />
                  {searching && <Spinner size={16} />}
                </div>
                <button type="button" className="btn btn-ghost" onClick={() => setShowCreate(true)}>
                  <UserPlus size={17} /> New patient
                </button>
              </div>
              <div className="patient-results">
                {results.map((p) => (
                  <button type="button" key={p._id} className="patient-result" onClick={() => setPatient(p)}>
                    <strong>{p.fullName}</strong>
                    <span>
                      {p.patientCode} · {p.age != null ? `${p.age} yrs` : 'Age —'} · {p.gender}
                    </span>
                  </button>
                ))}
                {!searching && results.length === 0 && <p className="muted">No patients found. Register a new patient to continue.</p>}
              </div>
            </>
          ) : (
            <>
              <PatientSummaryCard patient={patient} />
              <label className={`verify-check ${verified ? 'checked' : ''}`}>
                <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} />
                <ShieldCheck size={20} />
                <span>
                  <strong>I have verified the patient details</strong>
                  <small>Confirm name, ID and date of birth match the patient whose scan you are uploading.</small>
                </span>
              </label>
              <button type="button" className="link-button" onClick={resetPatient}>
                Choose a different patient
              </button>
            </>
          )}
        </section>

        {/* Step 2 - image type & details */}
        <section className={`card ${!verified ? 'locked' : ''}`}>
          <StepHeader number={2} title="Select image type" done={Boolean(modality)} active={verified && !modality} />
          <div className="modality-picker">
            {Object.entries(MODALITIES).map(([key, info]) => (
              <button type="button" key={key} disabled={!verified} className={`modality-option ${modality === key ? 'selected' : ''}`} style={{ '--accent': info.color }} onClick={() => setModality(key)}>
                <span className="modality-short">{info.short}</span>
                {info.label}
              </button>
            ))}
          </div>
          <div className="grid-2">
            <label className="field">
              <span>Body part / region</span>
              <input value={bodyPart} onChange={(e) => setBodyPart(e.target.value)} placeholder="e.g. Chest PA, Brain axial, Knee" disabled={!verified} />
            </label>
            <label className="field">
              <span>Study date</span>
              <input type="date" value={studyDate} onChange={(e) => setStudyDate(e.target.value)} max={new Date().toISOString().slice(0, 10)} disabled={!verified} />
            </label>
          </div>
          <label className="field">
            <span>Clinical notes (optional, improves AI analysis)</span>
            <textarea rows={2} value={clinicalNotes} onChange={(e) => setClinicalNotes(e.target.value)} placeholder="Symptoms, indication for the study…" disabled={!verified} />
          </label>
        </section>

        {/* Step 3 - file */}
        <section className={`card ${!verified || !modality ? 'locked' : ''}`}>
          <StepHeader number={3} title="Upload image" done={Boolean(file)} active={verified && modality && !file} />
          {!file ? (
            <div
              className={`dropzone ${dragging ? 'dragging' : ''}`}
              onClick={() => verified && modality && fileInput.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                if (verified && modality) chooseFile(e.dataTransfer.files[0]);
              }}
              role="button"
              tabIndex={0}
            >
              <UploadCloud size={38} />
              <strong>Drag & drop or click to choose a file</strong>
              <span>Single 2-D image · JPEG, PNG, WEBP, BMP, TIFF · max 15 MB</span>
              <input ref={fileInput} type="file" accept={ACCEPTED} hidden onChange={(e) => chooseFile(e.target.files[0])} />
            </div>
          ) : (
            <div className="file-preview">
              {preview && <img src={preview} alt="Selected scan preview" />}
              <div>
                <strong>
                  <FileImage size={16} /> {file.name}
                </strong>
                <span className="muted">{formatBytes(file.size)}</span>
              </div>
              <button type="button" className="icon-button" onClick={() => setFile(null)} aria-label="Remove file">
                <X size={18} />
              </button>
            </div>
          )}
          <button type="button" className="btn btn-primary btn-lg btn-block" disabled={!canUpload} onClick={handleUpload}>
            {uploading ? <Spinner light /> : <UploadCloud size={19} />} Upload scan
          </button>
        </section>
      </div>

      {showCreate && (
        <PatientFormModal
          onClose={() => setShowCreate(false)}
          onSaved={(created) => {
            setShowCreate(false);
            setPatient(created);
          }}
        />
      )}
    </div>
  );
}
