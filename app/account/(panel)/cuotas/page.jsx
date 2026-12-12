'use client';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Alert, Badge, Modal, Spinner, StatusBadge, useToast } from '@/components/ui';
import { api, prepareFile } from '@/lib/clientApi';
import { formatMoney } from '@/lib/money';
import { formatDateAR, monthLabel, capitalize } from '@/lib/dates';

function DueText({ f }) {
  if (!f.payable) return null;
  if (f.blocked) return <div className="due late">⛔ Vencida el {formatDateAR(f.due_date)} · incluye recargo de {formatMoney(f.surcharge)}. Pasó el plazo: no podés ingresar a clase hasta abonarla.</div>;
  if (f.overdue) return <div className="due late">Vencida el {formatDateAR(f.due_date)} · incluye recargo de {formatMoney(f.surcharge)}</div>;
  if (f.lastDay) return <div className="due today">⏰ Hoy es el último día para pagar sin recargo</div>;
  return <div className="due ok">Vence el {formatDateAR(f.due_date)} ({f.daysLeft} día{f.daysLeft === 1 ? '' : 's'}) · después se suma recargo</div>;
}

function TransferModal({ fee, data, onClose, onDone }) {
  const [file, setFile] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function send() {
    if (!file) return setError('Subí el comprobante de la transferencia.');
    setBusy(true); setError('');
    try {
      const form = new FormData();
      form.set('file', file);
      if (note) form.set('note', note);
      await api(`/api/account/fees/${fee.id}/transfer`, { method: 'POST', form });
      onDone();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }
  return (
    <Modal title="Pagar por transferencia" onClose={onClose}>
      <p>Transferí <strong>{formatMoney(fee.total)}</strong> y subí el comprobante.</p>
      {fee.overdue && <Alert kind="warn">Este importe incluye el recargo por pago fuera de término.</Alert>}
      {fee.blocked && <Alert kind="bad">Pasó el plazo de pago: no podés ingresar a clase hasta que la escuela confirme este pago.</Alert>}
      <div className="card flat" style={{ whiteSpace: 'pre-line', margin: '.8rem 0' }}>{data.paymentInstructions || 'Consultá a la escuela los datos para transferir.'}</div>
      <div className="field"><label>Comprobante (foto o PDF)</label>
        <input type="file" accept="image/*,application/pdf" onChange={async (e) => { const f = e.target.files?.[0]; setFile(f ? await prepareFile(f) : null); }} /></div>
      <div className="field"><label>Comentario (opcional)</label><input type="text" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} /></div>
      <Alert kind="bad">{error}</Alert>
      <p className="small muted">La cuota queda “en revisión” hasta que la escuela confirme el pago. Si lo informás antes del vencimiento no se te cobra recargo, aunque se confirme después.</p>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn btn-primary" onClick={send} disabled={busy}>{busy ? 'Enviando…' : 'Ya transferí'}</button>
      </div>
    </Modal>
  );
}

function Cuotas() {
  const pago = useSearchParams().get('pago');
  const [data, setData] = useState(null);
  const [transfer, setTransfer] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [toastEl, toast] = useToast();

  const load = () => api('/api/account/fees').then(setData);
  useEffect(() => { load(); }, []);
  if (!data) return <Spinner />;

  const pending = data.fees.filter((f) => f.payable);
  const rest = data.fees.filter((f) => !f.payable);
  const byMonth = (list) => Object.entries(list.reduce((acc, f) => ((acc[f.period] ||= []).push(f), acc), {}));

  return (
    <>
      <div className="page-head"><h1>Mis cuotas</h1></div>
      <Alert kind="info">La cuota se abona del <strong>1 al {data.dueDay}</strong> de cada mes. Del {data.dueDay + 1} al {data.surcharge.tier1Until} el recargo es de {data.surcharge.type === 'percent' ? `${data.surcharge.value}%` : formatMoney(data.surcharge.value)}, del {data.surcharge.tier1Until + 1} al {data.surcharge.blockAfter} de {data.surcharge.type === 'percent' ? `${data.surcharge.value2}%` : formatMoney(data.surcharge.value2)}, y pasado el {data.surcharge.blockAfter} no se puede ingresar a clase hasta abonar.</Alert>
      {pago === 'ok' && <Alert kind="ok">¡Gracias! Estamos confirmando tu pago; en unos instantes vas a verlo acá como “Pagada”.</Alert>}
      {pago === 'pendiente' && <Alert kind="warn">Tu pago está pendiente de acreditación. Cuando se confirme, la cuota figurará como pagada.</Alert>}
      {pago === 'error' && <Alert kind="bad">No se pudo completar el pago. Podés intentar de nuevo o pagar por transferencia.</Alert>}

      {data.fees.length === 0 && <div className="card" style={{ marginTop: '1rem' }}><p className="muted">Todavía no tenés cuotas. Se generan al inscribirte en una clase.</p></div>}

      {byMonth(pending).map(([period, list]) => (
        <section key={period} style={{ marginTop: '1.2rem' }}>
          <h2>{capitalize(monthLabel(period))}</h2>
          {list.map((f) => (
            <div className="card fee" key={f.id}>
              <div className="fee-top">
                <div><strong>{f.student_name}</strong><div className="muted small">{f.description}</div></div>
                <div className="fee-amount">{formatMoney(f.total)}</div>
              </div>
              <DueText f={f} />
              {f.note && <Alert kind="warn">{f.note}</Alert>}
              <div className="fee-actions">
                <button className="btn btn-ghost" onClick={() => setTransfer(f)}>Pagué por transferencia</button>
              </div>
            </div>
          ))}
        </section>
      ))}

      {byMonth(rest).length > 0 && <h2 style={{ marginTop: '2rem' }}>Historial</h2>}
      {byMonth(rest).map(([period, list]) => (
        <section key={period}>
          <h3 className="muted">{capitalize(monthLabel(period))}</h3>
          {list.map((f) => (
            <div className="card fee flat" key={f.id}>
              <div className="fee-top">
                <div><strong>{f.student_name}</strong><div className="muted small">{f.description}</div></div>
                <div style={{ textAlign: 'right' }}><div className="fee-amount" style={{ fontSize: '1.1rem' }}>{f.status === 'waived' ? '—' : formatMoney(f.total)}</div><StatusBadge status={f.status} /></div>
              </div>
              {f.status === 'review' && <div className="muted small">Recibimos tu comprobante. Estamos confirmando el pago.</div>}
              {f.status === 'paid' && <div className="muted small">Pagada{f.paid_at ? ` el ${formatDateAR(String(f.paid_at).slice(0, 10))}` : ''}{f.paid_method ? ` · ${f.paid_method}` : ''}{f.surcharge > 0 ? ` · incluye recargo ${formatMoney(f.surcharge)}` : ''}</div>}
              {f.has_proof && <a className="small" href={`/api/account/fees/${f.id}/proof`} target="_blank" rel="noreferrer">Ver comprobante</a>}
            </div>
          ))}
        </section>
      ))}

      {transfer && <TransferModal fee={transfer} data={data} onClose={() => setTransfer(null)} onDone={() => { setTransfer(null); toast('Comprobante enviado. ¡Gracias!'); load(); }} />}
      {toastEl}
    </>
  );
}

export default function Page() { return <Suspense><Cuotas /></Suspense>; }
