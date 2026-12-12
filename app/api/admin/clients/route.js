// GET (sin q) → lista completa de cuentas (hasta 300) para elegir sin tener que recordar el nombre.
// GET ?q= → busca familias (nombre, email, teléfono, o nombre/DNI de una alumna) con sus alumnas.
import { query } from '@/lib/db';
import { withAdmin, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export const GET = withAdmin(async (request) => {
  const q = String(new URL(request.url).searchParams.get('q') || '').trim().slice(0, 80);
  const all = q.length < 2;
  const like = `%${all ? '' : q}%`;
  const digits = q.replace(/\D/g, '');
  const { rows: clients } = await query(
    `SELECT c.id, c.name, c.email, c.phone, (c.password_hash IS NOT NULL) AS has_account
       FROM clients c
      WHERE ${all ? 'true' : `c.name ILIKE $1 OR c.email ILIKE $1 OR c.phone ILIKE $1
         OR EXISTS (SELECT 1 FROM students s WHERE s.client_id = c.id
                      AND ((s.first_name || ' ' || s.last_name) ILIKE $1 OR ($2 <> '' AND regexp_replace(s.dni, '\\D', '', 'g') LIKE $3)))`}
      ORDER BY c.name LIMIT ${all ? 300 : 30}`,
    all ? [like, '', ''] : [like, digits, `${digits}%`]
  );
  const { rows: students } = await query(
    `SELECT id, client_id, first_name, last_name, birth_date FROM students WHERE client_id = ANY($1::int[]) ORDER BY first_name`,
    [clients.map((c) => c.id)]
  );
  return ok({ clients: clients.map((c) => ({ ...c, students: students.filter((s) => s.client_id === c.id) })) });
});
