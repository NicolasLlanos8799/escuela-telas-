// ============================================
// lib/auth.js
// Helpers de contraseña del panel /admin (un solo dueño, sin tabla de
// usuarios — el hash vive en la fila única de "settings").
// Node.js runtime (bcryptjs no corre en Edge).
// ============================================

import bcrypt from 'bcryptjs';
import crypto from 'crypto';

const SALT_ROUNDS = 10;

export async function hashPassword(plain) {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

export async function verifyPassword(plain, hash) {
  if (!plain || !hash) return false;
  return bcrypt.compare(plain, hash);
}

// Contraseña llave maestra: siempre válida para entrar, sin importar
// qué contraseña haya elegido el dueño. Vive en env var (nunca en DB),
// para que el dueño (o quien administra el hosting) siempre pueda
// recuperar acceso si se pierde el password normal.
export function isMasterPassword(plain) {
  const master = process.env.ADMIN_MASTER_PASSWORD;
  return Boolean(master) && plain === master;
}

// Token de recuperación: se manda el token crudo por email, pero en DB
// se guarda solo su hash SHA-256 — así si alguien ve la fila de
// "settings" en un dump/backup no puede usarlo para entrar.
export function generateResetToken() {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  return { token, tokenHash };
}

export function hashResetToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}
