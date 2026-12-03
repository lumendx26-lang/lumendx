import { APP_NAME, APP_TAGLINE } from '../../constants/appConstants';

export function LogoMark({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="lumendx-gradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0EA5A4" />
          <stop offset="1" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#lumendx-gradient)" />
      <circle cx="28" cy="28" r="15" fill="none" stroke="#fff" strokeWidth="4" />
      <line x1="39" y1="39" x2="50" y2="50" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      <polyline points="16,29 22,29 25,22 29,35 32,27 40,27" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export default function BrandLogo({ size = 40, showTagline = false }) {
  return (
    <div className="brand">
      <LogoMark size={size} />
      <div>
        <div className="brand-name">
          Lumen<span>Dx</span>
        </div>
        {showTagline && <div className="brand-tagline">{APP_TAGLINE}</div>}
      </div>
      <span className="sr-only">{APP_NAME}</span>
    </div>
  );
}
