import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { UserPlus, MailCheck, ArrowLeft } from 'lucide-react';
import AuthLayout from './AuthLayout';
import PasswordField from '../../components/common/PasswordField';
import OtpInput from '../../components/common/OtpInput';
import { Spinner } from '../../components/common/Feedback';
import { authApi } from '../../api/lumenApi';
import { useAuth } from '../../context/AuthContext';
import { ROLE_OPTIONS, isClinicalRole } from '../../constants/appConstants';

const RESEND_SECONDS = 45;

export default function SignupPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { startSession } = useAuth();
  const [step, setStep] = useState(location.state?.verifyEmail ? 'verify' : 'details');
  const [loading, setLoading] = useState(false);
  const [otp, setOtp] = useState('');
  const [cooldown, setCooldown] = useState(location.state?.verifyEmail ? RESEND_SECONDS : 0);
  const [form, setForm] = useState({
    fullName: '',
    email: location.state?.verifyEmail || '',
    role: '',
    password: '',
    confirmPassword: '',
    phone: '',
    organization: '',
    specialization: '',
    licenseNumber: '',
  });

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const update = (field) => (event) => setForm((prev) => ({ ...prev, [field]: event.target ? event.target.value : event }));

  const handleRegister = async (event) => {
    event.preventDefault();
    if (!form.role) return toast.error('Please select your role');
    if (form.password !== form.confirmPassword) return toast.error('Passwords do not match');
    setLoading(true);
    try {
      const { confirmPassword, ...payload } = form;
      const result = await authApi.register(payload);
      toast.success(result.message);
      setStep('verify');
      setCooldown(RESEND_SECONDS);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
    return undefined;
  };

  const handleVerify = async (event) => {
    event.preventDefault();
    if (otp.length !== 6) return toast.error('Enter the 6-digit code');
    setLoading(true);
    try {
      const session = await authApi.verifyEmail(form.email, otp);
      startSession(session);
      toast.success('Account verified. Welcome to LumenDx!');
      navigate('/dashboard', { replace: true });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
    return undefined;
  };

  const handleResend = async () => {
    try {
      await authApi.resendOtp(form.email, 'signup');
      toast.success('A new code has been sent');
      setCooldown(RESEND_SECONDS);
    } catch (error) {
      toast.error(error.message);
    }
  };

  if (step === 'verify') {
    return (
      <AuthLayout title="Verify your email" subtitle={`Enter the 6-digit code we sent to ${form.email}`}>
        <form className="form-stack" onSubmit={handleVerify}>
          <div className="otp-illustration">
            <MailCheck size={40} />
          </div>
          <OtpInput value={otp} onChange={setOtp} disabled={loading} />
          <button type="submit" className="btn btn-primary btn-block" disabled={loading || otp.length !== 6}>
            {loading ? <Spinner light /> : null} Verify & continue
          </button>
          <div className="otp-actions">
            <button type="button" className="link-button" onClick={() => setStep('details')}>
              <ArrowLeft size={15} /> Edit details
            </button>
            <button type="button" className="link-button" onClick={handleResend} disabled={cooldown > 0}>
              {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
            </button>
          </div>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Create your account" subtitle="Choose your role to get the right tools and access">
      <form className="form-stack" onSubmit={handleRegister}>
        <div className="role-picker">
          {ROLE_OPTIONS.map((role) => (
            <button type="button" key={role.value} className={`role-option ${form.role === role.value ? 'selected' : ''}`} onClick={() => setForm((p) => ({ ...p, role: role.value }))}>
              <strong>{role.label}</strong>
              <small>{role.description}</small>
            </button>
          ))}
        </div>
        <div className="grid-2">
          <label className="field">
            <span>Full name</span>
            <input value={form.fullName} onChange={update('fullName')} placeholder="Dr. Ananya Rao" required autoComplete="name" />
          </label>
          <label className="field">
            <span>Email address</span>
            <input type="email" value={form.email} onChange={update('email')} placeholder="you@hospital.org" required autoComplete="email" />
          </label>
        </div>
        <div className="grid-2">
          <label className="field">
            <span>Phone (optional)</span>
            <input value={form.phone} onChange={update('phone')} placeholder="+91 98765 43210" autoComplete="tel" />
          </label>
          {form.role && form.role !== 'patient' && (
            <label className="field">
              <span>{form.role === 'medical_student' ? 'College / University' : 'Hospital / Institution'}</span>
              <input value={form.organization} onChange={update('organization')} placeholder="Institution name" />
            </label>
          )}
        </div>
        {isClinicalRole(form.role) && (
          <div className="grid-2">
            <label className="field">
              <span>Specialisation</span>
              <input value={form.specialization} onChange={update('specialization')} placeholder="e.g. Pulmonology" />
            </label>
            <label className="field">
              <span>Medical licence no.</span>
              <input value={form.licenseNumber} onChange={update('licenseNumber')} placeholder="Registration number" />
            </label>
          </div>
        )}
        <div className="grid-2">
          <PasswordField label="Password" value={form.password} onChange={update('password')} autoComplete="new-password" showStrength />
          <PasswordField label="Confirm password" value={form.confirmPassword} onChange={update('confirmPassword')} autoComplete="new-password" />
        </div>
        <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
          {loading ? <Spinner light /> : <UserPlus size={18} />} Create account
        </button>
      </form>
      <p className="auth-switch">
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </AuthLayout>
  );
}
