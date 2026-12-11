'use client';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import AuthCard from '@/components/AuthCard';
import { Alert, Field } from '@/components/ui';
import GoogleButton from '@/components/GoogleButton';
import { api } from '@/lib/clientApi';

function Form() {
  const params = useSearchParams();
  const next = params.get('next');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      await api('/api/account/auth/login', { method: 'POST', json: { email, password } });
      window.location.href = next && next.startsWith('/account/') ? next : '/account/dashboard';
    } catch (err) { setError(err.message); setBusy(false); }
  }

  const q = next ? `?next=${encodeURIComponent(next)}` : '';
  return (
    <AuthCard title="Ingresar" subtitle="Entrá a tu cuenta para inscribirte o pagar tus cuotas." footer={<>¿Primera vez? <a href={`/account/registro${q}`}>Creá tu cuenta</a></>}>
      <GoogleButton next={next && next.startsWith('/account/') ? next : ''} label="Ingresar con Google" />
      <form onSubmit={submit} noValidate>
        <Alert kind="bad">{error}</Alert>
        <Field label="Email"><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
        <Field label="Contraseña"><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Ingresando…' : 'Ingresar'}</button>
        <p className="center small" style={{ marginTop: '.8rem' }}><a href="/account/olvide">Olvidé mi contraseña</a></p>
      </form>
    </AuthCard>
  );
}

export default function Page() { return <Suspense><Form /></Suspense>; }
