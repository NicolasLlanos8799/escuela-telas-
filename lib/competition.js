// Textos de la competencia del año regular (sirve en el servidor y en el navegador).
// Componentes que puede incluir un plan, y los dos grupos de horarios entre los que
// la alumna elige después del plan.
export const COMPONENT_LABELS = {
  entrenamiento: 'Armado de secuencia',
  practica_libre: 'Entrenamiento abierto (práctica)',
  preparacion_fisica: 'Entrenamiento de fuerza (gym)',
  tecnica: 'Entrenamiento de técnica (tela)',
};

// Los colores (violeta/naranja) son sólo la referencia interna del PDF de planes; la alumna ve Grupo 1 / Grupo 2.
// violeta = Grupo 1 = turno tarde (desde las 15:30/16:30) · naranja = Grupo 2 = turno noche (desde las 18:30)
export const SHIFT_LABELS = { violeta: 'Grupo 1 · Turno tarde', naranja: 'Grupo 2 · Turno noche' };
export const SHIFT_NAMES = { violeta: 'Grupo 1', naranja: 'Grupo 2' };
export const SHIFTS = Object.keys(SHIFT_LABELS);
