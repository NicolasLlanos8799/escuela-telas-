'use client';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Empty, Field, Modal, PageHead, Pager, Spinner, Tabs, usePager, useConfirm, useToast, Select, DateInput } from '@/components/ui';
import { api } from '@/lib/clientApi';
import { formatMoney } from '@/lib/money';
import { DAY_SHORT } from '@/lib/dates';
import { SHIFT_LABELS } from '@/lib/competition';

const ORDER = [1, 2, 3, 4, 5, 6, 0];

/** Formulario genérico dentro de un modal: `fields` describe cada input. */
function TeacherAccess({ teacher, onChanged }) {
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
      <p className="muted small" style={{ margin: '.3rem 0' }}>La profe ve sus grupos, sus alumnas y si pagaron la cuota. No ve montos de otras profes ni puede cambiar nada.{teacher.has_access ? ' Ya tiene acceso.' : ''}</p>
      <div className="row">
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run('invite')}>{teacher.has_access ? 'Mandar enlace nuevo' : 'Darle acceso'}</button>
        {teacher.has_access && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => run('revoke')}>Quitar acceso</button>}
      </div>
      {msg?.kind === 'ok' && <p className="small" style={{ marginTop: '.5rem' }}>{msg.sent ? 'Le mandamos el enlace por email. ' : 'No pudimos mandar el email (¿Resend sin configurar?). '}Si hace falta, pasáselo vos: <input readOnly value={msg.link} onFocus={(e) => e.target.select()} style={{ width: '100%' }} /></p>}
      {msg && msg.kind !== 'ok' && <p className={`small ${msg.kind === 'bad' ? 'err' : ''}`} style={{ marginTop: '.5rem' }}>{msg.text}</p>}
    </div>
  );
}

