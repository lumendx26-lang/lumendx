import { ScanLine, Activity, ShieldCheck, FileText } from 'lucide-react';
import BrandLogo from '../../components/common/BrandLogo';

const HIGHLIGHTS = [
  { icon: ScanLine, title: 'AI scan analysis', text: 'X-Ray, CT, MRI & Ultrasound with heat maps and confidence scores' },
  { icon: Activity, title: 'Progression tracking', text: 'See how a condition evolves between studies' },
  { icon: FileText, title: 'Professional reports', text: 'Download print-ready diagnostic PDF reports' },
  { icon: ShieldCheck, title: 'Privacy by design', text: 'Role-based access with de-identified data for learners' },
];

export default function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="auth-page">
      <section className="auth-showcase">
        <BrandLogo size={48} showTagline />
        <h1>
          Clarity for every
          <br />
          <span>medical image.</span>
        </h1>
        <p>One secure workspace for doctors, radiologists, patients, medical students and researchers.</p>
        <ul className="auth-highlights">
          {HIGHLIGHTS.map(({ icon: Icon, title: itemTitle, text }) => (
            <li key={itemTitle}>
              <div className="highlight-icon">
                <Icon size={20} />
              </div>
              <div>
                <strong>{itemTitle}</strong>
                <span>{text}</span>
              </div>
            </li>
          ))}
        </ul>
      </section>
      <section className="auth-form-panel">
        <div className="auth-card">
          <div className="auth-card-logo">
            <BrandLogo size={40} />
          </div>
          <h2>{title}</h2>
          {subtitle && <p className="muted">{subtitle}</p>}
          {children}
        </div>
      </section>
    </div>
  );
}
