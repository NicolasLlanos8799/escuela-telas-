'use client';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Empty, Field, PageHead, Spinner, Tabs, useConfirm, useToast } from '@/components/ui';
import { api } from '@/lib/clientApi';
import { parseDate, DAY_NAMES, formatDateAR } from '@/lib/dates';

const when = (c) => c && `${DAY_NAMES[parseDate(c.date).getUTCDay()]} ${formatDateAR(c.date)} · ${c.start}–${c.end} hs — ${c.program}${c.group ? ` (${c.group})` : ''}`;

const COMPONENT = { entrenamiento: 'Entrenamiento', preparacion_fisica: 'Preparación física', tecnica: 'Técnica', practica_libre: 'Práctica libre' };
const pct = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

/** Resumen legible de lo que cobra una profe. */
function Terms({ t }) {
  const tiers = [...(t.commission_tiers || [])].sort((a, b) => a.min - b.min);
  const cuota = pct(t.commission_percent);
  return (
    <div className="small">
      <div><strong>Cuota:</strong> {cuota === null && tiers.length === 0 ? <Badge kind="warn">Sin porcentaje</Badge> : cuota === null ? 'según alumnas' : `${cuota}%`}
        {tiers.map((x) => <span key={x.min} className="muted"> · desde {x.min} alumnas {x.percent}%</span>)}</div>
      <div><strong>Inscripción:</strong> {pct(t.inscription_percent) ?? 0}%</div>
    </div>
  );
}

function Access({ teacher, onChanged }) {
  const [confirmEl, confirm] = useConfirm();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  async function run(action) {
    if (action === 'revoke' && !(await confirm({ title: 'Quitar acceso', text: 'La profe deja de poder entrar al panel de profes.', okLabel: 'Quitar acceso', danger: true }))) return;
    setBusy(true); setMsg(null);
    try {
      const d = await api(`/api/admin/teachers/${teacher.id}/access`, { method: 'POST', json: { action } });
      setMsg(action === 'invite' ? { kind: 'ok', link: d.link, sent: d.emailSent } : { kind: 'info', text: 'Acceso quitado.' });
      onChanged();
    } catch (e) { setMsg({ kind: 'bad', text: e.message }); } finally { setBusy(false); }
  }
  return (
    <div className="card flat" style={{ margin: '.4rem 0 1rem' }}>
      {confirmEl}
      <strong>Acceso al panel de profes</strong>
      <p className="muted small" style={{ margin: '.3rem 0' }}>Necesita un email cargado. Ve sus grupos y sus alumnas, sin montos ni cambios.{teacher.has_access ? ' Ya tiene acceso.' : ''}</p>
      <div className="row">
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy || !teacher.email} onClick={() => run('invite')}>{teacher.has_access ? 'Mandar enlace nuevo' : 'Darle acceso'}</button>
        {teacher.has_access && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run('revoke')}>Quitar acceso</button>}
      </div>
      {msg?.kind === 'ok' && <p className="small" style={{ marginTop: '.5rem' }}>{msg.sent ? 'Le mandamos el enlace por email. ' : 'No pudimos mandar el email. '}Si hace falta, pasáselo vos: <input readOnly value={msg.link} onFocus={(e) => e.target.select()} style={{ width: '100%' }} /></p>}
      {msg && msg.kind !== 'ok' && <p className={`small ${msg.kind === 'bad' ? 'err' : ''}`} style={{ marginTop: '.5rem' }}>{msg.text}</p>}
    </div>
  );
}

