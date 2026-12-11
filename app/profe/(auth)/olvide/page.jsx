'use client';
import { useState } from 'react';
import AuthCard from '@/components/AuthCard';
import { Alert, Field } from '@/components/ui';
import { api } from '@/lib/clientApi';

export default function Page() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault(); setError('');
    try { await api('/api/profe/auth/forgot-password', { method: 'POST', json: { email } }); setSent(true); } catch (err) { setError(err.message); }
  }
  if (sent) return <AuthCard title="Revisá tu email"><Alert kind="ok">Si ese email tiene acceso, te mandamos un enlace para elegir una contraseña nueva.</Alert><a className="btn btn-ghost btn-block" href="/profe/login">Volver</a></AuthCard>;
  return (
    <AuthCard title="Recuperar contraseña">
      <form onSubmit={submit} noValidate>
        <Alert kind="bad">{error}</Alert>
        <Field label="Tu email"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
        <button className="btn btn-primary btn-block">Enviarme el enlace</button>
      </form>
    </AuthCard>
  );
}
