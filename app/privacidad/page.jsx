import { getSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Política de privacidad' };

export default async function Privacidad() {
  const s = await getSettings();
  return (
    <main className="container legal">
      <p><a href="/">← Volver al inicio</a></p>
      <h1>Política de privacidad</h1>
      <p className="muted small">Texto base para {s.business_name}. La escuela puede ajustarlo con su asesoramiento legal.</p>

      <h2>Qué datos guardamos</h2>
      <p>Datos de la cuenta (nombre, email, teléfono), de la persona inscripta (nombre, fecha de nacimiento, contacto de emergencia), del adulto responsable en el caso de menores, y los archivos que se suben: DNI, certificado médico y comprobantes de pago.</p>

      <h2>Para qué los usamos</h2>
      <p>Únicamente para gestionar inscripciones, grupos, cuotas y la comunicación con quienes cursan. No vendemos ni cedemos los datos a terceros.</p>

      <h2>Quién accede</h2>
      <p>La administración de la escuela y, de forma limitada, cada profe a sus propios grupos. Los documentos son visibles solo para la administración.</p>

      <h2>Inicio con Google</h2>
      <p>Si ingresás con Google, solo recibimos tu nombre y email para crear la cuenta; no accedemos a otra información de tu cuenta de Google.</p>

      <h2>Tus derechos</h2>
      <p>Podés pedir acceso, corrección o eliminación de tus datos escribiendo a {s.notify_owner_email || s.phone || 'la escuela'}.</p>
    </main>
  );
}
