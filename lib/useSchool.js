'use client';
import { useEffect, useState } from 'react';

// Nombre de la escuela para los encabezados: se pide una sola vez por pestaña
// (queda en memoria y en sessionStorage) en vez de en cada pantalla.
const KEY = 'school-name';
let cached = null;
let inflight = null;

function load() {
  if (cached) return Promise.resolve(cached);
  try { const s = sessionStorage.getItem(KEY); if (s) { cached = s; return Promise.resolve(s); } } catch {}
  inflight ||= fetch('/api/public/school').then((r) => r.json()).then((d) => {
    cached = d?.school?.name || null;
    if (cached) { try { sessionStorage.setItem(KEY, cached); } catch {} }
    return cached;
  }).catch(() => null).finally(() => { inflight = null; });
  return inflight;
}

export function useSchoolName(fallback = 'IFA Acrobacias') {
  const [name, setName] = useState(fallback);
  useEffect(() => {
    let live = true;
    load().then((n) => { if (live && n) setName(n); });
    return () => { live = false; };
  }, []);
  return name;
}
