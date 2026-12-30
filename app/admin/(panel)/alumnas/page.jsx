'use client';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Empty, Field, Modal, PageHead, Pager, Spinner, StatusBadge, Tabs, usePager, useConfirm, useToast, Select } from '@/components/ui';
import { api } from '@/lib/clientApi';
import { formatMoney } from '@/lib/money';
import { formatDateAR, ageOn, monthLabel } from '@/lib/dates';
import { COMPONENT_LABELS, SHIFT_LABELS } from '@/lib/competition';

const CHIPS = [['', 'Todas'], ['active', 'Inscriptas'], ['pending', 'Competencia pendiente'], ['baja', 'Con baja']];

function ChangePlan({ enrollment, onClose, onDone, toast }) {
  const [prog, setProg] = useState(null);
  const [planId, setPlanId] = useState('');
  const [shift, setShift] = useState(enrollment.shift || '');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('/api/admin/catalog').then((c) => setProg(c.programs.find((p) => p.id === enrollment.program_id) || false)); }, [enrollment.program_id]);
  if (prog === null) return <Modal title="Cambiar de plan" onClose={onClose}><Spinner /></Modal>;
  if (!prog) return <Modal title="Cambiar de plan" onClose={onClose}><p className="muted">No se encontró la clase.</p></Modal>;
  const hasShifts = prog.groups.some((g) => g.shift);
  if (!hasShifts) return <Modal title="Cambiar de plan" onClose={onClose}><p className="muted">Los planes de temporada no se cambian desde acá: dá de baja y volvé a inscribir.</p></Modal>;
  const plans = prog.plans.filter((p) => p.active && p.id !== enrollment.plan_id);
  const plan = plans.find((p) => String(p.id) === String(planId));
  async function save() {
    setBusy(true);
    try {
      await api(`/api/admin/enrollments/${enrollment.id}/change-plan`, { method: 'POST', json: { planId: Number(planId), shift: shift || undefined, reason } });
      toast('Plan cambiado. Rige desde el mes siguiente.'); onDone();
    } catch (e) { toast(e.message, 'bad'); setBusy(false); }
  }
  return (
    <Modal title="Cambiar de plan" onClose={onClose} wide>
      <p className="muted small">Plan actual: <strong>{enrollment.label}</strong>. El cambio <strong>rige desde el mes siguiente</strong>: la cuota de este mes no se modifica y no se cobra otra inscripción.</p>
      <Field label="Plan nuevo"><Select value={planId} onChange={(e) => setPlanId(e.target.value)}><option value="">Elegir…</option>{plans.map((p) => <option key={p.id} value={p.id}>{p.name} · {formatMoney(p.monthly_fee)}</option>)}</Select></Field>
      {plan && plan.all_shifts && <p className="muted small">Plan libre: incluye los horarios de los dos grupos.</p>}
      {plan && !plan.all_shifts && (
        <Field label="Turno">
          <Select value={shift} onChange={(e) => setShift(e.target.value)}>
            <option value="">Elegir…</option>
            {Object.entries(SHIFT_LABELS).map(([key, label]) => {
              const gs = prog.groups.filter((g) => g.active && g.shift === key && plan.items.some((it) => it.component === g.component));
              return gs.length ? <option key={key} value={key}>{label} — {gs.map((g) => `${COMPONENT_LABELS[g.component]} ${g.schedule}`).join(' · ')}</option> : null;
            })}
          </Select>
        </Field>
      )}
      <Field label="Motivo (opcional)"><input type="text" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      <div className="row"><button className="btn btn-primary" disabled={!plan || (!plan.all_shifts && !shift) || busy} onClick={save}>Confirmar cambio</button><button className="btn btn-ghost" onClick={onClose}>Cancelar</button></div>
    </Modal>
  );
}

