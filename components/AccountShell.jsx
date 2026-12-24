'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Spinner } from '@/components/ui';
import { api } from '@/lib/clientApi';

const UserContext = createContext(null);
export const useUser = () => useContext(UserContext);

const I = (d) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
const NAV = [
  ['/account/dashboard', 'Inicio', I(<><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /></>)],
  ['/account/alumnas', 'Inscripciones', I(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.5 3.2-5.5 6.5-5.5s5.9 2 6.5 5.5" /><path d="M16 4.6a3.5 3.5 0 010 6.8M18 14.8c2 .6 3.3 2.4 3.5 5.2" /></>)],
  ['/account/cuotas', 'Cuotas', I(<><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /></>)],
  ['/account/perfil', 'Perfil', I(<><circle cx="12" cy="8" r="4" /><path d="M4 21c.7-4.2 4-6.5 8-6.5s7.3 2.3 8 6.5" /></>)],
];

export default function AccountShell({ children }) {
  const pathname = usePathname();
  const [user, setUser] = useState(null);
  const [school, setSchool] = useState({ name: 'IFA Acrobacias' });

  useEffect(() => {
    api('/api/account/auth/me').then((d) => setUser(d.user)).catch(() => { window.location.href = `/account/login?next=${encodeURIComponent(pathname + window.location.search)}`; });
    fetch('/api/public/catalog').then((r) => r.json()).then((d) => d?.school && setSchool(d.school)).catch(() => {});
  }, [pathname]);

  async function logout() {
    await fetch('/api/account/auth/logout', { method: 'POST' });
    window.location.href = '/account/login';
  }

  if (!user) return <Spinner />;
  return (
    <UserContext.Provider value={user}>
      <header className="shell-top">
        <div className="container">
          <a href="/" className="brand"><img className="logo" src="/logo.png" alt="" /><span>{school.name}</span></a>
          <div className="row">
            <span className="muted small hide-sm">{user.name}</span>
            <button className="btn btn-ghost btn-sm" onClick={logout}>Salir</button>
          </div>
        </div>
        <div className="container">
          <nav className="tabs" aria-label="Secciones">
            {NAV.map(([href, label]) => <a key={href} href={href} className={`tab${pathname === href ? ' active' : ''}`} aria-current={pathname === href ? 'page' : undefined}>{label}</a>)}
          </nav>
        </div>
      </header>
      <main className="container page">
        {user.pendingDocs?.length > 0 && (
          <a href="/account/alumnas" className="alert warn" style={{ display: 'block', marginBottom: '1rem', textDecoration: 'none', color: 'inherit' }}>
            <strong>Falta documentación:</strong> {user.pendingDocs.map((d) => `${d.name} (${d.missing.join(' y ')})`).join(' · ')}. Tocá acá para subirla.
          </a>
        )}
        {children}
      </main>
      <nav className="bottom-nav" aria-label="Secciones">
        {NAV.map(([href, label, icon]) => (
          <a key={href} href={href} className={pathname === href ? 'on' : ''} aria-current={pathname === href ? 'page' : undefined}>{icon}<span>{label}</span></a>
        ))}
      </nav>
    </UserContext.Provider>
  );
}
