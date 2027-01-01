'use client';

// En la portada el encabezado empieza transparente sobre la foto; al bajar toma fondo.
import { useEffect } from 'react';

export default function HeaderScroll() {
  useEffect(() => {
    const header = document.querySelector('.ifa-header-over');
    if (!header) return;
    const update = () => header.classList.toggle('ifa-header-scrolled', window.scrollY > 24);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  return null;
}
