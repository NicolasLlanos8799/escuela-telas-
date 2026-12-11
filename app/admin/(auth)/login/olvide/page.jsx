'use client';
import { useState } from 'react';
import AuthCard from '@/components/AuthCard';
import { Alert } from '@/components/ui';
import { api } from '@/lib/clientApi';

export default function Page() {
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true); setError('');
    try { setMsg((await api('/api/auth/forgot-password', { method: 'POST', json: {} })).message); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return (
    <AuthCard title="Recuperar acceso" subtitle="Te mandamos un enlace al email de la escuela cargado en Configuración." footer={<a href="/admin/login">Volver</a>}>
      <Alert kind="bad">{error}</Alert>
      {msg ? <Alert kind="ok">{msg}</Alert> : <button className="btn btn-dark btn-block" onClick={send} disabled={busy}>{busy ? 'Enviando…' : 'Enviar enlace'}</button>}
    </AuthCard>
  );
}
