'use client';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import AuthCard from '@/components/AuthCard';
import { Alert, Field } from '@/components/ui';
import GoogleButton from '@/components/GoogleButton';
import { api } from '@/lib/clientApi';

function Form() {
  const next = useSearchParams().get('next');
  const [f, setF] = useState({ name: '', email: '', phone: '', password: '' });
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const d = await api('/api/account/auth/register', { method: 'POST', json: { ...f, next } });
      setDone(d.message);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  if (done) {
    return (
      <AuthCard title="¡Revisá tu email!">
        <Alert kind="ok">{done}</Alert>
        <p className="muted" style={{ marginTop: '1rem' }}>Hacé clic en el enlace del mensaje para activar tu cuenta y después ingresá. Si no lo ves, mirá en spam.</p>
        <a className="btn btn-primary btn-block" href={`/account/login${next ? `?next=${encodeURIComponent(next)}` : ''}`}>Ir a ingresar</a>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Crear cuenta" subtitle="Es tu cuenta personal: desde acá te inscribís (o inscribís a otra persona a tu cargo) y se pagan las cuotas." footer={<>¿Ya tenés cuenta? <a href="/account/login">Ingresá</a></>}>
      <GoogleButton next={next && next.startsWith('/account/') ? next : ''} label="Registrarme con Google" />
      <form onSubmit={submit} noValidate>
        <Alert kind="bad">{error}</Alert>
        <Field label="Nombre y apellido"><input type="text" autoComplete="name" value={f.name} onChange={set('name')} required /></Field>
        <Field label="Email"><input type="email" autoComplete="email" value={f.email} onChange={set('email')} required /></Field>
        <Field label="Celular" hint="Para contactarte si hace falta."><input type="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Contraseña" hint="Mínimo 8 caracteres."><input type="password" autoComplete="new-password" value={f.password} onChange={set('password')} required minLength={8} /></Field>
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Creando…' : 'Crear cuenta'}</button>
      </form>
    </AuthCard>
  );
}

export default function Page() { return <Suspense><Form /></Suspense>; }
