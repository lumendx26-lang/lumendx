import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { LogIn } from 'lucide-react';
import AuthLayout from './AuthLayout';
import PasswordField from '../../components/common/PasswordField';
import { Spinner } from '../../components/common/Feedback';
import { authApi } from '../../api/lumenApi';
import { useAuth } from '../../context/AuthContext';
import { shortName } from '../../utils/formatters';

export default function LoginPage() {
  const { startSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    try {
      const session = await authApi.login(email, password);
      startSession(session);
      toast.success(`Welcome back, ${shortName(session.user.fullName)}!`);
      navigate(location.state?.from || '/dashboard', { replace: true });
    } catch (error) {
      if (error.details?.code === 'EMAIL_NOT_VERIFIED') {
        toast('Please verify your email to continue');
        await authApi.resendOtp(email, 'signup').catch(() => {});
        navigate('/signup', { state: { verifyEmail: email } });
      } else {
        toast.error(error.message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Welcome back" subtitle="Log in to your LumenDx workspace">
      <form className="form-stack" onSubmit={handleSubmit}>
        <label className="field">
          <span>Email address</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@hospital.org" autoComplete="email" required />
        </label>
        <PasswordField value={password} onChange={setPassword} />
        <div className="form-row-end">
          <Link to="/forgot-password" className="link">
            Forgot password?
          </Link>
        </div>
        <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
          {loading ? <Spinner light /> : <LogIn size={18} />} Log in
        </button>
      </form>
      <p className="auth-switch">
        New to LumenDx? <Link to="/signup">Create an account</Link>
      </p>
    </AuthLayout>
  );
}
