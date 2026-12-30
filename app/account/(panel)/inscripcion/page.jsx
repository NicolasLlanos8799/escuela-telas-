'use client';
import { Fragment, Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Alert, Field, Spinner, useConfirm, Select, DateInput } from '@/components/ui';
import { useUser } from '@/components/AccountShell';
import { api } from '@/lib/clientApi';
import PhotoPick from '@/components/PhotoPick';
import { formatMoney } from '@/lib/money';
import { ageOn, groupsOverlap, formatScheduleShort } from '@/lib/dates';

import { COMPONENT_LABELS as COMPONENT, SHIFT_LABELS } from '@/lib/competition';

/** Horarios que incluye un plan en el grupo elegido (Libre: los de ambos grupos). */
// Las clases con turnos (año regular) fijan los horarios por turno; las de temporada (pretemporada) siguen eligiéndose grupo por grupo.
const usesShifts = (program) => program.groups.some((g) => g.shift);
const planGroups = (program, plan, shift, picked) => {
  if (!plan) return [];
  if (!usesShifts(program)) return program.groups.filter((g) => (picked || []).includes(g.id));
  return program.groups.filter((g) => plan.all_shifts || (g.shift === shift && plan.items.some((it) => it.component === g.component)));
};
const EMPTY = { first_name: '', last_name: '', dni: '', birth_date: '', phone: '', email: '', address: '', health_insurance: '', emergency_name: '', emergency_phone: '', medical_notes: '', guardian_name: '', guardian_dni: '', guardian_phone: '', image_consent: false, accept_terms: false };

