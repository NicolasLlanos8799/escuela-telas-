'use client';
import { useEffect, useState } from 'react';
import { Alert, Field, PageHead, Spinner, Select, DateInput } from '@/components/ui';
import { api } from '@/lib/clientApi';

const EMPTY = { first_name: '', last_name: '', dni: '', birth_date: '', phone: '', email: '', health_insurance: '', emergency_name: '', emergency_phone: '', medical_notes: '', guardian_name: '', guardian_dni: '', guardian_phone: '' };
import { COMPONENT_LABELS as COMPONENT, SHIFT_LABELS } from '@/lib/competition';

const usesShifts = (program) => program.groups.some((g) => g.shift); // pretemporada: se elige grupo por grupo
const planGroups = (program, plan, shift) => (!plan ? [] : program.groups.filter((g) => g.active && (plan.all_shifts || (g.shift === shift && plan.items.some((it) => it.component === g.component)))));

export default function Inscribir() {
  const [cat, setCat] = useState(null);
  const [q, setQ] = useState('');
  const [found, setFound] = useState([]);
  const [client, setClient] = useState(null);       // cuenta existente
  const [newClient, setNewClient] = useState(false);
  const [c, setC] = useState({ name: '', email: '', phone: '' });
  const [studentId, setStudentId] = useState('new');
  const [s, setS] = useState(EMPTY);
  const [picks, setPicks] = useState({});           // programId -> groupId
  const [plan, setPlan] = useState({});             // programId -> { planId, shift }
  const [opt, setOpt] = useState({ force: false, approve: true, notify: true, invite: true, year: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);

  useEffect(() => { api('/api/admin/catalog').then((d) => { setCat(d); setOpt((o) => ({ ...o, year: d.year })); }); }, []);
  useEffect(() => {
    const t = setTimeout(() => api(`/api/admin/clients?q=${encodeURIComponent(q.trim().length < 2 ? '' : q.trim())}`).then((d) => setFound(d.clients)).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [q]);

  if (!cat) return <Spinner />;
  const setC1 = (k) => (e) => setC((x) => ({ ...x, [k]: e.target.value }));
  const setS1 = (k) => (e) => setS((x) => ({ ...x, [k]: e.target.value }));
  const programs = cat.programs.filter((p) => p.active);

  async function submit(e) {
    e.preventDefault();
    setError(''); setErrors({});
    const selections = [
      ...Object.values(picks).filter(Boolean).map((groupId) => ({ groupId })),
      ...Object.values(plan).filter((p) => p.planId).map((p) => ({ planId: p.planId, shift: p.shift || undefined, groupIds: p.groupIds?.length ? p.groupIds : undefined })),
    ];
    if (!selections.length) return setError('Elegí al menos una clase.');
    const body = {
      ...(client ? { clientId: client.id } : { client: c }),
      ...(client && studentId !== 'new' ? { studentId: Number(studentId) } : { student: s }),
      selections, force: opt.force, approve: opt.approve, notify: opt.notify, invite: opt.invite, year: Number(opt.year),
    };
    setBusy(true);
    try { setDone(await api('/api/admin/enrollments', { method: 'POST', json: body })); window.scrollTo({ top: 0 }); }
    catch (err) { setError(err.message); setErrors(err.fields || {}); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    finally { setBusy(false); }
  }

  if (done) {
    return (
      <div className="card">
        <h2 style={{ fontSize: '1.4rem' }}>Inscripción cargada</h2>
        <p>{done.student.name} quedó inscripta{done.client.created ? ` (cuenta nueva: ${done.client.name})` : ''}:</p>
        <ul>{done.enrollments.map((x) => <li key={x.id}>{x.label} {x.status === 'pending' && <em className="muted">(pendiente de aprobación)</em>}</li>)}</ul>
        {done.emailSent && <p className="muted">Le mandamos el resumen por email.</p>}
        {done.inviteLink && <Alert kind="info">Para que pueda entrar a ver y pagar sus cuotas, le mandamos un enlace para crear su contraseña. Si no le llega, pasale este: <br /><input readOnly value={done.inviteLink} onFocus={(e) => e.target.select()} style={{ width: '100%' }} /></Alert>}
        <div className="row"><a className="btn btn-primary" href="/admin/inscribir">Cargar otra</a><a className="btn btn-ghost" href={`/admin/alumnas?id=${done.student.id}`}>Ver la ficha</a></div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <PageHead title="Inscribir a mano" sub="Para cuando alguien te escribe o viene en persona. Queda igual que si se inscribiera sola y se genera la cuota del mes." />
      <Alert kind="bad">{error}</Alert>

      <div className="card">
        <h2>1. Cuenta (quien se inscribe)</h2>
        {client ? (
          <div className="row between"><div><strong>{client.name}</strong><div className="muted small">{[client.email, client.phone].filter(Boolean).join(' · ') || 'Sin datos de contacto'}{client.has_account ? ' · ya tiene cuenta' : ''}</div></div>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setClient(null); setStudentId('new'); }}>Cambiar</button></div>
        ) : newClient ? (
          <>
            <div className="grid2">
              <Field label="Nombre del responsable" error={errors.client_name}><input value={c.name} onChange={setC1('name')} /></Field>
              <Field label="Teléfono"><input value={c.phone} onChange={setC1('phone')} /></Field>
            </div>
            <Field label="Email (opcional)" hint="Si lo cargás, le llegan el resumen y un enlace para crear su contraseña." error={errors.client_email}><input type="email" value={c.email} onChange={setC1('email')} /></Field>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNewClient(false)}>Buscar una cuenta existente</button>
          </>
        ) : (
          <>
            <Field label="Cuenta o persona" hint={`Elegí de la lista (${found.length} ${q.trim().length < 2 ? 'registradas' : 'encontradas'}) o filtrá por nombre, email, teléfono o DNI.`}><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrar por nombre, email, teléfono o DNI" /></Field>
            {found.length === 0 && <p className="muted small">No hay resultados.</p>}
            <div style={{ maxHeight: 380, overflowY: 'auto' }}>
            {found.map((f) => (
              <button type="button" key={f.id} className="opt" style={{ width: '100%', textAlign: 'left' }} onClick={() => { setClient(f); setFound([]); setQ(''); setOpt((o) => ({ ...o, invite: false })); if (f.students.length) setStudentId(String(f.students[0].id)); }}>
                <span><strong>{f.name}</strong> <span className="muted small">{[f.email, f.phone].filter(Boolean).join(' · ')}</span><br /><span className="muted small">{f.students.map((x) => `${x.first_name} ${x.last_name}`).join(', ') || 'Sin alumnas'}</span></span>
              </button>
            ))}
            </div>
            <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: '.6rem' }} onClick={() => { setNewClient(true); setOpt((o) => ({ ...o, invite: true })); }}>+ Es una cuenta nueva</button>
          </>
        )}
      </div>

      {(client || newClient) && (
        <div className="card">
          <h2>2. Alumna</h2>
          {client && client.students.length > 0 && (
            <Field label="¿Quién?"><Select value={studentId} onChange={(e) => setStudentId(e.target.value)}>{client.students.map((x) => <option key={x.id} value={x.id}>{x.first_name} {x.last_name}</option>)}<option value="new">Otra alumna nueva</option></Select></Field>
          )}
          {(!client || studentId === 'new') && (
            <>
              <div className="grid2">
                <Field label="Nombre" error={errors.first_name}><input value={s.first_name} onChange={setS1('first_name')} /></Field>
                <Field label="Apellido" error={errors.last_name}><input value={s.last_name} onChange={setS1('last_name')} /></Field>
                <Field label="DNI" error={errors.dni}><input inputMode="numeric" value={s.dni} onChange={setS1('dni')} /></Field>
                <Field label="Fecha de nacimiento" error={errors.birth_date}><DateInput value={s.birth_date} onChange={setS1('birth_date')} /></Field>
                <Field label="Contacto de emergencia" error={errors.emergency_name}><input value={s.emergency_name} onChange={setS1('emergency_name')} /></Field>
                <Field label="Teléfono de emergencia" error={errors.emergency_phone}><input value={s.emergency_phone} onChange={setS1('emergency_phone')} /></Field>
              </div>
              <p className="muted small">Si es menor de edad: datos del responsable.</p>
              <div className="grid2">
                <Field label="Responsable" error={errors.guardian_name}><input value={s.guardian_name} onChange={setS1('guardian_name')} /></Field>
                <Field label="DNI del responsable" error={errors.guardian_dni}><input value={s.guardian_dni} onChange={setS1('guardian_dni')} /></Field>
                <Field label="Teléfono del responsable" error={errors.guardian_phone}><input value={s.guardian_phone} onChange={setS1('guardian_phone')} /></Field>
              </div>
              <Field label="Lesiones o alergias (opcional)"><textarea value={s.medical_notes} onChange={setS1('medical_notes')} /></Field>
              <p className="muted small">El DNI y el certificado los puede subir quien tiene la cuenta después, o los ves en la ficha de la persona.</p>
            </>
          )}
        </div>
      )}

      {(client || newClient) && (
        <div className="card">
          <h2>3. Clases</h2>
          {programs.filter((p) => p.kind === 'regular').map((p) => (
            <div key={p.id} style={{ marginBottom: '.9rem' }}>
              <strong>{p.name}</strong> <span className="muted small">{p.teacher_name ? `Prof. ${p.teacher_name}` : ''}</span>
              {p.groups.filter((g) => g.active).map((g) => (
                <label key={g.id} className={`opt${picks[p.id] === g.id ? ' sel' : ''}`}>
                  <input type="radio" name={`p${p.id}`} checked={picks[p.id] === g.id} onChange={() => setPicks({ ...picks, [p.id]: g.id })} onClick={() => picks[p.id] === g.id && setPicks({ ...picks, [p.id]: null })} />
                  <span><strong>{g.label || 'Horario'}</strong> — {g.schedule}<br /><span className="muted small" style={g.full ? { color: 'var(--bad)' } : {}}>{g.taken}/{g.capacity} ocupados{g.full ? ' · completo (marcá “permitir pasarse del cupo”)' : ''}</span></span>
                </label>
              ))}
            </div>
          ))}
          {programs.filter((p) => p.kind === 'competencia').map((p) => {
            const pp = plan[p.id];
            const pl = pp && p.plans.find((x) => x.id === pp.planId);
            return (
              <div key={p.id} style={{ borderTop: '1px solid var(--line)', paddingTop: '.9rem' }}>
                <strong>{p.name}</strong>
                <Field label="Plan"><Select value={pp?.planId || ''} onChange={(e) => setPlan({ ...plan, [p.id]: e.target.value ? { planId: Number(e.target.value), shift: null, groupIds: [] } : undefined })}><option value="">Ninguno</option>{p.plans.filter((x) => x.active).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select></Field>
                {pl && !usesShifts(p) && pl.items.map((it) => (
                  <div key={it.component}>
                    <div className="label">{COMPONENT[it.component]} — elegí {it.count}</div>
                    {p.groups.filter((g) => g.component === it.component && g.active).map((g) => (
                      <label key={g.id} className={`opt${pp.groupIds.includes(g.id) ? ' sel' : ''}`}>
                        <input type="checkbox" checked={pp.groupIds.includes(g.id)} onChange={(e) => setPlan({ ...plan, [p.id]: { ...pp, groupIds: e.target.checked ? [...pp.groupIds, g.id] : pp.groupIds.filter((x) => x !== g.id) } })} />
                        <span><strong>{g.label}</strong> — {g.schedule} <span className="muted small">{g.taken}/{g.capacity}</span></span>
                      </label>
                    ))}
                  </div>
                ))}
                {pl && usesShifts(p) && pl.all_shifts && <p className="muted small">Plan libre: incluye los horarios de los dos grupos.</p>}
                {pl && usesShifts(p) && !pl.all_shifts && (
                  <>
                    <div className="label">Turno</div>
                    {Object.entries(SHIFT_LABELS).map(([key, label]) => {
                      const gs = planGroups(p, pl, key);
                      if (!gs.length) return null;
                      return (
                        <label key={key} className={`opt${pp.shift === key ? ' sel' : ''}`}>
                          <input type="radio" name={`shift${p.id}`} checked={pp.shift === key} onChange={() => setPlan({ ...plan, [p.id]: { ...pp, shift: key } })} />
                          <span><strong>{label}</strong>{gs.map((g) => <span key={g.id} style={{ display: 'block' }}>{COMPONENT[g.component]} — {g.schedule} <span className="muted small">{g.taken}/{g.capacity}</span></span>)}</span>
                        </label>
                      );
                    })}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {(client || newClient) && (
        <div className="card">
          <h2>Opciones</h2>
          {cat.renewalYear && <Field label="Año"><Select value={opt.year} onChange={(e) => setOpt({ ...opt, year: e.target.value })}><option value={cat.year}>{cat.year} (actual)</option><option value={cat.renewalYear}>{cat.renewalYear} (renovación)</option></Select></Field>}
          <label className="check"><input type="checkbox" checked={opt.approve} onChange={(e) => setOpt({ ...opt, approve: e.target.checked })} /><span>Competencia: confirmar directamente (sin pasar por aprobación)</span></label>
          <label className="check" style={{ marginTop: '.5rem' }}><input type="checkbox" checked={opt.force} onChange={(e) => setOpt({ ...opt, force: e.target.checked })} /><span>Permitir pasarse del cupo y de la edad indicada de la clase</span></label>
          <label className="check" style={{ marginTop: '.5rem' }}><input type="checkbox" checked={opt.notify} onChange={(e) => setOpt({ ...opt, notify: e.target.checked })} /><span>Avisar por email</span></label>
          {(newClient || !client?.has_account) && <label className="check" style={{ marginTop: '.5rem' }}><input type="checkbox" checked={opt.invite} onChange={(e) => setOpt({ ...opt, invite: e.target.checked })} /><span>Mandarle un enlace para crear su contraseña (si tiene email){!newClient && ' — anula el enlace anterior'}</span></label>}
        </div>
      )}

      {(client || newClient) && <div className="total-bar"><div className="container row" style={{ justifyContent: 'flex-end' }}><button className="btn btn-dark" disabled={busy}>{busy ? 'Guardando…' : 'Inscribir'}</button></div></div>}
    </form>
  );
}
