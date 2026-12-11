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
  async function submit(e) {
    e.preventDefault(); setError('');
    try { await api('/api/profe/auth/set-password', { method: 'POST', json: { token, password } }); setDone(true); } catch (err) { setError(err.message); }
  }
  if (!token) return <AuthCard title="Enlace inválido"><Alert kind="bad">Falta el código del enlace. Pedile uno nuevo a la escuela.</Alert></AuthCard>;
  if (done) return <AuthCard title="¡Listo!"><Alert kind="ok">Ya podés ingresar con tu contraseña.</Alert><a className="btn btn-primary btn-block" href="/profe/login">Ingresar</a></AuthCard>;
  return (
    <AuthCard title="Elegí tu contraseña">
      <form onSubmit={submit} noValidate>
        <Alert kind="bad">{error}</Alert>
        <Field label="Contraseña" hint="Mínimo 8 caracteres."><input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} required /></Field>
        <button className="btn btn-primary btn-block">Guardar</button>
      </form>
    </AuthCard>
  );
}
export default function Page() { return <Suspense><Form /></Suspense>; }
