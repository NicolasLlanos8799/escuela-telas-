// Las disciplinas de la portada: telas de colores que cuelgan de la foto principal.
export default function ActivityGrid({ activities }) {
  return (
    <div className="ifa-silks">
      {activities.map((activity) => (
        <a className="ifa-silk" href={`/actividades/${activity.slug}`} key={activity.slug}>
          <strong>{activity.title}</strong>
          <span>Ver horarios</span>
        </a>
      ))}
    </div>
  );
}
