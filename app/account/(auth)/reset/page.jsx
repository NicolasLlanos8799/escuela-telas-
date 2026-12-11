'use client';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import AuthCard from '@/components/AuthCard';
import { Alert, Field } from '@/components/ui';
import { api } from '@/lib/clientApi';

function Form() {
  const token = useSearchParams().get('token');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try { await api('/api/account/auth/reset-password', { method: 'POST', json: { token, password } }); setDone(true); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  if (!token) return <AuthCard title="Enlace inválido"><Alert kind="bad">Falta el código del enlace. Pedí uno nuevo.</Alert><a className="btn btn-primary btn-block" href="/account/olvide">Pedir otro enlace</a></AuthCard>;
  if (done) return <AuthCard title="¡Listo!"><Alert kind="ok">Tu contraseña se actualizó.</Alert><a className="btn btn-primary btn-block" href="/account/login">Ingresar</a></AuthCard>;
  return (
    <AuthCard title="Nueva contraseña">
      <form onSubmit={submit} noValidate>
        <Alert kind="bad">{error}</Alert>
        <Field label="Nueva contraseña" hint="Mínimo 8 caracteres."><input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required /></Field>
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Guardando…' : 'Guardar contraseña'}</button>
      </form>
    </AuthCard>
  );
}
export default function Page() { return <Suspense><Form /></Suspense>; }
