// ============================================
// lib/studentOps.js — alta de alumnas (la usan la familia, la lista de espera y la carga manual).
// ============================================
import { ValidationError } from '@/lib/students';

/** Inserta una alumna ya validada (validateStudent). Traduce el DNI repetido a error de formulario. */
export async function insertStudent(tx, clientId, s, { termsAccepted = true } = {}) {
  try {
    const { rows } = await tx.query(
      `INSERT INTO students (client_id, first_name, last_name, dni, birth_date, phone, email, address, health_insurance,
                             emergency_name, emergency_phone, medical_notes, guardian_name, guardian_dni, guardian_phone,
                             image_consent, terms_accepted_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16, CASE WHEN $17 THEN now() END) RETURNING *`,
      [clientId, s.first_name, s.last_name, s.dni, s.birth_date, s.phone, s.email, s.address, s.health_insurance,
       s.emergency_name, s.emergency_phone, s.medical_notes, s.guardian_name, s.guardian_dni, s.guardian_phone, s.image_consent, termsAccepted]
    );
    return rows[0];
  } catch (err) {
    if (err.code === '23505') throw new ValidationError('Ya hay una alumna registrada con ese DNI.', { dni: 'DNI ya registrado.' });
    throw err;
  }
}
