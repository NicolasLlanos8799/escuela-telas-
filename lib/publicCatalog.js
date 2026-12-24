// Catálogo para las páginas públicas. Si la base no responde, devuelve null y la
// página se muestra igual, sin horarios.
import { query } from '@/lib/db';
import { getSettings } from '@/lib/settings';
import { loadCatalog } from '@/lib/enroll';

export async function loadPublicCatalog() {
  try {
    const settings = await getSettings();
    const programs = await loadCatalog({ query }, settings.enrollment_year);
    return { programs, enrollmentOpen: settings.enrollment_open };
  } catch (err) {
    console.error('No se pudo cargar el catálogo público:', err.message);
    return null;
  }
}
