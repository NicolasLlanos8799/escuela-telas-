// Disciplinas de la web pública (portada y /actividades). Se editan desde el
// panel → Disciplinas; cada clase elige en cuál se muestra.
// DEFAULTS sólo se usa si la tabla no se puede leer (base caída o esquema sin
// aplicar): la web sigue mostrando las cuatro de siempre.
import { query } from '@/lib/db';

const name = (p) => String(p.name || '').toLowerCase();

const DEFAULTS = [
  {
    slug: 'telas',
    title: 'Telas',
    tag: 'AÉREO',
    description: 'Fuerza, coordinación y expresión en el aire.',
    about: [
      'La acrobacia en telas combina fuerza, flexibilidad y expresión. Aprendés a trepar, a sostenerte con nudos y a armar figuras en el aire, paso a paso.',
      'Hay grupos por edad, desde los más chicos hasta adultos. No hace falta experiencia para empezar en los niveles iniciales.',
    ],
    matches: (p) => p.kind === 'regular' && name(p).startsWith('tela') && !name(p).includes('cuerda'),
  },
  {
    slug: 'tela-y-cuerda',
    title: 'Tela y cuerda',
    tag: 'AÉREO',
    description: 'Explorá nuevas formas de movimiento y altura.',
    about: [
      'Una clase que suma la cuerda aérea al trabajo en tela. Cada elemento pide otros agarres y otra manera de moverse, y entre los dos ampliás tu repertorio.',
      'Se trabaja la fuerza, la técnica y la confianza en altura, a tu ritmo.',
    ],
    matches: (p) => p.kind === 'regular' && name(p).includes('cuerda'),
  },
  {
    slug: 'flexibilidad',
    title: 'Flexibilidad',
    tag: 'MOVIMIENTO',
    description: 'Movilidad, elongación y conciencia corporal.',
    about: [
      'Un espacio dedicado a ganar amplitud de movimiento con elongación y ejercicios de movilidad, cuidando las articulaciones.',
      'Sirve como complemento de las disciplinas aéreas y también si solo querés moverte mejor.',
    ],
    matches: (p) => p.kind === 'regular' && name(p).startsWith('flexib'),
  },
  {
    slug: 'competencia',
    title: 'Competencia',
    tag: 'EQUIPO',
    description: 'Entrenamiento y preparación para ir más allá.',
    about: [
      'El equipo de competencia entrena técnica, preparación física y puesta en escena para presentarse en torneos.',
      'Es un espacio exclusivo para quienes integran el equipo: la inscripción queda pendiente hasta que la profe la confirma.',
    ],
    matches: (p) => p.kind === 'competencia',
  },
];

export async function loadDisciplines() {
  try {
    const { rows } = await query('SELECT * FROM disciplines WHERE active ORDER BY sort_order, id');
    return rows.map((d) => ({
      ...d,
      about: String(d.about || '').split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean),
      matches: (p) => p.discipline_id === d.id,
    }));
  } catch (err) {
    console.error('No se pudieron cargar las disciplinas:', err.message);
    return DEFAULTS;
  }
}
