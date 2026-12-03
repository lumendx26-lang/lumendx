import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Users, UploadCloud, Images, UserCircle2, LogOut, Menu, X, FolderHeart, ShieldCheck, Cpu } from 'lucide-react';
import BrandLogo from '../common/BrandLogo';
import { RoleBadge } from '../common/Badges';
import ChatAssistant from '../chat/ChatAssistant';
import { useAuth } from '../../context/AuthContext';
import { ROLES, isClinicalRole, isAnonymisedRole } from '../../constants/appConstants';
import { initials } from '../../utils/formatters';

function navigationFor(user) {
  const items = [{ to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }];
  if (user.role === ROLES.PATIENT) {
    if (user.patientRecord) items.push({ to: `/patients/${user.patientRecord}`, label: 'My Health Record', icon: FolderHeart });
    items.push({ to: '/scans', label: 'My Scans', icon: Images });
  } else {
    items.push({ to: '/patients', label: isAnonymisedRole(user.role) ? 'Case Records' : 'Patients', icon: Users });
    if (isClinicalRole(user.role)) items.push({ to: '/upload', label: 'Upload Scan', icon: UploadCloud });
    items.push({ to: '/scans', label: 'Scan Library', icon: Images });
  }
  items.push({ to: '/ai-models', label: 'AI Models', icon: Cpu });
  items.push({ to: '/profile', label: 'My Profile', icon: UserCircle2 });
  return items;
}

export default function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          <BrandLogo size={36} showTagline />
          <button type="button" className="icon-button mobile-only" onClick={() => setMobileOpen(false)} aria-label="Close menu">
            <X size={20} />
          </button>
        </div>
        <nav className="sidebar-nav">
          {navigationFor(user).map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/patients'} onClick={() => setMobileOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              <Icon size={19} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="privacy-note">
            <ShieldCheck size={16} />
            <span>{isAnonymisedRole(user.role) ? 'You are viewing de-identified data' : 'Role-based secure access'}</span>
          </div>
          <button type="button" className="nav-link logout" onClick={handleLogout}>
            <LogOut size={19} /> Log out
          </button>
        </div>
      </aside>
      {mobileOpen && <div className="sidebar-backdrop" onClick={() => setMobileOpen(false)} />}

      <div className="main-area">
        <header className="topbar">
          <button type="button" className="icon-button mobile-only" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <Menu size={22} />
          </button>
          <div className="topbar-spacer" />
          <div className="user-chip" onClick={() => navigate('/profile')} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && navigate('/profile')}>
            <div className="avatar">{initials(user.fullName)}</div>
            <div className="user-chip-text">
              <strong>{user.fullName}</strong>
              <RoleBadge role={user.role} />
            </div>
          </div>
        </header>
        <main className="page-container">
          <Outlet />
        </main>
      </div>
      <ChatAssistant />
    </div>
  );
}