function TeacherModal({ teacher, programs, onClose, onSaved, onReload }) {
  const isNew = !teacher;
  const [v, setV] = useState(() => ({
    name: teacher?.name || '', email: teacher?.email || '', active: teacher?.active ?? true,
    commission_percent: teacher?.commission_percent ?? '', inscription_percent: teacher?.inscription_percent ?? 0,
    tiers: (teacher?.commission_tiers || []).map((t) => ({ min: t.min, percent: t.percent })),
    program_ids: teacher?.program_ids || [],
  }));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, val) => setV((x) => ({ ...x, [k]: val }));
  const setTier = (i, k, val) => set('tiers', v.tiers.map((t, j) => (j === i ? { ...t, [k]: val } : t)));
  const toggleProgram = (id) => set('program_ids', v.program_ids.includes(id) ? v.program_ids.filter((x) => x !== id) : [...v.program_ids, id]);

  async function save() {
    setBusy(true); setError('');
    try {
      const body = {
        name: v.name, email: v.email, active: v.active,
        commission_percent: v.commission_percent === '' ? null : Number(v.commission_percent),
        inscription_percent: v.inscription_percent === '' ? null : Number(v.inscription_percent),
        commission_tiers: v.tiers.map((t) => ({ min: Number(t.min), percent: Number(t.percent) })),
      };
      const d = isNew
        ? await api('/api/admin/catalog/teacher', { method: 'POST', json: body })
        : await api(`/api/admin/catalog/teacher/${teacher.id}`, { method: 'PATCH', json: body });
      const id = isNew ? d.item.id : teacher.id;
      const before = [...(teacher?.program_ids || [])].sort().join(',');
      if (isNew ? v.program_ids.length > 0 : before !== [...v.program_ids].sort().join(',')) {
        await api(`/api/admin/teachers/${id}/classes`, { method: 'POST', json: { program_ids: v.program_ids } });
      }
      onSaved(isNew ? 'Profe agregada.' : 'Cambios guardados.');
    } catch (e) { setError(e.message); setBusy(false); }
  }

  const [tab, setTab] = useState('datos');
  const title = isNew ? 'Agregar profe' : teacher.name;
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="drawer-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="drawer-panel" role="dialog" aria-modal="true" aria-label={title}>
        <div className="row between"><h2 style={{ margin: 0 }}>{title}</h2><button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Cerrar">✕</button></div>
        <Tabs value={tab} onChange={setTab} items={[['datos', 'Datos'], ['clases', 'Clases', v.program_ids.length], ['cobro', 'Cobro'], ...(isNew ? [] : [['acceso', 'Acceso']])]} />
        <Alert kind="bad">{error}</Alert>
        {tab === 'datos' && (
          <>
            <Field label="Nombre"><input type="text" value={v.name} onChange={(e) => set('name', e.target.value)} /></Field>
            <Field label="Email (opcional)" hint="Hace falta si le vas a dar acceso al panel de profes."><input type="email" value={v.email} onChange={(e) => set('email', e.target.value)} /></Field>
            <label className="check" style={{ marginBottom: '.9rem' }}><input type="checkbox" checked={v.active} onChange={(e) => set('active', e.target.checked)} /><span>Activa (si la desactivás deja de aparecer para asignarle clases nuevas)</span></label>
          </>
        )}
        {tab === 'clases' && (
          <Field label="Clases que da" hint="Las cuotas de esas clases se le liquidan a ella. Si una clase ya era de otra profe, pasa a esta (también sus alumnas con cuota sin pagar).">
            <div>
              {programs.length === 0 && <span className="muted small">Todavía no hay clases cargadas.</span>}
              {programs.map((p) => {
                const other = p.teacher_id && p.teacher_id !== teacher?.id ? p.teacher_name : null;
                return (
                  <label key={p.id} className="check" style={{ marginBottom: '.3rem' }}>
                    <input type="checkbox" checked={v.program_ids.includes(p.id)} onChange={() => toggleProgram(p.id)} />
                    <span>{p.name}{p.level_label ? ` · ${p.level_label}` : ''}{p.kind === 'competencia' ? ' (competencia)' : ''}{other ? <span className="muted small"> — hoy de {other}</span> : null}</span>
                  </label>
                );
              })}
            </div>
          </Field>
        )}
        {tab === 'cobro' && (
          <>
            <div className="grid2">
              <Field label="De la cuota (%)" hint="Porcentaje del valor de cada cuota paga de sus alumnas."><input type="number" min="0" max="100" step="0.01" value={v.commission_percent} onChange={(e) => set('commission_percent', e.target.value)} /></Field>
              <Field label="De la inscripción (%)" hint="En 0 la inscripción queda toda para la escuela."><input type="number" min="0" max="100" step="0.01" value={v.inscription_percent} onChange={(e) => set('inscription_percent', e.target.value)} /></Field>
            </div>
            <div className="field">
              <label>Porcentaje de la cuota según la cantidad de alumnas (opcional)</label>
              <span className="hint">Por ejemplo: “desde 16 alumnas, 60 %”. Se cuentan las alumnas con cuota paga en el mes. Sin tramos vale siempre el porcentaje de arriba.</span>
              {v.tiers.map((t, i) => (
                <div className="row" key={i} style={{ marginTop: '.4rem', gap: '.4rem' }}>
                  <span>Desde</span><input type="number" min="1" max="500" value={t.min} onChange={(e) => setTier(i, 'min', e.target.value)} style={{ width: '5rem' }} />
                  <span>alumnas cobra</span><input type="number" min="0" max="100" step="0.01" value={t.percent} onChange={(e) => setTier(i, 'percent', e.target.value)} style={{ width: '5rem' }} /><span>%</span>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => set('tiers', v.tiers.filter((_, j) => j !== i))}>Quitar</button>
                </div>
              ))}
              <div style={{ marginTop: '.5rem' }}><button type="button" className="btn btn-ghost btn-sm" onClick={() => set('tiers', [...v.tiers, { min: '', percent: '' }])}>+ Agregar tramo</button></div>
            </div>
          </>
        )}
        {tab === 'acceso' && !isNew && <Access teacher={teacher} onChanged={onReload} />}
        <div className="row" style={{ justifyContent: 'flex-end', marginTop: '1rem' }}>
          <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn btn-dark" onClick={save} disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </div>
    </div>
  );
}

