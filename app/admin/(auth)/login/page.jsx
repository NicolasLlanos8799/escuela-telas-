'use client';
import { useState } from 'react';
import AuthCard from '@/components/AuthCard';
import { Alert, Field } from '@/components/ui';
import { api } from '@/lib/clientApi';

export default function Page() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try { await api('/api/auth/login', { method: 'POST', json: { password } }); window.location.href = '/admin'; }
    catch (err) { setError(err.message); setBusy(false); }
  }
  return (
    <AuthCard title="Panel de administración" subtitle="Acceso exclusivo de la escuela.">
      <form onSubmit={submit} noValidate>
        <Alert kind="bad">{error}</Alert>
        <Field label="Contraseña"><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus /></Field>
        <button className="btn btn-dark btn-block" disabled={busy}>{busy ? 'Ingresando…' : 'Ingresar'}</button>
        <p className="center small" style={{ marginTop: '.8rem' }}><a href="/admin/login/olvide">Olvidé la contraseña</a></p>
      </form>
    </AuthCard>
  );
}
