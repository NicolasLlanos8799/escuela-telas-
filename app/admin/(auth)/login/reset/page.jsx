'use client';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import AuthCard from '@/components/AuthCard';
import { Alert, Field } from '@/components/ui';
import { api } from '@/lib/clientApi';

function Form() {
  const token = useSearchParams().get('token');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try { await api('/api/auth/reset-password', { method: 'POST', json: { token, newPassword } }); setDone(true); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  if (done) return <AuthCard title="¡Listo!"><Alert kind="ok">Contraseña actualizada.</Alert><a className="btn btn-dark btn-block" href="/admin/login">Ingresar</a></AuthCard>;
  return (
    <AuthCard title="Nueva contraseña del panel">
      <form onSubmit={submit} noValidate>
        <Alert kind="bad">{error}</Alert>
        <Field label="Nueva contraseña" hint="Mínimo 8 caracteres."><input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} minLength={8} required /></Field>
        <button className="btn btn-dark btn-block" disabled={busy || !token}>{busy ? 'Guardando…' : 'Guardar'}</button>
      </form>
    </AuthCard>
  );
}
export default function Page() { return <Suspense><Form /></Suspense>; }
