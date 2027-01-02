import { PublicHeader, PublicFooter } from '@/components/PublicChrome';
import ActivityGrid from '@/components/ActivityGrid';
import { loadDisciplines } from '@/lib/activities';

export const metadata = { title: 'Actividades — IFA Acrobacias' };

export const dynamic = 'force-dynamic';

export default async function Actividades() {
  const activities = await loadDisciplines();
  return (
    <main className="ifa-home">
      <PublicHeader active="actividades" />
      <section className="ifa-activities">
        <div className="ifa-section-heading">
          <div>
            <h1 className="ifa-title">Encontrá tu disciplina.</h1>
          </div>
        </div>
        <ActivityGrid activities={activities} />
      </section>
      <PublicFooter />
    </main>
  );
}
