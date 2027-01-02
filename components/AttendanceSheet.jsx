'use client';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Spinner, DateInput } from '@/components/ui';
import { api } from '@/lib/clientApi';
import { DAY_NAMES, parseDate, formatDateAR } from '@/lib/dates';

const OPTIONS = [['present', 'Vino', 'ok'], ['absent', 'Faltó', 'bad'], ['excused', 'Faltó con aviso', 'warn']];
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });

/** Planilla para tomar lista de un grupo en una fecha. apiBase: '/api/profe/attendance' | '/api/admin/attendance' */
export default function AttendanceSheet({ apiBase, groupId, onSaved }) {
  const [date, setDate] = useState(today());
  const [sheet, setSheet] = useState(null);
  const [marks, setMarks] = useState({});
  const [cancelled, setCancelled] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(() => {
    setSheet(null); setError(''); setMsg('');
    api(`${apiBase}?group_id=${groupId}&date=${date}`).then((d) => {
      setSheet(d);
      setCancelled(d.session?.status === 'cancelled');
      setNote(d.session?.note || '');
      setMarks(Object.fromEntries(d.students.map((s) => [s.student_id, s.status || (d.session ? 'absent' : 'present')])));
    }).catch((e) => setError(e.message));
  }, [apiBase, groupId, date]);
  useEffect(() => { load(); }, [load]);

  async function save() {
    setBusy(true); setError(''); setMsg('');
    try {
      await api(apiBase, { method: 'POST', json: { group_id: groupId, date, status: cancelled ? 'cancelled' : 'held', note, marks: sheet.students.map((s) => ({ student_id: s.student_id, status: marks[s.student_id] })) } });
      setMsg(cancelled ? 'Guardado: la clase figura como suspendida y no cuenta para nadie.' : 'Lista guardada.');
      onSaved?.();
      load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  const present = sheet ? sheet.students.filter((s) => marks[s.student_id] === 'present').length : 0;
  return (
    <div className="card flat" style={{ marginTop: '.7rem' }}>
      <div className="row between" style={{ alignItems: 'flex-end' }}>
        <label className="field" style={{ margin: 0 }}><span className="label">Día de la clase</span><DateInput value={date} max={today()} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
        {sheet && <span className="muted small">{DAY_NAMES[parseDate(date).getUTCDay()]} {formatDateAR(date)}</span>}
      </div>
      {sheet && !sheet.scheduled && <Alert kind="warn">Este grupo no tiene clase ese día ({sheet.group.schedule}). Si igual se dio, podés tomar lista.</Alert>}
      <Alert kind="bad">{error}</Alert>
      <Alert kind="ok">{msg}</Alert>
      {!sheet && !error && <Spinner />}
      {sheet && (
        <>
          <label className="check" style={{ margin: '.6rem 0' }}><input type="checkbox" checked={cancelled} onChange={(e) => setCancelled(e.target.checked)} /><span>La clase no se dio (feriado, suspendida…): no cuenta para el porcentaje</span></label>
          {cancelled && <input type="text" placeholder="Motivo (opcional)" value={note} onChange={(e) => setNote(e.target.value)} style={{ marginBottom: '.6rem' }} />}
          {!cancelled && sheet.students.length === 0 && <p className="muted">Este grupo no tiene alumnas inscriptas.</p>}
          {!cancelled && sheet.students.length > 0 && (
            <>
              <div className="row between" style={{ marginBottom: '.4rem' }}>
                <span className="small"><strong>{present}</strong> de {sheet.students.length} presentes</span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMarks(Object.fromEntries(sheet.students.map((s) => [s.student_id, 'present'])))}>Marcar todas presentes</button>
              </div>
              {sheet.students.map((s) => (
                <div key={s.student_id} style={{ padding: '.5rem 0', borderTop: '1px solid var(--line)' }}>
                  <div className="row between">
                    <span><strong>{s.name}</strong>{s.pending && <> <Badge kind="warn">Pendiente</Badge></>}{s.blocked && <> <Badge kind="bad">No puede ingresar · cuota impaga</Badge></>}</span>
                    <span className="small" style={{ color: s.below ? 'var(--bad)' : undefined, fontWeight: s.below ? 700 : undefined }}>
                      {s.percent === null ? 'sin clases todavía' : `${s.percent} % (${s.present}/${s.held})`}{s.below && ` · bajo el ${sheet.min} %`}
                    </span>
                  </div>
                  <div className="row" style={{ marginTop: '.3rem', gap: '.4rem' }}>
                    {OPTIONS.map(([v, label, kind]) => (
                      <button type="button" key={v} className={`btn btn-sm ${marks[s.student_id] === v ? (kind === 'ok' ? 'btn-ok' : kind === 'bad' ? 'btn-danger' : 'btn-dark') : 'btn-ghost'}`} onClick={() => setMarks({ ...marks, [s.student_id]: v })}>{label}</button>
                    ))}
                  </div>
                </div>
              ))}
            </>
          )}
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: '.8rem' }}>
            <button type="button" className="btn btn-primary" onClick={save} disabled={busy || (!cancelled && sheet.students.length === 0)}>{busy ? 'Guardando…' : sheet.session ? 'Actualizar lista' : 'Guardar lista'}</button>
          </div>
        </>
      )}
    </div>
  );
}
