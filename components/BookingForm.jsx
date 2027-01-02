'use client';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Field, Spinner, Select, DateInput } from '@/components/ui';
import { api } from '@/lib/clientApi';
import { formatMoney } from '@/lib/money';
import { DAY_NAMES } from '@/lib/dates';

const dateLabel = (d) => {
  const [y, m, day] = d.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
  return `${DAY_NAMES[dow][0].toUpperCase()}${DAY_NAMES[dow].slice(1)} ${String(day).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
};
const ageOnDate = (birth, on) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth || '') || !on) return null;
  const [by, bm, bd] = birth.split('-').map(Number);
  const [ty, tm, td] = on.split('-').map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
};

/** Reserva de una clase de prueba (`kind="prueba"`) o de una clase suelta (`kind="suelta"`): misma pantalla, distinto precio. */
export default function BookingForm({ kind = 'prueba' }) {
  const suelta = kind === 'suelta';
  const [opts, setOpts] = useState(null);
  const [students, setStudents] = useState([]);
  const [who, setWho] = useState('');   // '' = otra persona · id de alumna de la cuenta
  const [owes, setOwes] = useState(null); // ¿debe inscripción? (sólo clase suelta)
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState(false);
  const [v, setV] = useState({ programId: '', groupId: '', date: '', fullName: '', email: '', phone: '', birthDate: '', guardianName: '', notes: '', website: '' });
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));

  useEffect(() => {
    fetch(`/api/public/trial?kind=${kind}`).then((r) => r.json()).then((d) => (d.success ? setOpts(d) : setError(d.error || 'No pudimos cargar las clases.'))).catch(() => setError('No pudimos cargar las clases.'));
    // Si ya tiene sesión iniciada, se completan sus datos (y la reserva queda en su cuenta)
    fetch('/api/account/auth/me').then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (d?.user) { setAccount(true); setV((x) => ({ ...x, fullName: x.fullName || d.user.name || '', email: x.email || d.user.email || '', phone: x.phone || d.user.phone || '' })); }
    }).catch(() => {});
    // Con cuenta: se ofrecen sus alumnas y la edad se calcula sola con su fecha de nacimiento
    fetch('/api/account/students').then((r) => (r.ok ? r.json() : null)).then((d) => { if (d?.students) setStudents(d.students); }).catch(() => {});
  }, [kind]);

  // Clase suelta: ¿esta persona debe inscripción? (primera vez o 2 meses sin clases). Se consulta por su cuenta o su email.
  useEffect(() => {
    if (!suelta) return;
    const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email);
    if (!account && !ok) { setOwes(null); return; }
    const t = setTimeout(() => {
      fetch(`/api/public/trial?kind=suelta&email=${encodeURIComponent(v.email)}`).then((r) => r.json()).then((d) => setOwes(d.success ? d.owesInscription : null)).catch(() => {});
    }, 400);
    return () => clearTimeout(t);
  }, [suelta, account, v.email]);

  function chooseWho(id) {
    setWho(id);
    const st = students.find((x) => String(x.id) === String(id));
    if (!st) return setV((x) => ({ ...x, birthDate: '', guardianName: '' }));
    setV((x) => ({ ...x, fullName: `${st.first_name} ${st.last_name}`.trim(), birthDate: String(st.birth_date).slice(0, 10), email: st.email || x.email, phone: st.phone || x.phone, guardianName: x.guardianName }));
  }

  const program = useMemo(() => opts?.programs.find((p) => String(p.id) === v.programId), [opts, v.programId]);
  const group = useMemo(() => program?.groups.find((g) => String(g.id) === v.groupId), [program, v.groupId]);
  const age = ageOnDate(v.birthDate, v.date);
  const minor = age !== null && age < 18;
  const fee = suelta ? (program?.single_class_fee || 0) : (opts?.price || 0);
  const inscription = suelta && owes && program && !program.seasonal ? program.enrollment_fee || 0 : 0;
  const total = fee + inscription;

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError(''); setFieldErrors({});
    try {
      const d = await api('/api/public/trial', { method: 'POST', json: { ...v, groupId: Number(v.groupId), kind } });
      window.location.href = d.token ? `/prueba/${d.token}` : '/';
    } catch (err) { setError(err.message); setFieldErrors(err.fields || {}); setBusy(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  }

  return (
    <main className="container legal" style={{ maxWidth: 680 }}>
      <p><a href="/">Volver al inicio</a></p>
      <h1>{suelta ? 'Reservá una clase suelta' : 'Reservá tu clase de prueba'}</h1>
      {!opts && !error && <Spinner />}
      {error && !opts && <Alert kind="bad">{error}</Alert>}
      {opts && !opts.enabled && <Alert kind="info">Por ahora no tomamos reservas de {suelta ? 'clase suelta' : 'clase de prueba'}. Escribinos y te ayudamos.</Alert>}
      {opts?.enabled && (
        <>
          {suelta ? (
            <p>Una sola clase, <strong>sin inscribirte por mes</strong> y sin crear una cuenta. Cada actividad tiene su valor por clase y se abona <strong>antes de la clase</strong>, por transferencia con comprobante o en efectivo en la escuela. Si es tu primera vez en la escuela, o pasaron 2 meses sin clases, se suma la <strong>inscripción</strong> de la actividad. ¿Es tu primera vez y querés probar antes? Mirá la <a href="/prueba">clase de prueba</a>.</p>
          ) : (
            <p>Probá una clase antes de inscribirte, <strong>sin crear una cuenta</strong>. Cuesta <strong>{formatMoney(opts.price)}</strong> y se abona <strong>antes de la clase</strong>. Si después decidís inscribirte, ese importe se descuenta de la inscripción.</p>
          )}
          {account && <Alert kind="ok">Estás con tu cuenta: tus datos ya están cargados y la reserva queda en tu perfil.</Alert>}
          {!account && <p className="muted small">¿Ya tenés cuenta? <a href={`/account/login?next=/${suelta ? 'clase-suelta' : 'prueba'}`}>Ingresá</a> para completar tus datos más rápido. No es necesario.</p>}
          {opts.programs.length === 0 && <Alert kind="warn">No hay días disponibles por el momento. Volvé a mirar más adelante o escribinos.</Alert>}

          {opts.programs.length > 0 && (
            <form onSubmit={submit} noValidate>
              <Alert kind="bad">{error}</Alert>
              <div className="card">
                <h2>1. Elegí la actividad y el día</h2>
                <Field label="Actividad" error={fieldErrors.program}>
                  <Select value={v.programId} onChange={(e) => setV((x) => ({ ...x, programId: e.target.value, groupId: '', date: '' }))}>
                    <option value="">Elegí una actividad…</option>
                    {opts.programs.map((p) => <option key={p.id} value={p.id}>{p.name}{p.level_label ? ` · ${p.level_label}` : ''}{suelta ? ` — ${formatMoney(p.single_class_fee)} por clase` : ''}</option>)}
                  </Select>
                </Field>
                {program?.description && <p className="muted small">{program.description}</p>}
                {program && (
                  <Field label="Horario">
                    <Select value={v.groupId} onChange={(e) => setV((x) => ({ ...x, groupId: e.target.value, date: '' }))}>
                      <option value="">Elegí un horario…</option>
                      {program.groups.map((g) => <option key={g.id} value={g.id}>{[g.label, g.schedule].filter(Boolean).join(' — ')}</option>)}
                    </Select>
                  </Field>
                )}
                {group && (
                  <Field label="Día de la clase" error={fieldErrors.date}>
                    <Select value={v.date} onChange={set('date')}>
                      <option value="">Elegí un día…</option>
                      {group.dates.map((d) => <option key={d} value={d}>{dateLabel(d)}</option>)}
                    </Select>
                  </Field>
                )}
              </div>

              <div className="card">
                <h2>2. Tus datos</h2>
                <p className="muted small">Son de la persona que va a hacer la clase. Si es menor de edad, completá igual los datos del menor y el adulto responsable.</p>
                {account && students.length > 0 && (
                  <Field label="¿Quién va a la clase?" hint="Si ya está cargada en tu cuenta, su edad se calcula sola.">
                    <Select value={who} onChange={(e) => chooseWho(e.target.value)}>
                      <option value="">Otra persona</option>
                      {students.map((st) => <option key={st.id} value={st.id}>{st.first_name} {st.last_name}</option>)}
                    </Select>
                  </Field>
                )}
                <div className="grid2">
                  <Field label="Nombre y apellido" error={fieldErrors.fullName}><input type="text" autoComplete="name" value={v.fullName} onChange={set('fullName')} /></Field>
                  {who ? <Field label="Edad" error={fieldErrors.birthDate}><input type="text" readOnly value={age === null ? '—' : `${age} años (según su fecha de nacimiento)`} /></Field> : <Field label="Fecha de nacimiento" error={fieldErrors.birthDate}><DateInput value={v.birthDate} onChange={set('birthDate')} /></Field>}
                  <Field label="Email" hint="Ahí te mandamos la reserva." error={fieldErrors.email}><input type="email" autoComplete="email" value={v.email} onChange={set('email')} /></Field>
                  <Field label="Teléfono / WhatsApp" error={fieldErrors.phone}><input type="tel" autoComplete="tel" value={v.phone} onChange={set('phone')} /></Field>
                </div>
                {minor && <Field label="Nombre del adulto responsable" error={fieldErrors.guardianName}><input type="text" value={v.guardianName} onChange={set('guardianName')} /></Field>}
                <Field label="¿Algo que debamos saber? (opcional)" hint="Lesiones, experiencia previa, etc."><textarea value={v.notes} onChange={set('notes')} maxLength={500} /></Field>
                <input type="text" name="website" value={v.website} onChange={set('website')} tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }} />
              </div>

              <div className="card flat">
                <div className="row between"><span>{suelta ? 'Clase suelta' : 'Clase de prueba'}</span><strong>{suelta && !program ? '—' : formatMoney(fee)}</strong></div>
                {suelta && program && inscription > 0 && <div className="row between"><span>Inscripción (primera vez o 2 meses sin clases)</span><strong>{formatMoney(inscription)}</strong></div>}
                {suelta && program && !program.seasonal && owes === false && program.enrollment_fee > 0 && <p className="muted small" style={{ margin: '.3rem 0 0' }}>No pagás inscripción: venís cursando hace poco.</p>}
                {suelta && program && !program.seasonal && owes === null && program.enrollment_fee > 0 && <p className="muted small" style={{ margin: '.3rem 0 0' }}>Si es tu primera vez o pasaron 2 meses sin clases, se suma la inscripción de {formatMoney(program.enrollment_fee)}. Escribí tu email y lo calculamos.</p>}
                {suelta && program && inscription > 0 && <div className="row between" style={{ marginTop: '.4rem', borderTop: '1px solid var(--line)', paddingTop: '.4rem' }}><span>Total</span><strong>{formatMoney(total)}</strong></div>}
                <p className="muted small" style={{ margin: '.4rem 0 0' }}>Después de reservar te mostramos los datos para transferir y podés subir el comprobante. El lugar queda confirmado cuando verificamos el pago.</p>
              </div>
              <p className="center"><button className="btn btn-primary" disabled={busy || !v.date}>{busy ? 'Reservando…' : suelta ? 'Reservar clase suelta' : 'Reservar clase de prueba'}</button></p>
            </form>
          )}
        </>
      )}
    </main>
  );
}
