'use client';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import AuthCard from '@/components/AuthCard';
import { Alert } from '@/components/ui';

function Check() {
  const token = useSearchParams().get('token');
  const [state, setState] = useState({ loading: true });
  useEffect(() => {
    if (!token) return setState({ error: 'Falta el código del enlace.' });
    fetch(`/api/account/auth/verify-email?token=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((d) => setState(d.success ? { ok: true } : { error: d.error }))
      .catch(() => setState({ error: 'No pudimos conectar.' }));
  }, [token]);
  return (
    <AuthCard title="Verificación de email">
      {state.loading && <p className="muted">Verificando…</p>}
      {state.ok && <><Alert kind="ok">¡Tu cuenta quedó verificada!</Alert><a className="btn btn-primary btn-block" style={{ marginTop: '1rem' }} href="/account/login">Ingresar</a></>}
      {state.error && <Alert kind="bad">{state.error}. Si el enlace venció, creá la cuenta de nuevo con el mismo email.</Alert>}
    </AuthCard>
  );
}
export default function Page() { return <Suspense><Check /></Suspense>; }