function Detail({ id, onClose, onChange, toast }) {
  const [confirmEl, confirm] = useConfirm();
  const [d, setD] = useState(null);
  const [note, setNote] = useState('');
  const [obs, setObs] = useState('');
  const [chg, setChg] = useState(null);
  const load = useCallback(() => api(`/api/admin/students/${id}`).then((r) => { setD(r); setNote(r.student.admin_notes || ''); setObs(r.student.docs_note || ''); }), [id]);
  useEffect(() => { load(); }, [load]);

  async function patchStudent(json, msg) {
    try { await api(`/api/admin/students/${id}`, { method: 'PATCH', json }); toast(msg); load(); onChange(); } catch (e) { toast(e.message, 'bad'); }
  }
  async function enrollment(e, action, reason) {
    try { await api(`/api/admin/enrollments/${e.id}`, { method: 'PATCH', json: { action, reason } }); toast(action === 'approve' ? 'Inscripción aprobada.' : action === 'reject' ? 'Inscripción rechazada.' : 'Baja registrada.'); load(); onChange(); }
    catch (err) { toast(err.message, 'bad'); }
  }

  if (!d) return <Modal title="Alumna" onClose={onClose} wide><Spinner /></Modal>;
  const s = d.student;
  const age = ageOn(s.birth_date, new Date().toLocaleDateString('en-CA'));
  return (
    <Modal title={`${s.first_name} ${s.last_name}`} onClose={onClose} wide>
      <div className="row"><StatusBadge status={s.docs_status} /><span className="muted small">{age} años · {s.dni ? `DNI ${s.dni}` : 'sin DNI (inscripta por su responsable)'}</span></div>

      <h3 style={{ marginTop: '1.2rem' }}>Inscripciones</h3>
      {d.enrollments.map((e) => (
        <div key={e.id} className="row between" style={{ padding: '.5rem 0', borderTop: '1px solid var(--line)' }}>
          <div style={{ flex: '1 1 260px' }}><strong>{e.label}</strong><div className="muted small">{e.year} · {formatMoney(e.monthly_fee)} por mes{e.teacher_name ? ` · ${e.teacher_name}` : ''}{e.baja_reason ? ` · motivo: ${e.baja_reason}` : ''}</div></div>
          <div className="row">
            <StatusBadge status={e.status} />
            {e.status === 'pending' && <><button className="btn btn-ok btn-sm" onClick={() => enrollment(e, 'approve')}>Aprobar</button><button className="btn btn-danger btn-sm" onClick={async () => { const r = await confirm({ title: 'Rechazar inscripción', text: `${e.label}`, okLabel: 'Rechazar', danger: true, reason: { label: 'Motivo (opcional)' } }); if (r !== false) enrollment(e, 'reject', r === true ? '' : r); }}>Rechazar</button></>}
            {e.status === 'active' && e.kind === 'plan' && <button className="btn btn-ghost btn-sm" onClick={() => setChg(e)}>Cambiar de plan</button>}
            {['active', 'pending'].includes(e.status) && <button className="btn btn-danger btn-sm" onClick={async () => { if (await confirm({ title: 'Dar de baja', text: `¿Dar de baja a ${s.first_name} de "${e.label}"? Se libera el cupo y no se generan más cuotas.`, okLabel: 'Dar de baja', danger: true })) enrollment(e, 'baja', 'Baja registrada por la escuela'); }}>Dar de baja</button>}
          </div>
        </div>
      ))}

      <h3 style={{ marginTop: '1.4rem' }}>Documentación</h3>
      <div className="row" style={{ marginBottom: '.6rem' }}>
        {s.has_dni ? <a className="btn btn-ghost btn-sm" href={`/api/admin/students/${s.id}/files/dni`} target="_blank" rel="noreferrer">Ver DNI</a> : <span className="badge warn">Falta DNI</span>}
        {s.has_medical ? <a className="btn btn-ghost btn-sm" href={`/api/admin/students/${s.id}/files/certificado`} target="_blank" rel="noreferrer">Ver certificado médico</a> : <span className="badge warn">Falta certificado</span>}
      </div>
      <div className="row" style={{ alignItems: 'end' }}>
        <Field label="Observación (si la documentación no sirve)" className="grow"><input type="text" value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ej.: el certificado está vencido" /></Field>
      </div>
      <div className="row" style={{ marginBottom: '1rem' }}>
        <button className="btn btn-ok btn-sm" onClick={() => patchStudent({ docs_status: 'aprobado' }, 'Documentación aprobada.')}>Aprobar documentación</button>
        <button className="btn btn-danger btn-sm" onClick={() => obs.trim() ? patchStudent({ docs_status: 'observado', docs_note: obs }, 'Se marcó como observada.') : toast('Escribí qué hay que corregir.', 'bad')}>Marcar observada</button>
      </div>

      <h3>Datos</h3>
      <dl className="kv">
        <dt>Nacimiento</dt><dd>{formatDateAR(s.birth_date)} ({age} años)</dd>
        <dt>Contacto</dt><dd>{[s.phone, s.email].filter(Boolean).join(' · ') || '—'}</dd>
        <dt>Domicilio</dt><dd>{s.address || '—'}</dd>
        <dt>Obra social</dt><dd>{s.health_insurance || '—'}</dd>
        <dt>Emergencia</dt><dd>{s.emergency_name} · {s.emergency_phone}</dd>
        <dt>Salud</dt><dd>{s.medical_notes || '—'}</dd>
        {s.guardian_name && <><dt>Responsable</dt><dd>{s.guardian_name} · DNI {s.guardian_dni} · {s.guardian_phone}</dd></>}
        <dt>Cuenta</dt><dd>{s.client_name} · {s.client_email}{s.client_phone ? ` · ${s.client_phone}` : ''}</dd>
        <dt>Fotos / videos</dt><dd>{s.image_consent ? 'Autorizó' : 'No autorizó'}</dd>
        <dt>Condiciones</dt><dd>{s.terms_accepted_at ? `Aceptadas el ${formatDateAR(String(s.terms_accepted_at).slice(0, 10))}` : '—'}</dd>
      </dl>

      <h3 style={{ marginTop: '1.4rem' }}>Cuotas</h3>
      {d.fees.length === 0 ? <p className="muted small">Todavía no hay cuotas.</p> : (
        <div className="table-wrap"><table className="t"><tbody>
          {d.fees.map((f) => <tr key={f.id}><td>{monthLabel(f.period)}</td><td>{f.description}</td><td className="num">{formatMoney(f.total)}</td><td><StatusBadge status={f.display_status} /></td></tr>)}
        </tbody></table></div>
      )}

      <h3 style={{ marginTop: '1.4rem' }}>Notas internas</h3>
      <Field><textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Sólo las ve la escuela" /></Field>
      <button className="btn btn-dark btn-sm" onClick={() => patchStudent({ admin_notes: note }, 'Notas guardadas.')}>Guardar notas</button>
      {confirmEl}
      {chg && <ChangePlan enrollment={chg} toast={toast} onClose={() => setChg(null)} onDone={() => { setChg(null); load(); onChange(); }} />}
    </Modal>
  );
}

