import { Fragment } from 'react';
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
const paragraphs = (text) => String(text || '').split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean);

export default async function Home() {
  const { settings, programs } = await load();
  const about = paragraphs(settings.about_text);
  const rate = (v) => (settings.surcharge_type === 'percent' ? `${Number(v)}%` : formatMoney(v));
  const due = Number(settings.fee_due_day);
  const tier1 = Number(settings.surcharge_tier1_until_day);
  const block = Number(settings.block_after_day);

  return (
    <>
      <header className="site-header">
        <div className="container">
          <a href="/" className="brand"><img className="logo" src="/logo.png" alt="" /><span><span className="bt">{settings.business_name}</span>{settings.business_subtitle && <small>{settings.business_subtitle}</small>}</span></a>
          <nav className="row">
            {about.length > 0 && <a className="nav-link" href="#historia">Nuestra historia</a>}
            <a className="nav-link" href="#clases">Clases</a>
            <a className="nav-link" href="#pagos">Pagos</a>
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
            ? <div className="row"><a className="btn btn-primary" href="/account/inscripcion">Quiero inscribirme {settings.enrollment_year}</a>{settings.trial_enabled && <a className="btn btn-ghost hero-sec" href="/prueba">Clase de prueba {formatMoney(settings.trial_price)}</a>}<a className="btn btn-ghost hero-sec" href="#clases">Ver clases y horarios</a></div>
            : <><p><strong>Las inscripciones están cerradas por el momento.</strong></p>{settings.trial_enabled && <p><a className="btn btn-ghost hero-sec" href="/prueba">Reservar clase de prueba</a></p>}</>}
        </div>
      </section>

      <main className="container">
        {about.length > 0 && (
          <section className="section" id="historia">
            <h2>Nuestra historia</h2>
            <div className="card about">{about.map((t, i) => <p key={i} style={{ whiteSpace: 'pre-line' }}>{t}</p>)}</div>
          </section>
        )}

        <section className="section" id="como">
          <h2>Cómo funciona</h2>
          <ol className="steps">
            <li><strong>Creá tu cuenta</strong><br /><span className="muted small">Con tu email. Una sola cuenta sirve para inscribirte vos o inscribir a otra persona a tu cargo.</span></li>
            <li><strong>Completá la inscripción</strong><br /><span className="muted small">Tus datos (o los de la persona que cursa), foto del DNI y certificado médico. Elegís el grupo y el horario.</span></li>
            <li><strong>Pagá tu cuota del 1 al {settings.fee_due_day}</strong><br /><span className="muted small">Por transferencia, subiendo el comprobante. Te avisamos antes de que venza.</span></li>
            <li><strong>¿No seguís? Date de baja antes de que empiece el mes</strong><br /><span className="muted small">Desde tu cuenta. El lugar queda libre para otra persona.</span></li>
          </ol>
        </section>

        <section className="section" id="clases">
          <h2>Clases y horarios {settings.enrollment_year}</h2>
          <p className="muted">El cupo es limitado. Cada inscripción queda en un grupo y horario fijo.</p>
          {programs.length === 0 && <div className="card muted">Pronto vamos a publicar los grupos del año.</div>}
          {[...programs].sort((a, b) => Boolean(b.starts_on) - Boolean(a.starts_on)).map((p, i, arr) => (
            <Fragment key={p.id}>
            {arr.some((x) => x.starts_on) && arr.some((x) => !x.starts_on) && (i === 0 || Boolean(arr[i - 1].starts_on) !== Boolean(p.starts_on)) && (
              <h3 style={{ margin: i === 0 ? '0 0 .6rem' : '1.6rem 0 .6rem' }}>{p.starts_on ? '☀️ Cursos de verano y temporada' : '📚 Año regular (marzo a diciembre)'}</h3>
            )}
            <article className="card program">
              <div className="program-head">
                <h3>{p.kind === 'competencia' ? 'Competencia' : `Clase de ${p.name}`}</h3>
                <span className="muted small">{[p.level_label, p.teacher_name && `Prof. ${p.teacher_name}`].filter(Boolean).join(' · ')}</span>
              </div>
              {p.starts_on && <p className="small"><span className="badge info">Temporada</span> Del {dm(p.starts_on)} al {dm(p.ends_on || p.starts_on)}{Number(p.enrollment_fee) > 0 && <> · <strong>Inscripción {formatMoney(p.enrollment_fee)}</strong> (pago único, se suma a la primera cuota)</>}</p>}
              {p.description && <p className="muted small">{p.description}</p>}
              {p.kind === 'competencia' && p.plans.length > 0 && (
                <p className="small"><strong>Planes:</strong> {p.plans.map((pl) => pl.name + (price(pl.monthly_fee) ? ` (${formatMoney(pl.monthly_fee)})` : '')).join(', ')} — elegís el que mejor se adapte a tu entrenamiento.</p>
              )}
              {p.groups.length > 0 && p.groups.every((g) => g.full) && <p className="muted small">Por ahora no quedan lugares en esta clase.</p>}
              {p.groups.filter((g) => !g.full).map((g) => (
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
            </Fragment>
          ))}
          {settings.enrollment_open && programs.length > 0 && (
            <p className="center"><a className="btn btn-primary" href="/account/inscripcion">Inscribirme</a></p>
          )}
        </section>

        <section className="section" id="pagos">
          <h2>Condiciones de pago</h2>
          <div className="card payment-terms">
            <h3>Cuota mensual</h3>
            <ul>
              <li>Se abona <strong>entre el 1 y el {due}</strong> de cada mes.</li>
              <li>Del {due + 1} al {tier1}: recargo del <strong>{rate(settings.surcharge_value)}</strong>.</li>
              <li>Del {tier1 + 1} al {block}: recargo del <strong>{rate(settings.surcharge2_value)}</strong>.</li>
              <li>Pasado el {block}: <strong>no se puede ingresar a clase</strong> hasta abonar.</li>
            </ul>
            <p className="muted small">No hay reintegro si la persona no asistió a clase por causas personales.</p>

            <h3>Clase suelta</h3>
            <p>Se abona antes de realizarla.</p>

            <h3>Clase de prueba</h3>
            <ul>
              <li>Vale <strong>{formatMoney(settings.trial_price)}</strong> y se abona antes de realizarla.</li>
              <li>Podés reservarla vos, con o sin cuenta, desde <a href="/prueba">Clase de prueba</a>.</li>
              <li>Si decidís continuar, se descuenta de la inscripción.</li>
            </ul>

            <h3>Inscripción</h3>
            <p>La abonan quienes se suman por primera vez y quienes dejaron de tomar clases por 2 meses o más.</p>

            <h3>Bajas</h3>
            <p>Si no querés continuar, tenés que darte de baja <strong>antes de que comience el mes</strong>. Si no, la cuota de ese mes debe ser abonada.</p>
          </div>
        </section>

        <section className="section" id="preguntas">
          <h2>Preguntas frecuentes</h2>
          <div className="faq">
            <details><summary>¿Cuándo y cómo se paga la cuota?</summary><p>Se paga todos los meses del 1 al {due}, por transferencia. Subís el comprobante desde tu cuenta y la escuela lo confirma. Del {due + 1} al {tier1} la cuota lleva un recargo del {rate(settings.surcharge_value)} y del {tier1 + 1} al {block} del {rate(settings.surcharge2_value)}. Pasado el {block} no se puede ingresar a clase hasta abonar.</p></details>
            <details><summary>¿Hay que pagar inscripción?</summary><p>Sí, pero solo quienes se suman por primera vez y quienes dejaron de tomar clases por 2 meses o más. Quienes siguen cursando con normalidad no la vuelven a pagar. Si hiciste una clase de prueba, se descuenta de la inscripción.</p></details>
            <details><summary>¿Puedo hacer una clase de prueba?</summary><p>Sí, en cualquier actividad. Cuesta {formatMoney(settings.trial_price)}, se abona antes de la clase y la podés reservar <a href="/prueba">acá</a> sin necesidad de crear una cuenta. Si después decidís continuar, ese pago se descuenta de la inscripción.</p></details>
            <details><summary>¿Y una clase suelta?</summary><p>Se abona antes de realizarla. Consultanos por WhatsApp para coordinarla.</p></details>
            <details><summary>¿Cada cuánto me inscribo?</summary><p>Una sola vez al año. Quienes ya cursan pueden renovar con un clic antes de que se abra la inscripción general.</p></details>
            <details><summary>¿Qué pasa si el grupo está completo?</summary><p>Podés anotarte en la lista de espera. Cuando se libera un lugar, se le ofrece a la primera persona de la fila y se le reserva unas horas para confirmar.</p></details>
            <details><summary>¿Puedo darme de baja?</summary><p>Sí, desde tu cuenta. Tiene que ser antes de que comience el mes: si ya empezó, esa cuota debe abonarse. El lugar queda libre para otra persona.</p></details>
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
