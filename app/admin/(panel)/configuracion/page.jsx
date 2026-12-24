'use client';
import { useEffect, useState } from 'react';
import { Alert, Field, PageHead, Spinner, Tabs, useConfirm, useToast, Select } from '@/components/ui';
import PushPrompt from '@/components/PushPrompt';
import { api } from '@/lib/clientApi';

function Renewal({ toast }) {
  const [r, setR] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmEl, confirm] = useConfirm();
  const load = () => api('/api/admin/renewals').then((d) => setR(d.renewal));
  useEffect(() => { load(); }, []);
  if (!r) return null;
  async function act(action, confirmText) {
    if (confirmText && !(await confirm({ title: 'Confirmar', text: confirmText, okLabel: 'Continuar' }))) return;
    setBusy(true);
    try {
      const d = await api('/api/admin/renewals', { method: 'POST', json: { action } });
      setR(d.renewal);
      toast(action === 'close' ? `Listo: la inscripción general pasó a ${d.year}.` : `Listo. Avisamos a ${d.notified} persona${d.notified === 1 ? '' : 's'}.`);
    } catch (err) { toast(err.message, 'bad'); } finally { setBusy(false); }
  }
  return (
    <div className="card" style={{ marginTop: '1rem' }}>
      {confirmEl}
      <h2>Renovación anual</h2>
      {!r.open ? (
        <>
          <p className="muted">Cuando se acerca fin de año, abrí la renovación: quienes ya cursan aseguran su lugar de {r.year + 1} con un click, en el mismo grupo, antes de que se abra la inscripción para todo el mundo.</p>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => act('open', `¿Abrir la renovación ${r.year + 1} y avisar a las personas inscriptas?`)}>Abrir renovación {r.year + 1}</button>
        </>
      ) : (
        <>
          <p><strong>Renovación {r.renewalYear} abierta:</strong> {r.renewed} de {r.total} inscripciones renovadas.</p>
          {r.pending.length > 0 && <details><summary className="small">Faltan {r.pending.length}</summary><ul className="small">{r.pending.map((p) => <li key={p.id}>{p.student} — {p.label}</li>)}</ul></details>}
          <div className="row" style={{ marginTop: '.7rem' }}>
            <button type="button" className="btn btn-ghost" disabled={busy || r.pending.length === 0} onClick={() => act('remind')}>Recordarles a las que faltan</button>
            <button type="button" className="btn btn-dark" disabled={busy} onClick={() => act('close', `¿Cerrar la renovación y abrir la inscripción general ${r.renewalYear}? Los lugares de quienes no renovaron quedan libres. La lista de espera se reinicia.`)}>Cerrar y abrir inscripción {r.renewalYear}</button>
          </div>
        </>
      )}
    </div>
  );
}

const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

