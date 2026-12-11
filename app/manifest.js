// PWA: instalada en el celu permite recibir avisos push (en iPhone es obligatorio).
export default function manifest() {
  return {
    name: 'Escuela de Telas',
    short_name: 'Telas',
    description: 'Inscripciones, cuotas y avisos de la escuela.',
    lang: 'es',
    start_url: '/account/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#fbf6f1',
    theme_color: '#4a1d52',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
