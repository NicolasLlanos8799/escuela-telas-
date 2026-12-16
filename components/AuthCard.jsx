'use client';
import { useSchoolName } from '@/lib/useSchool';

/** Marco común de login / registro / recuperación (familias y panel). */
export default function AuthCard({ title, subtitle, children, footer }) {
  const name = useSchoolName();
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <a href="/" className="auth-brand"><img className="logo lg" src="/logo-sm.png" alt="" />{name}</a>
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
