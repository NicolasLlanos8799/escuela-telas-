export default function ActivityGrid({ activities }) {
  return (
    <div className="ifa-activity-grid">
      {activities.map((activity) => (
        <a className="ifa-activity-card" href={`/actividades/${activity.slug}`} key={activity.slug}>
          {activity.tag && <span className="ifa-card-tag">{activity.tag}</span>}
          <span className="ifa-card-bottom">
            <span><strong>{activity.title}</strong><small>{activity.description}</small><span className="ifa-card-more">Ver grupos y horarios</span></span>
          </span>
        </a>
      ))}
    </div>
  );
}
