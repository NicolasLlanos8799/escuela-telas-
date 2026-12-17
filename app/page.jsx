const activities = [
  {
    number: "01",
    title: "Telas",
    description: "Fuerza, coordinación y expresión en el aire.",
    image: "https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=1000&q=85",
    position: "center 38%",
    tag: "AÉREO",
  },
  {
    number: "02",
    title: "Tela y cuerda",
    description: "Explorá nuevas formas de movimiento y altura.",
    image: "https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?auto=format&fit=crop&w=1000&q=85",
    position: "center",
    tag: "AÉREO",
  },
  {
    number: "03",
    title: "Flexibilidad",
    description: "Movilidad, elongación y conciencia corporal.",
    image: "https://images.unsplash.com/photo-1599447421416-3414500d18a5?auto=format&fit=crop&w=1000&q=85",
    position: "center",
    tag: "MOVIMIENTO",
  },
  {
    number: "04",
    title: "Competencia",
    description: "Entrenamiento y preparación para ir más allá.",
    image: "https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=1000&q=85",
    position: "center 70%",
    tag: "EQUIPO",
  },
];

const Arrow = () => <span aria-hidden="true">↗</span>;

export default function Home() {
  return (
    <main className="ifa-home">
      <header className="ifa-header">
        <a className="ifa-brand" href="/" aria-label="IFA Escuela de Acrobacias, inicio">
          <span className="ifa-mark">I</span>
          <span className="ifa-word">IFA</span>
          <span className="ifa-brand-caption">ESCUELA DE<br />ACROBACIAS</span>
        </a>
        <nav className="ifa-nav" aria-label="Navegación principal">
          <a className="active" href="/">Inicio</a>
          <a href="#actividades">Actividades</a>
          <a href="#escuela">La escuela</a>
          <a href="#contacto">Contacto</a>
        </nav>
        <a className="ifa-button ifa-button-lilac ifa-header-cta" href="/account/inscripcion">Inscribirme <Arrow /></a>
      </header>

      <section className="ifa-hero">
        <div className="ifa-hero-image" role="img" aria-label="Práctica de movimiento y acrobacia en un estudio" />
        <div className="ifa-hero-shade" />
        <div className="ifa-hero-content">
          <p className="ifa-eyebrow ifa-eyebrow-light">ESCUELA DE ACROBACIAS · IFA</p>
          <h1>El movimiento<br />es otra forma de<br /><em>expresarte.</em></h1>
          <p className="ifa-hero-copy">Un espacio para descubrir tu fuerza, explorar el movimiento y animarte a volar.</p>
          <div className="ifa-hero-actions">
            <a className="ifa-button ifa-button-lilac" href="#actividades">Descubrí las actividades <Arrow /></a>
            <a className="ifa-button ifa-button-outline" href="#escuela"><span className="ifa-play">▶</span> Conocé la escuela</a>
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
          <a className="ifa-text-link" href="/account/inscripcion">Ver opciones <Arrow /></a>
        </div>
        <div className="ifa-activity-grid">
          {activities.map((activity) => (
            <a className="ifa-activity-card" href="/account/inscripcion" key={activity.number}>
              <img src={activity.image} alt="" style={{ objectPosition: activity.position }} loading="lazy" />
              <span className="ifa-card-shade" />
              <span className="ifa-card-number">{activity.number} / 04</span>
              <span className="ifa-card-tag">{activity.tag}</span>
              <span className="ifa-card-bottom">
                <span><strong>{activity.title}</strong><small>{activity.description}</small></span>
                <span className="ifa-card-arrow"><Arrow /></span>
              </span>
            </a>
          ))}
        </div>
        <p className="ifa-demo-note">Selección visual provisoria. Las disciplinas y sus grupos se conectarán al catálogo real en la siguiente etapa.</p>
      </section>

      <section className="ifa-how" id="escuela">
        <div className="ifa-how-title">
          <p className="ifa-eyebrow">¿CÓMO EMPEZAR?</p>
          <h2>Sumarte es fácil.</h2>
          <p>Te acompañamos desde el primer paso.</p>
        </div>
        <div className="ifa-steps">
          <article className="ifa-step">
            <span className="ifa-step-index">01</span>
            <span className="ifa-step-icon">⌑</span>
            <h3>Elegí una actividad</h3>
            <p>Explorá las disciplinas y encontrá la que va con vos.</p>
          </article>
          <article className="ifa-step">
            <span className="ifa-step-index">02</span>
            <span className="ifa-step-icon">◎</span>
            <h3>Conocé los grupos</h3>
            <p>Revisá niveles, horarios y opciones disponibles.</p>
          </article>
          <article className="ifa-step">
            <span className="ifa-step-index">03</span>
            <span className="ifa-step-icon">↗</span>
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
        <a className="ifa-button ifa-button-lilac" href="/account/inscripcion">Quiero sumarme <Arrow /></a>
      </section>

      <footer className="ifa-footer" id="contacto">
        <a className="ifa-brand ifa-brand-footer" href="/">
          <span className="ifa-mark">I</span><span className="ifa-word">IFA</span>
          <span className="ifa-brand-caption">ESCUELA DE<br />ACROBACIAS</span>
        </a>
        <p>Un espacio para moverte, crear y crecer.</p>
        <nav aria-label="Navegación del pie">
          <a href="/">Inicio</a><a href="#actividades">Actividades</a><a href="#escuela">La escuela</a><a href="#contacto">Contacto</a>
        </nav>
        <div className="ifa-footer-bottom"><span>© {new Date().getFullYear()} IFA Acrobacias</span><span>FUERZA · EXPRESIÓN · COMUNIDAD</span></div>
      </footer>
    </main>
  );
}
