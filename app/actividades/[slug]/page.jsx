import { notFound } from 'next/navigation';
import { PublicHeader, PublicFooter } from '@/components/PublicChrome';
import { loadDisciplines } from '@/lib/activities';
import { loadPublicCatalog } from '@/lib/publicCatalog';
import { COMPONENT_LABELS, SHIFT_LABELS } from '@/lib/competition';

export const dynamic = 'force-dynamic';

const find = async (slug) => (await loadDisciplines()).find((a) => a.slug === slug);

export async function generateMetadata({ params }) {
  const activity = await find((await params).slug);
  return activity ? { title: `${activity.title} — IFA Acrobacias`, description: activity.description } : {};
}

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
/** "2027-03-01" → "Marzo" (si es el día 1) o "15 de Marzo". */
const opensText = (ymd) => {
  const [, m, d] = String(ymd).slice(0, 10).split('-').map(Number);
  return d === 1 ? MESES[m - 1] : `${d} de ${MESES[m - 1]}`;
};

const ageText = ({ min_age: min, max_age: max }) => {
  if (min && max) return `De ${min} a ${max} años`;
  if (min) return `Desde los ${min} años`;
  if (max) return `Hasta los ${max} años`;
  return null;
};

export default async function Actividad({ params }) {
  const activity = await find((await params).slug);
  if (!activity) notFound();
  const catalog = await loadPublicCatalog();
  // La pretemporada (curso de temporada) va primero, a la izquierda; después la competencia del año regular
  const programs = (catalog?.programs.filter((p) => activity.matches(p) && p.groups.length) || [])
    .sort((a, b) => Boolean(b.starts_on) - Boolean(a.starts_on));
  // Disciplina de competencia: se entra por plan y no tiene clase de prueba
  // Los cursos de temporada (verano / pretemporada) y el año regular no se cursan a la vez: se muestran por separado
  const seasonal = programs.filter((p) => p.starts_on);
  const periods = [
    { key: 'temporada', title: activity.slug === 'competencia' ? 'Pretemporada (Enero y Febrero)' : 'Temporada de verano (Enero y Febrero)', list: seasonal },
    { key: 'regular', title: activity.slug === 'competencia' ? 'Competencia año regular (Marzo a Diciembre)' : 'Año regular (Marzo a Diciembre)', list: programs.filter((p) => !p.starts_on) },
  ].filter((x) => x.list.length > 0);
  const competition = programs.length > 0 && programs.every((p) => p.kind === 'competencia');
  const canEnrollNow = !catalog || catalog.enrollmentOpen;
  const canEnroll = canEnrollNow;
  // La inscripción se abre mostrando sólo las clases de esta actividad
  const query = activity.id ? `?disciplina=${activity.id}` : competition ? '?area=competencia' : '';
  const enrollHref = `/account/inscripcion${query}`;

  const plansBlock = (p) => p.plans.length > 0 && (
    <>
      <h4>Planes</h4>
      {p.plans.map((plan) => (
        <div className="ifa-plan" key={plan.id}>
          <strong>{plan.name}</strong>
          <p>{plan.description}</p>
          {plan.items?.length > 0 && (p.groups.some((g) => g.shift)
            ? <p>Incluye: {plan.items.map((it) => COMPONENT_LABELS[it.component]).join(' · ')}.{plan.all_shifts ? ' Acceso libre a todos los horarios de Competencia, en los dos turnos. No incluye clases de otras profes ni de otras disciplinas.' : ' Después elegís el turno: tarde (Grupo 1) o noche (Grupo 2).'}</p>
            : <p>Incluye: {p.groups.filter((g) => plan.items.some((it) => it.component === g.component)).map((g) => `${COMPONENT_LABELS[g.component]} (${g.schedule})`).join(' + ')}.</p>)}
          {canEnrollNow && p.enrollment_open !== false && <a className="ifa-button ifa-button-primary ifa-group-enroll" href={`/account/inscripcion?plan=${plan.id}`} aria-label={`Inscribite en ${plan.name}`}>Inscribite</a>}
        </div>
      ))}
    </>
  );

  return (
    <main className="ifa-home">
      <PublicHeader active="actividades" enrollHref={enrollHref} />

      <section className="ifa-detail-hero">
        <div className="ifa-detail-hero-content">
          <a className="ifa-detail-back" href="/#actividades">Volver a actividades</a>
          <p className="ifa-eyebrow ifa-eyebrow-light">{activity.tag}</p>
          <h1>{activity.title}</h1>
          <p>{activity.description}</p>
          {canEnroll && <a className="ifa-button ifa-button-primary ifa-detail-enroll" href={enrollHref}>Inscribite</a>}
        </div>
      </section>

      {activity.about.length > 0 && (
        <section className="ifa-detail-about">
          <h2>De qué se trata</h2>
          <div>{activity.about.map((text) => <p key={text}>{text}</p>)}</div>
        </section>
      )}

      <section className="ifa-detail-groups">
        <h2>Grupos y horarios</h2>
        {programs.length === 0 && <p className="ifa-section-intro">Todavía no tenemos los horarios publicados. Volvé a mirar más adelante.</p>}
        {periods.map((period) => (
        <div key={period.key} className="ifa-period">
          <h3 className="ifa-period-title">{period.title}</h3>
        <div className="ifa-program-grid">
          {period.list.map((p) => {
            const soon = p.enrollment_open === false; // la inscripción todavía no abrió: se muestra apagada
            const canEnroll = canEnrollNow && !soon;
            return (
            <article className={`ifa-program${soon ? ' ifa-program-soon' : ''}`} key={p.id}>
              <h3>{p.name}</h3>
              {soon && <p className="ifa-soon-note">Estas clases todavía no tienen la inscripción abierta. Vas a poder inscribirte a partir de {opensText(p.enrollment_opens_on)}.</p>}
              <p className="ifa-program-meta">{[p.starts_on && `Del ${p.starts_on.slice(8, 10)}/${p.starts_on.slice(5, 7)} al ${(p.ends_on || p.starts_on).slice(8, 10)}/${(p.ends_on || p.starts_on).slice(5, 7)}`, p.level_label, ageText(p), p.teacher_name && `Profe: ${p.teacher_name}`].filter(Boolean).join(' · ')}</p>
              {p.description && <p className="ifa-program-description">{p.description}</p>}
              {p.kind === 'competencia' && plansBlock(p)}
              {p.kind === 'competencia' && p.groups.length > 0 && <h4>Grupos y horarios</h4>}
              <ul>
                {/* Competencia del año regular: sólo dos grupos (1 y 2), cada uno con todos sus horarios juntos */}
                {p.groups.some((g) => g.shift) && Object.entries(SHIFT_LABELS).map(([key, label]) => {
                  const gs = p.groups.filter((g) => g.shift === key);
                  if (!gs.length) return null;
                  return (
                    <li key={key}>
                      <span>
                        <strong>{label}</strong>
                        {gs.map((g) => <span key={g.id} style={{ display: 'block' }}>{COMPONENT_LABELS[g.component]}: {g.schedule}</span>)}
                      </span>
                    </li>
                  );
                })}
                {/* Pretemporada: un grupo por plan (Grupo 1 = Competencia, Grupo 2 = Competencia + técnica) con los horarios que incluye */}
                {p.kind === 'competencia' && !p.groups.some((g) => g.shift) && p.plans.map((pl, i) => (
                  <li key={pl.id}>
                    <span>
                      <strong>Grupo {i + 1} · {pl.name.split(':').pop().trim()}</strong>
                      {p.groups.filter((g) => pl.items.some((it) => it.component === g.component)).map((g) => <span key={g.id} style={{ display: 'block' }}>{g.label || COMPONENT_LABELS[g.component]}: {g.schedule}</span>)}
                    </span>
                  </li>
                ))}
                {!(p.kind === 'competencia' && p.plans.length > 0) && !p.groups.some((g) => g.shift) && p.groups.map((g) => (
                  <li key={g.id}>
                    <span>
                      <strong>{[COMPONENT_LABELS[g.component], SHIFT_LABELS[g.shift], g.label].filter(Boolean).join(' · ') || 'Grupo único'}</strong>
                      {g.schedule}
                    </span>
                    {p.kind !== 'competencia' && (g.full
                      ? <em>Completo</em>
                      : canEnroll && <a className="ifa-button ifa-button-primary ifa-group-enroll" href={`/account/inscripcion?grupo=${g.id}`} aria-label={`Inscribite en ${p.name}, ${g.schedule}`}>Inscribite</a>)}
                  </li>
                ))}
              </ul>
              {p.kind !== 'competencia' && plansBlock(p)}
            </article>
            );
          })}
        </div>
        </div>
        ))}
      </section>

      <section className="ifa-cta-band">
        <div>
          <p className="ifa-eyebrow ifa-eyebrow-light">TU PRÓXIMO PASO</p>
          <h2>¿Querés sumarte?</h2>
          <p>{catalog && !catalog.enrollmentOpen ? 'Las inscripciones están cerradas por el momento.' : 'Elegí cómo empezar.'}</p>
        </div>
        <div className="ifa-hero-actions">
          {!competition && <a className="ifa-button ifa-button-outline" href="/prueba">Reservar clase de prueba</a>}
          {canEnroll && <a className="ifa-button ifa-button-primary" href={enrollHref}>Inscribite</a>}
        </div>
      </section>

      <PublicFooter />
    </main>
  );
}