function Form() {
  const sp = useSearchParams();
  const preselected = sp.get('alumna');
  const para = sp.get('para');
  const wantedGroup = Number(sp.get('grupo')) || null; // viene de /actividades
  const wantedPlan = Number(sp.get('plan')) || null;
  const wantedDiscipline = Number(sp.get('disciplina')) || null;
  const wantedCompetition = sp.get('area') === 'competencia';
  const [activity, setActivity] = useState(null); // disciplina que se está mirando en el paso 3
  const [cat, setCat] = useState(null);
  const [students, setStudents] = useState([]);
  const user = useUser();
  const [studentId, setStudentId] = useState(preselected || 'new');
  const [forWho, setForWho] = useState(null); // 'me' | 'other' (sólo al cargar una persona nueva)
  const [s, setS] = useState(EMPTY);
  const [dni, setDni] = useState(null);
  const [cert, setCert] = useState(null);
  const [picks, setPicks] = useState({});       // programId -> groupId (clases comunes)
  const [planPick, setPlanPick] = useState({}); // programId -> { planId, shift }
  const [errors, setErrors] = useState({});
  const [confirmEl, confirm] = useConfirm();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [notice, setNotice] = useState('');

  const load = () => Promise.all([api('/api/account/catalog'), api('/api/account/students')]).then(([c, st]) => { setCat(c); setStudents(st.students); return st; });
  useEffect(() => {
    load().then((st) => {
      if (!st.students.some((x) => String(x.id) === String(preselected))) setStudentId(st.students.length === 1 && !preselected ? String(st.students[0].id) : 'new');
    }).catch((e) => setError(e.message));
  }, [preselected]);

  useEffect(() => {
    if (user && cat && (para === 'me' || para === 'other') && studentId === 'new' && !forWho) chooseWho(para);
  }, [user, cat, para]); // eslint-disable-line react-hooks/exhaustive-deps

  // Deja elegido el grupo o plan que tocó en la página de la actividad
  useEffect(() => {
    if (!cat) return;
    for (const p of cat.programs) {
      if (p.kind === 'regular' && p.groups.some((g) => g.id === wantedGroup && !g.full)) setPicks((c) => ({ ...c, [p.id]: wantedGroup }));
      if (p.kind === 'competencia' && p.plans.some((pl) => pl.id === wantedPlan)) setPlanPick((c) => ({ ...c, [p.id]: { planId: wantedPlan, shift: null, groupIds: [] } }));
    }
  }, [Boolean(cat), wantedGroup, wantedPlan]); // eslint-disable-line react-hooks/exhaustive-deps

  // Abre directo la actividad desde la que llegó (o la del lugar que se le liberó)
  useEffect(() => {
    if (!cat) return;
    const offered = cat.waitlist?.find((w) => w.status === 'offered')?.group_id;
    const program = cat.programs.find((p) => p.groups.some((g) => g.id === wantedGroup))
      || cat.programs.find((p) => p.plans.some((pl) => pl.id === wantedPlan))
      || cat.programs.find((p) => p.discipline_id === wantedDiscipline)
      || (wantedCompetition && cat.programs.find((p) => p.kind === 'competencia'))
      || cat.programs.find((p) => p.groups.some((g) => g.id === offered));
    setActivity(program ? program.discipline_id || 0 : null);
  }, [Boolean(cat), wantedGroup, wantedPlan, wantedDiscipline, wantedCompetition]); // eslint-disable-line react-hooks/exhaustive-deps

  // Lista de espera: ofertas vigentes (lugar reservado) y filas de la alumna elegida
  const waitFor = (g, status) => cat?.waitlist?.find((w) => w.group_id === g.id && w.status === status && existing && w.student_id === existing.id);
  async function joinWait(g) {
    setError(''); setErrors({}); setNotice('');
    try {
      const body = existing ? { studentId: existing.id, groupId: g.id } : { student: { ...s, for_who: forWho }, groupId: g.id };
      const d = await api('/api/account/waitlist', { method: 'POST', json: body });
      await load();
      setStudentId(String(d.studentId));
      setNotice(`Listo: quedaste en la lista de espera (puesto ${d.position}). Te avisamos apenas se libere un lugar.`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) { setError(err.message); setErrors(err.fields || {}); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  }
  async function leaveWait(w) {
    if (!(await confirm({ title: 'Salir de la lista', text: '¿Querés salir de la lista de espera? Perdés tu lugar en la fila.', okLabel: 'Salir de la lista', danger: true }))) return;
    try { await api(`/api/account/waitlist/${w.id}`, { method: 'DELETE' }); await load(); } catch (err) { setError(err.message); }
  }

  const existing = studentId !== 'new' ? students.find((x) => String(x.id) === String(studentId)) : null;
  const today = new Date().toLocaleDateString('en-CA');
  const age = existing ? ageOn(existing.birth_date, today) : (/^\d{4}-\d{2}-\d{2}$/.test(s.birth_date) ? ageOn(s.birth_date, today) : null);
  const minor = age !== null && age < 18;

  // Todos los grupos elegidos (para superposición y total)
  const chosen = useMemo(() => {
    if (!cat) return [];
    const byId = new Map(cat.programs.flatMap((p) => p.groups.map((g) => [g.id, { ...g, program: p }])));
    const list = [];
    for (const gid of Object.values(picks)) if (gid) list.push(byId.get(gid));
    for (const [pid, pp] of Object.entries(planPick)) { const prog = cat.programs.find((x) => x.id === Number(pid)); for (const g of planGroups(prog, prog?.plans.find((x) => x.id === pp.planId), pp.shift, pp.groupIds)) list.push(byId.get(g.id)); }
    return list.filter(Boolean);
  }, [cat, picks, planPick]);

  const occupied = useMemo(() => {
    const list = [];
    if (existing && cat) {
      const byId = new Map(cat.programs.flatMap((p) => p.groups.map((g) => [g.id, g])));
      for (const e of existing.enrollments.filter((x) => ['active', 'pending'].includes(x.status) && x.year === cat.year)) for (const g of e.groups || []) { const gg = byId.get(g.id); if (gg) list.push(gg); }
    }
    return list;
  }, [existing, cat]);

  const clash = (g) => [...occupied, ...chosen.filter((c) => c.id !== g.id)].some((o) => o.id !== g.id && groupsOverlap(g, o));
  const alreadyIn = (program) => existing?.enrollments.some((e) => ['active', 'pending'].includes(e.status) && e.year === cat.year && e.program_id === program.id);

  useEffect(() => {
    if (!cat) return;
    const blocked = cat.programs.filter((p) => picks[p.id] && (alreadyIn(p) || (age !== null && ((p.min_age != null && age < p.min_age) || (p.max_age != null && age > p.max_age)))));
    if (blocked.length) setPicks((c) => ({ ...c, ...Object.fromEntries(blocked.map((p) => [p.id, null])) }));
  }, [cat, studentId, age, picks]); // eslint-disable-line react-hooks/exhaustive-deps

  const total = useMemo(() => {
    if (!cat) return 0;
    let t = 0;
    for (const [pid, gid] of Object.entries(picks)) { const p = cat.programs.find((x) => x.id === Number(pid)); const g = p?.groups.find((x) => x.id === gid); if (g) t += g.monthly_fee; }
    for (const [pid, pp] of Object.entries(planPick)) { const p = cat.programs.find((x) => x.id === Number(pid)); const pl = p?.plans.find((x) => x.id === pp.planId); if (pl) t += pl.monthly_fee; }
    return t;
  }, [cat, picks, planPick]);

  const oneOff = useMemo(() => {
    if (!cat) return 0;
    const ids = new Set([...Object.values(picks).filter(Boolean), ...Object.entries(planPick).flatMap(([pid, pp]) => { const prog = cat.programs.find((x) => x.id === Number(pid)); return planGroups(prog, prog?.plans.find((x) => x.id === pp.planId), pp.shift, pp.groupIds).map((g) => g.id); })]);
    return cat.programs.filter((p) => p.groups.some((g) => ids.has(g.id))).reduce((n, p) => n + Number(p.enrollment_fee || 0), 0);
  }, [cat, picks, planPick]);

  function chooseWho(w) {
    setForWho(w);
    const parts = String(user?.name || '').trim().split(/\s+/);
    const mine = { first_name: parts[0] || '', last_name: parts.slice(1).join(' '), email: user?.email || '', phone: user?.phone || '' };
    setS((x) => w === 'me'
      ? { ...x, ...Object.fromEntries(Object.entries(mine).filter(([k, v]) => v && !x[k])) }
      : { ...x, ...Object.fromEntries(Object.entries(mine).map(([k, v]) => [k, x[k] === v ? '' : x[k]])) });
  }
  const set = (k) => (e) => setS((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  function togglePlanGroup(program, plan, group) {
    setPlanPick((cur) => {
      const now = cur[program.id] || { planId: plan.id, shift: null, groupIds: [] };
      const has = now.groupIds.includes(group.id);
      const needed = plan.items.find((it) => it.component === group.component)?.count || 0;
      const sameComp = now.groupIds.filter((id) => program.groups.find((g) => g.id === id)?.component === group.component);
      let groupIds = has ? now.groupIds.filter((id) => id !== group.id) : [...now.groupIds, group.id];
      if (!has && sameComp.length >= needed) groupIds = groupIds.filter((id) => id !== sameComp[0]); // reemplaza el más viejo
      return { ...cur, [program.id]: { ...now, planId: plan.id, groupIds } };
    });
  }

  // el plan está listo cuando eligió turno (salvo Libre); en pretemporada, todos los grupos que incluye
  const planComplete = (program) => {
    const pp = planPick[program.id];
    const plan = pp && program.plans.find((p) => p.id === pp.planId);
    if (plan && !usesShifts(program)) return plan.items.every((it) => pp.groupIds.filter((id) => program.groups.find((g) => g.id === id)?.component === it.component).length === it.count);
    if (!plan || (!plan.all_shifts && !pp.shift)) return false;
    return planGroups(program, plan, pp.shift).length > 0;
  };

  async function submit(e) {
    e.preventDefault();
    setError(''); setErrors({});
    const selections = [
      ...Object.values(picks).filter(Boolean).map((groupId) => ({ groupId })),
      ...Object.values(planPick).map((pp) => ({ planId: pp.planId, shift: pp.shift || undefined, groupIds: pp.groupIds?.length ? pp.groupIds : undefined })),
    ];
    if (!selections.length) return setError('Elegí al menos una clase.');
    for (const p of cat.programs.filter((x) => x.kind === 'competencia')) {
      if (planPick[p.id] && !planComplete(p)) return setError(usesShifts(p) ? `Elegí el turno del plan de ${p.name}: tarde (Grupo 1) o noche (Grupo 2).` : `Completá los horarios del plan de ${p.name}: tenés que elegir todos los grupos que incluye.`);
    }
    if (!existing && forWho === 'me' && !dni) return setErrors({ dni_file: 'Subí la foto del DNI.' }) || setError('Subí la foto del DNI para continuar.');
    if (!existing && !s.accept_terms) return setErrors({ accept_terms: 'Tenés que aceptar las condiciones.' }) || setError('Tenés que aceptar las condiciones para inscribirte.');

    const form = new FormData();
    form.set('data', JSON.stringify(existing ? { studentId: existing.id, selections } : { student: { ...s, for_who: forWho }, selections }));
    if (dni && (existing || forWho === 'me')) form.set('dni', dni);
    if (cert) form.set('certificado', cert);
    setBusy(true);
    try {
      const d = await api('/api/account/students', { method: 'POST', form });
      setDone(d);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err.message); setErrors(err.fields || {});
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally { setBusy(false); }
  }

  const ready = Boolean(existing || forWho);
  const dataOk = Boolean(existing) || (forWho === 'other'
    ? s.first_name.trim() && s.last_name.trim() && s.phone.trim() && s.address.trim() && s.birth_date
    : s.first_name.trim() && s.last_name.trim() && s.dni.trim() && s.birth_date && s.phone.trim() && s.email.trim() && s.address.trim() && s.emergency_name.trim() && s.emergency_phone.trim() && dni && (!minor || (s.guardian_name.trim() && s.guardian_dni.trim() && s.guardian_phone.trim())));
  const classesOk = chosen.length > 0;
  const step = !ready ? 1 : !dataOk ? 2 : !classesOk ? 3 : 4;

  if (!cat) return error ? <Alert kind="bad">{error}</Alert> : <Spinner />;

  if (done) {
    return (
      <div className="card center">
        
        <h1>¡Inscripción recibida!</h1>
        <p>Inscripción registrada para {done.student.name}:</p>
        <ul style={{ textAlign: 'left', maxWidth: 460, margin: '0 auto 1rem' }}>{done.enrollments.map((e) => <li key={e.id}>{e.label} {e.status === 'pending' && <em className="muted">(pendiente de aprobación)</em>}</li>)}</ul>
        {done.docsMissing.length > 0 && <Alert kind="warn">Quedó pendiente subir {done.docsMissing.join(' y ')}. Te lo vamos a recordar hasta que lo subas; podés hacerlo desde <a href="/account/alumnas">Mis inscripciones</a>.</Alert>}
        <p className="muted">Te mandamos un email con el resumen. La cuota se abona del 1 al {cat.feeDueDay} de cada mes.</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <a className="btn btn-primary" href="/account/cuotas">Ver mis cuotas</a>
          <a className="btn btn-ghost" href="/account/alumnas">Mis inscripciones</a>
        </div>
      </div>
    );
  }

  if (!cat.enrollmentOpen) return <Alert kind="warn">Las inscripciones están cerradas por el momento.</Alert>;

  // En el paso 3 se ve una actividad por vez, para no recorrer todo el catálogo
  const key = (p) => p.discipline_id || 0;
  const activities = [...cat.disciplines, { id: 0, title: 'Otras clases' }].filter((d) => cat.programs.some((p) => key(p) === d.id));
  const current = activities.length === 1 ? activities[0] : activities.find((d) => d.id === activity);
  const shown = current ? cat.programs.filter((p) => key(p) === current.id) : [];
  const onlyCompetition = shown.length > 0 && shown.every((p) => p.kind === 'competencia');
  // Lo elegido en otras actividades queda a la vista aunque no se esté mirando
  const elsewhere = chosen.filter((g) => !shown.some((p) => p.id === g.program.id));
  const drop = (id) => { setPicks((c) => ({ ...c, [id]: null })); setPlanPick((c) => { const v = { ...c }; delete v[id]; return v; }); };

  return (
    <form onSubmit={submit} noValidate>
      {confirmEl}
      <div className="page-head"><h1>Inscripción {cat.year}</h1></div>
      <p className="muted">La inscripción se hace una sola vez en el año. Cada inscripción queda en un grupo y horario fijo.</p>
      <Alert kind="bad">{error}</Alert>
      <Alert kind="ok">{notice}</Alert>
      {chosen.filter((g) => g.id === wantedGroup).map((g) => <Alert key={g.id} kind="info">Ya dejamos elegido <strong>{g.program.name}{g.label ? ` · ${g.label}` : ''}</strong> ({g.schedule}). Completá los pasos y confirmá.</Alert>)}
      {cat.renewal && <Alert kind="info">Está abierta la <strong>renovación {cat.renewal.year}</strong> para quienes ya cursan. <a href="/account/renovar">Renovar</a></Alert>}

      <ol className="stepper" aria-label="Pasos de la inscripción">
        {['Quién', 'Datos', 'Clases', 'Confirmar'].map((l, i) => (
          <li key={l} className={step === i + 1 ? 'now' : step > i + 1 ? 'done' : ''} aria-current={step === i + 1 ? 'step' : undefined}><span>{i + 1}</span>{l}</li>
        ))}
      </ol>

      {students.length > 0 && (
        <div className="card">
          <Field label="¿A quién inscribís?">
            <Select value={studentId} onChange={(e) => setStudentId(e.target.value)}>
              {students.map((x) => <option key={x.id} value={x.id}>{x.first_name} {x.last_name} (ya cargado/a)</option>)}
              <option value="new">Otra persona (cargar datos nuevos)</option>
            </Select>
          </Field>
        </div>
      )}

      {!existing && (
        <>
          <div className="card">
            <fieldset>
              <legend>1 · ¿Para quién es la inscripción?</legend>
              <label className={`opt${forWho === 'me' ? ' sel' : ''}`}><input type="radio" name="forwho" checked={forWho === 'me'} onChange={() => chooseWho('me')} /><span><strong>Para mí</strong><br /><span className="muted small">Soy quien va a cursar. Completamos tus datos de contacto.</span></span></label>
              <label className={`opt${forWho === 'other' ? ' sel' : ''}`}><input type="radio" name="forwho" checked={forWho === 'other'} onChange={() => chooseWho('other')} /><span><strong>Para otra persona</strong><br /><span className="muted small">Una hija, un hijo u otra persona a mi cargo. Pedimos sólo nombre, apellido, celular y domicilio; no hace falta su DNI.</span></span></label>
            </fieldset>
          </div>
          {!forWho && <p className="muted center small">Elegí una opción para continuar.</p>}
          {forWho && <>
          <div className="card">
            <fieldset>
              <legend>2 · {forWho === 'me' ? 'Tus datos' : 'Datos de la persona que cursa'}</legend>
              <div className="grid2">
                <Field label="Nombre" error={errors.first_name}><input type="text" value={s.first_name} onChange={set('first_name')} autoComplete="off" /></Field>
                <Field label="Apellido" error={errors.last_name}><input type="text" value={s.last_name} onChange={set('last_name')} autoComplete="off" /></Field>
                {forWho === 'me' && <Field label="DNI" error={errors.dni}><input type="text" inputMode="numeric" value={s.dni} onChange={set('dni')} placeholder="Sin puntos" /></Field>}
                <Field label="Fecha de nacimiento" error={errors.birth_date}><DateInput value={s.birth_date} onChange={set('birth_date')} max={today} /></Field>
                <Field label="Celular" error={errors.phone}><input type="tel" inputMode="tel" value={s.phone} onChange={set('phone')} /></Field>
                {forWho === 'me' && <Field label="Email" error={errors.email}><input type="email" value={s.email} onChange={set('email')} /></Field>}
              </div>
              <Field label="Domicilio" error={errors.address}><input type="text" value={s.address} onChange={set('address')} autoComplete="street-address" /></Field>
            </fieldset>
          </div>

          {forWho === 'me' && minor && (
            <div className="card">
              <fieldset>
                <legend>Madre, padre o tutor</legend>
                <p className="muted small">Como la persona es menor de edad ({age} años), necesitamos los datos de un responsable.</p>
                <div className="grid2">
                  <Field label="Nombre y apellido" error={errors.guardian_name}><input type="text" value={s.guardian_name} onChange={set('guardian_name')} /></Field>
                  <Field label="DNI" error={errors.guardian_dni}><input type="text" inputMode="numeric" value={s.guardian_dni} onChange={set('guardian_dni')} /></Field>
                  <Field label="Celular" error={errors.guardian_phone}><input type="tel" value={s.guardian_phone} onChange={set('guardian_phone')} /></Field>
                </div>
              </fieldset>
            </div>
          )}

          <div className="card">
            <fieldset>
              <legend>Salud{forWho === 'me' ? ' y emergencias' : ''}</legend>
              <div className="grid2">
                <Field label="Obra social / prepaga (opcional)"><input type="text" value={s.health_insurance} onChange={set('health_insurance')} /></Field>
                <span />
                {forWho === 'me' && <>
                <Field label="Contacto de emergencia" error={errors.emergency_name}><input type="text" value={s.emergency_name} onChange={set('emergency_name')} placeholder="Nombre y vínculo" /></Field>
                <Field label="Teléfono de emergencia" error={errors.emergency_phone}><input type="tel" value={s.emergency_phone} onChange={set('emergency_phone')} /></Field>
                </>}
              </div>
              {forWho === 'other' && <p className="muted small">Como la inscripción la hacés vos, usamos tus datos como contacto de emergencia y responsable.</p>}
              <Field label="Lesiones, alergias o algo que debamos saber (opcional)"><textarea value={s.medical_notes} onChange={set('medical_notes')} /></Field>
            </fieldset>
          </div>

          <div className="card">
            <fieldset>
              <legend>Documentación</legend>
              <p className="muted small">Son datos sensibles: sólo los ve la escuela. Podés sacar la foto con la cámara o elegirla de la galería.</p>
              {forWho === 'me' && <PhotoPick label="Foto del DNI (obligatoria)" hint="Frente y dorso en una sola foto, o en un PDF." file={dni} onFile={setDni} error={errors.dni_file || errors.files} />}
              <PhotoPick label="Certificado médico (apto para actividad física)" hint="No es obligatorio para inscribirte: si no lo tenés a mano, queda pendiente y te lo vamos a recordar hasta que lo subas." file={cert} onFile={setCert} />
            </fieldset>
          </div>
          </>}
        </>
      )}

      {ready && <div className="card">
        <fieldset>
          <legend>3 · {!current ? '¿Qué querés hacer?' : onlyCompetition ? 'Plan de competencia' : `Clases de ${current.title}`}</legend>
          <p className="muted small">{!current ? 'Elegí una actividad para ver sus horarios.' : onlyCompetition ? 'Elegí tu plan y los horarios que incluye.' : 'Elegí un grupo por clase. Si un horario coincide con otra clase que ya elegiste, aparece deshabilitado.'}</p>
          {elsewhere.length > 0 && <Alert kind="info">Ya elegiste: {elsewhere.map((g) => <span key={g.id} style={{ display: 'block' }}><strong>{g.program.name}</strong> ({g.schedule}) <button type="button" className="btn btn-ghost btn-sm" onClick={() => drop(g.program.id)}>Quitar</button></span>)}</Alert>}
          {!current && activities.map((d) => (
            <button type="button" key={d.id} className="opt" style={{ width: '100%', textAlign: 'left', font: 'inherit', background: 'none' }} onClick={() => setActivity(d.id)}>
              <span><strong>{d.title}</strong>{d.description && <><br /><span className="muted small">{d.description}</span></>}</span>
            </button>
          ))}
          {shown.filter((p) => p.kind === 'regular').sort((a, b) => Boolean(b.starts_on) - Boolean(a.starts_on)).map((p, i, arr) => (
            <Fragment key={p.id}>
            {arr.some((x) => Boolean(x.starts_on)) && arr.some((x) => !x.starts_on) && (i === 0 || Boolean(arr[i - 1].starts_on) !== Boolean(p.starts_on)) && (
              <h3 style={{ margin: i === 0 ? '0 0 .5rem' : '1.4rem 0 .5rem' }}>{p.starts_on ? 'Cursos de verano / temporada' : 'Año regular'}</h3>
            )}
            <div style={{ marginBottom: '1.1rem' }}>
              <div className="row between"><strong>{p.name}</strong><span className="muted small">{[p.level_label, p.teacher_name && `Prof. ${p.teacher_name}`].filter(Boolean).join(' · ')}</span></div>
              {p.starts_on && <p className="small" style={{ margin: '.2rem 0' }}>Del {p.starts_on.slice(8, 10)}/{p.starts_on.slice(5, 7)} al {(p.ends_on || p.starts_on).slice(8, 10)}/{(p.ends_on || p.starts_on).slice(5, 7)}{Number(p.enrollment_fee) > 0 ? ` · inscripción de ${formatMoney(p.enrollment_fee)}, pago único (se suma a la primera cuota)` : ''}</p>}
              {alreadyIn(p) && <p className="muted small">Ya tiene lugar en esta clase.</p>}
              {!alreadyIn(p) && p.groups.length > 0 && p.groups.every((g) => g.full && !waitFor(g, 'offered')) && <p className="muted small">Por ahora no quedan lugares en esta clase.</p>}
              {!alreadyIn(p) && p.groups.filter((g) => !g.full || waitFor(g, 'offered')).map((g) => {
                const sel = picks[p.id] === g.id;
                const offer = waitFor(g, 'offered');
                const entry = waitFor(g, 'waiting');
                const full = g.full && !offer;
                const off = full || (!sel && clash(g));
                const outOfAge = (p.min_age != null && age !== null && age < p.min_age) || (p.max_age != null && age !== null && age > p.max_age);
                return (
                  <label key={g.id} className={`opt${sel ? ' sel' : ''}${off || outOfAge ? ' off' : ''}`}>
                    <input type="radio" name={`p${p.id}`} checked={sel} disabled={off || outOfAge} onChange={() => setPicks({ ...picks, [p.id]: g.id })} onClick={() => sel && setPicks({ ...picks, [p.id]: null })} />
                    <span className="grow"><strong>{g.label || 'Horario'}</strong> — {g.schedule}<br /><span className="muted small">{offer ? `¡Tenés un lugar reservado hasta el ${new Date(offer.offer_expires_at).toLocaleString('es-AR', { dateStyle: 'medium', timeStyle: 'short' })}!` : full ? 'Cupo completo' : `${g.left} lugar${g.left === 1 ? '' : 'es'} disponible${g.left === 1 ? '' : 's'}`} · {formatMoney(g.monthly_fee)} por mes{!full && !sel && clash(g) ? ' · coincide con otra clase que elegiste' : ''}</span></span>
                  </label>
                );
              })}
              {!alreadyIn(p) && p.groups.filter((g) => g.full && !waitFor(g, 'offered')).map((g) => {
                const entry = waitFor(g, 'waiting');
                if (entry) return <div key={`w${g.id}`} className="small" style={{ margin: '.2rem 0 .5rem .2rem' }}>{g.label || 'Horario'}: en lista de espera, puesto {entry.position}. <button type="button" className="btn btn-ghost btn-sm" onClick={() => leaveWait(entry)}>Salir de la lista</button></div>;
                if (!cat.waitlistEnabled) return null;
                return <div key={`w${g.id}`} className="small" style={{ margin: '.2rem 0 .5rem .2rem' }}>{g.label || 'Horario'} está completo. <button type="button" className="btn btn-ghost btn-sm" onClick={() => joinWait(g)}>Anotarme en la lista de espera</button></div>;
              })}
              {!alreadyIn(p) && picks[p.id] && <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: '.4rem' }} onClick={() => setPicks({ ...picks, [p.id]: null })}>No quiero esta clase</button>}
            </div>
            </Fragment>
          ))}

          {shown.filter((p) => p.kind === 'competencia').map((p) => {
            const pp = planPick[p.id];
            const plan = pp && p.plans.find((x) => x.id === pp.planId);
            return (
              <div key={p.id} style={onlyCompetition ? { marginBottom: '1.1rem' } : { marginTop: '1.4rem', paddingTop: '1rem', borderTop: '1px solid var(--line)' }}>
                <div className="row between"><strong>Competencia</strong><span className="muted small">Exclusivo para el equipo · Prof. {p.teacher_name}</span></div>
                <p className="muted small">La cuota de competencia se divide por planes. Tu inscripción queda pendiente hasta que la profe la confirme.</p>
                {alreadyIn(p) ? <p className="muted small">Ya tiene lugar en competencia.</p> : (
                  <>
                    <Field label="1 · Elegí tu plan">
                      <Select value={pp?.planId || ''} onChange={(e) => setPlanPick((cur) => { const v = { ...cur }; if (e.target.value) v[p.id] = { planId: Number(e.target.value), shift: null, groupIds: [] }; else delete v[p.id]; return v; })}>
                        <option value="">{onlyCompetition ? 'Elegí un plan' : 'No me interesa competencia'}</option>
                        {p.plans.map((pl) => <option key={pl.id} value={pl.id}>{pl.name}{pl.monthly_fee > 0 ? ` — ${formatMoney(pl.monthly_fee)} por mes` : ''}</option>)}
                      </Select>
                    </Field>
                    {plan && <>
                      {plan.description && <p className="small muted" style={{ whiteSpace: 'pre-line' }}>{plan.description}</p>}
                      <p className="small muted" style={{ margin: '.2rem 0 .6rem' }}>Incluye: {plan.items.map((it) => COMPONENT[it.component]).join(' · ')}.</p>
                      {!usesShifts(p) ? (
                        <>
                      {plan.items.map((it) => {
                        const groups = p.groups.filter((g) => g.component === it.component && (!g.full || pp.groupIds.includes(g.id))); // sólo horarios con lugar
                        const n = pp.groupIds.filter((id) => groups.some((g) => g.id === id)).length;
                        return (
                          <div key={it.component} style={{ marginBottom: '.8rem' }}>
                            <div className="label">{COMPONENT[it.component]} — elegí {it.count} horario{it.count > 1 ? 's' : ''} {n === it.count ? '' : `(${n}/${it.count})`}</div>
                            {groups.length === 0 && <p className="muted small">Por ahora no quedan lugares para esto.</p>}
                            {groups.map((g) => {
                              const sel = pp.groupIds.includes(g.id);
                              const off = g.full || (!sel && clash(g));
                              return (
                                <label key={g.id} className={`opt${sel ? ' sel' : ''}${off ? ' off' : ''}`}>
                                  <input type={it.count > 1 ? 'checkbox' : 'radio'} name={`c${it.component}`} checked={sel} disabled={off} onChange={() => togglePlanGroup(p, plan, g)} />
                                  <span><strong>{g.label}</strong> — {g.schedule}<br /><span className="muted small">{g.full ? 'Cupo completo' : `${g.left} lugares disponibles`}{!g.full && !sel && clash(g) ? ' · coincide con otra clase que elegiste' : ''}</span></span>
                                </label>
                              );
                            })}
                          </div>
                        );
                      })}
                        </>
                      ) : plan.all_shifts ? (
                        <>
                          <div className="label">Horarios</div>
                          <p className="small">Este plan es de acceso libre: incluye todos los horarios de Competencia, en los dos turnos. No incluye clases de otras profes ni de otras disciplinas: esas se contratan aparte.</p>
                          {planGroups(p, plan, null).map((g) => <div key={g.id} className="small muted">{[COMPONENT[g.component], g.shift && SHIFT_LABELS[g.shift]].filter(Boolean).join(' · ')} — {g.schedule}</div>)}
                        </>
                      ) : (
                        <>
                          <div className="label">2 · Elegí tu turno</div>
                          {Object.entries(SHIFT_LABELS).map(([key, label]) => {
                            const gs = planGroups(p, plan, key);
                            if (!gs.length) return null;
                            const sel = pp.shift === key;
                            const full = gs.some((g) => g.full);
                            const off = full || (!sel && gs.some((g) => clash(g)));
                            return (
                              <label key={key} className={`opt${sel ? ' sel' : ''}${off ? ' off' : ''}`}>
                                <input type="radio" name={`shift${p.id}`} checked={sel} disabled={off} onChange={() => setPlanPick((cur) => ({ ...cur, [p.id]: { ...cur[p.id], shift: key } }))} />
                                <span className="grow">
                                  <strong>{label}</strong>
                                  {gs.map((g) => <span key={g.id} style={{ display: 'block' }}>{COMPONENT[g.component]} — {g.schedule}</span>)}
                                  <span className="muted small">{full ? 'Cupo completo' : `${Math.min(...gs.map((g) => g.left))} lugares disponibles`}{!full && !sel && off ? ' · coincide con otra clase que elegiste' : ''}</span>
                                </span>
                              </label>
                            );
                          })}
                        </>
                      )}
                    </>}
                  </>
                )}
              </div>
            );
          })}
          {current && activities.length > 1 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setActivity(null)}>{chosen.length ? 'Sumar otra actividad' : 'Ver otras actividades'}</button>}
        </fieldset>
      </div>}

      {ready && !existing && (
        <div className="card">
          <legend style={{ fontWeight: 700, color: 'var(--plum)', marginBottom: '.6rem' }}>4 · Confirmar</legend>
          <label className="check" style={{ marginBottom: '.7rem' }}><input type="checkbox" checked={s.image_consent} onChange={set('image_consent')} /><span>Autorizo el uso de fotos y videos de la persona inscripta en las redes de la escuela. (opcional)</span></label>
          <label className="check"><input type="checkbox" checked={s.accept_terms} onChange={set('accept_terms')} />
            <span>Declaro que los datos son verdaderos y que la persona inscripta está apta para realizar actividad física. Entiendo que la cuota se abona del 1 al {cat.feeDueDay} de cada mes y que pasada esa fecha se aplica un recargo.</span></label>
          {errors.accept_terms && <p className="err small" style={{ color: 'var(--bad)' }}>{errors.accept_terms}</p>}
        </div>
      )}

      {ready && <div className="total-bar">
        <div className="container row between">
          <div><span className="muted small">Total por mes</span><div className="fee-amount">{formatMoney(total)}</div>{oneOff > 0 && <div className="muted small">+ {formatMoney(oneOff)} de inscripción (una vez)</div>}</div>
          <button className="btn btn-primary" disabled={busy || chosen.length === 0 && Object.keys(planPick).length === 0}>{busy ? 'Enviando…' : 'Confirmar inscripción'}</button>
        </div>
      </div>}
    </form>
  );
}

export default function Page() { return <Suspense><Form /></Suspense>; }
