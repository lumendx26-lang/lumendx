import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Images, UploadCloud, ChevronLeft, ChevronRight } from 'lucide-react';
import { imageApi } from '../api/lumenApi';
import { useAuth } from '../context/AuthContext';
import ScanCard from '../components/images/ScanCard';
import { EmptyState, PageLoader } from '../components/common/Feedback';
import { MODALITIES, ROLES, isClinicalRole } from '../constants/appConstants';

export default function ScanLibraryPage() {
  const { user } = useAuth();
  const [modality, setModality] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);

  useEffect(() => {
    setData(null);
    imageApi
      .list({ modality, page, limit: 24 })
      .then(setData)
      .catch((error) => toast.error(error.message));
  }, [modality, page]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>{user.role === ROLES.PATIENT ? 'My scans' : 'Scan library'}</h1>
          <p className="muted">{user.role === ROLES.PATIENT ? 'All imaging studies in your record.' : 'Browse, view, download and analyse imaging studies.'}</p>
        </div>
        {isClinicalRole(user.role) && (
          <Link to="/upload" className="btn btn-primary">
            <UploadCloud size={18} /> Upload scan
          </Link>
        )}
      </div>

      <div className="segmented filter-bar">
        <button
          type="button"
          className={!modality ? 'active' : ''}
          onClick={() => {
            setModality('');
            setPage(1);
          }}
        >
          All types
        </button>
        {Object.entries(MODALITIES).map(([key, info]) => (
          <button
            type="button"
            key={key}
            className={modality === key ? 'active' : ''}
            onClick={() => {
              setModality(key);
              setPage(1);
            }}
          >
            {info.label}
          </button>
        ))}
      </div>

      {!data ? (
        <PageLoader label="Loading scans…" />
      ) : data.images.length === 0 ? (
        <EmptyState icon={Images} title="No scans found" message="There are no scans for this filter yet." />
      ) : (
        <>
          <div className="scan-grid">
            {data.images.map((img) => (
              <ScanCard key={img._id} image={img} />
            ))}
          </div>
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
        </>
      )}
    </div>
  );
}
