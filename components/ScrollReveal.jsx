'use client';
// Los bloques aparecen a medida que se baja. Sin JavaScript, o con "reducir
// movimiento" activado, todo se ve quieto desde el principio.
import { useEffect } from 'react';

// [selector, desde dónde entra]
const TARGETS = [
  ['.ifa-section-heading, .ifa-how-title', '0 36px'],
  ['.ifa-activity-card, .ifa-step, .ifa-program, .ifa-plan', '0 56px'],
  ['.ifa-story, .ifa-terms-fee, .ifa-terms-list, .ifa-cta-band, .ifa-detail-about', '0 48px'],
  ['.ifa-footer > *', '0 32px'],
];

export default function ScrollReveal() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const from = new Map();
    for (const [selector, offset] of TARGETS) {
      for (const el of document.querySelectorAll(selector)) {
        if (el.getBoundingClientRect().top < window.innerHeight) continue; // ya está a la vista
        from.set(el, offset);
        el.classList.add('ifa-wait');
      }
    }
    const observer = new IntersectionObserver((entries) => {
      entries.filter((e) => e.isIntersecting).forEach((e, i) => {
        const el = e.target;
        observer.unobserve(el);
        el.classList.remove('ifa-wait');
        el.animate(
          [{ opacity: 0, translate: from.get(el), scale: 0.96 }, { opacity: 1, translate: '0 0', scale: 1 }],
          { duration: 700, delay: i * 130, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' },
        );
      });
    }, { rootMargin: '0px' });
    from.forEach((_, el) => observer.observe(el));
    return () => {
      observer.disconnect();
      from.forEach((_, el) => el.classList.remove('ifa-wait'));
    };
  }, []);
  return null;
}
