// ============================================
// scripts/generate-vapid-keys.js
// Genera un par de claves VAPID para Web Push, usando sólo el
// módulo `crypto` nativo de Node (no hace falta instalar nada).
//
// Uso: node scripts/generate-vapid-keys.js
//
// Corré esto UNA sola vez y cargá las 3 líneas que imprime como
// variables de entorno, tanto en local (.env.local) como en el
// hosting real (Vercel). NUNCA comitees el valor de VAPID_PRIVATE_KEY.
// ============================================

const crypto = require('crypto');

function b64url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const ecdh = crypto.createECDH('prime256v1');
ecdh.generateKeys();

console.log('NEXT_PUBLIC_VAPID_PUBLIC_KEY=' + b64url(ecdh.getPublicKey()));
console.log('VAPID_PRIVATE_KEY=' + b64url(ecdh.getPrivateKey()));
console.log('VAPID_SUBJECT=mailto:reemplazar-por-tu-email-de-contacto@matterflow.com');
