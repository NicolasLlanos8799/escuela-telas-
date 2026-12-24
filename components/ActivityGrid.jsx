const two = (n) => String(n).padStart(2, '0');

export default function ActivityGrid({ activities }) {
  return (
    <div className="ifa-activity-grid">
      {activities.map((activity, i) => (
        <a className="ifa-activity-card" href={`/actividades/${activity.slug}`} key={activity.slug}>
          <span className="ifa-card-number">{two(i + 1)} / {two(activities.length)}</span>
          {activity.tag && <span className="ifa-card-tag">{activity.tag}</span>}
          <span className="ifa-card-bottom">
            <span><strong>{activity.title}</strong><small>{activity.description}</small></span>
          </span>
        </a>
      ))}
    </div>
  );
}
