// PWA: instalada en el celu permite recibir avisos push (en iPhone es obligatorio).
export default function manifest() {
  return {
    name: 'IFA Acrobacias',
    short_name: 'IFA',
    description: 'Inscripciones, cuotas y avisos de la escuela.',
    lang: 'es',
    start_url: '/account/dashboard',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#fbf9f5',
    theme_color: '#17131b',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
