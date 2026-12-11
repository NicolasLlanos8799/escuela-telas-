'use client';
import { useEffect, useState } from 'react';

/** Marco común de login / registro / recuperación (familias y panel). */
export default function AuthCard({ title, subtitle, children, footer }) {
  const [name, setName] = useState('Escuela de Telas');
  useEffect(() => {
    fetch('/api/public/catalog').then((r) => r.json()).then((d) => d?.school?.name && setName(d.school.name)).catch(() => {});
  }, []);
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <a href="/" className="auth-brand"><img className="logo lg" src="/logo.png" alt="" />{name}</a>
        <div className="card">
          <h1 style={{ fontSize: '1.4rem' }}>{title}</h1>
          {subtitle && <p className="muted">{subtitle}</p>}
          {children}
        </div>
        {footer && <p className="center small muted" style={{ marginTop: '1rem' }}>{footer}</p>}
      </div>
    </div>
  );
}
