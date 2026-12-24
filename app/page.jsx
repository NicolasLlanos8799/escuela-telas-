import { PublicHeader, PublicFooter } from '@/components/PublicChrome';
import ActivityCards from '@/components/ActivityCards';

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
      </section>

      <section className="ifa-activities" id="actividades">
        <div className="ifa-section-heading">
          <div>
            <p className="ifa-eyebrow ifa-eyebrow-light">DESCUBRÍ IFA</p>
            <h2>Encontrá tu disciplina.</h2>
            <p className="ifa-section-intro">Elegí la actividad que más te inspire y conocé las opciones para empezar.</p>
          </div>
          <a className="ifa-button ifa-button-outline" href="/actividades">Ver opciones</a>
        </div>
        <ActivityCards />
      </section>

      <section className="ifa-about" id="escuela">
        <div className="ifa-about-photos">
          <img src="/images/escuela/01-premio-mejor-academia.jpg" alt="Premio a la Mejor Academia para IFA" loading="lazy" />
          <img src="/images/escuela/02-copa-mejor-academia.jpg" alt="Copa Mejor Academia de Fénix Art Unlimited" loading="lazy" />
        </div>
        <div>
          <p className="ifa-eyebrow">LA ESCUELA</p>
          <h2>Formamos atletas del aire.</h2>
          <p>IFA es una institución dedicada a la formación y el desarrollo de la acrobacia aérea. Desde hace seis años, trabajamos para brindar una enseñanza integral que combina técnica, preparación física y expresión artística.</p>
          <dl className="ifa-facts">
            <div><dt>6</dt><dd>años formando en acrobacia aérea</dd></div>
            <div><dt>+13</dt><dd>años de enseñanza de su fundadora</dd></div>
            <div><dt>1°</dt><dd>Mejor Academia, Fénix Art Unlimited</dd></div>
          </dl>
          <a className="ifa-button ifa-button-dark" href="/escuela">Conocé nuestra historia</a>
        </div>
      </section>

      <section className="ifa-how">
        <div className="ifa-how-title">
          <p className="ifa-eyebrow ifa-eyebrow-light">¿CÓMO EMPEZAR?</p>
          <h2>Sumarte es fácil.</h2>
          <p>Te acompañamos desde el primer paso.</p>
        </div>
        <ol className="ifa-steps">
          <li><span>1</span><h3>Elegí una actividad</h3><p>Explorá las disciplinas y encontrá la que va con vos.</p></li>
          <li><span>2</span><h3>Conocé los grupos</h3><p>Revisá niveles, horarios y opciones disponibles.</p></li>
          <li><span>3</span><h3>Empezá a volar</h3><p>Completá tu inscripción y preparate para empezar.</p></li>
        </ol>
      </section>

      <section className="ifa-final">
        <div>
          <p className="ifa-eyebrow">TU PRÓXIMO PASO</p>
          <h2>¿Lista para descubrir todo lo que podés hacer?</h2>
          <p>Encontrá tu lugar en IFA.</p>
          <div className="ifa-hero-actions">
            <a className="ifa-button ifa-button-dark" href="/account/inscripcion">Quiero sumarme</a>
            <a className="ifa-button ifa-button-line" href="/prueba">Clase de prueba</a>
          </div>
        </div>
        <img src="/images/escuela/04-acrobacia-en-telas.jpg" alt="" loading="lazy" />
      </section>

      <PublicFooter />
    </main>
  );
}
