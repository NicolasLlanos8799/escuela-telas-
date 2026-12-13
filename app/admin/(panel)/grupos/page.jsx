'use client';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Badge, Empty, Field, Modal, PageHead, Spinner, Tabs, useConfirm, useToast } from '@/components/ui';
import { api } from '@/lib/clientApi';
import { formatMoney } from '@/lib/money';
import { DAY_SHORT } from '@/lib/dates';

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
      const path = item?.id ? `/api/admin/catalog/${entity}/${item.id}` : `/api/admin/catalog/${entity}`;
      const firstGroup = entity === 'program' && !item?.id && v.kind !== 'competencia';
      if (firstGroup && (!v.days?.length || !v.start_time || !v.end_time || !(Number(v.capacity) >= 1))) throw new Error('Cargá el primer grupo: días, horario y cupo.');
      const d = await api(path, { method: item?.id ? 'PATCH' : 'POST', json: { ...base, ...body, ...(apply ? { apply_to_existing: true } : {}) } });
      if (entity === 'program' && item?.id && v.caps) {
        for (const g of item.groups || []) {
          const n = Number(v.caps[g.id]);
          if (v.caps[g.id] !== undefined && n !== g.capacity) {
            if (!(n >= 1) || n < g.taken) throw new Error(`El cupo de ${g.label || 'este grupo'} no puede ser menor que sus ${g.taken} alumnas inscriptas.`);
            await api(`/api/admin/catalog/group/${g.id}`, { method: 'PATCH', json: { capacity: n } });
          }
        }
      }
      if (firstGroup) {
        try {
          await api('/api/admin/catalog/group', { method: 'POST', json: { program_id: d.item.id, label: v.g_label || '', days: v.days, start_time: v.start_time, end_time: v.end_time, capacity: Number(v.capacity), monthly_fee: Number(v.monthly_fee || 0), active: true } });
        } catch (ge) { throw new Error(`La clase se creó, pero el grupo no: ${ge.message}. Cargalo con “+ Grupo”.`); }
      }
      onSaved(d.updatedEnrollments ? `Guardado. Se actualizó la cuota de ${d.updatedEnrollments} inscripci${d.updatedEnrollments > 1 ? 'ones' : 'ón'}.` : 'Guardado.');
    } catch (e) { setError(e.message); setBusy(false); }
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
          return (
            <Field key={f.key} label={f.label} hint="Cuántas alumnas como máximo entran en cada grupo. No puede ser menor que las que ya están inscriptas.">
              {(item?.groups || []).map((g) => (
                <div className="row between" key={g.id} style={{ padding: '.25rem 0' }}>
                  <span className="small"><strong>{[g.component && extra.components?.[g.component], g.label].filter(Boolean).join(' · ') || 'Horario único'}</strong> <span className="muted">{g.schedule} · {g.taken} inscriptas</span></span>
                  <input type="number" min={Math.max(1, g.taken)} max="200" style={{ width: 90 }} value={v.caps?.[g.id] ?? g.capacity} onChange={(e) => set('caps', { ...(v.caps || {}), [g.id]: e.target.value })} />
                </div>
              ))}
            </Field>
          );
        }
        if (f.type === 'bool') return <label key={f.key} className="check" style={{ marginBottom: '.9rem' }}><input type="checkbox" checked={!!v[f.key]} onChange={(e) => set(f.key, e.target.checked)} /><span>{f.label}</span></label>;
        if (f.type === 'select') return <Field key={f.key} label={f.label}><select value={v[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)}>{f.options.map(([val, l]) => <option key={val} value={val}>{l}</option>)}</select></Field>;
        if (f.type === 'textarea') return <Field key={f.key} label={f.label} hint={f.hint}><textarea value={v[f.key] ?? ''} onChange={(e) => set(f.key, e.target.value)} /></Field>;
        if (f.type === 'plan-items') {
          return (
            <Field key={f.key} label={f.label} hint="Cuántos grupos de cada componente incluye el plan (ej.: Entrenamiento 2 = los dos grupos).">
              {extra.components && Object.entries(extra.components).map(([comp, label]) => {
                const cur = (v.items || []).find((i) => i.component === comp)?.count || 0;
                return (
                  <div className="row between" key={comp} style={{ padding: '.2rem 0' }}>
                    <span>{label}</span>
                    <input type="number" min="0" max="6" style={{ width: 80 }} value={cur} onChange={(e) => { const n = Number(e.target.value); const rest = (v.items || []).filter((i) => i.component !== comp); set('items', n > 0 ? [...rest, { component: comp, count: n }] : rest); }} />
                  </div>
                );
              })}
            </Field>
          );
        }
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

