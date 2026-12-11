'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { api } from '@/lib/clientApi';

const NAV = [
  ['/admin', 'Resumen', true],
  ['/admin/cuotas', 'Cuotas'],
  ['/admin/alumnas', 'Alumnas'],
  ['/admin/inscribir', 'Inscribir'],
  ['/admin/espera', 'Lista de espera'],
  ['/admin/grupos', 'Clases y grupos'],
  ['/admin/configuracion', 'Configuración'],
];

export default function AdminShell({ children }) {
  const pathname = usePathname();
  const [counts, setCounts] = useState({});
  const [name, setName] = useState('Escuela de Telas');

  useEffect(() => {
    api('/api/admin/summary').then((d) => setCounts(d.counts || {})).catch(() => {});
    fetch('/api/public/catalog').then((r) => r.json()).then((d) => d?.school?.name && setName(d.school.name)).catch(() => {});
  }, [pathname]);

  const badge = {
    '/admin/cuotas': counts.transfers_to_review,
    '/admin/alumnas': (counts.pending_enrollments || 0) + (counts.docs_to_review || 0),
  };

  async function logout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/admin/login';
  }

  return (
    <div className="admin">
      <nav className="admin-nav" aria-label="Panel">
        <a href="/admin" className="brand">{name}<small>Panel</small></a>
        {NAV.map(([href, label, exact]) => {
          const active = exact ? pathname === href : pathname.startsWith(href);
          return (
            <a key={href} href={href} className={`nav${active ? ' active' : ''}`} aria-current={active ? 'page' : undefined}>
              {label}{badge[href] > 0 && <span className="count">{badge[href]}</span>}
            </a>
          );
        })}
        <button className="btn btn-ghost btn-sm" style={{ color: '#e9d3ee', borderColor: 'rgba(255,255,255,.25)', marginLeft: 'auto', flex: 'none' }} onClick={logout}>Salir</button>
      </nav>
      <main className="admin-main">{children}</main>
    </div>
  );
}
