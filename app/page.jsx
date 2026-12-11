import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { loadCatalog } from '@/lib/enroll';
import { formatMoney } from '@/lib/money';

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

const waLink = (phone) => {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.length < 8) return null;
  if (!d.startsWith('54')) d = '54' + d.replace(/^0/, '');
  return `https://wa.me/${d}`;
};
const dm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const price = (n) => (Number(n) > 0 ? formatMoney(n) + ' / mes' : null);

const PEOPLE = (n) => (n === 1 ? '1 lugar' : `${n} lugares`);

export default async function Home() {
  const { settings, programs } = await load();

  return (
    <>
      <header className="site-header">
        <div className="container">
          <a href="/" className="brand"><img className="logo" src="/logo.png" alt="" /><span><span className="bt">{settings.business_name}</span>{settings.business_subtitle && <small>{settings.business_subtitle}</small>}</span></a>
          <nav className="row">
            <a className="nav-link" href="#clases">Clases</a>
            <a className="nav-link" href="#preguntas">Preguntas</a>
            <a className="nav-link" href="#contacto">Contacto</a>
            <a className="btn btn-ghost btn-sm" href="/account/login">Ingresar</a>
          </nav>
        </div>
      </header>

      <section className="hero">
        <div className="container">
          <h1>Acrobacia en telas para todas las edades</h1>
          <p>Clases según edad y nivel, con grupos reducidos y profes especializadas. Inscribite una sola vez en el año, pagá tu cuota por transferencia y llevá todo desde el celular.</p>
          {settings.enrollment_open
            ? <div className="row"><a className="btn btn-primary" href="/account/inscripcion">Quiero inscribirme {settings.enrollment_year}</a><a className="btn btn-ghost hero-sec" href="#clases">Ver clases y horarios</a></div>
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
              {p.starts_on && <p className="small"><span className="badge info">Temporada</span> Del {dm(p.starts_on)} al {dm(p.ends_on || p.starts_on)}{Number(p.enrollment_fee) > 0 && <> · <strong>Inscripción {formatMoney(p.enrollment_fee)}</strong> (pago único, se suma a la primera cuota)</>}</p>}
              {p.description && <p className="muted small">{p.description}</p>}
              {p.kind === 'competencia' && p.plans.length > 0 && (
                <p className="small"><strong>Planes:</strong> {p.plans.map((pl) => pl.name + (price(pl.monthly_fee) ? ` (${formatMoney(pl.monthly_fee)})` : '')).join(', ')} — elegís el que mejor se adapte a tu entrenamiento.</p>
              )}
              {p.groups.map((g) => (
                <div className="group-line" key={g.id}>
                  <div>
                    <strong>{[g.label, p.kind === 'competencia' && g.component && ({ entrenamiento: 'Entrenamiento', preparacion_fisica: 'Preparación física', tecnica: 'Técnica', practica_libre: 'Práctica libre' }[g.component])].filter(Boolean).join(' · ') || 'Horario'}</strong>
                    <div className="muted small">{g.schedule}</div>
                  </div>
                  <div className="group-right">
                    {price(g.monthly_fee) && <strong className="price">{price(g.monthly_fee)}</strong>}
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

        <section className="section" id="preguntas">
          <h2>Preguntas frecuentes</h2>
          <div className="faq">
            <details><summary>¿Cuándo y cómo se paga la cuota?</summary><p>Se paga todos los meses del 1 al {settings.fee_due_day}, por transferencia. Subís el comprobante desde tu cuenta y la escuela lo confirma. Pasado el día {settings.fee_due_day} la cuota lleva un recargo{settings.surcharge_type === 'percent' ? ` del ${settings.surcharge_value}%` : ` de ${formatMoney(settings.surcharge_value)}`}.</p></details>
            <details><summary>¿Hay que pagar matrícula?</summary><p>No. Solo se abona la cuota mensual del grupo elegido.</p></details>
            <details><summary>¿Cada cuánto me inscribo?</summary><p>Una sola vez al año. Quienes ya cursan pueden renovar con un clic antes de que se abra la inscripción general.</p></details>
            <details><summary>¿Qué pasa si el grupo está completo?</summary><p>Podés anotarte en la lista de espera. Cuando se libera un lugar, se le ofrece a la primera persona de la fila y se le reserva unas horas para confirmar.</p></details>
            <details><summary>¿Puedo darme de baja?</summary><p>Sí, desde tu cuenta, cuando quieras. El lugar queda libre para otra persona.</p></details>
            <details><summary>¿Qué documentación piden?</summary><p>Foto del DNI y certificado médico de la persona que cursa. Se suben desde el celular al inscribirse.</p></details>
            <details><summary>¿Puedo inscribir a mi hija o hijo?</summary><p>Sí. Con tu cuenta podés inscribirte vos y también inscribir a otras personas a tu cargo; en menores de edad se piden los datos del adulto responsable.</p></details>
          </div>
        </section>

        <section className="section" id="contacto">
          <h2>Contacto</h2>
          <div className="card contact">
            {settings.address && <p><strong>Dónde estamos</strong><br /><span className="muted">{settings.address}</span></p>}
            <div className="row">
              {waLink(settings.phone) && <a className="btn btn-primary" href={waLink(settings.phone)} target="_blank" rel="noopener noreferrer">WhatsApp {settings.phone}</a>}
              {settings.instagram && <a className="btn btn-ghost" href={`https://instagram.com/${settings.instagram}`} target="_blank" rel="noopener noreferrer">Instagram @{settings.instagram}</a>}
              {settings.notify_owner_email && <a className="btn btn-ghost" href={`mailto:${settings.notify_owner_email}`}>{settings.notify_owner_email}</a>}
            </div>
            {!settings.phone && !settings.instagram && !settings.address && <p className="muted">Escribinos desde tu cuenta una vez inscripta, o seguinos en redes.</p>}
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container row between">
          <span>{settings.business_name}{settings.address ? ` · ${settings.address}` : ''}</span>
          <span><a href="/terminos">Términos</a> · <a href="/privacidad">Privacidad</a></span>
        </div>
      </footer>
    </>
  );
}
