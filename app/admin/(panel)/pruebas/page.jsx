'use client';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Empty, Field, Modal, PageHead, Pager, Spinner, Tabs, usePager, useToast, Select } from '@/components/ui';
import { api } from '@/lib/clientApi';
import { formatMoney } from '@/lib/money';
import { formatDateAR } from '@/lib/dates';

const TABS = [['review', 'Por revisar'], ['pending', 'Sin pagar'], ['paid', 'Confirmadas'], ['attended', 'Realizadas'], ['cancelled', 'Canceladas'], ['', 'Todas']];
const BADGE = { pending: ['warn', 'Falta pagar'], review: ['info', 'Por revisar'], paid: ['ok', 'Confirmada'], attended: ['ok', 'Realizada'], cancelled: ['bad', 'Cancelada'] };

const waLink = (phone) => {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.length < 8) return null;
  if (!d.startsWith('54')) d = '54' + d.replace(/^0/, '');
  return `https://wa.me/${d}`;
};

function Action({ trial, action, onClose, onDone }) {
  const [method, setMethod] = useState(trial.paid_method || 'transferencia');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const TITLE = { paid: 'Confirmar pago', reject: 'Rechazar comprobante', cancel: 'Cancelar reserva' }[action];
  async function go() {
    setBusy(true); setError('');
    try { await api(`/api/admin/trials/${trial.id}`, { method: 'PATCH', json: { action, method, note } }); onDone(); }
    catch (e) { setError(e.message); setBusy(false); }
  }
  return (
    <Modal title={TITLE} onClose={onClose}>
      <p><strong>{trial.full_name}</strong> — {trial.label}<br /><span className="muted">{formatDateAR(trial.class_date)}</span></p>
      <Alert kind="bad">{error}</Alert>
      {action === 'paid' && <>
        <p>Importe: <strong>{formatMoney(trial.amount)}</strong>. Le avisamos por email que quedó confirmada.</p>
        <Field label="Cómo pagó"><Select value={method} onChange={(e) => setMethod(e.target.value)}><option value="transferencia">Transferencia</option><option value="efectivo">Efectivo en la escuela</option></Select></Field>
      </>}
      {action === 'reject' && <Field label="Motivo (se lo mostramos y se lo mandamos por email)"><input type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ej.: el importe no coincide" maxLength={300} /></Field>}
      {action === 'cancel' && <>
        <p>Se libera el lugar de ese día. Si ya había pagado, devolvele el dinero por tu cuenta.</p>
        <Field label="Motivo (opcional)"><input type="text" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></Field>
      </>}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn btn-ghost" onClick={onClose}>Volver</button>
        <button className={`btn ${action === 'cancel' ? 'btn-danger' : 'btn-dark'}`} onClick={go} disabled={busy}>{busy ? 'Guardando…' : TITLE}</button>
      </div>
    </Modal>
  );
}

export default function Pruebas() {
  const [status, setStatus] = useState('review');
  const [data, setData] = useState(null);
  const [modal, setModal] = useState(null);
  const [toastEl, toast] = useToast();
  const pager = usePager(data?.trials || [], 10, status);
  const load = useCallback(() => api(`/api/admin/trials?status=${status}`).then(setData), [status]);
  useEffect(() => { setData(null); load(); }, [load]);

  async function attended(t) {
    try { await api(`/api/admin/trials/${t.id}`, { method: 'PATCH', json: { action: 'attended' } }); toast('Marcada como realizada.'); load(); }
    catch (e) { toast(e.message, 'bad'); }
  }

  return (
    <>
      <PageHead title="Clases de prueba y sueltas" sub={data ? `Clase de prueba: ${formatMoney(data.price)} · la clase suelta tiene su valor en cada clase · todo se paga antes de la clase` : ''} />
      {!data && <Spinner />}
      {data && (
        <>
          <Tabs value={status} onChange={setStatus} items={TABS.map(([v, l]) => [v, l, v ? data.counts[v] : data.counts.all])} />
          {data.trials.length === 0 && <div className="card"><Empty title="No hay reservas en esta lista">Las reservas llegan desde la web, de personas con o sin cuenta.</Empty></div>}
          {data.trials.length > 0 && (
            <div className="table-wrap cards">
              <table className="t cards">
                <thead><tr><th>Día</th><th>Persona</th><th>Clase</th><th>Estado</th><th className="num">Importe</th><th></th></tr></thead>
                <tbody>
                  {pager.rows.map((t) => {
                    const [kind, label] = BADGE[t.status] || ['', t.status];
                    const wa = waLink(t.phone);
                    return (
                      <tr key={t.id} style={{ opacity: t.status === 'cancelled' ? .55 : 1 }}>
                        <td data-l="Día"><strong>{formatDateAR(t.class_date)}</strong>{t.class_date < data.today && !['attended', 'cancelled'].includes(t.status) && <div><Badge kind="warn">Ya pasó</Badge></div>}</td>
                        <td data-l="Persona"><strong>{t.full_name}</strong> {t.has_account ? <Badge kind="info">Con cuenta</Badge> : <Badge>Invitada</Badge>}
                          <div className="muted small">{t.phone} · {t.email}</div>
                          {t.guardian_name && <div className="muted small">Responsable: {t.guardian_name}</div>}
                          {t.notes && <div className="muted small" title={t.notes}>{t.notes.slice(0, 60)}</div>}</td>
                        <td data-l="Clase" className="small">{t.kind === 'suelta' ? <Badge kind="info">Suelta</Badge> : <Badge>Prueba</Badge>} {t.label}{t.teacher_name && <div className="muted">Prof. {t.teacher_name}</div>}</td>
                        <td data-l="Estado"><Badge kind={kind}>{label}</Badge>{t.paid_method && ['paid', 'attended'].includes(t.status) && <div className="muted small">{t.paid_method}</div>}
                          {t.note && t.status !== 'paid' && <div className="muted small" title={t.note}>{t.note.slice(0, 40)}</div>}
                          {t.credit_amount > 0 && <div className="small" style={{ color: 'var(--ok)' }}>Descontado de su inscripción: {formatMoney(t.credit_amount)}</div>}</td>
                        <td className="num" data-l="Importe">{formatMoney(t.amount)}{t.inscription_amount > 0 && <div className="muted small">incluye inscripción {formatMoney(t.inscription_amount)}</div>}</td>
                        <td className="num act">
                          <div className="row" style={{ justifyContent: 'flex-end' }}>
                            {t.has_proof && <a className="btn btn-quiet btn-sm" href={`/api/admin/trials/${t.id}/proof`} target="_blank" rel="noreferrer">Ver comprobante</a>}
                            {['pending', 'review'].includes(t.status) && <button className="btn btn-primary btn-sm" onClick={() => setModal({ t, action: 'paid' })}>Confirmar pago</button>}
                            {t.status === 'review' && <button className="btn btn-quiet danger btn-sm" onClick={() => setModal({ t, action: 'reject' })}>Rechazar</button>}
                            {t.status === 'paid' && <button className="btn btn-ok btn-sm" onClick={() => attended(t)}>Vino</button>}
                            {!['attended', 'cancelled'].includes(t.status) && <button className="btn btn-quiet danger btn-sm" onClick={() => setModal({ t, action: 'cancel' })}>Cancelar</button>}
                            {wa && <a className="btn btn-quiet btn-sm" href={wa} target="_blank" rel="noreferrer">WhatsApp</a>}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <Pager pager={pager} />
          <p className="muted small">Las reservas sin pagar se cancelan solas cuando pasa el día de la clase. Si la persona se inscribe después, lo que pagó se descuenta de la inscripción (se busca por su cuenta o por el mismo email).</p>
        </>
      )}
      {modal && <Action key={modal.t.id + modal.action} trial={modal.t} action={modal.action} onClose={() => setModal(null)} onDone={() => { setModal(null); toast('Listo.'); load(); }} />}
      {toastEl}
    </>
  );
}