function EditModal({ title, entity, item, base, fields, onClose, onSaved, extra }) {
  const [confirmEl, confirm] = useConfirm();
  const [v, setV] = useState(() => ({ ...base, ...item }));
  const [apply, setApply] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k, val) => setV((x) => ({ ...x, [k]: val }));

  async function save() {
    setBusy(true); setError('');
    const GROUP_KEYS = ['g_label', 'days', 'start_time', 'end_time', 'capacity', 'monthly_fee']; // del primer grupo, no de la clase
    const body = Object.fromEntries(fields.filter((f) => f.type !== 'info' && f.type !== 'group-caps' && !(entity === 'program' && GROUP_KEYS.includes(f.key))).map((f) => [f.key, v[f.key]]));
    try {
      if (fields.some((f) => f.key === 'discipline_id') && !v.discipline_id) throw new Error('Elegí la disciplina. Si falta, creala en Disciplinas.');
      const path = item?.id ? `/api/admin/catalog/${entity}/${item.id}` : `/api/admin/catalog/${entity}`;
      const firstGroup = entity === 'program' && !item?.id && v.kind !== 'competencia';
      if (firstGroup && (!v.days?.length || !v.start_time || !v.end_time || !(Number(v.capacity) >= 1))) throw new Error('Cargá el primer grupo: días, horario y cupo.');
      const d = await api(path, { method: item?.id ? 'PATCH' : 'POST', json: { ...base, ...body, ...(apply ? { apply_to_existing: true } : {}) } });
      if (entity === 'program' && item?.id && v.gedit) {
        for (const g of item.groups || []) {
          const e = v.gedit[g.id];
          if (!e) continue;
          const patch = {};
          const n = Number(e.capacity);
          if (n !== g.capacity) {
            if (!(n >= 1) || n < g.taken) throw new Error(`El cupo de ${g.label || 'este grupo'} no puede ser menor que sus ${g.taken} alumnas inscriptas.`);
            patch.capacity = n;
          }
          if ((e.label || '') !== (g.label || '')) patch.label = e.label || '';
          const gd = [...(g.days || [])].sort().join(); const ed = [...(e.days || [])].sort().join();
          if (gd !== ed) { if (!e.days?.length) throw new Error('Elegí al menos un día en cada grupo.'); patch.days = e.days; }
          if (e.start_time !== String(g.start_time).slice(0, 5)) patch.start_time = e.start_time;
          if (e.end_time !== String(g.end_time).slice(0, 5)) patch.end_time = e.end_time;
          if (Object.keys(patch).length) await api(`/api/admin/catalog/group/${g.id}`, { method: 'PATCH', json: patch });
        }
      }
      if (firstGroup) {
        try {
          await api('/api/admin/catalog/group', { method: 'POST', json: { program_id: d.item.id, label: v.g_label || '', days: v.days, start_time: v.start_time, end_time: v.end_time, capacity: Number(v.capacity), monthly_fee: Number(v.monthly_fee || 0), active: true } });
        } catch (ge) { throw new Error(`La clase se creó, pero el grupo no: ${ge.message}. Cargalo con “+ Grupo”.`); }
      }
      onSaved(d.updatedEnrollments ? `Guardado. Se actualizó la cuota de ${d.updatedEnrollments} inscripci${d.updatedEnrollments > 1 ? 'ones' : 'ón'}.` : 'Guardado.');
    } catch (e) {
      setError(e.message); setBusy(false);
      // El formulario es largo: que el aviso no quede fuera de la vista
      setTimeout(() => document.querySelector('.modal .alert.bad')?.scrollIntoView({ block: 'nearest' }), 0);
    }
  }
  async function remove() {
    if (!(await confirm({ title: 'Borrar', text: '¿Borrar definitivamente? No se puede deshacer.', okLabel: 'Borrar', danger: true }))) return;
    try { await api(`/api/admin/catalog/${entity}/${item.id}`, { method: 'DELETE' }); onSaved('Borrado.'); } catch (e) { setError(e.message); }
  }

  return (
    <Modal title={title} onClose={onClose}>
      {confirmEl}
      <Alert kind="bad">{error}</Alert>
      {entity === 'teacher' && item?.id && <TeacherAccess teacher={item} onChanged={() => extra.reload?.()} />}
      {fields.filter((f) => !f.showIf || f.showIf(v)).map((f) => {
        if (f.type === 'days') {
          return <Field key={f.key} label={f.label}><div className="row">{ORDER.map((d) => <label key={d} className="chip" style={{ cursor: 'pointer', background: v.days?.includes(d) ? 'var(--plum)' : '#fff', color: v.days?.includes(d) ? '#fff' : undefined }}><input type="checkbox" hidden checked={!!v.days?.includes(d)} onChange={(e) => set('days', e.target.checked ? [...(v.days || []), d] : v.days.filter((x) => x !== d))} />{DAY_SHORT[d]}</label>)}</div></Field>;
        }
        if (f.type === 'info') return <p key={f.key} className="small" style={{ background: 'var(--info-soft)', color: 'var(--info)', padding: '.6rem .8rem', borderRadius: 8, margin: '0 0 .9rem' }}>{f.label}</p>;
        if (f.type === 'group-caps') {
          const cur = (g) => v.gedit?.[g.id] || { label: g.label || '', days: g.days || [], start_time: String(g.start_time).slice(0, 5), end_time: String(g.end_time).slice(0, 5), capacity: g.capacity };
          const upd = (g, k, val) => set('gedit', { ...(v.gedit || {}), [g.id]: { ...cur(g), [k]: val } });
          return (
            <Field key={f.key} label={f.label} hint="Podés cambiar nombre, días, horario y cupo de cada grupo. El cupo no puede ser menor que las alumnas ya inscriptas.">
              {(item?.groups || []).map((g) => {
                const e = cur(g);
                return (
                  <div key={g.id} style={{ padding: '.6rem 0', borderTop: '1px solid var(--line)' }}>
                    <div className="small" style={{ marginBottom: '.3rem' }}><strong>{[g.component && extra.components?.[g.component], g.label].filter(Boolean).join(' · ') || 'Horario único'}</strong> <span className="muted">{g.taken} inscriptas</span></div>
                    <input placeholder="Nombre del grupo (opcional)" value={e.label} onChange={(ev) => upd(g, 'label', ev.target.value)} style={{ marginBottom: '.4rem' }} />
                    <div className="row" style={{ marginBottom: '.4rem' }}>{ORDER.map((d) => <label key={d} className="chip" style={{ cursor: 'pointer', background: e.days.includes(d) ? 'var(--plum)' : '#fff', color: e.days.includes(d) ? '#fff' : undefined }}><input type="checkbox" hidden checked={e.days.includes(d)} onChange={(ev) => upd(g, 'days', ev.target.checked ? [...e.days, d] : e.days.filter((x) => x !== d))} />{DAY_SHORT[d]}</label>)}</div>
                    <div className="row">
                      <input type="time" value={e.start_time} onChange={(ev) => upd(g, 'start_time', ev.target.value)} style={{ width: 120 }} />
                      <input type="time" value={e.end_time} onChange={(ev) => upd(g, 'end_time', ev.target.value)} style={{ width: 120 }} />
                      <input type="number" min={Math.max(1, g.taken)} max="200" title="Cupo" style={{ width: 90 }} value={e.capacity} onChange={(ev) => upd(g, 'capacity', ev.target.value)} />
                    </div>
                  </div>
                );
              })}
            </Field>
          );
        }
        if (f.type === 'bool') return <label key={f.key} className="check" style={{ marginBottom: '.9rem' }}><input type="checkbox" checked={!!v[f.key]} onChange={(e) => set(f.key, e.target.checked)} /><span>{f.label}</span></label>;
        if (f.type === 'select') return <Field key={f.key} label={f.label}><Select value={v[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)}>{f.options.map(([val, l]) => <option key={val} value={val}>{l}</option>)}</Select></Field>;
        if (f.type === 'textarea') return <Field key={f.key} label={f.label} hint={f.hint}><textarea value={v[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} /></Field>;
        if (f.type === 'plan-items') {
          return (
            <Field key={f.key} label={f.label} hint="Marcá qué incluye el plan. La alumna recibe, en el turno que elija (tarde o noche), todos los horarios de estos componentes.">
              {extra.components && Object.entries(extra.components).map(([comp, label]) => {
                const on = (v.items || []).some((i) => i.component === comp);
                return (
                  <label className="check" key={comp} style={{ padding: '.2rem 0' }}>
                    <input type="checkbox" checked={on} onChange={(e) => { const rest = (v.items || []).filter((i) => i.component !== comp); set('items', e.target.checked ? [...rest, { component: comp, count: 1 }] : rest); }} />
                    <span>{label}</span>
                  </label>
                );
              })}
            </Field>
          );
        }
        if (f.type === 'date') return <Field key={f.key} label={f.label} hint={f.hint}><DateInput min={f.min} value={v[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} /></Field>;
        return <Field key={f.key} label={f.label} hint={f.hint}><input type={f.type || 'text'} min={f.min} step={f.step} value={v[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} /></Field>;
      })}
      {item?.id && 'monthly_fee' in v && (entity === 'group' || entity === 'plan') && (
        <label className="check" style={{ marginBottom: '.9rem' }}><input type="checkbox" checked={apply} onChange={(e) => setApply(e.target.checked)} />
          <span>Si cambié el precio: aplicarlo también a las alumnas ya inscriptas y a sus cuotas impagas de este mes en adelante.</span></label>
      )}
      <div className="row between">
        {item?.id ? <button className="btn btn-danger btn-sm" onClick={remove}>Borrar</button> : <span />}
        <div className="row"><button className="btn btn-ghost" onClick={onClose}>Cancelar</button><button className="btn btn-dark" onClick={save} disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button></div>
      </div>
    </Modal>
  );
}

/** Competencia del año regular: sólo dos grupos (Grupo 1 · turno tarde y Grupo 2 · turno noche); cada uno junta todos sus horarios. */
function ShiftGroupsTable({ p, cat, open, toggleActive }) {
  const edit = (g) => open('group', { ...g, start_time: String(g.start_time).slice(0, 5), end_time: String(g.end_time).slice(0, 5) }, {}, p);
  return (
    <div className="item-body">
      <div className="table-wrap cards">
        <table className="t cards"><thead><tr><th>Grupo</th><th>Horarios</th><th className="num">Alumnas (inscriptas / máx.)</th></tr></thead>
          <tbody>
            {Object.entries(SHIFT_LABELS).map(([key, label]) => {
              const gs = p.groups.filter((g) => g.shift === key);
              if (!gs.length) return null;
              // toda alumna de un turno tiene el armado de secuencia, así que su cupo es el de ese horario (el mayor de los del turno)
              const taken = Math.max(...gs.map((g) => g.taken));
              const cap = Math.min(...gs.map((g) => g.capacity));
              return (
                <tr key={key}>
                  <td data-l="Grupo"><strong>{label.split(' · ')[0]}</strong><div className="muted small">{label.split(' · ')[1]}</div></td>
                  <td data-l="Horarios">
                    {gs.map((g) => (
                      <div key={g.id} className="row between" style={{ gap: '.6rem', opacity: g.active ? 1 : .55, padding: '.15rem 0' }}>
                        <span><strong>{cat.components[g.component] || '—'}</strong> · {g.schedule}{!g.active && <> <Badge>Inactivo</Badge></>}</span>
                        <span className="row"><button className="btn btn-quiet btn-sm" onClick={() => edit(g)}>Editar</button><button className="btn btn-quiet btn-sm" onClick={() => toggleActive('group', g)}>{g.active ? 'Desactivar' : 'Activar'}</button></span>
                      </div>
                    ))}
                  </td>
                  <td className="num" data-l="Cupo"><span style={{ color: taken >= cap ? 'var(--bad)' : undefined, fontWeight: 700 }}>{taken}</span>/{cap}{taken >= cap && <> <Badge kind="bad">Completo</Badge></>}</td>
                </tr>
              );
            })}
          </tbody></table>
      </div>
    </div>
  );
}

/** Pretemporada: un grupo por plan (Grupo 1 = Competencia, Grupo 2 = Competencia + técnica), cada uno con los horarios que incluye. */
function PlanGroupsTable({ p, open, toggleActive }) {
  const edit = (g) => open('group', { ...g, start_time: String(g.start_time).slice(0, 5), end_time: String(g.end_time).slice(0, 5) }, {}, p);
  const plans = p.plans.filter((pl) => pl.active);
  return (
    <div className="item-body">
      <div className="table-wrap cards">
        <table className="t cards"><thead><tr><th>Grupo</th><th>Horarios</th></tr></thead>
          <tbody>
            {plans.map((pl, i) => {
              const gs = p.groups.filter((g) => pl.items.some((it) => it.component === g.component));
              return (
                <tr key={pl.id}>
                  <td data-l="Grupo"><strong>Grupo {i + 1}</strong><div className="muted small">{pl.name.split(':').pop().trim()}</div></td>
                  <td data-l="Horarios">
                    {gs.length === 0 && <span className="muted small">Sin horarios cargados.</span>}
                    {gs.map((g) => (
                      <div key={g.id} className="row between" style={{ gap: '.6rem', opacity: g.active ? 1 : .55, padding: '.15rem 0' }}>
                        <span><strong>{g.label || '—'}</strong> · {g.schedule} <span className="muted small">{g.taken}/{g.capacity}</span>{!g.active && <> <Badge>Inactivo</Badge></>}</span>
                        <span className="row"><button className="btn btn-quiet btn-sm" onClick={() => edit(g)}>Editar</button><button className="btn btn-quiet btn-sm" onClick={() => toggleActive('group', g)}>{g.active ? 'Desactivar' : 'Activar'}</button></span>
                      </div>
                    ))}
                  </td>
                </tr>
              );
            })}
          </tbody></table>
      </div>
    </div>
  );
}

function GroupsTable({ p, cat, open, toggleActive }) {
  const pager = usePager(p.groups, 10);
  if (p.kind === 'competencia' && !p.groups.some((g) => g.shift) && p.plans.some((pl) => pl.active)) return <PlanGroupsTable p={p} open={open} toggleActive={toggleActive} />;
  if (p.kind === 'competencia' && p.groups.some((g) => g.shift)) return <ShiftGroupsTable p={p} cat={cat} open={open} toggleActive={toggleActive} />;
  return (
    <div className="item-body">
      <div className="table-wrap cards">
        <table className="t cards"><thead><tr><th>Grupo</th><th>Horario</th><th className="num">Alumnas (inscriptas / máx.)</th>{p.kind === 'regular' && <th className="num">Cuota</th>}<th></th></tr></thead>
          <tbody>
            {p.groups.length === 0 && <tr><td colSpan={5} className="muted">Sin grupos todavía. Sumá el primero con “+ Grupo”.</td></tr>}
            {pager.rows.map((g) => (
              <tr key={g.id} style={{ opacity: g.active ? 1 : .55 }}>
                <td data-l="Grupo"><strong>{g.label || '—'}</strong>{!g.active && <> <Badge>Inactivo</Badge></>}{p.kind === 'competencia' && g.component && <div className="muted small">{[cat.components[g.component], g.shift && SHIFT_LABELS[g.shift]].filter(Boolean).join(' · ')}</div>}</td>
                <td data-l="Horario">{g.schedule}</td>
                <td className="num" data-l="Cupo"><span style={{ color: g.full ? 'var(--bad)' : undefined, fontWeight: 700 }}>{g.taken}</span>/{g.capacity}{g.full && <> <Badge kind="bad">Completo</Badge></>}</td>
                {p.kind === 'regular' && <td className="num" data-l="Cuota">{g.monthly_fee > 0 ? formatMoney(g.monthly_fee) : <span className="badge warn">Sin precio</span>}</td>}
                <td className="num act"><div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn btn-quiet btn-sm" onClick={() => open('group', { ...g, start_time: String(g.start_time).slice(0, 5), end_time: String(g.end_time).slice(0, 5) }, {}, p)}>Editar</button><button className="btn btn-quiet btn-sm" onClick={() => toggleActive('group', g)}>{g.active ? 'Desactivar' : 'Activar'}</button></div></td>
              </tr>
            ))}
          </tbody></table>
      </div>
      <Pager pager={pager} />
    </div>
  );
}

export default function Grupos() {
  const [cat, setCat] = useState(null);
  const [modal, setModal] = useState(null);
  const [area, setArea] = useState('general'); // 'general' (clases comunes) | 'competencia'
  const [season, setSeason] = useState('verano'); // primero el verano (ene–feb); 'regular' = mar–dic
  const [q, setQ] = useState('');
  const [toastEl, toast] = useToast();
  const [confirmEl, confirm] = useConfirm();
  const load = useCallback(() => api('/api/admin/catalog').then(setCat), []);
  useEffect(() => { load(); }, [load]);
  if (!cat) return <Spinner />;

  // Activar / desactivar sin abrir el formulario
  async function toggleActive(entity, item) {
    try {
      await api(`/api/admin/catalog/${entity}/${item.id}`, { method: 'PATCH', json: { active: !item.active } });
      toast(item.active ? 'Desactivado: ya no aparece para inscribirse.' : 'Activado: ya aparece para inscribirse.');
      load();
    } catch (e) { toast(e.message, 'bad'); }
  }
  async function removeItem(entity, item, what) {
    if (!(await confirm({ title: `Eliminar ${what}`, text: `¿Eliminar "${item.name || what}" definitivamente? No se puede deshacer. Si ya tiene inscripciones no se puede eliminar: en ese caso desactivalo.`, okLabel: 'Eliminar', danger: true }))) return;
    try { await api(`/api/admin/catalog/${entity}/${item.id}`, { method: 'DELETE' }); toast('Eliminado.'); load(); } catch (e) { toast(e.message, 'bad'); }
  }

  const teacherOpts = [['', 'Sin profe'], ...cat.teachers.filter((t) => t.active).map((t) => [t.id, t.name])];
  const saved = (msg) => { setModal(null); toast(msg); load(); };

  const FIELDS = {
    teacher: [{ key: 'name', label: 'Nombre' }, { key: 'email', label: 'Email (opcional)', type: 'email' }, { key: 'commission_percent', label: 'Porcentaje de la cuota (%)', type: 'number', min: 0, step: '0.01', hint: 'Del valor de cada cuota paga de sus alumnas. Si tiene tramos por cantidad de alumnas, se editan en Profes.' }, { key: 'inscription_percent', label: 'Porcentaje de la inscripción (%)', type: 'number', min: 0, step: '0.01', hint: 'De la inscripción que paga cada alumna nueva. En 0 queda toda para la escuela.' }, { key: 'active', label: 'Activa', type: 'bool' }],
    program: (p, isNew) => [
      ...(cat.disciplines ? [{ key: 'discipline_id', label: 'Disciplina', type: 'select', options: [['', 'Elegí la disciplina…'], ...cat.disciplines.map((d) => [d.id, d.title])] }] : []),
      { key: 'name', label: 'Nombre de la clase', hint: 'Ej.: Tela infantil' }, { key: 'level_label', label: 'Nivel', hint: 'Ej.: Multinivel' },
      { key: 'teacher_id', label: 'Profe', type: 'select', options: teacherOpts },
      { key: 'kind', label: 'Tipo', type: 'select', options: [['regular', 'Clase regular (cuota por grupo)'], ['competencia', 'Competencia (cuota por plan)']] },
      { key: 'description', label: 'Descripción (opcional)', type: 'textarea' },
      { key: 'min_age', label: 'Edad mínima (opcional)', type: 'number', min: 0 }, { key: 'max_age', label: 'Edad máxima (opcional)', type: 'number', min: 0 },
      { key: 'starts_on', label: 'Empieza (curso de temporada)', type: 'date', hint: 'Solo para cursos que no son del año completo, como verano. Las cuotas se generan únicamente entre estas fechas.' }, { key: 'ends_on', label: 'Termina', type: 'date' },
      { key: 'enrollment_opens_on', label: 'La inscripción abre el (opcional)', type: 'date', hint: 'Hasta esa fecha la clase se muestra en la web apagada, con el aviso de cuándo abre, y nadie puede inscribirse. Vacío = ya está abierta.' },
      { key: 'single_class_fee', label: 'Valor de clase suelta ($)', type: 'number', min: 0, step: '0.01', showIf: (v) => v.kind !== 'competencia', hint: 'Lo que paga una persona por una sola clase, sin inscribirse por mes. Se le suma la inscripción si es nueva o pasaron 2 meses sin clases. Dejalo en 0 si no se ofrece clase suelta.' },
      { key: 'enrollment_fee', label: 'Inscripción, pago único ($)', type: 'number', min: 0, step: '0.01', hint: 'Se suma a la primera cuota. Dejalo en 0 si no se cobra.' },
      { key: 'active', label: 'Visible para inscribirse', type: 'bool' },
      ...(!isNew && p?.groups?.length ? [{ key: 'caps', type: 'group-caps', label: 'Grupos: días, horario y cupo' }] : []),
      ...(isNew ? [
        { key: 'g_info', type: 'info', showIf: (v) => v.kind !== 'competencia', label: 'Primer grupo de la clase: acá se cargan el horario, el cupo y la cuota mensual. Si la clase tiene más horarios, después los sumás con “+ Grupo”.' },
        { key: 'g_info2', type: 'info', showIf: (v) => v.kind === 'competencia', label: 'En competencia el precio está en cada plan: después de crearla sumá sus horarios (indicando si son del Grupo 1 (turno tarde) o del Grupo 2 (turno noche)) y sus planes.' },
        { key: 'g_label', label: 'Nombre del grupo', showIf: (v) => v.kind !== 'competencia', hint: 'Ej.: Grupo 1 (vacío si hay uno solo)' },
        { key: 'days', label: 'Días', type: 'days', showIf: (v) => v.kind !== 'competencia' },
        { key: 'start_time', label: 'Desde', type: 'time', showIf: (v) => v.kind !== 'competencia' }, { key: 'end_time', label: 'Hasta', type: 'time', showIf: (v) => v.kind !== 'competencia' },
        { key: 'capacity', label: 'Cantidad máxima de alumnas', type: 'number', min: 1, showIf: (v) => v.kind !== 'competencia' },
        { key: 'monthly_fee', label: 'Cuota mensual ($)', type: 'number', min: 0, step: '0.01', showIf: (v) => v.kind !== 'competencia' },
      ] : []),
    ],
    group: (p) => [
      { key: 'label', label: 'Nombre del grupo', hint: 'Ej.: Grupo 1 (vacío si hay uno solo)' },
      { key: 'days', label: 'Días', type: 'days' },
      { key: 'start_time', label: 'Desde', type: 'time' }, { key: 'end_time', label: 'Hasta', type: 'time' },
      { key: 'capacity', label: 'Cantidad máxima de alumnas', type: 'number', min: 1 },
      ...(p.kind === 'competencia'
        ? [
            { key: 'shift', label: 'Grupo / turno', type: 'select', options: [['', '—'], ...Object.entries(SHIFT_LABELS)] },
            { key: 'component', label: 'Componente', type: 'select', options: [['', '—'], ...Object.entries(cat.components)] },
          ]
        : [{ key: 'monthly_fee', label: 'Cuota mensual ($)', type: 'number', min: 0, step: '0.01' }]),
      { key: 'active', label: 'Activo', type: 'bool' },
    ],
    plan: [
      { key: 'name', label: 'Nombre', hint: 'Ej.: Premium' }, { key: 'monthly_fee', label: 'Cuota mensual ($)', type: 'number', min: 0, step: '0.01' },
      { key: 'items', label: 'Qué incluye', type: 'plan-items' }, { key: 'all_shifts', label: 'Plan libre: acceso a los horarios de los dos grupos (la alumna no elige turno ni ocupa cupo)', type: 'bool' }, { key: 'description', label: 'Descripción (se muestra al inscribirse)', type: 'textarea' }, { key: 'active', label: 'Activo', type: 'bool' },
    ],
  };

  const isSeasonal = (p) => Boolean(p.starts_on);
  const inArea = (p) => (area === 'competencia') === (p.kind === 'competencia');
  const disciplines = cat.disciplines || [];
  const disciplineName = (p) => disciplines.find((d) => d.id === p.discipline_id)?.title;
  const norm = (x) => String(x ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const nq = norm(q.trim());
  const matches = (p) => !nq || norm([disciplineName(p), p.name, p.level_label, p.teacher_name, ...p.groups.flatMap((g) => [g.label, g.schedule])].join(' ')).includes(nq);
  const areaPrograms = cat.programs.filter(inArea).filter(matches);
  const regulars = areaPrograms.filter((p) => !isSeasonal(p));
  const seasonals = areaPrograms.filter(isSeasonal);
  const countArea = (a) => cat.programs.filter(matches).filter((p) => (a === 'competencia') === (p.kind === 'competencia')).length;
  const comp = area === 'competencia';
  const seasonName = season === 'verano' ? (comp ? 'Pretemporada' : 'Verano') : (comp ? 'Competencia del año regular' : 'Clases del año regular');
  const shown = season === 'verano' ? seasonals : regulars;
  const nowD = new Date();
  const summerYear = nowD.getMonth() >= 2 ? nowD.getFullYear() + 1 : nowD.getFullYear(); // desde marzo, el próximo verano es el del año siguiente
  const nextSummer = { from: `${summerYear}-01-01`, to: `${summerYear}-02-${summerYear % 4 === 0 && (summerYear % 100 !== 0 || summerYear % 400 === 0) ? 29 : 28}` };
  // Las clases se listan bajo su disciplina, en el orden de la web
  const sections = [...disciplines, { id: null, title: 'Sin disciplina' }]
    .map((d) => ({ ...d, programs: shown.filter((p) => (p.discipline_id ?? null) === d.id) }))
    .filter((d) => d.programs.length);
  const open = (entity, item, base = {}, program) => setModal({ entity, item, base, program });
  const m = modal;
  const fieldsFor = m && (typeof FIELDS[m.entity] === 'function' ? FIELDS[m.entity](m.program, !m.item?.id) : FIELDS[m.entity]);
  const titles = { teacher: 'Profe', program: 'Clase', group: 'Grupo', plan: 'Plan' };

  return (
    <>
      <PageHead title="Clases y grupos" sub={`Año ${cat.year} · qué se dicta, en qué horarios y a qué precio`} />

      <div className="card flat" style={{ margin: '0 0 .6rem' }}><Field label="Buscar clase o grupo"><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Disciplina, clase, profe, grupo o día/horario" /></Field></div>
      <div style={{ margin: '0 0 .2rem' }}>
        <Tabs value={area} onChange={setArea} items={[['general', 'Clases generales', countArea('general')], ['competencia', 'Competencia', countArea('competencia')]]} />
      </div>
      <div>
        <Tabs value={season} onChange={setSeason} items={[['verano', comp ? 'Pretemporada (enero y febrero)' : 'Verano (enero y febrero)', seasonals.length], ['regular', comp ? 'Competencia año regular (marzo a diciembre)' : 'Año regular (marzo a diciembre)', regulars.length]]} />
      </div>
      <div className="sec-head" style={{ marginTop: '.4rem' }}>
        <div>
          <h2>{comp ? '' : ''} {seasonName}</h2>
          <p className="muted small" style={{ margin: '.2rem 0 0' }}>{(season === 'verano' ? 'Con fechas propias (enero y febrero): las cuotas se generan solo entre su fecha de inicio y de fin, y tienen su propia inscripción. ' : 'Durante marzo a diciembre, con las cuotas mensuales de siempre. ') + (comp ? 'En competencia la cuota se cobra por plan.' : 'Cada clase tiene su cuota por grupo.')}</p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => open('program', null, { kind: comp ? 'competencia' : 'regular', active: true, ...(season === 'verano' ? { starts_on: nextSummer.from, ends_on: nextSummer.to } : {}) })}>+ {comp ? 'Nueva competencia' : 'Nueva clase'}</button>
      </div>
      {shown.length === 0 && <div className="card"><Empty title={`Todavía no hay nada en “${seasonName}”`}>{`Creá lo primero con el botón de arriba${season === 'verano' ? ': ya viene con las fechas de enero y febrero' : ''}.`}</Empty></div>}

      {sections.map((section) => (<Fragment key={section.id ?? 'none'}>
      {cat.disciplines && <h3 style={{ margin: '1.2rem 0 .5rem' }}>{section.title}</h3>}
      {section.programs.map((p) => (
        <div className={`item${p.active ? '' : ' off'}`} key={p.id}>
          <div className="item-head">
            <div><h3>{p.name} {!p.active && <Badge>Desactivada</Badge>} {p.kind === 'competencia' && <Badge kind="info">Competencia</Badge>}</h3>
              <div className="muted small">{[p.level_label, p.teacher_name ? `Prof. ${p.teacher_name}` : 'Sin profe asignada'].filter(Boolean).join(' · ')}</div>
              <div className="facts">
                {p.kind === 'regular' && (() => { const f = [...new Set(p.groups.filter((g) => g.active).map((g) => g.monthly_fee))].sort((a, b) => a - b); return <><span><b>Cuota mensual:</b> {f.length === 0 || f[f.length - 1] === 0 ? <span className="badge warn">Sin precio (cargalo en el grupo)</span> : f.length === 1 ? formatMoney(f[0]) : `${formatMoney(f[0])} a ${formatMoney(f[f.length - 1])}`}</span></>; })()}
                <span><b>Inscripción:</b> {Number(p.enrollment_fee) > 0 ? `${formatMoney(p.enrollment_fee)} (pago único)` : 'sin cargo propio'}</span> <span><b>Grupos:</b> {p.groups.filter((g) => g.active).length}</span>{p.kind === 'regular' && <> <span><b>Clase suelta:</b> {Number(p.single_class_fee) > 0 ? formatMoney(p.single_class_fee) : 'no se ofrece'}</span></>}
              </div>
              {p.enrollment_open === false && <div className="small" style={{ marginTop: '.2rem' }}><Badge kind="warn">Inscripción cerrada</Badge> abre el {p.enrollment_opens_on.slice(8, 10)}/{p.enrollment_opens_on.slice(5, 7)}/{p.enrollment_opens_on.slice(0, 4)}</div>}
              {p.starts_on && <div className="small" style={{ marginTop: '.2rem' }}><Badge kind="info">Temporada</Badge> {p.starts_on.slice(8, 10)}/{p.starts_on.slice(5, 7)} al {(p.ends_on || p.starts_on).slice(8, 10)}/{(p.ends_on || p.starts_on).slice(5, 7)}{Number(p.enrollment_fee) > 0 ? ` · inscripción ${formatMoney(p.enrollment_fee)}` : ''}</div>}</div>
            <div className="item-actions"><button className="btn btn-ghost btn-sm" onClick={() => open('program', p, {}, p)}>Editar</button><button className="btn btn-ghost btn-sm" onClick={() => toggleActive('program', p)}>{p.active ? 'Desactivar' : 'Activar'}</button><button className="btn btn-primary btn-sm" onClick={() => open('group', null, { program_id: p.id, days: [1, 3], capacity: 12, monthly_fee: 0, active: true }, p)}>+ Grupo</button></div>
          </div>

          <GroupsTable p={p} cat={cat} open={open} toggleActive={toggleActive} />

          {p.kind === 'competencia' && (
            <div className="item-foot">
              <div className="row between">
                <h3 style={{ margin: 0 }}>Planes</h3>
                <button className="btn btn-ghost btn-sm" onClick={() => open('plan', null, { program_id: p.id, items: [], monthly_fee: 0, active: true }, p)}>+ Nuevo plan</button>
              </div>
              {p.plans.length === 0 && <p className="muted small">Todavía no hay planes. Creá el primero con “+ Nuevo plan”.</p>}
              {p.plans.map((pl) => (
                <div className="row between" key={pl.id} style={{ padding: '.6rem 0', borderTop: '1px solid var(--line)', opacity: pl.active ? 1 : .6, alignItems: 'flex-start' }}>
                  <div><strong>{pl.name}</strong> {!pl.active && <Badge>Inactivo</Badge>} — {pl.monthly_fee > 0 ? formatMoney(pl.monthly_fee) : <span className="badge warn">Sin precio</span>}
                    <div className="muted small">{pl.items.map((i) => cat.components[i.component]).join(' · ')}{pl.all_shifts ? ' · acceso a ambos grupos' : ''}</div></div>
                  <div className="row">
                    <button className="btn btn-ghost btn-sm" onClick={() => open('plan', pl, {}, p)}>Editar</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => toggleActive('plan', pl)}>{pl.active ? 'Desactivar' : 'Activar'}</button>
                    <button className="btn btn-quiet danger btn-sm" onClick={() => removeItem('plan', pl, 'plan')}>Eliminar</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
      </Fragment>))}

      {confirmEl}
      {m && <EditModal key={`${m.entity}-${m.item?.id || 'new'}`} title={`${m.item?.id ? 'Editar' : 'Nuevo'} ${titles[m.entity].toLowerCase()}`} entity={m.entity} item={m.item} base={m.base} fields={fieldsFor} extra={{ components: cat.components, reload: load }} onClose={() => setModal(null)} onSaved={saved} />}
      {toastEl}
    </>
  );
}
