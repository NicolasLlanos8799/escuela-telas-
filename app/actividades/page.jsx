import { PublicHeader, PublicFooter } from '@/components/PublicChrome';
import ActivityCards from '@/components/ActivityCards';

export const metadata = { title: 'Actividades — IFA Acrobacias' };

export default function Actividades() {
  return (
    <main className="ifa-home">
      <PublicHeader active="actividades" />
      <section className="ifa-activities">
        <div className="ifa-section-heading">
          <div>
            <p className="ifa-eyebrow">ACTIVIDADES</p>
            <h1 className="ifa-title">Encontrá tu disciplina.</h1>
            <p className="ifa-section-intro">Tocá una actividad para ver de qué se trata, sus grupos y horarios.</p>
          </div>
        </div>
        <ActivityCards />
      </section>
      <PublicFooter />
    </main>
  );
}
