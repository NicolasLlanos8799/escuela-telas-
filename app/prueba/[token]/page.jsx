'use client';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Alert, Badge, Spinner } from '@/components/ui';
import { api, prepareFile } from '@/lib/clientApi';
import { formatMoney } from '@/lib/money';
import { formatDateAR } from '@/lib/dates';

const STATUS = {
  pending: ['warn', 'Falta pagar'],
  review: ['info', 'Pago en revisión'],
  paid: ['ok', 'Confirmada'],
  attended: ['ok', 'Realizada'],
  cancelled: ['bad', 'Cancelada'],
};

export default function Reserva() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const load = useCallback(() => api(`/api/public/trial/${token}`).then(setData).catch((e) => setError(e.message)), [token]);
  useEffect(() => { load(); }, [load]);

  async function send() {
    if (!file) return setError('Subí el comprobante de la transferencia.');
    setBusy(true); setError('');
    try {
      const form = new FormData();
      form.set('file', file);
      await api(`/api/public/trial/${token}/proof`, { method: 'POST', form });
      setDone(true); setFile(null); load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  if (error && !data) return <main className="container legal"><p><a href="/">Volver al inicio</a></p><Alert kind="bad">{error}</Alert></main>;
  if (!data) return <Spinner />;
  const { trial: t } = data;
  const [kind, label] = STATUS[t.status] || ['', t.status];
  const canPay = ['pending', 'review'].includes(t.status);
  const suelta = t.kind === 'suelta';

  return (
    <main className="container legal" style={{ maxWidth: 680 }}>
      <p><a href="/">Volver al inicio</a></p>
      <h1>{suelta ? 'Tu clase suelta' : 'Tu clase de prueba'}</h1>
      <div className="card">
        <div className="row between"><strong>{t.full_name}</strong><Badge kind={kind}>{label}</Badge></div>
        <p style={{ margin: '.6rem 0 0' }}>{t.label}</p>
        <p style={{ margin: '.2rem 0 0' }}><strong>{formatDateAR(t.class_date)}</strong></p>
        {suelta && t.inscription_amount > 0 && <p className="muted" style={{ margin: '.4rem 0 0' }}>Clase suelta: {formatMoney(t.amount - t.inscription_amount)} · Inscripción: {formatMoney(t.inscription_amount)}</p>}
        <p className="muted" style={{ margin: '.4rem 0 0' }}>Importe: <strong>{formatMoney(t.amount)}</strong></p>
      </div>

      {t.note && t.status === 'pending' && <Alert kind="warn">{t.note}</Alert>}
      {t.status === 'paid' && <Alert kind="ok"><strong>¡Pago confirmado!</strong> Te esperamos. Si necesitás cambiar el día, escribinos{data.school.phone ? ` al ${data.school.phone}` : ''}.</Alert>}
      {t.status === 'attended' && <Alert kind="ok">{suelta ? '¡Gracias por venir! Te esperamos en la próxima clase.' : '¡Gracias por venir! Si te inscribís, lo que pagaste por esta clase se descuenta de la inscripción.'}</Alert>}
      {t.status === 'cancelled' && <Alert kind="bad">{t.note || 'Esta reserva fue cancelada.'} Podés reservar otro día desde <a href={suelta ? '/clase-suelta' : '/prueba'}>{suelta ? 'Clase suelta' : 'Clase de prueba'}</a>.</Alert>}
      {done && <Alert kind="ok">Recibimos tu comprobante. En cuanto lo verifiquemos te confirmamos la reserva.</Alert>}

      {canPay && (
        <div className="card">
          <h2>Pagá antes de la clase</h2>
          <p>Transferí <strong>{formatMoney(t.amount)}</strong> y subí el comprobante. El lugar queda confirmado cuando verificamos el pago.</p>
          <div className="card flat" style={{ whiteSpace: 'pre-line', margin: '.8rem 0' }}>{data.paymentInstructions || 'Consultá a la escuela los datos para transferir.'}</div>
          {t.status === 'review' && !done && <Alert kind="info">Ya mandaste un comprobante y lo estamos revisando. Si querés, podés subir otro y reemplaza al anterior.</Alert>}
          <div className="field"><label>Comprobante (foto o PDF)</label>
            <input type="file" accept="image/*,application/pdf" onChange={async (e) => { const f = e.target.files?.[0]; setFile(f ? await prepareFile(f) : null); }} /></div>
          <Alert kind="bad">{error}</Alert>
          <button className="btn btn-primary" onClick={send} disabled={busy}>{busy ? 'Enviando…' : 'Ya transferí'}</button>
          <p className="muted small" style={{ marginTop: '.8rem' }}>Guardá este enlace: es tu reserva. También te lo mandamos por email. Si no lo pagás antes de la clase, la reserva se cancela y el lugar se libera.</p>
        </div>
      )}
    </main>
  );
}
