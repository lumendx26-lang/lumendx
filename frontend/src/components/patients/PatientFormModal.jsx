import { useState } from 'react';
import { X } from 'lucide-react';
import toast from 'react-hot-toast';
import { patientApi } from '../../api/lumenApi';
import { Spinner } from '../common/Feedback';

const EMPTY = { fullName: '', dateOfBirth: '', gender: 'unspecified', email: '', phone: '', bloodGroup: '', address: '', medicalHistory: '', allergies: '' };

export default function PatientFormModal({ patient, onClose, onSaved }) {
  const [form, setForm] = useState(() =>
    patient ? { ...EMPTY, ...patient, dateOfBirth: patient.dateOfBirth ? patient.dateOfBirth.slice(0, 10) : '' } : EMPTY
  );
  const [saving, setSaving] = useState(false);
  const set = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = Object.fromEntries(Object.keys(EMPTY).map((key) => [key, form[key]]));
      const result = patient ? await patientApi.update(patient._id, payload) : await patientApi.create(payload);
      toast.success(patient ? 'Patient updated' : `Patient ${result.patient.patientCode} created`);
      onSaved(result.patient);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true">
        <header className="modal-header">
          <h3>{patient ? 'Edit patient' : 'Register new patient'}</h3>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </header>
        <form className="form-stack" onSubmit={handleSubmit}>
          <div className="grid-2">
            <label className="field">
              <span>Full name *</span>
              <input value={form.fullName} onChange={set('fullName')} required />
            </label>
            <label className="field">
              <span>Date of birth</span>
              <input type="date" value={form.dateOfBirth} onChange={set('dateOfBirth')} max={new Date().toISOString().slice(0, 10)} />
            </label>
          </div>
          <div className="grid-3">
            <label className="field">
              <span>Gender</span>
              <select value={form.gender} onChange={set('gender')}>
                <option value="unspecified">Unspecified</option>
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="field">
              <span>Blood group</span>
              <select value={form.bloodGroup} onChange={set('bloodGroup')}>
                <option value="">—</option>
                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Phone</span>
              <input value={form.phone} onChange={set('phone')} />
            </label>
          </div>
          <label className="field">
            <span>Email (links the patient's own LumenDx account)</span>
            <input type="email" value={form.email} onChange={set('email')} />
          </label>
          <label className="field">
            <span>Address</span>
            <input value={form.address} onChange={set('address')} />
          </label>
          <label className="field">
            <span>Medical history</span>
            <textarea rows={3} value={form.medicalHistory} onChange={set('medicalHistory')} placeholder="Relevant history, chronic conditions, surgeries…" />
          </label>
          <label className="field">
            <span>Allergies</span>
            <input value={form.allergies} onChange={set('allergies')} />
          </label>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving && <Spinner light />} {patient ? 'Save changes' : 'Register patient'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
