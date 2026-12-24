// Encabezado y pie de la web pública.
export function PublicHeader({ active }) {
  return (
    <header className="ifa-header">
      <a className="ifa-brand" href="/" aria-label="IFA Instituto de Formación Aérea, inicio">
        <span className="ifa-mark">I</span>
        <span className="ifa-word">IFA</span>
        <span className="ifa-brand-caption">INSTITUTO DE<br />FORMACIÓN AÉREA</span>
      </a>
      <nav className="ifa-nav" aria-label="Navegación principal">
        <a className={active === 'inicio' ? 'active' : undefined} href="/">Inicio</a>
        <a className={active === 'actividades' ? 'active' : undefined} href="/#actividades">Actividades</a>
        <a className={active === 'escuela' ? 'active' : undefined} href="/escuela">La escuela</a>
        <a href="#contacto">Contacto</a>
      </nav>
      <a className="ifa-button ifa-button-primary ifa-header-cta" href="/account/inscripcion">Inscribirme</a>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="ifa-footer" id="contacto">
      <a className="ifa-brand ifa-brand-footer" href="/">
        <span className="ifa-mark">I</span><span className="ifa-word">IFA</span>
        <span className="ifa-brand-caption">INSTITUTO DE<br />FORMACIÓN AÉREA</span>
      </a>
      <p>Un espacio para moverte, crear y crecer.</p>
      <address className="ifa-contact">
        <a href="https://maps.app.goo.gl/HCDdbnvNyKCkD8ys5" target="_blank" rel="noopener noreferrer">Av. Alberdi 160 · Ver en el mapa</a>
        <a href="https://www.instagram.com/ifa_acrobacias" target="_blank" rel="noopener noreferrer">Instagram @ifa_acrobacias</a>
      </address>
      <nav aria-label="Navegación del pie">
        <a href="/">Inicio</a><a href="/#actividades">Actividades</a><a href="/escuela">La escuela</a><a href="#contacto">Contacto</a>
      </nav>
      <div className="ifa-footer-bottom"><span>© {new Date().getFullYear()} IFA · Instituto de Formación Aérea</span><span>FUERZA · EXPRESIÓN · COMUNIDAD</span></div>
    </footer>
  );
}
