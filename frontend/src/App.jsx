import { Navigate, Route, Routes, Link } from 'react-router-dom';
import { RequireAuth, GuestOnly } from './components/common/RouteGuards';
import AppLayout from './components/layout/AppLayout';
import LoginPage from './pages/auth/LoginPage';
import SignupPage from './pages/auth/SignupPage';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage';
import DashboardPage from './pages/DashboardPage';
import PatientsPage from './pages/PatientsPage';
import PatientDetailPage from './pages/PatientDetailPage';
import UploadScanPage from './pages/UploadScanPage';
import ScanLibraryPage from './pages/ScanLibraryPage';
import ImageAnalysisPage from './pages/ImageAnalysisPage';
import ProfilePage from './pages/ProfilePage';
import AiModelsPage from './pages/AiModelsPage';
import { EmptyState } from './components/common/Feedback';
import { ROLES } from './constants/appConstants';

const NON_PATIENT_ROLES = [ROLES.DOCTOR, ROLES.RADIOLOGIST, ROLES.MEDICAL_STUDENT, ROLES.RESEARCHER];

export default function App() {
  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      </Route>

      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/patients/:id" element={<PatientDetailPage />} />
          <Route path="/scans" element={<ScanLibraryPage />} />
          <Route path="/scans/:id" element={<ImageAnalysisPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/ai-models" element={<AiModelsPage />} />
          <Route element={<RequireAuth roles={NON_PATIENT_ROLES} />}>
            <Route path="/patients" element={<PatientsPage />} />
          </Route>
          <Route element={<RequireAuth roles={[ROLES.DOCTOR, ROLES.RADIOLOGIST]} />}>
            <Route path="/upload" element={<UploadScanPage />} />
          </Route>
          <Route
            path="*"
            element={<EmptyState title="Page not found" message="The page you are looking for does not exist." action={<Link to="/dashboard" className="btn btn-primary">Go to dashboard</Link>} />}
          />
        </Route>
      </Route>

      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
