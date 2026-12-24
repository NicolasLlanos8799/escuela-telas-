'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { api } from '@/lib/clientApi';

const I = (d) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
const ICONS = {
  home: I(<><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /></>),
  cash: I(<><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /></>),
  users: I(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.5 3.2-5.5 6.5-5.5s5.9 2 6.5 5.5" /><path d="M16 4.6a3.5 3.5 0 010 6.8M18 14.8c2 .6 3.3 2.4 3.5 5.2" /></>),
  plus: I(<><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></>),
  clock: I(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
  grid: I(<><rect x="3" y="3" width="7.5" height="7.5" rx="1.5" /><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" /><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" /><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" /></>),
  wallet: I(<><path d="M3 7a2 2 0 012-2h13v4" /><rect x="3" y="7" width="18" height="13" rx="2" /><circle cx="16.5" cy="13.5" r="1.2" /></>),
  check: I(<><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M8 12.5l3 3 5-6" /></>),
  teacher: I(<><circle cx="12" cy="7.5" r="3.5" /><path d="M5 20c.5-4 3.2-6 7-6s6.5 2 7 6" /><path d="M9 20h6" /></>),
  star: I(<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />),
  globe: I(<><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" /></>),
  cog: I(<><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" /></>),
};

const GROUPS = [
  ['', [
    ['/admin', 'Resumen', 'home', true],
  ]],
  ['Cobros', [
    ['/admin/cuotas', 'Cuotas', 'cash'],
    ['/admin/liquidacion', 'Liquidación a profes', 'wallet'],
  ]],
  ['Alumnado', [
    ['/admin/alumnas', 'Alumnos/as', 'users'],
    ['/admin/inscribir', 'Inscribir a mano', 'plus'],
    ['/admin/asistencia', 'Asistencia', 'check'],
    ['/admin/pruebas', 'Clases de prueba', 'star'],
    ['/admin/espera', 'Lista de espera', 'clock'],
  ]],
  ['Escuela', [
    ['/admin/grupos', 'Clases y grupos', 'grid'],
    ['/admin/disciplinas', 'Disciplinas de la web', 'globe'],
    ['/admin/profes', 'Profes', 'teacher'],
    ['/admin/configuracion', 'Configuración', 'cog'],
  ]],
];

function Links({ pathname, badge, onGo }) {
  return GROUPS.map(([title, items]) => (
    <div key={title} style={{ display: 'contents' }}>
      {title && <div className="nav-group">{title}</div>}
      {items.map(([href, label, icon, exact]) => {
        const active = exact ? pathname === href : pathname.startsWith(href);
        return (
          <a key={href} href={href} onClick={onGo} className={`nav${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined}>
            {ICONS[icon]}<span>{label}</span>{badge[href] > 0 && <span className="count">{badge[href]}</span>}
          </a>
        );
      })}
    </div>
  ));
}

export default function AdminShell({ children }) {
  const pathname = usePathname();
  const [counts, setCounts] = useState({});
  const [name, setName] = useState('IFA Acrobacias');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    api('/api/admin/summary').then((d) => setCounts(d.counts || {})).catch(() => {});
    fetch('/api/public/catalog').then((r) => r.json()).then((d) => d?.school?.name && setName(d.school.name)).catch(() => {});
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open]);

  const badge = {
    '/admin/cuotas': counts.transfers_to_review,
    '/admin/alumnas': (counts.pending_enrollments || 0) + (counts.docs_to_review || 0),
    '/admin/espera': counts.waitlist_open,
    '/admin/pruebas': counts.trials_to_review,
  };

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/admin/login';
  }
  const foot = (
    <div className="nav-foot">
      <a href="/" target="_blank" rel="noreferrer">Ver el sitio</a>
      <button onClick={logout}>Cerrar sesión</button>
    </div>
  );

  return (
    <div className="admin">
      <header className="admin-top">
        <button className="burger" onClick={() => setOpen(true)} aria-label="Abrir menú" aria-expanded={open}>Menú</button>
        <a href="/admin" className="brand"><img className="logo" src="/logo.png" alt="" /><span><span className="bt">{name}</span><small>Panel</small></span></a>
        {(badge['/admin/cuotas'] > 0) && <a href="/admin/cuotas?status=review" className="pill-alert">{badge['/admin/cuotas']} por revisar</a>}
      </header>
      {open && (
        <div className="admin-drawer">
          <div className="scrim" onClick={() => setOpen(false)} />
          <nav aria-label="Panel">
            <a href="/admin" className="brand" style={{ padding: '.2rem .85rem .6rem' }}><img className="logo" src="/logo.png" alt="" /><span><span className="bt">{name}</span><small>Panel</small></span></a>
            <Links pathname={pathname} badge={badge} onGo={() => setOpen(false)} />
            {foot}
          </nav>
        </div>
      )}
      <nav className="admin-nav" aria-label="Panel">
        <a href="/admin" className="brand"><img className="logo" src="/logo.png" alt="" /><span><span className="bt">{name}</span><small>Panel</small></span></a>
        <Links pathname={pathname} badge={badge} />
        {foot}
      </nav>
      <main className="admin-main"><div className="admin-content">{children}</div></main>
    </div>
  );
}
