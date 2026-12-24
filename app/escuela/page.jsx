import fs from 'fs';
import path from 'path';
import { PublicHeader, PublicFooter } from '@/components/PublicChrome';

export const metadata = { title: 'La escuela — IFA Instituto de Formación Aérea' };

// Las fotos que se copien en public/images/escuela aparecen solas, ordenadas por nombre
// (el nombre, sin el número, se usa como texto alternativo). Se leen al compilar.
const photos = () => {
  try {
    return fs.readdirSync(path.join(process.cwd(), 'public/images/escuela')).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
  } catch {
    return [];
  }
};

export default function Escuela() {
  const gallery = photos();
  return (
    <main className="ifa-home">
      <PublicHeader active="escuela" />

      <section className="ifa-detail-about ifa-school">
        <h1 className="ifa-title">IFA<br />Instituto de Formación Aérea</h1>
        <div>
          <p>IFA es una institución dedicada a la formación y el desarrollo de la acrobacia aérea. Desde hace seis años, trabajamos para brindar una enseñanza integral que combina técnica, preparación física y expresión artística.</p>
          <p>Nuestra historia nace de una pasión: la acrobacia en telas. Su fundadora, profesora de Educación Física y con más de 13 años enseñando la disciplina, construyó este proyecto con el compromiso de formar atletas, acompañar procesos y promover el crecimiento de la acrobacia aérea.</p>
          <p>Nos caracteriza una búsqueda constante de aprendizaje y perfeccionamiento. Diseñamos y adaptamos nuestros entrenamientos para ofrecer una formación progresiva, consciente y segura, atendiendo a las necesidades y objetivos de cada alumno.</p>
          <p>Creemos que enseñar es mucho más que transmitir movimientos: es brindar herramientas, desarrollar capacidades y acompañar a cada persona a descubrir su potencial.</p>
        </div>
      </section>

      {gallery.length > 0 && (
        <section className="ifa-gallery" aria-label="Fotos de la escuela">
          {gallery.map((file) => <img key={file} src={`/images/escuela/${encodeURIComponent(file)}`} alt={file.replace(/^\d+-|\.\w+$/g, '').replace(/-/g, ' ')} loading="lazy" />)}
        </section>
      )}

      <section className="ifa-cta-band">
        <div>
          <p className="ifa-eyebrow ifa-eyebrow-light">TU PRÓXIMO PASO</p>
          <h2>Vení a conocernos.</h2>
          <p>Av. Alberdi 160</p>
        </div>
        <div className="ifa-hero-actions">
          <a className="ifa-button ifa-button-outline" href="https://maps.app.goo.gl/HCDdbnvNyKCkD8ys5" target="_blank" rel="noopener noreferrer">Ver en el mapa</a>
          <a className="ifa-button ifa-button-primary" href="/#actividades">Ver actividades</a>
        </div>
      </section>

      <PublicFooter />
    </main>
  );
}
