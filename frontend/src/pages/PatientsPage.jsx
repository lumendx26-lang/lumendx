import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Search, UserPlus, Users, ChevronLeft, ChevronRight } from 'lucide-react';
import { patientApi } from '../api/lumenApi';
import { useAuth } from '../context/AuthContext';
import PatientFormModal from '../components/patients/PatientFormModal';
import { EmptyState, Spinner } from '../components/common/Feedback';
import { isAnonymisedRole, isClinicalRole } from '../constants/appConstants';
import { capitalise, formatDate } from '../utils/formatters';

export default function PatientsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ patients: [], total: 0, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const anonymised = isAnonymisedRole(user.role);

  useEffect(() => {
    const handle = setTimeout(async () => {
      setLoading(true);
      try {
        setData(await patientApi.list({ search, page, limit: 15 }));
      } catch (error) {
        toast.error(error.message);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => clearTimeout(handle);
  }, [search, page]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{anonymised ? 'Case records' : 'Patients'}</h1>
          <p className="muted">{anonymised ? 'De-identified patient cases for learning and research.' : `${data.total} registered patient${data.total === 1 ? '' : 's'}`}</p>
        </div>
        {isClinicalRole(user.role) && (
          <button type="button" className="btn btn-primary" onClick={() => setShowCreate(true)}>
            <UserPlus size={18} /> New patient
          </button>
        )}
      </div>

      <div className="card">
        <div className="search-input wide">
          <Search size={18} />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={anonymised ? 'Search by case ID (e.g. LDX-000012)' : 'Search by patient ID, name or email'}
          />
          {loading && <Spinner size={16} />}
        </div>

        {!loading && data.patients.length === 0 ? (
          <EmptyState icon={Users} title="No patients found" message={search ? 'Try a different search term.' : 'Registered patients will appear here.'} />
        ) : (
          <div className="table-wrap">
            <table className="data-table hoverable">
              <thead>
                <tr>
                  <th>Patient ID</th>
                  <th>Name</th>
                  <th>Age / Gender</th>
                  <th>Blood group</th>
                  <th>Scans</th>
                  <th>Registered</th>
                </tr>
              </thead>
              <tbody>
                {data.patients.map((p) => (
                  <tr key={p._id} onClick={() => navigate(`/patients/${p._id}`)}>
                    <td>
                      <span className="code-pill">{p.patientCode}</span>
                    </td>
                    <td>
                      <Link to={`/patients/${p._id}`} className="link" onClick={(e) => e.stopPropagation()}>
                        {p.fullName}
                      </Link>
                    </td>
                    <td>
                      {p.age ?? '—'} / {capitalise(p.gender)}
                    </td>
                    <td>{p.bloodGroup || '—'}</td>
                    <td>{p.imageCount}</td>
                    <td>{formatDate(p.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data.pages > 1 && (
          <div className="pagination">
            <button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              <ChevronLeft size={16} /> Previous
            </button>
            <span>
              Page {page} of {data.pages}
            </span>
            <button type="button" className="btn btn-ghost btn-sm" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>
              Next <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>

      {showCreate && (
        <PatientFormModal
          onClose={() => setShowCreate(false)}
          onSaved={(created) => {
            setShowCreate(false);
            navigate(`/patients/${created._id}`);
          }}
        />
      )}
    </div>
  );
}