export default function Configuracion() {
  const [data, setData] = useState(null);
  const [s, setS] = useState(null);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('cuotas');
  const [toastEl, toast] = useToast();

  useEffect(() => { api('/api/admin/settings').then((d) => { setData(d); setS(d.settings); }); }, []);
  if (!s) return <Spinner />;
  const set = (k) => (e) => setS((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  async function save(e) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const { id, updated_at, last_overdue_digest, ...body } = s;
      const d = await api('/api/admin/settings', { method: 'PATCH', json: body });
      setS(d.settings); toast('Configuración guardada.');
    } catch (err) { setError(err.message); window.scrollTo({ top: 0, behavior: 'smooth' }); } finally { setBusy(false); }
  }
  async function changePw(e) {
    e.preventDefault();
    try { await api('/api/admin/auth/change-password', { method: 'POST', json: pw }); setPw({ currentPassword: '', newPassword: '' }); toast('Contraseña actualizada.'); }
    catch (err) { toast(err.message, 'bad'); }
  }
  const toggleMonth = (m) => setS((x) => ({ ...x, billing_months: x.billing_months.includes(m) ? x.billing_months.filter((y) => y !== m) : [...x.billing_months, m] }));
  const ints = data.integrations;

  return (
    <>
      <PageHead title="Configuración" sub="Cobros, inscripciones, datos de la escuela y tu cuenta" />
      <Tabs value={tab} onChange={setTab} items={[['cuotas', 'Cuotas y pagos'], ['inscripciones', 'Inscripciones'], ['escuela', 'La escuela'], ['cuenta', 'Mi cuenta']]} />
      <form onSubmit={save} hidden={tab === 'cuenta'}>
        <Alert kind="bad">{error}</Alert>

        {tab === 'cuotas' && (<>
        <div className="card">
          <h2>Cuotas y recargo</h2>
          <div className="grid2">
            <Field label="Se paga del día 1 al día…" hint="Ese día es el último sin recargo (y el del aviso “hoy vence”)."><input type="number" min="1" max="28" value={s.fee_due_day} onChange={set('fee_due_day')} /></Field>
            <Field label="Días para pagar la primera cuota" hint="Si alguien se inscribe pasado el vencimiento, tiene estos días antes del recargo."><input type="number" min="0" max="31" value={s.new_enrollment_grace_days} onChange={set('new_enrollment_grace_days')} /></Field>
            <Field label="Tipo de recargo"><Select value={s.surcharge_type} onChange={set('surcharge_type')}><option value="percent">Porcentaje de la cuota</option><option value="fixed">Monto fijo ($)</option></Select></Field>
          </div>
          <p className="muted small" style={{ margin: '.2rem 0 .8rem' }}>El recargo sube por tramos. Con los valores actuales: del 1 al {s.fee_due_day} sin recargo, del {Number(s.fee_due_day) + 1} al {s.surcharge_tier1_until_day} recargo de {s.surcharge_type === 'percent' ? `${s.surcharge_value}%` : `$${s.surcharge_value}`}, del {Number(s.surcharge_tier1_until_day) + 1} al {s.block_after_day} recargo de {s.surcharge_type === 'percent' ? `${s.surcharge2_value}%` : `$${s.surcharge2_value}`}, y pasado el {s.block_after_day} la alumna no puede ingresar hasta que regularice.</p>
          <div className="grid2">
            <Field label={s.surcharge_type === 'percent' ? 'Primer recargo (%)' : 'Primer recargo ($)'}><input type="number" min="0" step="0.01" value={s.surcharge_value} onChange={set('surcharge_value')} /></Field>
            <Field label="El primer recargo rige hasta el día…"><input type="number" min="1" max="31" value={s.surcharge_tier1_until_day} onChange={set('surcharge_tier1_until_day')} /></Field>
            <Field label={s.surcharge_type === 'percent' ? 'Segundo recargo (%)' : 'Segundo recargo ($)'}><input type="number" min="0" step="0.01" value={s.surcharge2_value} onChange={set('surcharge2_value')} /></Field>
            <Field label="El segundo recargo rige hasta el día…" hint="Pasado este día, la alumna no puede ingresar a clase hasta pagar."><input type="number" min="1" max="31" value={s.block_after_day} onChange={set('block_after_day')} /></Field>
          </div>
          <div className="field"><label>Meses en que se cobra</label>
            <div className="row">{MONTHS.map((n, i) => <button type="button" key={n} className={`chip${s.billing_months.includes(i + 1) ? ' on' : ''}`} onClick={() => toggleMonth(i + 1)}>{n}</button>)}</div>
            <span className="hint">Los meses sin tilde (por ejemplo enero y febrero) no generan cuotas.</span></div>
          <label className="check"><input type="checkbox" checked={s.notify_fee_open} onChange={set('notify_fee_open')} /><span>Avisar a quienes tienen cuenta el día 1 que ya pueden pagar</span></label>
        </div>

        <div className="card">
          <h2>Cómo pagan</h2>
          <Field label="Datos para transferir" hint="Se muestran en “Mis cuotas” cuando eligen pagar por transferencia."><textarea value={s.payment_instructions || ''} onChange={set('payment_instructions')} placeholder={'Alias: escuela.telas\nCBU: 0000…\nTitular: …'} /></Field>
        </div>
        </>)}

        {tab === 'inscripciones' && (<>
        <div className="card">
          <h2>Inscripciones</h2>
          <div className="grid2">
            <Field label="Año vigente"><input type="number" value={s.enrollment_year} onChange={set('enrollment_year')} /></Field>
          </div>
          <label className="check" style={{ marginBottom: '.6rem' }}><input type="checkbox" checked={s.enrollment_open} onChange={set('enrollment_open')} /><span>Inscripciones abiertas</span></label>
          <label className="check" style={{ marginBottom: '.6rem' }}><input type="checkbox" checked={s.trial_enabled} onChange={set('trial_enabled')} /><span>Permitir reservar clases de prueba desde la web (con o sin cuenta)</span></label>
          <Field label="Valor de la clase de prueba ($)" hint="Se paga antes de la clase y, si la persona se inscribe, se descuenta de la inscripción."><input type="number" min="0" step="0.01" value={s.trial_price} onChange={set('trial_price')} /></Field>
          <label className="check" style={{ marginBottom: '.6rem' }}><input type="checkbox" checked={s.waitlist_enabled} onChange={set('waitlist_enabled')} /><span>Lista de espera en grupos completos</span></label>
          <Field label="Horas que se reserva un lugar liberado" hint="Cuando se libera un lugar se le ofrece a la primera de la fila; si no se inscribe en este plazo, pasa a la siguiente."><input type="number" min="1" max="720" value={s.waitlist_hold_hours} onChange={set('waitlist_hold_hours')} /></Field>
        </div>
        </>)}

        {tab === 'escuela' && (<>
        <div className="card">
          <h2>La escuela</h2>
          <div className="grid2">
            <Field label="Nombre"><input type="text" value={s.business_name} onChange={set('business_name')} /></Field>
            <Field label="Subtítulo (opcional)"><input type="text" value={s.business_subtitle || ''} onChange={set('business_subtitle')} /></Field>
            <Field label="Teléfono / WhatsApp"><input type="text" value={s.phone || ''} onChange={set('phone')} /></Field>
            <Field label="Dirección"><input type="text" value={s.address || ''} onChange={set('address')} /></Field>
            <Field label="Instagram" hint="Solo el usuario, sin @ (por ejemplo: ifa.acrobacias)."><input type="text" value={s.instagram || ''} onChange={set('instagram')} /></Field>
            <Field label="TikTok" hint="El usuario (por ejemplo: ifa_acrobacias) o el link del perfil."><input type="text" value={s.tiktok || ''} onChange={set('tiktok')} /></Field>
          </div>
          <Field label="Nuestra historia" hint="Se muestra en la web pública. Separá los párrafos con una línea en blanco. Si lo dejás vacío, la sección no aparece."><textarea rows={8} value={s.about_text || ''} onChange={set('about_text')} placeholder={'Cómo nació la escuela, quiénes la hacen, qué la hace especial…'} /></Field>
          <Field label="Email de la escuela" hint="Recibe los avisos de inscripciones, bajas y pagos, y sirve para recuperar la contraseña del panel."><input type="email" value={s.notify_owner_email || ''} onChange={set('notify_owner_email')} /></Field>
          <label className="check"><input type="checkbox" checked={s.notify_owner_email_enabled} onChange={set('notify_owner_email_enabled')} /><span>Recibir avisos por email</span></label>
        </div>

        
        </>)}

        <div className="total-bar"><div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn btn-dark" disabled={busy}>{busy ? 'Guardando…' : 'Guardar cambios'}</button></div></div>
      </form>

      {tab === 'inscripciones' && <Renewal toast={toast} />}

      {tab === 'cuenta' && (
        <>
          <div className="card"><h2>Avisos en este dispositivo</h2><PushPrompt endpoint="/api/admin/push/subscribe" text="Recibí un aviso en este dispositivo con cada inscripción, baja y pago." /></div>
          <div className="card flat">
                    <h3>Estado de las conexiones</h3>
                    <div className="row">
                      <span className={`badge ${ints.email ? 'ok' : 'bad'}`}>Email {ints.email ? 'activo' : 'sin configurar'}</span>
                      <span className={`badge ${ints.push ? 'ok' : 'warn'}`}>Push {ints.push ? 'activo' : 'sin configurar'}</span>
                    </div>
                  </div>
        </>
      )}
      <form className="card" hidden={tab !== 'cuenta'} onSubmit={changePw} style={{ marginTop: '1rem' }}>
        <h2>Contraseña del panel</h2>
        <div className="grid2">
          <Field label="Actual"><input type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>
          <Field label="Nueva" hint="Mínimo 8 caracteres."><input type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></Field>
        </div>
        <button className="btn btn-ghost" disabled={!pw.currentPassword || pw.newPassword.length < 8}>Cambiar contraseña</button>
      </form>
      {toastEl}
    </>
  );
}