export default function Profes() {
  const [data, setData] = useState(null);
  const [modal, setModal] = useState(null); // null | 'new' | teacher
  const [openId, setOpenId] = useState(null);
  const [toastEl, toast] = useToast();
  const [confirmEl, confirm] = useConfirm();
  const load = useCallback(() => api('/api/admin/teachers').then(setData), []);
  useEffect(() => { load(); }, [load]);
  if (!data) return <Spinner />;

  const teacherName = Object.fromEntries(data.teachers.map((t) => [t.id, t.name]));
  const programs = data.programs.map((p) => ({ ...p, teacher_name: teacherName[p.teacher_id] }));
  const programName = Object.fromEntries(data.programs.map((p) => [p.id, p.name]));
  const saved = (msg) => { setModal(null); toast(msg); load(); };

  async function toggle(t) {
    try { await api(`/api/admin/catalog/teacher/${t.id}`, { method: 'PATCH', json: { active: !t.active } }); toast(t.active ? 'Desactivada.' : 'Activada.'); load(); }
    catch (e) { toast(e.message, 'bad'); }
  }
  async function remove(t) {
    if (!(await confirm({ title: 'Quitar profe', text: `¿Quitar a ${t.name} definitivamente? Solo se puede si no tiene clases ni alumnas asignadas; si ya dio clases, desactivala en su lugar.`, okLabel: 'Quitar', danger: true }))) return;
    try { await api(`/api/admin/catalog/teacher/${t.id}`, { method: 'DELETE' }); toast('Profe quitada.'); load(); }
    catch (e) { toast(e.message, 'bad'); }
  }

  const missing = data.teachers.filter((t) => t.active && t.commission_percent === null && !(t.commission_tiers || []).length);
  return (
    <>
      <PageHead title="Profes" sub="Quién da cada clase y cuánto cobra de la cuota y de la inscripción">
        <button className="btn btn-primary" onClick={() => setModal('new')}>+ Agregar profe</button>
      </PageHead>
      {missing.length > 0 && <Alert kind="warn">Falta cargar el porcentaje de: {missing.map((t) => t.name).join(', ')}. Sin porcentaje no se calcula lo que le corresponde en la liquidación.</Alert>}
      {data.teachers.length === 0 && <div className="card"><Empty title="Todavía no hay profes">Agregá la primera con “+ Agregar profe”.</Empty></div>}
      {confirmEl}
      {data.teachers.length > 0 && (
        <div className="lst">
          <div className="lst-row lst-head hide-sm"><span>Profe</span><span>Clases</span><span>Alumnas</span><span>% de cuota</span><span /></div>
          {data.teachers.map((t) => {
            const isOpen = openId === t.id;
            const missingPct = t.commission_percent === null && !(t.commission_tiers || []).length;
            return (
              <div key={t.id} className={`lst-item${t.active ? '' : ' off'}`}>
                <div className="lst-row" role="button" tabIndex={0} aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? null : t.id)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setOpenId(isOpen ? null : t.id))}>
                  <div><strong>{t.name}</strong> {!t.active && <Badge>Inactiva</Badge>} {t.is_owner && <Badge kind="info">Dueña</Badge>}
                    <div className="muted small">{t.has_access ? 'Con acceso al panel' : 'Sin acceso'}{t.email ? ` · ${t.email}` : ''}</div></div>
                  <div className="hide-sm">{t.classes.length === 0 ? <span className="muted small">ninguna asignada</span> : t.classes.map((c) => <span key={c.id} className="chip" style={{ cursor: 'default' }}>{c.name}</span>)}</div>
                  <div className="small hide-sm">{t.students}</div>
                  <div className="small">{missingPct ? <Badge kind="warn">Falta cargar</Badge> : <Terms t={t} />}</div>
                  <div className="row" onClick={(e) => e.stopPropagation()}>
                    <button className="btn btn-ghost btn-sm" onClick={() => setModal(t)}>Editar</button>
                    <details className="menu"><summary aria-label="Más acciones">⋯</summary>
                      <div className="menu-pop" onClick={(e) => e.currentTarget.parentElement.removeAttribute('open')}>
                        <button onClick={() => toggle(t)}>{t.active ? 'Desactivar' : 'Activar'}</button>
                        <a className="btn-link" href="/admin/liquidacion" style={{ padding: '.55rem .75rem', color: 'var(--ink)', textDecoration: 'none', fontSize: '.9rem' }}>Ver su liquidación</a>
                        <button className="danger" onClick={() => remove(t)}>Quitar…</button>
                      </div>
                    </details>
                  </div>
                </div>
                {isOpen && (
                  <div className="lst-exp small">
                    <div><strong>Próxima clase:</strong> {t.next_class ? when(t.next_class) : <span className="muted">sin clases programadas</span>}</div>
                    <div><strong>Última clase:</strong> {t.last_class ? when(t.last_class) : <span className="muted">todavía no dio</span>}</div>
                    {t.classes.map((c) => (
                      <div key={c.id} style={{ marginTop: '.5rem' }}>
                        <strong>{c.name}</strong> <span className="muted">{[c.level_label, c.kind === 'competencia' ? 'Competencia' : null, c.active ? null : 'oculta'].filter(Boolean).join(' · ')}</span>
                        <ul style={{ margin: '.15rem 0 0', paddingLeft: '1.1rem' }}>
                          {c.groups.filter((g) => g.active).map((g) => <li key={g.id}>{[g.component && COMPONENT[g.component], g.label].filter(Boolean).join(' · ') || 'Horario único'} — {g.schedule} · <strong>{g.taken}/{g.capacity}</strong></li>)}
                          {c.groups.filter((g) => g.active).length === 0 && <li className="muted">sin grupos cargados</li>}
                        </ul>
                      </div>
                    ))}
                    <div style={{ marginTop: '.6rem' }}><Terms t={t} /></div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      <p className="muted small">Lo que le corresponde a cada profe cada mes se calcula en <a href="/admin/liquidacion">Liquidación a profes</a>.</p>
      {modal && <TeacherModal key={modal === 'new' ? 'new' : modal.id} teacher={modal === 'new' ? null : modal} programs={programs} onClose={() => setModal(null)} onSaved={saved} onReload={load} />}
      {toastEl}
    </>
  );
}
