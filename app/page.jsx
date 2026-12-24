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
            <a className="ifa-button ifa-button-outline" href="#escuela">Conocé la escuela</a>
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
              <img src={activity.image} alt="" style={{ objectPosition: activity.position }} loading="lazy" />
              <span className="ifa-card-shade" />
              <span className="ifa-card-number">0{i + 1} / 0{ACTIVITIES.length}</span>
              <span className="ifa-card-tag">{activity.tag}</span>
              <span className="ifa-card-bottom">
                <span><strong>{activity.title}</strong><small>{activity.description}</small></span>
              </span>
            </a>
          ))}
        </div>
      </section>

      <section className="ifa-detail-about ifa-school" id="escuela">
        <h2>IFA<br />Instituto de Formación Aérea</h2>
        <div>
          <p>IFA es una institución dedicada a la formación y el desarrollo de la acrobacia aérea. Desde hace seis años, trabajamos para brindar una enseñanza integral que combina técnica, preparación física y expresión artística.</p>
          <p>Nuestra historia nace de una pasión: la acrobacia en telas. Su fundadora, profesora de Educación Física y con más de 13 años enseñando la disciplina, construyó este proyecto con el compromiso de formar atletas, acompañar procesos y promover el crecimiento de la acrobacia aérea.</p>
          <p>Nos caracteriza una búsqueda constante de aprendizaje y perfeccionamiento. Diseñamos y adaptamos nuestros entrenamientos para ofrecer una formación progresiva, consciente y segura, atendiendo a las necesidades y objetivos de cada alumno.</p>
          <p>Creemos que enseñar es mucho más que transmitir movimientos: es brindar herramientas, desarrollar capacidades y acompañar a cada persona a descubrir su potencial.</p>
        </div>
      </section>

      <section className="ifa-how">
        <div className="ifa-how-title">
          <p className="ifa-eyebrow">¿CÓMO EMPEZAR?</p>
          <h2>Sumarte es fácil.</h2>
          <p>Te acompañamos desde el primer paso.</p>
        </div>
        <div className="ifa-steps">
          <article className="ifa-step">
            <span className="ifa-step-index">01</span>
            <h3>Elegí una actividad</h3>
            <p>Explorá las disciplinas y encontrá la que va con vos.</p>
          </article>
          <article className="ifa-step">
            <span className="ifa-step-index">02</span>
            <h3>Conocé los grupos</h3>
            <p>Revisá niveles, horarios y opciones disponibles.</p>
          </article>
          <article className="ifa-step">
            <span className="ifa-step-index">03</span>
            <h3>Empezá a volar</h3>
            <p>Completá tu inscripción y preparate para empezar.</p>
          </article>
        </div>
      </section>

      <section className="ifa-cta-band">
        <div>
          <p className="ifa-eyebrow ifa-eyebrow-light">TU PRÓXIMO PASO</p>
          <h2>¿Lista para descubrir<br />todo lo que podés hacer?</h2>
          <p>Encontrá tu lugar en IFA.</p>
        </div>
        <a className="ifa-button ifa-button-primary" href="/account/inscripcion">Quiero sumarme</a>
      </section>

      <PublicFooter />
    </main>
  );
}
