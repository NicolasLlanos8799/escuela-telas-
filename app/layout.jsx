import './globals.css';
import { Bricolage_Grotesque, Manrope } from 'next/font/google';
import GlobalLoader from '@/components/GlobalLoader';

const display = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-display', display: 'swap' });
const text = Manrope({ subsets: ['latin'], variable: '--font-text', display: 'swap' });

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';

export const metadata = {
  metadataBase: new URL(BASE_URL),
  title: 'IFA Acrobacias — Inscripciones y cuotas',
  description: 'Clases de acrobacia en telas para todas las edades. Inscribite online, pagá tu cuota mensual y seguí tus clases.',
  icons: { icon: [{ url: '/favicon-32x32.png', sizes: '32x32' }, { url: '/favicon-16x16.png', sizes: '16x16' }], apple: '/apple-touch-icon.png' },
  robots: { index: true, follow: true },
  appleWebApp: { capable: true, title: 'IFA Acrobacias', statusBarStyle: 'default' },
};

export const viewport = { themeColor: '#17131b', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }) {
  return (
    <html lang="es-AR" className={`${display.variable} ${text.variable}`}>
      <body>{children}<GlobalLoader /></body>
    </html>
  );
}
