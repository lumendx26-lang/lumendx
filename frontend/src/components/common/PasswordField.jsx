import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export default function PasswordField({ label = 'Password', value, onChange, autoComplete = 'current-password', showStrength = false, ...rest }) {
  const [visible, setVisible] = useState(false);
  const checks = [value.length >= 8, /[A-Za-z]/.test(value), /\d/.test(value), /[^A-Za-z0-9]/.test(value)];
  const strength = checks.filter(Boolean).length;
  const labels = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'];

  return (
    <label className="field">
      <span>{label}</span>
      <div className="input-with-action">
        <input type={visible ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} required {...rest} />
        <button type="button" className="icon-button" onClick={() => setVisible((v) => !v)} aria-label={visible ? 'Hide password' : 'Show password'}>
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {showStrength && value && (
        <div className="password-strength">
          <div className="strength-bar">
            <div className={`strength-fill strength-${strength}`} style={{ width: `${(strength / 4) * 100}%` }} />
          </div>
          <small>{labels[strength]} · min 8 characters with letters and numbers</small>
        </div>
      )}
    </label>
  );
}
