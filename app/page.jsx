import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { loadCatalog } from '@/lib/enroll';

export const dynamic = 'force-dynamic';

async function load() {
  try {
    const settings = await getSettings();
    const programs = await loadCatalog({ query }, settings.enrollment_year);
    return { settings, programs };
  } catch (err) {
    console.error('[home] no se pudo leer el catálogo:', err.message);
    return { settings: await getSettings(), programs: [] };
  }
}

const PEOPLE = (n) => (n === 1 ? '1 lugar' : `${n} lugares`);

export default async function Home() {
  const { settings, programs } = await load();

  return (
    <>
      <header className="site-header">
        <div className="container">
          <a href="/" className="brand"><img className="logo" src="/logo.png" alt="" /><span><span className="bt">{settings.business_name}</span>{settings.business_subtitle && <small>{settings.business_subtitle}</small>}</span></a>
          <nav className="row">
            <a className="btn btn-ghost btn-sm" href="/account/login">Ingresar</a>
          </nav>
        </div>
      </header>

      <section className="hero">
        <div className="container">
          <h1>Acrobacia en telas para todas las edades</h1>
          <p>Clases según edad y nivel, con grupos reducidos y profes especializadas. Inscribite una sola vez en el año, pagá tu cuota por transferencia y llevá todo desde el celular.</p>
          {settings.enrollment_open
            ? <a className="btn btn-primary" href="/account/inscripcion">Quiero inscribirme {settings.enrollment_year}</a>
            : <p><strong>Las inscripciones están cerradas por el momento.</strong></p>}
        </div>
      </section>

      <main className="container">
        <section className="section" id="como">
          <h2>Cómo funciona</h2>
          <ol className="steps">
            <li><strong>Creá tu cuenta</strong><br /><span className="muted small">Con tu email. Una sola cuenta sirve para inscribirte vos o inscribir a otra persona a tu cargo.</span></li>
            <li><strong>Completá la inscripción</strong><br /><span className="muted small">Tus datos (o los de la persona que cursa), foto del DNI y certificado médico. Elegís el grupo y el horario.</span></li>
            <li><strong>Pagá tu cuota del 1 al {settings.fee_due_day}</strong><br /><span className="muted small">Por transferencia, subiendo el comprobante. Te avisamos antes de que venza.</span></li>
            <li><strong>¿No seguís? Date de baja</strong><br /><span className="muted small">Desde tu cuenta, cuando quieras. El lugar queda libre para otra persona.</span></li>
          </ol>
        </section>

        <section className="section" id="clases">
          <h2>Clases y horarios {settings.enrollment_year}</h2>
          <p className="muted">El cupo es limitado. Cada inscripción queda en un grupo y horario fijo.</p>
          {programs.length === 0 && <div className="card muted">Pronto vamos a publicar los grupos del año.</div>}
          {programs.map((p) => (
            <article key={p.id} className="card program">
              <div className="program-head">
                <h3>{p.kind === 'competencia' ? 'Competencia' : `Clase de ${p.name}`}</h3>
                <span className="muted small">{[p.level_label, p.teacher_name && `Prof. ${p.teacher_name}`].filter(Boolean).join(' · ')}</span>
              </div>
              {p.description && <p className="muted small">{p.description}</p>}
              {p.kind === 'competencia' && p.plans.length > 0 && (
                <p className="small"><strong>Planes:</strong> {p.plans.map((pl) => pl.name).join(', ')} — elegís el que mejor se adapte a tu entrenamiento.</p>
              )}
              {p.groups.map((g) => (
                <div className="group-line" key={g.id}>
                  <div>
                    <strong>{[g.label, p.kind === 'competencia' && g.component && ({ entrenamiento: 'Entrenamiento', preparacion_fisica: 'Preparación física', tecnica: 'Técnica', practica_libre: 'Práctica libre' }[g.component])].filter(Boolean).join(' · ') || 'Horario'}</strong>
                    <div className="muted small">{g.schedule}</div>
                  </div>
                  {g.full ? <span className="badge bad">Completo</span> : <span className={`badge ${g.left <= 3 ? 'warn' : 'ok'}`}>{PEOPLE(g.left)}</span>}
                </div>
              ))}
            </article>
          ))}
          {settings.enrollment_open && programs.length > 0 && (
            <p className="center"><a className="btn btn-primary" href="/account/inscripcion">Inscribirme</a></p>
          )}
        </section>
      </main>

      <footer className="site-footer">
        <div className="container row between">
          <span>{settings.business_name}{settings.address ? ` · ${settings.address}` : ''}</span>
          <span>{settings.phone ? `Consultas: ${settings.phone}` : ''}</span>
        </div>
      </footer>
    </>
  );
}
