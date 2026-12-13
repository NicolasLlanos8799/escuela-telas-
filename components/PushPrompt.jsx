'use client';
// Invitación a activar los avisos push en ESTE dispositivo (familias: /api/account/push/subscribe,
// panel: /api/admin/push/subscribe). Sólo aparece si el dispositivo puede y todavía no están activos.
import { useEffect, useState } from 'react';
import { deviceState, refreshDeviceSubscription, subscribeDevice } from '@/lib/pushBrowser';

export default function PushPrompt({ endpoint, text }) {
  const [state, setState] = useState('loading');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const key = `push-dismissed:${endpoint}`;

  useEffect(() => {
    let live = true;
    refreshDeviceSubscription(endpoint);
    deviceState().then((s) => {
      if (!live) return;
      const dismissed = Number(localStorage.getItem(key) || 0) > Date.now() - 14 * 864e5;
      setState((s === 'off' || s === 'ios-not-installed') && !dismissed ? s : 'hidden');
    });
    return () => { live = false; };
  }, [endpoint, key]);

  async function activate() {
    setBusy(true); setErr('');
    try {
      const r = await subscribeDevice(endpoint);
      if (r === 'on') setState('hidden');
      else if (r === 'denied') setErr('El navegador bloqueó las notificaciones. Activalas desde los ajustes del teléfono.');
    } catch { setErr('No pudimos activarlas. Intentá de nuevo en unos minutos.'); }
    finally { setBusy(false); }
  }

  if (state === 'loading' || state === 'hidden') return null;
  const ios = state === 'ios-not-installed';
  return (
    <div className="alert info row between" style={{ marginBottom: '1rem' }}>
      <div style={{ flex: '1 1 240px' }}>
        <strong>{ios ? 'Recibí los avisos en tu iPhone' : 'Activá las notificaciones'}</strong>
        <div className="small">{err || (ios ? 'Tocá Compartir, luego "Agregar a inicio" y abrí la app desde ese ícono para poder activarlas.' : text)}</div>
      </div>
      <div className="row">
        {!ios && <button className="btn btn-dark btn-sm" onClick={activate} disabled={busy}>{busy ? 'Activando…' : 'Activar'}</button>}
        <button className="btn btn-ghost btn-sm" aria-label="Cerrar" onClick={() => { localStorage.setItem(key, String(Date.now())); setState('hidden'); }}>Cerrar</button>
      </div>
    </div>
  );
}
