'use client';
import { useState } from 'react';
import AuthCard from '@/components/AuthCard';
import { Alert, Field } from '@/components/ui';
import { api } from '@/lib/clientApi';

export default function Page() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try { setMsg((await api('/api/account/auth/forgot-password', { method: 'POST', json: { email } })).message); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return (
    <AuthCard title="Recuperar contraseña" subtitle="Te mandamos un enlace para elegir una nueva." footer={<a href="/account/login">Volver a ingresar</a>}>
      {msg ? <Alert kind="ok">{msg}</Alert> : (
        <form onSubmit={submit} noValidate>
          <Alert kind="bad">{error}</Alert>
          <Field label="Email"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
          <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Enviando…' : 'Enviar enlace'}</button>
        </form>
      )}
    </AuthCard>
  );
}
