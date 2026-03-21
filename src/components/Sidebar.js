'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import { useState } from 'react';

const NAV_ITEMS = [
  { href: '/dashboard', icon: '📊', label: 'Dashboard' },
  { href: '/calendario', icon: '📅', label: 'Calendario' },
  { href: '/mis-turnos', icon: '🩺', label: 'Mis Turnos' },
  { href: '/cambios', icon: '🔄', label: 'Cambios', roles: ['COORDINATOR', 'DOCTOR'] },
];

const ADMIN_ITEMS = [
  { href: '/admin/vista-diaria', icon: '👁️', label: 'Vista Diaria' },
  { href: '/admin/doctores', icon: '👥', label: 'Doctores' },
  { href: '/admin/disponibilidad', icon: '📋', label: 'Disponibilidad' },
  { href: '/reportes', icon: '📈', label: 'Reportes' },
];

export default function Sidebar({ pendingCount = 0 }) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [open, setOpen] = useState(false);

  const isCoordinator = session?.user?.role === 'COORDINATOR';
  const initials = session?.user?.name
    ?.split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || '?';

  return (
    <>
      <button className="mobile-menu-btn" onClick={() => setOpen(!open)} aria-label="Menu">
        {open ? '✕' : '☰'}
      </button>

      {open && <div className="mobile-overlay active" onClick={() => setOpen(false)} />}

      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="sidebar-logo">
          <div className="logo-icon">🛡️</div>
          <h1>Guardiana</h1>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`nav-link ${pathname === item.href ? 'active' : ''}`}
              onClick={() => setOpen(false)}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.label}
              {item.href === '/cambios' && pendingCount > 0 && (
                <span className="nav-badge">{pendingCount}</span>
              )}
            </Link>
          ))}

          {isCoordinator && (
            <>
              <div style={{
                fontSize: '0.7rem',
                fontWeight: 600,
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                letterSpacing: '1px',
                padding: '16px 16px 8px',
              }}>
                Administración
              </div>
              {ADMIN_ITEMS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`nav-link ${pathname === item.href || pathname?.startsWith(item.href) ? 'active' : ''}`}
                  onClick={() => setOpen(false)}
                >
                  <span className="nav-icon">{item.icon}</span>
                  {item.label}
                </Link>
              ))}
            </>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="user-card">
            <div className="user-avatar">{initials}</div>
            <div className="user-info">
              <div className="user-name">{session?.user?.name || 'Usuario'}</div>
              <div className="user-role">
                {isCoordinator ? 'Coordinador' : 'Anestesiólogo'}
              </div>
            </div>
          </div>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => signOut({ callbackUrl: '/login' })}
            style={{ width: '100%', marginTop: '8px' }}
          >
            Cerrar Sesión
          </button>
        </div>
      </aside>
    </>
  );
}
