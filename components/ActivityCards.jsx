import { ACTIVITIES } from '@/lib/activities';

export default function ActivityCards() {
  return (
    <div className="ifa-activity-grid">
      {ACTIVITIES.map((activity) => (
        <a className="ifa-activity-card" href={`/actividades/${activity.slug}`} key={activity.slug}>
          <img src={activity.image} alt="" style={{ objectPosition: activity.position }} loading="lazy" />
          <span className="ifa-card-tag">{activity.tag}</span>
          <span className="ifa-card-bottom">
            <strong>{activity.title}</strong>
            <small>{activity.description}</small>
            <span className="ifa-card-more">Ver horarios</span>
          </span>
        </a>
      ))}
    </div>
  );
}