function Alumnas() {
  const sp = useSearchParams();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState(sp.get('status') || '');
  const [docs, setDocs] = useState(sp.get('docs') || '');
  const [missing, setMissing] = useState(sp.get('missing') === '1');
  const [teacher, setTeacher] = useState('');
  const [program, setProgram] = useState('');
  const [cat, setCat] = useState({ teachers: [], programs: [] });
  const [list, setList] = useState(null);
  const [openId, setOpenId] = useState(sp.get('id') ? Number(sp.get('id')) : null);
  const [toastEl, toast] = useToast();
  const pager = usePager(list || [], 10, `${q}|${status}|${docs}|${missing}|${teacher}|${program}`);

  const load = useCallback(() => {
    const p = new URLSearchParams();
    if (q) p.set('q', q); if (status) p.set('status', status); if (docs) p.set('docs', docs); if (missing) p.set('missing', '1');
    if (teacher) p.set('teacher', teacher); if (program) p.set('program', program);
    return api(`/api/admin/students?${p}`).then((d) => setList(d.students));
  }, [q, status, docs, missing, teacher, program]);

  useEffect(() => { const t = setTimeout(load, q ? 250 : 0); return () => clearTimeout(t); }, [load]);
  useEffect(() => { api('/api/admin/catalog').then(setCat); }, []);

  return (
    <>
      <PageHead title="Alumnos/as" sub={list ? `${list.length} resultado${list.length === 1 ? '' : 's'}` : ''}>
        <a className="btn btn-primary btn-sm" href="/admin/inscribir">+ Inscribir a mano</a>
      </PageHead>
      <div className="toolbar"><div className="filters">
        <Field label="Buscar"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre, DNI o responsable" /></Field>
        <Field label="Profe"><Select value={teacher} onChange={(e) => setTeacher(e.target.value)}><option value="">Todas</option>{cat.teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></Field>
        <Field label="Clase"><Select value={program} onChange={(e) => setProgram(e.target.value)}><option value="">Todas</option>{cat.programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
        <Field label="Documentación"><Select value={missing ? 'missing' : docs} onChange={(e) => { const v = e.target.value; setMissing(v === 'missing'); setDocs(v === 'missing' ? '' : v); }}>
          <option value="">Todas</option><option value="missing">Incompleta</option><option value="pendiente">A revisar</option><option value="aprobado">Aprobada</option><option value="observado">Observada</option></Select></Field>
      </div></div>
      <Tabs value={status} onChange={setStatus} items={CHIPS} />

      {!list ? <Spinner /> : (
        <div className="table-wrap cards">
          <table className="t cards">
            <thead><tr><th>Alumna</th><th>Clases</th><th>Documentación</th><th>Responsable</th></tr></thead>
            <tbody>
              {list.length === 0 && <tr><td colSpan={4}><Empty title="No hay alumnas con esos filtros">Probá con otra búsqueda o quitá algún filtro.</Empty></td></tr>}
              {pager.rows.map((s) => (
                <tr key={s.id} className="clickable" onClick={() => setOpenId(s.id)}>
                  <td data-l="Alumna"><strong>{s.last_name}, {s.first_name}</strong><div className="muted small">{s.dni ? `DNI ${s.dni}` : "Sin DNI"}</div></td>
                  <td data-l="Clases">{s.enrollments.filter((e) => e.status !== 'rejected').map((e) => <div key={e.id} className="small">{e.label} {e.status !== 'active' && <StatusBadge status={e.status} />}</div>)}</td>
                  <td data-l="Documentación"><StatusBadge status={s.docs_status} />{(!s.has_dni || !s.has_medical) && <div className="small" style={{ color: 'var(--warn)' }}>Falta {[!s.has_dni && 'DNI', !s.has_medical && 'certificado'].filter(Boolean).join(' y ')}</div>}</td>
                  <td data-l="Responsable">{s.client_name}<div className="muted small">{s.client_phone || s.client_email}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list && <Pager pager={pager} />}
      {openId && <Detail id={openId} onClose={() => setOpenId(null)} onChange={load} toast={toast} />}
      {toastEl}
    </>
  );
}

export default function Page() { return <Suspense><Alumnas /></Suspense>; }
