// Contenido de las actividades de la web pública (portada y /actividades).
// Los textos se editan acá; grupos, horarios, profes y cupos salen del catálogo
// (panel → Clases y grupos). `matches` dice qué clases del catálogo son de cada actividad.

const PHOTO = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1000&q=85`;
const name = (p) => String(p.name || '').toLowerCase();

export const ACTIVITIES = [
  {
    slug: 'telas',
    title: 'Telas',
    tag: 'AÉREO',
    description: 'Fuerza, coordinación y expresión en el aire.',
    about: [
      'La acrobacia en telas combina fuerza, flexibilidad y expresión. Aprendés a trepar, a sostenerte con nudos y a armar figuras en el aire, paso a paso.',
      'Hay grupos por edad, desde los más chicos hasta adultos. No hace falta experiencia para empezar en los niveles iniciales.',
    ],
    image: PHOTO('photo-1518611012118-696072aa579a'),
    position: 'center 38%',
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
    image: PHOTO('photo-1544367567-0f2fcb009e0b'),
    position: 'center',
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
    image: PHOTO('photo-1599447421416-3414500d18a5'),
    position: 'center',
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
    image: PHOTO('photo-1518611012118-696072aa579a'),
    position: 'center 70%',
    matches: (p) => p.kind === 'competencia',
  },
];
