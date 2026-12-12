'use client';
import { useRef, useState } from 'react';
import { Field } from '@/components/ui';
import { prepareFile } from '@/lib/clientApi';

/**
 * Selector de foto/archivo con dos caminos explícitos:
 *  - "Sacar foto": abre la cámara del celular (capture).
 *  - "Elegir de la galería": abre la galería / archivos (acepta también PDF).
 * Devuelve el archivo ya reducido (prepareFile) por onFile; null si se quita.
 */
export function PhotoButtons({ onPick, busy, disabled, small = false, hasFile = false }) {
  const cam = useRef();
  const gal = useRef();
  const size = small ? ' btn-sm' : '';
  const change = (e) => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ''; };
  return (
    <span className="row" style={{ gap: '.5rem' }}>
      <button type="button" className={`btn btn-primary${size}`} onClick={() => cam.current.click()} disabled={busy || disabled}>📷 {busy ? 'Procesando…' : hasFile ? 'Sacar otra foto' : 'Sacar foto'}</button>
      <button type="button" className={`btn btn-ghost${size}`} onClick={() => gal.current.click()} disabled={busy || disabled}>🖼️ Elegir de la galería</button>
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={change} />
      <input ref={gal} type="file" accept="image/*,application/pdf" hidden onChange={change} />
    </span>
  );
}

export default function PhotoPick({ label, hint, file, onFile, error }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function pick(f) {
    setErr(''); setBusy(true);
    try { onFile(await prepareFile(f)); } catch (e) { setErr(e.message || 'No se pudo usar ese archivo.'); } finally { setBusy(false); }
  }
  const isImg = file && file.type?.startsWith('image/');
  const [preview, setPreview] = useState('');
  const prevUrl = useRef('');
  if (file && isImg && prevUrl.current !== file.name + file.size) {
    prevUrl.current = file.name + file.size;
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(file));
  }
  if (!file && preview) { URL.revokeObjectURL(preview); setPreview(''); prevUrl.current = ''; }
  return (
    <Field label={label} hint={hint} error={error || err}>
      <div className={`filebox${file ? ' has' : ''}`}>
        {file && (
          <div className="row" style={{ marginBottom: '.5rem', alignItems: 'center' }}>
            {isImg && preview && <img src={preview} alt="" style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8 }} />}
            <div className="small">✓ {file.name} · {(file.size / 1024).toFixed(0)} KB <button type="button" className="btn btn-ghost btn-sm" onClick={() => onFile(null)}>Quitar</button></div>
          </div>
        )}
        <PhotoButtons onPick={pick} busy={busy} hasFile={Boolean(file)} />
      </div>
    </Field>
  );
}
