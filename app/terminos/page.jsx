import { getSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Términos y condiciones' };

export default async function Terminos() {
  const s = await getSettings();
  return (
    <main className="container legal">
      <p><a href="/">← Volver al inicio</a></p>
      <h1>Términos y condiciones</h1>
      <p className="muted small">Texto base para {s.business_name}. La escuela puede ajustarlo con su asesoramiento legal.</p>

      <h2>Inscripción</h2>
      <p>La inscripción se realiza una vez por año y asigna un lugar en un grupo y horario fijos. Los cupos son limitados y se otorgan por orden de inscripción; si el grupo está completo se puede ingresar a la lista de espera.</p>

      <h2>Cuotas</h2>
      <ul>
        <li>La cuota es mensual y se abona del día 1 al {s.fee_due_day} de cada mes, por transferencia, subiendo el comprobante desde la cuenta.</li>
        <li>Pasado el día {s.fee_due_day} se aplica un recargo{s.surcharge_type === 'percent' ? ` del ${s.surcharge_value}%` : ''} sobre la cuota.</li>
        <li>No se cobra matrícula anual.</li>
      </ul>

      <h2>Bajas</h2>
      <p>La baja se puede solicitar en cualquier momento desde la cuenta. Las cuotas ya generadas del mes en curso siguen su tratamiento según lo que indique la escuela.</p>

      <h2>Salud y responsabilidad</h2>
      <p>La persona inscripta (o su responsable, si es menor de edad) declara contar con apto médico vigente y se compromete a presentarlo cuando la escuela lo solicite. La acrobacia en telas es una actividad física que implica riesgos; es obligatorio respetar las indicaciones de las y los profesores.</p>

      <h2>Menores de edad</h2>
      <p>Las inscripciones de menores de 18 años las realiza un adulto responsable, que asume las obligaciones de pago y autorización.</p>

      <h2>Contacto</h2>
      <p>{s.phone || s.notify_owner_email || 'Escribinos desde la escuela.'}</p>
    </main>
  );
}
