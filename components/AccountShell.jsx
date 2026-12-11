'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Spinner } from '@/components/ui';
import { api } from '@/lib/clientApi';

const UserContext = createContext(null);
export const useUser = () => useContext(UserContext);

const NAV = [
  ['/account/dashboard', 'Inicio'],
  ['/account/alumnas', 'Mis alumnas'],
  ['/account/cuotas', 'Mis cuotas'],
  ['/account/perfil', 'Mi perfil'],
];

export default function AccountShell({ children }) {
  const pathname = usePathname();
  const [user, setUser] = useState(null);
  const [school, setSchool] = useState({ name: 'Escuela de Telas' });

  useEffect(() => {
    api('/api/account/auth/me').then((d) => setUser(d.user)).catch(() => { window.location.href = `/account/login?next=${encodeURIComponent(pathname)}`; });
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
      <main className="container page">{children}</main>
    </UserContext.Provider>
  );
}
