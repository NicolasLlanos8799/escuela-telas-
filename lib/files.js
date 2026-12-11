// ============================================
// lib/files.js
// Subida y descarga de archivos sensibles (DNI, certificado médico,
// comprobantes). Se validan por contenido (magic bytes), no por lo que
// declare el navegador, y se guardan en la tabla `files`.
// ============================================

export const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB — dos archivos + campos entran en el límite de 4,5 MB de Vercel

export class UploadError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UploadError';
    this.status = 400;
  }
}

function sniff(buf) {
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: 'image/jpeg', ext: 'jpg' };
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', ext: 'png' };
  if (buf.length > 12 && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return { mime: 'image/webp', ext: 'webp' };
  if (buf.length > 4 && buf.subarray(0, 5).toString() === '%PDF-') return { mime: 'application/pdf', ext: 'pdf' };
  return null;
}

/**
 * Valida un `File` del formData. Devuelve null si no se mandó archivo.
 * @returns {Promise<null | {filename, mime, size, buffer}>}
 */
export async function readUpload(file, label = 'El archivo') {
  if (!file || typeof file === 'string' || !file.size) return null;
  if (file.size > MAX_FILE_BYTES) {
    throw new UploadError(`${label} pesa más de 2 MB. Probá con una foto más liviana o comprimí el PDF.`);
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  const type = sniff(buffer);
  if (!type) throw new UploadError(`${label} tiene que ser una foto (JPG, PNG, WEBP) o un PDF.`);
  const base = String(file.name || 'archivo').replace(/\.[^.]+$/, '').replace(/[^\w\- ]+/g, '').slice(0, 60) || 'archivo';
  return { filename: `${base}.${type.ext}`, mime: type.mime, size: buffer.length, buffer };
}

/** Inserta el archivo y devuelve su id (uuid). `db` = cliente pg o { query }. */
export async function saveFile(db, upload) {
  const { rows } = await db.query(
    'INSERT INTO files (filename, mime, size, data) VALUES ($1, $2, $3, $4) RETURNING id',
    [upload.filename, upload.mime, upload.size, upload.buffer]
  );
  return rows[0].id;
}

export async function deleteFile(db, id) {
  if (id) await db.query('DELETE FROM files WHERE id = $1', [id]);
}

/** Respuesta HTTP privada para un archivo (nunca cacheable, nunca ejecutable). */
export function fileResponse(row) {
  return new Response(row.data, {
    headers: {
      'Content-Type': row.mime,
      'Content-Length': String(row.size),
      'Content-Disposition': `inline; filename="${row.filename.replace(/"/g, '')}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox",
    },
  });
}

export const isUuid = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || ''));
