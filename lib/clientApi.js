// Cliente de la API para componentes 'use client'.
// Devuelve el JSON; si la respuesta no es success lanza un Error con `.message`
// listo para mostrar y `.fields` cuando el servidor marca campos inválidos.
export async function api(path, { method = 'GET', json, form } = {}) {
  const init = { method, headers: {} };
  if (json !== undefined) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(json); }
  if (form) init.body = form;
  let res;
  try {
    res = await fetch(path, init);
  } catch {
    throw new Error('No pudimos conectar. Revisá tu conexión e intentá de nuevo.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path.startsWith('/api/account') && !path.includes('/auth/')) {
    window.location.href = `/account/login?next=${encodeURIComponent(window.location.pathname)}`;
  }
  if (res.status === 401 && path.startsWith('/api/admin')) {
    window.location.href = '/admin/login';
  }
  if (!res.ok || data.success === false) {
    const err = new Error(data.error || 'Ocurrió un error. Intentá de nuevo.');
    err.fields = data.fields;
    err.status = res.status;
    throw err;
  }
  return data;
}

/** Reduce una foto (máx. 1600 px, JPEG) para que entre en el límite de subida. PDFs pasan tal cual. */
export async function prepareFile(file) {
  if (!file || !file.type.startsWith('image/') || file.type === 'image/gif') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}
