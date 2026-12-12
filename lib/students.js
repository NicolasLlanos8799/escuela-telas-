// ============================================
// lib/students.js — validación de los datos de la alumna.
// Sin dependencias de la base: se usa en la API y en los tests.
// ============================================
import { ageOn } from './dates.js';

export class ValidationError extends Error {
  constructor(message, fields = {}) {
    super(message);
    this.fields = fields;
    this.status = 400;
  }
}

export const digitsOnly = (s) => String(s || '').replace(/\D/g, '');
const clean = (s, max = 255) => String(s ?? '').trim().replace(/\s+/g, ' ').slice(0, max);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const isValidDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;

/**
 * Normaliza y valida los datos de una alumna. Devuelve el objeto limpio o lanza
 * ValidationError con `fields` (campo → mensaje) para marcar el formulario.
 */
export function validateStudent(input, today, { forOther = false, requireContact = false } = {}) {
  const f = {};
  const s = {
    first_name: clean(input.first_name, 100),
    last_name: clean(input.last_name, 100),
    dni: digitsOnly(input.dni) || (forOther ? null : ''),
    birth_date: clean(input.birth_date, 10),
    phone: clean(input.phone, 50) || null,
    email: clean(input.email, 150).toLowerCase() || null,
    address: clean(input.address) || null,
    health_insurance: clean(input.health_insurance, 150) || null,
    emergency_name: clean(input.emergency_name, 150),
    emergency_phone: clean(input.emergency_phone, 50),
    medical_notes: clean(input.medical_notes, 2000) || null,
    guardian_name: clean(input.guardian_name, 150) || null,
    guardian_dni: digitsOnly(input.guardian_dni) || null,
    guardian_phone: clean(input.guardian_phone, 50) || null,
    image_consent: input.image_consent === true || input.image_consent === 'true',
  };

  if (!s.first_name) f.first_name = 'Ingresá el nombre.';
  if (!s.last_name) f.last_name = 'Ingresá el apellido.';
  // Quien inscribe a otra persona (hijo/a, tutelada) no carga su DNI: sólo nombre, apellido, celular y domicilio.
  if (forOther) {
    if (s.dni && (s.dni.length < 7 || s.dni.length > 9)) f.dni = 'El DNI debe tener entre 7 y 9 números.';
  } else if (s.dni.length < 7 || s.dni.length > 9) f.dni = 'El DNI debe tener entre 7 y 9 números.';
  if (!isValidDate(s.birth_date)) f.birth_date = 'Ingresá una fecha válida.';
  if (!s.emergency_name) f.emergency_name = 'Ingresá un contacto de emergencia.';
  if (digitsOnly(s.emergency_phone).length < 8) f.emergency_phone = 'Ingresá un teléfono de emergencia válido.';
  // Autoservicio (requireContact): celular y domicilio siempre; email también salvo al inscribir a otra persona.
  if (!s.phone) { if (requireContact) f.phone = 'Ingresá un celular.'; }
  else if (digitsOnly(s.phone).length < 8) f.phone = 'El celular no parece válido.';
  if (!s.email) { if (requireContact && !forOther) f.email = 'Ingresá un email.'; }
  else if (!EMAIL_RE.test(s.email)) f.email = 'El email no parece válido.';
  if (!s.address && requireContact) f.address = 'Ingresá el domicilio.';

  let age = null;
  if (!f.birth_date) {
    age = ageOn(s.birth_date, today);
    if (s.birth_date > today) f.birth_date = 'La fecha de nacimiento no puede ser futura.';
    else if (age > 90) f.birth_date = 'Revisá la fecha de nacimiento.';
  }
  if (age !== null && age < 18 && !f.birth_date) {
    if (!s.guardian_name) f.guardian_name = 'Para menores de edad, ingresá el nombre del padre, madre o tutor.';
    if (!forOther && (!s.guardian_dni || s.guardian_dni.length < 7)) f.guardian_dni = 'Ingresá el DNI del responsable.';
    if (!s.guardian_phone || digitsOnly(s.guardian_phone).length < 8) f.guardian_phone = 'Ingresá el teléfono del responsable.';
  }

  if (Object.keys(f).length) throw new ValidationError('Revisá los datos marcados.', f);
  return { ...s, age };
}

/** ¿Quién se inscribe? 'other' = el titular de la cuenta inscribe a otra persona (hijo/a, tutelada). */
export const studentRules = (input) => ({ forOther: input?.for_who === 'other', requireContact: true });

/**
 * Al inscribir a otra persona, el contacto de emergencia y el responsable son el titular de la cuenta:
 * no se le piden de nuevo.
 */
export function withHolder(input, client) {
  if (input?.for_who !== 'other') return input;
  const name = String(client?.name || '').trim();
  const phone = client?.phone || input.phone;
  return {
    ...input,
    emergency_name: input.emergency_name || name,
    emergency_phone: input.emergency_phone || phone,
    guardian_name: input.guardian_name || name,
    guardian_phone: input.guardian_phone || phone,
  };
}
