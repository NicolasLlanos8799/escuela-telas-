import localFont from 'next/font/local';
import { PublicHeader, PublicFooter } from '@/components/PublicChrome';
import SchoolStory from '@/components/SchoolStory';
import ActivityGrid from '@/components/ActivityGrid';
import { loadDisciplines } from '@/lib/activities';

export const dynamic = 'force-dynamic';

const display = localFont({ src: './fonts/cormorant-garamond-latin-400-normal.woff2', weight: '400' });

export default async function Home() {
  const activities = await loadDisciplines();
  return (
    <main className="ifa-home">
      <PublicHeader active="inicio" />

      <section className="ifa-hero">
        <div className="ifa-hero-image" role="img" aria-label="Acróbata en telas aéreas moradas arqueada en el aire" />
        <div className="ifa-hero-shade" />
        <div className="ifa-hero-content">
          <h1 className={display.className}>
            <span className="ifa-hero-word">IFA</span>
            <span className="ifa-hero-sub">Instituto de Formación Aérea</span>
          </h1>
          <a className="ifa-hero-down" href="#actividades" aria-label="Ver actividades">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M6 9.5l6 6 6-6" /></svg>
          </a>
        </div>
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
        <ActivityGrid activities={activities} />
      </section>

      <SchoolStory />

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
