import ScrollReveal from '@/components/ScrollReveal';
import MobileMenu from '@/components/MobileMenu';
import HeaderScroll from '@/components/HeaderScroll';
// Encabezado y pie de la web pública.
import { connection } from 'next/server';
import { getSettings } from '@/lib/settings';

export function PublicHeader({ active, enrollHref = '/account/inscripcion' }) {
  const links = [
    { label: 'Inicio', href: '/', active: active === 'inicio' },
    { label: 'Actividades', href: '/#actividades', active: active === 'actividades' },
    { label: 'Clase de prueba', href: '/prueba' },
    { label: 'Clase suelta', href: '/clase-suelta' },
    { label: 'La escuela', href: '/#escuela' },
    { label: 'Contacto', href: '#contacto' },
  ];
  return (
    <header className={active === 'inicio' ? 'ifa-header ifa-header-over' : 'ifa-header'}>
      <a className="ifa-brand" href="/" aria-label="IFA Instituto de Formación Aérea, inicio">
        <img className="ifa-brand-logo" src="/logo.png" alt="" width="60" height="60" />
        <span className="ifa-word">IFA</span>
        <span className="ifa-brand-caption">INSTITUTO DE<br />FORMACIÓN AÉREA</span>
      </a>
      <nav className="ifa-nav" aria-label="Navegación principal">
        {links.map((l) => <a className={l.active ? 'active' : undefined} href={l.href} key={l.href}>{l.label}</a>)}
      </nav>
      <a className="ifa-button ifa-button-primary ifa-header-cta" href={enrollHref}>Inscribirme</a>
      <MobileMenu links={links} />
      <HeaderScroll />
    </header>
  );
}

const icon = (paths) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths}</svg>
);

const CONTACT = [
  { label: 'WhatsApp', value: '+54 9 341 224-7613', href: 'https://wa.me/5493412247613',
    icon: icon(<><path d="M3.5 20.5l1.3-4.4A8.5 8.5 0 1 1 8 19.3z" /><path d="M9 8.5c0 3.8 2.7 6.5 6.5 6.5l1-1.6-2.3-1.1-.9 1c-1.4-.6-2.5-1.7-3.1-3.1l1-.9-1.1-2.3z" /></>) },
  { label: 'Instagram', value: '@ifa_acrobacias', href: 'https://www.instagram.com/ifa_acrobacias',
    icon: icon(<><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><path d="M17 7h.01" /></>) },
  { label: 'Dirección', value: 'Av. Alberdi 160', href: 'https://maps.app.goo.gl/HCDdbnvNyKCkD8ys5',
    icon: icon(<><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></>) },
];

const TIKTOK_ICON = icon(<path d="M14 3.5v11.2a3.8 3.8 0 1 1-3.8-3.8M14 3.5c.4 2.8 2.3 4.7 5 5" />);

export async function PublicFooter() {
  await connection(); // lee la configuración en cada visita, no al compilar
  const { tiktok } = await getSettings();
  const contacts = [...CONTACT];
  if (tiktok) {
    // va justo después de Instagram, con las otras redes
    contacts.splice(2, 0, { label: 'TikTok', value: `@${tiktok}`, href: `https://www.tiktok.com/@${encodeURIComponent(tiktok)}`, icon: TIKTOK_ICON });
  }
  return (
    <>
    <ScrollReveal />
    <footer className="ifa-footer" id="contacto">
      <div className="ifa-footer-brand">
        <a className="ifa-brand ifa-brand-footer" href="/">
          <span className="ifa-word">IFA</span>
          <span className="ifa-brand-caption">INSTITUTO DE<br />FORMACIÓN AÉREA</span>
        </a>
        <p>Un espacio para moverte, crear y crecer.</p>
      </div>
      <div>
        <h2>Contacto</h2>
        <address>
          {contacts.map((c) => (
            <a className="ifa-contact" href={c.href} target="_blank" rel="noopener noreferrer" aria-label={`${c.label}: ${c.value}`} key={c.label}>
              {c.icon}
              <span>{c.value}</span>
            </a>
          ))}
        </address>
      </div>
      <nav aria-label="Navegación del pie">
        <h2>Explorá</h2>
        <a href="/">Inicio</a><a href="/#actividades">Actividades</a><a href="/#escuela">La escuela</a><a href="/#condiciones">Condiciones de pago</a>
      </nav>
      <div className="ifa-footer-bottom"><span>© {new Date().getFullYear()} IFA · Instituto de Formación Aérea</span><span>FUERZA · EXPRESIÓN · COMUNIDAD</span></div>
    </footer>
    </>
  );
}
