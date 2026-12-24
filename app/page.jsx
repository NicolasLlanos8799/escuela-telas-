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
        <div className="ifa-hero-note"><span>FUERZA · EXPRESIÓN · COMUNIDAD</span></div>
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

      <section className="ifa-how">
        <div className="ifa-how-title">
          <p className="ifa-eyebrow">¿CÓMO EMPEZAR?</p>
          <h2>Sumarte es fácil.</h2>
          <p>Te acompañamos desde el primer paso.</p>
        </div>
        <div className="ifa-steps">
          <a className="ifa-step" href="#actividades">
            <span className="ifa-step-index">1</span>
            <h3>Elegí una actividad</h3>
            <p>Explorá las disciplinas y encontrá la que va con vos.</p>
            <span className="ifa-step-more">Ver actividades</span>
          </a>
          <a className="ifa-step" href="/actividades">
            <span className="ifa-step-index">2</span>
            <h3>Conocé los grupos</h3>
            <p>Revisá niveles, horarios y opciones disponibles.</p>
            <span className="ifa-step-more">Ver grupos y horarios</span>
          </a>
          <a className="ifa-step" href="/account/inscripcion">
            <span className="ifa-step-index">3</span>
            <h3>Empezá a volar</h3>
            <p>Completá tu inscripción y preparate para empezar.</p>
            <span className="ifa-step-more">Inscribirme</span>
          </a>
        </div>
      </section>

      <PublicFooter />
    </main>
  );
}
