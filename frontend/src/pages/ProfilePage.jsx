import { useState } from 'react';
import toast from 'react-hot-toast';
import { Save, KeyRound } from 'lucide-react';
import { authApi } from '../api/lumenApi';
import { useAuth } from '../context/AuthContext';
import PasswordField from '../components/common/PasswordField';
import { RoleBadge } from '../components/common/Badges';
import { Spinner } from '../components/common/Feedback';
import { isClinicalRole } from '../constants/appConstants';
import { formatDate, initials } from '../utils/formatters';

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({
    fullName: user.fullName || '',
    phone: user.phone || '',
    organization: user.organization || '',
    specialization: user.specialization || '',
    licenseNumber: user.licenseNumber || '',
  });
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [saving, setSaving] = useState(false);
  const [changing, setChanging] = useState(false);
  const set = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const saveProfile = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const { user: updated } = await authApi.updateProfile(form);
      setUser(updated);
      toast.success('Profile updated');
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    if (passwords.newPassword !== passwords.confirm) return toast.error('New passwords do not match');
    setChanging(true);
    try {
      await authApi.changePassword({ currentPassword: passwords.currentPassword, newPassword: passwords.newPassword });
      toast.success('Password changed');
      setPasswords({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setChanging(false);
    }
    return undefined;
  };

  return (
    <div>
      <div className="page-header">
        <h1>My profile</h1>
      </div>
      <div className="profile-layout">
        <section className="card profile-summary">
          <div className="avatar avatar-xl">{initials(user.fullName)}</div>
          <h2>{user.fullName}</h2>
          <RoleBadge role={user.role} />
          <p className="muted">{user.email}</p>
          <small className="muted">Member since {formatDate(user.createdAt)}</small>
        </section>

        <div className="stack">
          <form className="card form-stack" onSubmit={saveProfile}>
            <h3>Personal details</h3>
            <div className="grid-2">
              <label className="field">
                <span>Full name</span>
                <input value={form.fullName} onChange={set('fullName')} required />
              </label>
              <label className="field">
                <span>Phone</span>
                <input value={form.phone} onChange={set('phone')} />
              </label>
            </div>
            {user.role !== 'patient' && (
              <label className="field">
                <span>Organisation</span>
                <input value={form.organization} onChange={set('organization')} />
              </label>
            )}
            {isClinicalRole(user.role) && (
              <div className="grid-2">
                <label className="field">
                  <span>Specialisation</span>
                  <input value={form.specialization} onChange={set('specialization')} />
                </label>
                <label className="field">
                  <span>Licence number</span>
                  <input value={form.licenseNumber} onChange={set('licenseNumber')} />
                </label>
              </div>
            )}
            <div>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? <Spinner light /> : <Save size={17} />} Save changes
              </button>
            </div>
          </form>

          <form className="card form-stack" onSubmit={changePassword}>
            <h3>Change password</h3>
            <PasswordField label="Current password" value={passwords.currentPassword} onChange={(v) => setPasswords((p) => ({ ...p, currentPassword: v }))} />
            <div className="grid-2">
              <PasswordField label="New password" value={passwords.newPassword} onChange={(v) => setPasswords((p) => ({ ...p, newPassword: v }))} autoComplete="new-password" showStrength />
              <PasswordField label="Confirm new password" value={passwords.confirm} onChange={(v) => setPasswords((p) => ({ ...p, confirm: v }))} autoComplete="new-password" />
            </div>
            <div>
              <button type="submit" className="btn btn-primary" disabled={changing}>
                {changing ? <Spinner light /> : <KeyRound size={17} />} Update password
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
