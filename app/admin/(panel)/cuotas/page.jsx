'use client';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { Alert, Badge, Empty, Field, Modal, MonthPicker, PageHead, Pager, SectionHead, Spinner, Stat, StatusBadge, Tabs, usePager, useConfirm, useToast } from '@/components/ui';
import { api } from '@/lib/clientApi';
import { formatMoney } from '@/lib/money';
import { formatDateAR, monthLabel } from '@/lib/dates';

const CHIPS = [['', 'Todas'], ['pending', 'Pendientes'], ['overdue', 'Vencidas'], ['review', 'En revisión'], ['paid', 'Pagadas'], ['waived', 'Sin cargo']];

function ProofView({ feeId }) {
  const [asPdf, setAsPdf] = useState(false);
  const url = `/api/admin/fees/${feeId}/proof`;
  return (
    <div style={{ margin: '.6rem 0 1rem' }}>
      <div className="label">Comprobante que subió la alumna</div>
      {asPdf
        ? <iframe src={url} title="Comprobante" style={{ width: '100%', height: 360, border: '1px solid var(--line)', borderRadius: 8 }} />
        : <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="Comprobante de transferencia" onError={() => setAsPdf(true)} style={{ maxWidth: '100%', maxHeight: 360, display: 'block', border: '1px solid var(--line)', borderRadius: 8 }} /></a>}
      <a className="small" href={url} target="_blank" rel="noreferrer">Abrir en otra pestaña</a>
    </div>
  );
}

function PayModal({ fee, onClose, onDone, onReject }) {
  const [method, setMethod] = useState(fee.has_proof ? 'transferencia' : '');
  const [surcharge, setSurcharge] = useState(fee.status === 'review' ? fee.surcharge > 0 : fee.overdue);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    if (!method) { setError('Elegí el medio de pago (efectivo, transferencia u otro).'); return; }
    setBusy(true); setError('');
    try {
      await api(`/api/admin/fees/${fee.id}`, { method: 'PATCH', json: { action: 'paid', method, applySurcharge: surcharge, amount: amount === '' ? undefined : amount, note } });
      onDone('Pago registrado.');
    } catch (e) { setError(e.message); setBusy(false); }
  }
  return (
    <Modal title="Registrar pago" onClose={onClose}>
      <p><strong>{fee.student_name}</strong><br /><span className="muted small">{fee.description} · {monthLabel(fee.period)}</span></p>
      <Alert kind="bad">{error}</Alert>
      {fee.has_proof && <ProofView feeId={fee.id} />}
      {fee.note && fee.status === 'review' && <p className="small">Nota de la alumna: {fee.note}</p>}
      <Field label="Medio de pago"><select value={method} onChange={(e) => setMethod(e.target.value)}><option value="">Elegir…</option><option value="efectivo">Efectivo</option><option value="transferencia">Transferencia</option><option value="otro">Otro</option></select></Field>
      <label className="check" style={{ marginBottom: '.9rem' }}><input type="checkbox" checked={surcharge} onChange={(e) => setSurcharge(e.target.checked)} /><span>Cobrar recargo por pago fuera de término</span></label>
      <Field label="Importe cobrado (opcional)" hint={`Si lo dejás vacío se registra la cuota de ${formatMoney(fee.amount)}${surcharge ? ' más el recargo' : ' sin recargo'}.`}><input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
      <Field label="Nota (opcional)"><input type="text" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn btn-ghost" onClick={onClose}>Cancelar</button>{fee.status === 'review' && <button className="btn btn-danger" onClick={onReject}>Rechazar</button>}<button className="btn btn-ok" onClick={save} disabled={busy}>{busy ? 'Guardando…' : fee.status === 'review' ? 'Aprobar pago' : 'Registrar pago'}</button></div>
    </Modal>
  );
}

