import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { KeyRound, Mail } from 'lucide-react';
import AuthLayout from './AuthLayout';
import OtpInput from '../../components/common/OtpInput';
import PasswordField from '../../components/common/PasswordField';
import { Spinner } from '../../components/common/Feedback';
import { authApi } from '../../api/lumenApi';

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const requestCode = async (event) => {
    event?.preventDefault();
    setLoading(true);
    try {
      const result = await authApi.forgotPassword(email);
      toast.success(result.message);
      setStep('reset');
      setCooldown(45);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async (event) => {
    event.preventDefault();
    if (otp.length !== 6) return toast.error('Enter the 6-digit code');
    if (password !== confirmPassword) return toast.error('Passwords do not match');
    setLoading(true);
    try {
      const result = await authApi.resetPassword({ email, otp, newPassword: password });
      toast.success(result.message);
      navigate('/login');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoading(false);
    }
    return undefined;
  };

  return (
    <AuthLayout
      title={step === 'email' ? 'Forgot your password?' : 'Reset your password'}
      subtitle={step === 'email' ? 'Enter your registered email and we will send you a one-time code.' : `Enter the code sent to ${email} and choose a new password.`}
    >
      {step === 'email' ? (
        <form className="form-stack" onSubmit={requestCode}>
          <label className="field">
            <span>Email address</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@hospital.org" required autoComplete="email" />
          </label>
          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading ? <Spinner light /> : <Mail size={18} />} Send reset code
          </button>
        </form>
      ) : (
        <form className="form-stack" onSubmit={resetPassword}>
          <OtpInput value={otp} onChange={setOtp} disabled={loading} />
          <PasswordField label="New password" value={password} onChange={setPassword} autoComplete="new-password" showStrength />
          <PasswordField label="Confirm new password" value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" />
          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading ? <Spinner light /> : <KeyRound size={18} />} Reset password
          </button>
          <div className="otp-actions">
            <button type="button" className="link-button" onClick={() => setStep('email')}>
              Change email
            </button>
            <button type="button" className="link-button" onClick={requestCode} disabled={cooldown > 0}>
              {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
            </button>
          </div>
        </form>
      )}
      <p className="auth-switch">
        Remembered it? <Link to="/login">Back to login</Link>
      </p>
    </AuthLayout>
  );
}
