'use client';
import { useState } from 'react';
import AuthCard from '@/components/AuthCard';
import { Alert, Field } from '@/components/ui';
import { api } from '@/lib/clientApi';

export default function Page() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try { await api('/api/profe/auth/login', { method: 'POST', json: { email, password } }); window.location.href = '/profe'; }
    catch (err) { setError(err.message); setBusy(false); }
  }
  return (
    <AuthCard title="Panel de profes" subtitle="Ingresá para ver tus grupos y el estado de las cuotas.">
      <form onSubmit={submit} noValidate>
        <Alert kind="bad">{error}</Alert>
        <Field label="Email"><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
        <Field label="Contraseña"><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Ingresando…' : 'Ingresar'}</button>
        <p className="center small" style={{ marginTop: '.8rem' }}><a href="/profe/olvide">Olvidé mi contraseña</a></p>
      </form>
    </AuthCard>
  );
}