function EditModal({ fee, onClose, onDone }) {
  const [amount, setAmount] = useState(String(fee.amount));
  const [due, setDue] = useState(fee.due_date);
  const [note, setNote] = useState(fee.note || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function save() {
    setBusy(true); setError('');
    try { await api(`/api/admin/fees/${fee.id}`, { method: 'PATCH', json: { action: 'edit', amount, due_date: due, note } }); onDone('Cuota actualizada.'); }
    catch (e) { setError(e.message); setBusy(false); }
  }
  return (
    <Modal title="Editar cuota" onClose={onClose}>
      <p className="muted small">{fee.student_name} · {fee.description}</p>
      <Alert kind="bad">{error}</Alert>
      <Field label="Importe de la cuota"><input type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
      <Field label="Vencimiento (después se aplica recargo)"><input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
      <Field label="Nota"><input type="text" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-dark" onClick={save} disabled={busy}>Guardar</button></div>
    </Modal>
  );
}

function RejectModal({ fee, onClose, onDone }) {
  const [note, setNote] = useState('El comprobante no es legible / no coincide el importe.');
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try { await api(`/api/admin/fees/${fee.id}`, { method: 'PATCH', json: { action: 'reject', note } }); onDone('Comprobante rechazado; se le avisó por email.'); }
    catch (e) { alert(e.message); setBusy(false); }
  }
  return (
    <Modal title="Rechazar comprobante" onClose={onClose}>
      <p className="muted small">{fee.student_name} · {fee.description}</p>
      <Field label="Motivo (se le muestra a quien pagó)"><textarea value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-danger" onClick={save} disabled={busy}>Rechazar</button></div>
    </Modal>
  );
}

