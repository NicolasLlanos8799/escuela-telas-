'use client';
import { useEffect, useState } from 'react';
import { Alert, Field, Spinner } from '@/components/ui';
import { api } from '@/lib/clientApi';

export default function Perfil() {
  const [user, setUser] = useState(null);
  const [info, setInfo] = useState({ name: '', phone: '' });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [notif, setNotif] = useState(null);
  const [msg, setMsg] = useState({});

  useEffect(() => {
    api('/api/account/perfil').then((d) => { setUser(d.user); setInfo({ name: d.user.name || '', phone: d.user.phone || '' }); });
    api('/api/account/notificaciones').then((d) => setNotif(d.prefs)).catch(() => {});
  }, []);
  if (!user) return <Spinner />;

  const run = (key, fn) => async (e) => {
    e?.preventDefault();
    setMsg((m) => ({ ...m, [key]: null }));
    try { await fn(); setMsg((m) => ({ ...m, [key]: { kind: 'ok', text: 'Guardado.' } })); }
    catch (err) { setMsg((m) => ({ ...m, [key]: { kind: 'bad', text: err.message } })); }
  };
  const Msg = ({ k }) => (msg[k] ? <Alert kind={msg[k].kind}>{msg[k].text}</Alert> : null);

  return (
    <>
      <div className="page-head"><h1>Mi perfil</h1></div>
      <div className="grid2" style={{ alignItems: 'start' }}>
        <form className="card" onSubmit={run('info', () => api('/api/account/perfil', { method: 'PATCH', json: info }))}>
          <h2>Mis datos</h2>
          <Msg k="info" />
          <Field label="Email"><input type="email" value={user.email} disabled /></Field>
          <Field label="Nombre"><input type="text" value={info.name} onChange={(e) => setInfo({ ...info, name: e.target.value })} /></Field>
          <Field label="Celular"><input type="tel" value={info.phone} onChange={(e) => setInfo({ ...info, phone: e.target.value })} /></Field>
          <button className="btn btn-primary">Guardar</button>
        </form>
        <form className="card" onSubmit={run('pw', async () => { await api('/api/account/perfil', { method: 'PATCH', json: pw }); setPw({ currentPassword: '', newPassword: '' }); })}>
          <h2>Cambiar contraseña</h2>
          <Msg k="pw" />
          <Field label="Contraseña actual"><input type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>
          <Field label="Nueva contraseña" hint="Mínimo 8 caracteres."><input type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} minLength={8} /></Field>
          <button className="btn btn-dark" disabled={!pw.newPassword}>Cambiar</button>
        </form>
      </div>
      {notif && (
        <div className="card" style={{ marginTop: '1rem' }}>
          <h2>Avisos</h2>
          <Msg k="notif" />
          <label className="check" style={{ marginBottom: '.6rem' }}>
            <input type="checkbox" checked={notif.emailEnabled} onChange={run('notif', async () => { await api('/api/account/notificaciones', { method: 'PATCH', json: { emailEnabled: !notif.emailEnabled } }); setNotif({ ...notif, emailEnabled: !notif.emailEnabled }); })} />
            <span>Recordatorios de cuotas por email</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={notif.pushEnabled} onChange={run('notif', async () => { await api('/api/account/notificaciones', { method: 'PATCH', json: { pushEnabled: !notif.pushEnabled } }); setNotif({ ...notif, pushEnabled: !notif.pushEnabled }); })} />
            <span>Notificaciones en el celular (push)</span>
          </label>
        </div>
      )}
    </>
  );
}
