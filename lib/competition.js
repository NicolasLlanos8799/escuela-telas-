// Textos de la competencia del año regular (sirve en el servidor y en el navegador).
// Componentes que puede incluir un plan, y los dos grupos de horarios entre los que
// la alumna elige después del plan.
export const COMPONENT_LABELS = {
  entrenamiento: 'Armado de secuencia',
  practica_libre: 'Entrenamiento abierto (práctica)',
  preparacion_fisica: 'Entrenamiento de fuerza (gym)',
  tecnica: 'Entrenamiento de técnica (tela)',
};

// Grupo 1 = Violeta = turno tarde (desde las 15:30/16:30) · Grupo 2 = Naranja = turno noche (desde las 18:30)
export const SHIFT_LABELS = { violeta: 'Grupo 1 · Violeta (turno tarde)', naranja: 'Grupo 2 · Naranja (turno noche)' };
export const SHIFT_NAMES = { violeta: 'Grupo 1', naranja: 'Grupo 2' };
export const SHIFTS = Object.keys(SHIFT_LABELS);