function Cuotas() {
  const sp = useSearchParams();
  const router = useRouter();
  const [period, setPeriod] = useState(sp.get('period') || '');
  const [teacher, setTeacher] = useState(sp.get('teacher') || '');
  const [status, setStatus] = useState(sp.get('status') || '');
  const [area, setArea] = useState(sp.get('area') || '');
  const [season, setSeason] = useState(sp.get('season') || '');
  const [search, setSearch] = useState('');
  const [data, setData] = useState(null);
  const [teachers, setTeachers] = useState([]);
  const [modal, setModal] = useState(null);
  const [toastEl, toast] = useToast();
  const [confirmEl, confirm] = useConfirm();
  const feePager = usePager(data?.fees || [], 10, `${period}|${teacher}|${status}|${area}|${season}|${search}`);
  const teacherPager = usePager(data?.byTeacher || [], 10);

  const load = useCallback(() => {
    const q = new URLSearchParams();
    if (period) q.set('period', period);
    if (teacher) q.set('teacher', teacher);
    if (status) q.set('status', status);
    if (search) q.set('search', search);
    if (area) q.set('area', area);
    if (season) q.set('season', season);
    return api(`/api/admin/fees?${q}`).then((d) => { setData(d); if (!period) setPeriod(d.period); });
  }, [period, teacher, status, search, area, season]);

  useEffect(() => { const t = setTimeout(() => load().catch((e) => toast(e.message, 'bad')), search ? 250 : 0); return () => clearTimeout(t); }, [load]);
  useEffect(() => { api('/api/admin/catalog?only=teachers').then((d) => setTeachers(d.teachers)); }, []);

  const act = (fee, json, okMsg) => async () => {
    try { await api(`/api/admin/fees/${fee.id}`, { method: 'PATCH', json }); toast(okMsg); load(); } catch (e) { toast(e.message, 'bad'); }
  };
  const done = (msg) => { setModal(null); toast(msg); load(); };
  const exportUrl = `/api/admin/fees/export?${new URLSearchParams({ ...(period && { period }), ...(teacher && { teacher }), ...(status && { status }), ...(area && { area }), ...(season && { season }) })}`;

  if (!data) return <Spinner />;
  const t = data.total;

  return (
    <>
      <PageHead title="Cuotas" sub="Cobros del mes: quién pagó, quién falta y qué hay que revisar">
          <a className="btn btn-ghost btn-sm" href={exportUrl}>Exportar CSV</a>
          <button className="btn btn-primary btn-sm" onClick={async () => { const d = await api('/api/admin/fees', { method: 'POST' }); toast(d.created ? `Se generaron ${d.created} cuotas.` : 'Las cuotas del mes ya estaban generadas.'); load(); }}>Generar cuotas del mes</button>
      </PageHead>

      <div className="toolbar"><div className="filters">
        <Field label="Mes" className="fixed"><MonthPicker value={period} onChange={setPeriod} /></Field>
        <Field label="Área">
          <select value={area} onChange={(e) => setArea(e.target.value)}><option value="">Todo</option><option value="general">Clases generales</option><option value="competencia">Competencia</option></select>
        </Field>
        <Field label="Período">
          <select value={season} onChange={(e) => setSeason(e.target.value)}><option value="">Todo</option><option value="verano">Verano / Pretemporada</option><option value="regular">Año regular</option></select>
        </Field>
        <Field label="Profe">
          <select value={teacher} onChange={(e) => setTeacher(e.target.value)}>
            <option value="">Todas</option>{teachers.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}<option value="none">Sin profe</option>
          </select>
        </Field>
        <Field label="Buscar alumna"><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nombre" /></Field>
      </div></div>

      <div className="stats" style={{ marginBottom: '1.2rem' }}>
        <Stat kind="ok" onClick={() => setStatus('paid')} on={status === 'paid'} l={`Cobrado · ${t.paid} cuota${t.paid === 1 ? '' : 's'}`} n={formatMoney(t.paidAmount)} />
        <Stat kind="warn" onClick={() => setStatus('pending')} on={status === 'pending'} l={`Pendiente en término · ${t.pending}`} n={formatMoney(t.pendingAmount)} />
        <Stat kind="bad" onClick={() => setStatus('overdue')} on={status === 'overdue'} l={`Vencido, con recargo · ${t.overdue}`} n={formatMoney(t.overdueAmount)} />
        <Stat onClick={() => setStatus('review')} on={status === 'review'} l={`En revisión · ${t.review}`} n={formatMoney(t.reviewAmount)} />
      </div>

      {t.paid > 0 && (
        <div className="card" style={{ marginBottom: '1rem', padding: '.7rem 1rem' }}>
          <strong>Cómo se cobró</strong>{' '}
          {[['efectivo', 'Efectivo'], ['transferencia', 'Transferencia'], ['mercadopago', 'Mercado Pago'], ['otro', 'Otro']].filter(([k]) => data.byMethod?.[k]).map(([k, l]) => (
            <span key={k} style={{ marginRight: '1.2rem', whiteSpace: 'nowrap' }}>{l}: <strong>{formatMoney(data.byMethod[k].amount)}</strong> <span className="muted small">({data.byMethod[k].count})</span></span>
          ))}
        </div>
      )}

      <Tabs value={status} onChange={setStatus} items={CHIPS.map(([v, l]) => [v, l, { '': t.count, pending: t.pending + t.overdue, overdue: t.overdue, review: t.review, paid: t.paid, waived: t.waived }[v]])} />

      {data.byTeacher.length > 1 && !teacher && (
        <>
        <SectionHead title="Por profe" sub="Tocá una profe para ver sólo sus cuotas." />
        <div className="table-wrap cards" style={{ marginBottom: '.4rem' }}>
          <table className="t cards">
            <thead><tr><th>Profe</th><th className="num">Cobrado</th><th className="num">Falta cobrar</th><th className="num">Vencidas</th></tr></thead>
            <tbody>{teacherPager.rows.map((x) => (
              <tr key={x.teacherId ?? 'none'} className="clickable" onClick={() => setTeacher(String(x.teacherId ?? 'none'))}>
                <td data-l="Profe"><strong>{x.teacher}</strong></td><td className="num" data-l="Cobrado">{formatMoney(x.paidAmount)}</td>
                <td className="num" data-l="Falta cobrar">{formatMoney(x.pendingAmount + x.reviewAmount + x.overdueAmount)}</td><td className="num" data-l="Vencidas">{x.overdue}</td>
              </tr>))}</tbody>
          </table>
        </div>
        <Pager pager={teacherPager} />
        <SectionHead title="Detalle de cuotas" />
        </>
      )}

      <div className="table-wrap cards">
        <table className="t cards">
          <thead><tr><th>Alumna</th><th>Clase / Profe</th><th>Vence</th><th className="num">Importe</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {data.fees.length === 0 && <tr><td colSpan={6}><Empty title="No hay cuotas con esos filtros">Probá con otro mes o quitá algún filtro. Las cuotas se generan solas el día 1.</Empty></td></tr>}
            {feePager.rows.map((f) => (
              <tr key={f.id}>
                <td data-l="Alumna"><strong>{f.student_name}</strong><div className="muted small">{f.client_name}{f.client_phone ? ` · ${f.client_phone}` : ''}</div></td>
                <td data-l="Clase / Profe">{f.description}<div className="muted small">{f.teacher_name}</div></td>
                <td className="nw" data-l="Vence">{formatDateAR(f.due_date)}</td>
                <td className="num" data-l="Importe"><strong>{formatMoney(f.total)}</strong>{f.surcharge > 0 && <div className="muted small">recargo {formatMoney(f.surcharge)}</div>}{f.paid_method && f.status === 'paid' && <div className="muted small">{f.paid_method}</div>}</td>
                <td data-l="Estado"><StatusBadge status={f.display_status} />{f.blocked && <> <Badge kind="bad">No puede ingresar</Badge></>}{f.note && <div className="muted small" title={f.note}>{f.note.slice(0, 40)}</div>}</td>
                <td className="act">
                  <div className="row" style={{ justifyContent: 'flex-end' }}>
                    {f.has_proof && <a className="btn btn-quiet btn-sm" href={`/api/admin/fees/${f.id}/proof`} target="_blank" rel="noreferrer">Comprobante</a>}
                    {f.status === 'review' && <><button className="btn btn-ok btn-sm" onClick={() => setModal({ type: 'pay', fee: f })}>Revisar y aprobar</button><button className="btn btn-quiet danger btn-sm" onClick={() => setModal({ type: 'reject', fee: f })}>Rechazar</button></>}
                    {f.status === 'pending' && <button className="btn btn-ok btn-sm" onClick={() => setModal({ type: 'pay', fee: f })}>Registrar pago</button>}
                    {['pending', 'review'].includes(f.status) && <button className="btn btn-quiet btn-sm" onClick={() => setModal({ type: 'edit', fee: f })}>Editar</button>}
                    {f.status === 'pending' && <button className="btn btn-quiet btn-sm" onClick={async () => (await confirm({ title: 'Dejar cuota sin cargo', text: `¿Dejar sin cargo la cuota de ${f.student_name}? Queda sin cobrar y sin recargo.`, okLabel: 'Dejar sin cargo' })) && act(f, { action: 'waive' }, 'Cuota sin cargo.')()}>Sin cargo</button>}
                    {['paid', 'waived'].includes(f.status) && <button className="btn btn-quiet btn-sm" onClick={async () => (await confirm({ title: 'Reabrir cuota', text: 'La cuota vuelve a quedar pendiente y se pierde el registro de pago.', okLabel: 'Reabrir' })) && act(f, { action: 'reopen' }, 'Cuota reabierta.')()}>Reabrir</button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager pager={feePager} />

      {modal?.type === 'pay' && <PayModal fee={modal.fee} onClose={() => setModal(null)} onDone={done} onReject={() => setModal({ type: 'reject', fee: modal.fee })} />}
      {modal?.type === 'edit' && <EditModal fee={modal.fee} onClose={() => setModal(null)} onDone={done} />}
      {modal?.type === 'reject' && <RejectModal fee={modal.fee} onClose={() => setModal(null)} onDone={done} />}
      {confirmEl}
      {toastEl}
    </>
  );
}

export default function Page() { return <Suspense><Cuotas /></Suspense>; }
