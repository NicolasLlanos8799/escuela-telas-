'use client';
import { useEffect, useState } from 'react';
import { subscribeLoading } from '@/lib/clientApi';

/** Indicador global de carga: barra animada arriba mientras hay pedidos en curso,
 *  y un spinner que bloquea los toques mientras se guarda algo. Espera 150 ms
 *  para no parpadear en respuestas instantáneas. */
export default function GlobalLoader() {
  const [st, setSt] = useState({ total: 0, writes: 0 });
  const [show, setShow] = useState(false);
  useEffect(() => subscribeLoading(setSt), []);
  const busy = st.total > 0;
  useEffect(() => {
    if (!busy) { setShow(false); return undefined; }
    const t = setTimeout(() => setShow(true), 150);
    return () => clearTimeout(t);
  }, [busy]);
  if (!show) return null;
  return (
    <>
      <div className="gl-bar" role="progressbar" aria-label="Cargando" />
      {st.writes > 0 && <div className="gl-block" aria-live="polite"><span className="spinner" aria-label="Guardando" /></div>}
    </>
  );
}
