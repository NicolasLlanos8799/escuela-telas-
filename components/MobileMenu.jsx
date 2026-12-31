'use client';

// Menú hamburguesa de la web pública (en celular el menú del encabezado no entra).
import { useEffect, useState } from 'react';

export default function MobileMenu({ links }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="ifa-burger">
      <button type="button" aria-expanded={open} aria-controls="ifa-menu" aria-label={open ? 'Cerrar menú' : 'Abrir menú'} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <path d={open ? 'M6 6l12 12M18 6L6 18' : 'M4 7h16M4 12h16M4 17h16'} />
        </svg>
      </button>
      {open && (
        <nav id="ifa-menu" className="ifa-menu" aria-label="Navegación principal">
          {links.map((l) => (
            <a href={l.href} key={l.href} className={l.active ? 'active' : undefined} onClick={() => setOpen(false)}>{l.label}</a>
          ))}
        </nav>
      )}
    </div>
  );
}
