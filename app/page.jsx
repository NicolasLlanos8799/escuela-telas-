import { PublicHeader, PublicFooter } from '@/components/PublicChrome';
import { ACTIVITIES } from '@/lib/activities';

export default function Home() {
  return (
    <main className="ifa-home">
      <PublicHeader active="inicio" />

      <section className="ifa-hero">
        <div className="ifa-hero-image" role="img" aria-label="Acróbata en telas aéreas moradas realizando un split en el aire" />
        <div className="ifa-hero-shade" />
        <div className="ifa-hero-content">
          <p className="ifa-eyebrow ifa-eyebrow-light">IFA · INSTITUTO DE FORMACIÓN AÉREA</p>
          <h1>El movimiento<br />es otra forma de<br /><em>expresarte.</em></h1>
          <p className="ifa-hero-copy">Enseñar es mucho más que transmitir movimientos: acompañamos a cada persona a descubrir su potencial.</p>
          <div className="ifa-hero-actions">
            <a className="ifa-button ifa-button-primary" href="#actividades">Descubrí las actividades</a>
            <a className="ifa-button ifa-button-outline" href="/escuela">Conocé la escuela</a>
          </div>
        </div>
        <div className="ifa-hero-note"><span>01 / 04</span><span>FUERZA · EXPRESIÓN · COMUNIDAD</span></div>
      </section>

      <section className="ifa-activities" id="actividades">
        <div className="ifa-section-heading">
          <div>
            <p className="ifa-eyebrow">DESCUBRÍ IFA</p>
            <h2>Encontrá tu disciplina.</h2>
            <p className="ifa-section-intro">Elegí la actividad que más te inspire y conocé las opciones para empezar.</p>
          </div>
          <a className="ifa-text-link" href="/actividades">Ver opciones</a>
        </div>
        <div className="ifa-activity-grid">
          {ACTIVITIES.map((activity, i) => (
            <a className="ifa-activity-card" href={`/actividades/${activity.slug}`} key={activity.slug}>
              <span className="ifa-card-number">0{i + 1} / 0{ACTIVITIES.length}</span>
              <span className="ifa-card-tag">{activity.tag}</span>
              <span className="ifa-card-bottom">
                <span><strong>{activity.title}</strong><small>{activity.description}</small></span>
              </span>
            </a>
          ))}
        </div>
      </section>

      <section className="ifa-story" id="escuela">
        <img src="/images/escuela/01-premio-mejor-academia.jpg" alt="IFA premiada como Mejor Academia" loading="lazy" />
        <div>
          <p className="ifa-eyebrow ifa-eyebrow-light">NUESTRA HISTORIA</p>
          <h2>La escuela</h2>
          <p>IFA es una institución dedicada a la formación y el desarrollo de la acrobacia aérea. Desde hace seis años, trabajamos para brindar una enseñanza integral que combina técnica, preparación física y expresión artística.</p>
          <a className="ifa-button ifa-button-primary" href="/escuela">Conocé nuestra historia</a>
        </div>
      </section>

      <section className="ifa-start">
        <div>
          <p className="ifa-eyebrow ifa-eyebrow-light">¿CÓMO ME INSCRIBO?</p>
          <h2>Empezá a <em>volar.</em></h2>
          <ol className="ifa-start-list">
            <li>Creá tu cuenta con Google o con tu email.</li>
            <li>Cargá los datos de quien va a cursar: vos o alguien a tu cargo.</li>
            <li>Elegí grupo y horario, y confirmá la inscripción.</li>
            <li>Pagá por transferencia y subí el comprobante en «Mis cuotas».</li>
          </ol>
          <div className="ifa-hero-actions">
            <a className="ifa-button ifa-button-primary" href="/account/inscripcion">Inscribirme</a>
            <a className="ifa-button ifa-button-outline" href="/prueba">Reservar clase de prueba</a>
          </div>
        </div>
        <img src="/images/escuela/03-acrobacia-en-telas.jpg" alt="Alumna de IFA haciendo una figura en telas" loading="lazy" />
      </section>

      <PublicFooter />
    </main>
  );
}