export default function Grupos() {
  const [cat, setCat] = useState(null);
  const [modal, setModal] = useState(null);
  const [area, setArea] = useState('general'); // 'general' (clases comunes) | 'competencia'
  const [season, setSeason] = useState('regular'); // primero el verano (ene–feb); 'regular' = mar–dic
  const [toastEl, toast] = useToast();
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState(null);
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
      { key: 'name', label: 'Nombre de la clase', hint: 'Ej.: Tela infantil' }, { key: 'level_label', label: 'Nivel', hint: 'Ej.: Multinivel' },
      { key: 'teacher_id', label: 'Profe', type: 'select', options: teacherOpts },
      { key: 'kind', label: 'Tipo', type: 'select', options: [['regular', 'Clase regular (cuota por grupo)'], ['competencia', 'Competencia (cuota por plan)']] },
      { key: 'description', label: 'Descripción (opcional)', type: 'textarea' },
      { key: 'min_age', label: 'Edad mínima (opcional)', type: 'number', min: 0 }, { key: 'max_age', label: 'Edad máxima (opcional)', type: 'number', min: 0 },
      { key: 'starts_on', label: 'Empieza (curso de temporada)', type: 'date', hint: 'Solo para cursos que no son del año completo, como verano. Las cuotas se generan únicamente entre estas fechas.' }, { key: 'ends_on', label: 'Termina', type: 'date' },
      { key: 'enrollment_fee', label: 'Inscripción, pago único ($)', type: 'number', min: 0, step: '0.01', hint: 'Se suma a la primera cuota. Dejalo en 0 si no se cobra.' },
      { key: 'active', label: 'Visible para inscribirse', type: 'bool' },
      ...(!isNew && p?.groups?.length ? [{ key: 'caps', type: 'group-caps', label: 'Alumnas por grupo (cupo máximo)' }] : []),
      ...(isNew ? [
        { key: 'g_info', type: 'info', showIf: (v) => v.kind !== 'competencia', label: '📅 Primer grupo de la clase: acá se cargan el horario, el cupo y la cuota mensual. Si la clase tiene más horarios, después los sumás con “+ Grupo”.' },
        { key: 'g_info2', type: 'info', showIf: (v) => v.kind === 'competencia', label: '🏆 En competencia el precio está en cada plan: después de crearla sumá sus grupos (por componente) y sus planes.' },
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
        ? [{ key: 'component', label: 'Componente', type: 'select', options: [['', '—'], ...Object.entries(cat.components)] }]
        : [{ key: 'monthly_fee', label: 'Cuota mensual ($)', type: 'number', min: 0, step: '0.01' }]),
      { key: 'active', label: 'Activo', type: 'bool' },
    ],
    plan: [
      { key: 'name', label: 'Nombre', hint: 'Ej.: Plan 3' }, { key: 'monthly_fee', label: 'Cuota mensual ($)', type: 'number', min: 0, step: '0.01' },
      { key: 'items', label: 'Qué incluye', type: 'plan-items' }, { key: 'description', label: 'Descripción (se muestra al inscribirse)', type: 'textarea' }, { key: 'active', label: 'Activo', type: 'bool' },
    ],
  };

  const isSeasonal = (p) => Boolean(p.starts_on);
  const inArea = (p) => (area === 'competencia') === (p.kind === 'competencia');
  const areaPrograms = cat.programs.filter(inArea);
  const regulars = areaPrograms.filter((p) => !isSeasonal(p));
  const seasonals = areaPrograms.filter(isSeasonal);
  const countArea = (a) => cat.programs.filter((p) => (a === 'competencia') === (p.kind === 'competencia')).length;
  const comp = area === 'competencia';
  const seasonName = season === 'verano' ? (comp ? 'Pretemporada' : 'Verano') : (comp ? 'Competencia del año regular' : 'Clases del año regular');
  const shown = season === 'verano' ? seasonals : regulars;
  const nowD = new Date();
  const summerYear = nowD.getMonth() >= 2 ? nowD.getFullYear() + 1 : nowD.getFullYear(); // desde marzo, el próximo verano es el del año siguiente
  const nextSummer = { from: `${summerYear}-01-01`, to: `${summerYear}-02-${summerYear % 4 === 0 && (summerYear % 100 !== 0 || summerYear % 400 === 0) ? 29 : 28}` };
  const open = (entity, item, base = {}, program) => setModal({ entity, item, base, program });
  const m = modal;
  const fieldsFor = m && (typeof FIELDS[m.entity] === 'function' ? FIELDS[m.entity](m.program, !m.item?.id) : FIELDS[m.entity]);
  const titles = { teacher: 'Profe', program: 'Clase', group: 'Grupo', plan: 'Plan' };

  const needle = q.trim().toLowerCase();
  const list = (season === 'todas' ? areaPrograms : shown).filter((p) => !needle || `${p.name} ${p.teacher_name || ''}`.toLowerCase().includes(needle));
  const feeText = (p) => {
    if (p.kind !== 'regular') return `${p.plans.filter((x) => x.active).length} planes`;
    const f = [...new Set(p.groups.filter((g) => g.active).map((g) => g.monthly_fee))].sort((a, b) => a - b);
    if (f.length === 0 || f[f.length - 1] === 0) return null;
    return f.length === 1 ? formatMoney(f[0]) : `${formatMoney(f[0])} a ${formatMoney(f[f.length - 1])}`;
  };

  return (
    <>
      <PageHead title="Clases y grupos" sub={<>Cupos, horarios y precios · año {cat.year}. Las profes se administran en <a href="/admin/profes">Profes</a>.</>}>
        <button className="btn btn-primary" onClick={() => open('program', null, { kind: comp ? 'competencia' : 'regular', active: true, ...(season === 'verano' ? { starts_on: nextSummer.from, ends_on: nextSummer.to } : {}) })}>+ {comp ? 'Nueva competencia' : 'Nueva clase'}</button>
      </PageHead>

      <Tabs value={area} onChange={setArea} items={[['general', 'Clases generales', countArea('general')], ['competencia', 'Competencia', countArea('competencia')]]} />
      <div className="row" style={{ marginBottom: '.9rem' }}>
        <select value={season} onChange={(e) => setSeason(e.target.value)} style={{ width: 'auto' }} aria-label="Temporada">
          <option value="regular">Año regular (marzo a diciembre)</option>
          <option value="verano">{comp ? 'Pretemporada' : 'Verano'} (enero y febrero)</option>
        </select>
        <input type="search" className="grow" style={{ maxWidth: 320 }} placeholder="Buscar clase o profe…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <p className="muted small" style={{ margin: '0 0 .7rem' }}>{(season === 'verano' ? 'Con fechas propias: las cuotas se generan solo entre su inicio y su fin. ' : 'Cuotas mensuales de marzo a diciembre. ') + (comp ? 'En competencia la cuota se cobra por plan.' : 'Cada grupo tiene su cuota.')}</p>

      {list.length === 0 && <div className="card"><Empty title={needle ? 'Sin resultados' : `Todavía no hay nada en “${seasonName}”`}>{needle ? 'Probá con otra búsqueda.' : 'Creá la primera con el botón de arriba.'}</Empty></div>}

      <div className="lst">
        {list.map((p) => {
          const isOpen = openId === p.id;
          const active = p.groups.filter((g) => g.active);
          const taken = active.reduce((a, g) => a + g.taken, 0);
          const cap = active.reduce((a, g) => a + g.capacity, 0);
          const pct = cap ? Math.min(100, Math.round((taken / cap) * 100)) : 0;
          const fee = feeText(p);
          return (
            <div key={p.id} className={`lst-item${p.active ? '' : ' off'}`}>
              <div className="lst-row" role="button" tabIndex={0} aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? null : p.id)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setOpenId(isOpen ? null : p.id))}>
                <div><strong>{p.name}</strong> {!p.active && <Badge>Oculta</Badge>}
                  <div className="muted small">{[p.level_label, `${active.length} grupo${active.length === 1 ? '' : 's'}`, p.starts_on ? `${p.starts_on.slice(8, 10)}/${p.starts_on.slice(5, 7)} al ${(p.ends_on || p.starts_on).slice(8, 10)}/${(p.ends_on || p.starts_on).slice(5, 7)}` : null].filter(Boolean).join(' · ')}</div></div>
                <div className="small hide-sm">{p.teacher_name || <span className="muted">Sin profe</span>}</div>
                <div className="hide-sm"><div className="small"><strong>{taken}</strong>/{cap}</div><div className={`bar ${pct >= 100 ? 'full' : pct >= 80 ? 'mid' : ''}`}><i style={{ width: `${pct}%` }} /></div></div>
                <div className="small">{fee || <span className="badge warn">Sin precio</span>}</div>
                <details className="menu" onClick={(e) => e.stopPropagation()}>
                  <summary aria-label="Más acciones">⋯</summary>
                  <div className="menu-pop" onClick={(e) => e.currentTarget.parentElement.removeAttribute('open')}>
                    <button onClick={() => open('program', p, {}, p)}>Editar clase</button>
                    <button onClick={() => open('group', null, { program_id: p.id, days: [1, 3], capacity: 12, monthly_fee: 0, active: true }, p)}>Agregar grupo</button>
                    {p.kind === 'competencia' && <button onClick={() => open('plan', null, { program_id: p.id, items: [], monthly_fee: 0, active: true }, p)}>Agregar plan</button>}
                    <button onClick={() => toggleActive('program', p)}>{p.active ? 'Ocultar (deja de aparecer para inscribirse)' : 'Mostrar para inscribirse'}</button>
                    <button className="danger" onClick={() => removeItem('program', p, 'clase')}>Eliminar…</button>
                  </div>
                </details>
              </div>
              {isOpen && (
                <div className="lst-exp">
                  <div className="table-wrap"><table className="t cards"><thead><tr><th>Grupo</th><th>Horario</th><th className="num">Cupo</th>{p.kind === 'regular' && <th className="num">Cuota</th>}<th></th></tr></thead>
                    <tbody>
                      {p.groups.length === 0 && <tr><td colSpan={5} className="muted">Sin grupos todavía.</td></tr>}
                      {p.groups.map((g) => (
                        <tr key={g.id} style={{ opacity: g.active ? 1 : .55 }}>
                          <td data-l="Grupo"><strong>{g.label || '—'}</strong>{p.kind === 'competencia' && g.component && <div className="muted small">{cat.components[g.component]}</div>}</td>
                          <td data-l="Horario">{g.schedule}</td>
                          <td className="num" data-l="Cupo"><span style={{ color: g.full ? 'var(--bad)' : undefined, fontWeight: 700 }}>{g.taken}</span>/{g.capacity}{g.full && <> <Badge kind="bad">Completo</Badge></>}</td>
                          {p.kind === 'regular' && <td className="num" data-l="Cuota">{g.monthly_fee > 0 ? formatMoney(g.monthly_fee) : <span className="badge warn">Sin precio</span>}</td>}
                          <td className="num act"><div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn btn-ghost btn-sm" onClick={() => open('group', { ...g, start_time: String(g.start_time).slice(0, 5), end_time: String(g.end_time).slice(0, 5) }, {}, p)}>Editar</button><button className="btn btn-ghost btn-sm" onClick={() => toggleActive('group', g)}>{g.active ? 'Ocultar' : 'Mostrar'}</button></div></td>
                        </tr>
                      ))}
                    </tbody></table></div>
                  <div className="row" style={{ marginTop: '.6rem' }}><button className="btn btn-ghost btn-sm" onClick={() => open('group', null, { program_id: p.id, days: [1, 3], capacity: 12, monthly_fee: 0, active: true }, p)}>+ Agregar grupo</button></div>

                  {p.kind === 'competencia' && (
                    <>
                      <div className="row between" style={{ marginTop: '1rem' }}><h3 style={{ margin: 0 }}>Planes</h3><button className="btn btn-ghost btn-sm" onClick={() => open('plan', null, { program_id: p.id, items: [], monthly_fee: 0, active: true }, p)}>+ Nuevo plan</button></div>
                      {p.plans.length === 0 && <p className="muted small">Todavía no hay planes.</p>}
                      {p.plans.map((pl) => (
                        <div className="row between" key={pl.id} style={{ padding: '.5rem 0', borderTop: '1px solid var(--line)', opacity: pl.active ? 1 : .6 }}>
                          <div><strong>{pl.name}</strong> {!pl.active && <Badge>Inactivo</Badge>} — {pl.monthly_fee > 0 ? formatMoney(pl.monthly_fee) : <span className="badge warn">Sin precio</span>}
                            <div className="muted small">{pl.items.map((i) => `${cat.components[i.component]} ×${i.count}`).join(' · ')}</div></div>
                          <div className="row">
                            <button className="btn btn-ghost btn-sm" onClick={() => open('plan', pl, {}, p)}>Editar</button>
                            <button className="btn btn-ghost btn-sm" onClick={() => toggleActive('plan', pl)}>{pl.active ? 'Ocultar' : 'Mostrar'}</button>
                            <button className="btn btn-ghost btn-sm" onClick={() => removeItem('plan', pl, 'plan')}>Eliminar</button>
                          </div>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {confirmEl}
      {m && <EditModal key={`${m.entity}-${m.item?.id || 'new'}`} title={`${m.item?.id ? 'Editar' : 'Nuevo'} ${titles[m.entity].toLowerCase()}`} entity={m.entity} item={m.item} base={m.base} fields={fieldsFor} extra={{ components: cat.components, reload: load }} onClose={() => setModal(null)} onSaved={saved} />}
      {toastEl}
    </>
  );
}
