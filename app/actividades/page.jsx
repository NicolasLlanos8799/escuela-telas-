import { PublicHeader, PublicFooter } from '@/components/PublicChrome';
import { ACTIVITIES } from '@/lib/activities';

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
      <PublicFooter />
    </main>
  );
}
