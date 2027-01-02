import { PublicHeader, PublicFooter } from '@/components/PublicChrome';
import SchoolStory from '@/components/SchoolStory';
import PaymentTerms from '@/components/PaymentTerms';
import ActivityGrid from '@/components/ActivityGrid';
import { loadDisciplines } from '@/lib/activities';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const activities = await loadDisciplines();
  return (
    <main className="ifa-home">
      <PublicHeader active="inicio" />

      <section className="ifa-hero">
        <div className="ifa-hero-image" role="img" aria-label="Acróbata en telas aéreas moradas arqueada en el aire" />
        <div className="ifa-hero-shade" />
        <div className="ifa-hero-content">
          <h1>
            <span className="ifa-hero-word">IFA</span>
            <span className="ifa-hero-sub">Instituto de Formación Aérea</span>
          </h1>
          <a className="ifa-hero-down" href="#actividades" aria-label="Ver actividades">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M6 9.5l6 6 6-6" /></svg>
          </a>
        </div>
      </section>

      <section id="actividades" aria-label="Actividades">
        <ActivityGrid activities={activities} />
      </section>

      <SchoolStory />

      <section className="ifa-try">
        <h2>Vení a probar.</h2>
        <div>
          <a className="ifa-button ifa-button-primary" href="/prueba">Clase de prueba</a>
          <a className="ifa-button ifa-button-line" href="/account/inscripcion">Inscribirme</a>
        </div>
      </section>

      <PaymentTerms />

      <PublicFooter />
    </main>
  );
}
