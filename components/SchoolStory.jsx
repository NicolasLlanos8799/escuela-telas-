'use client';
// "La escuela" en la portada: diapositivas al estilo historias. Se tocan, se
// deslizan o avanzan solas después de tocar "Conocé nuestra historia".
import { useRef, useState } from 'react';

const SLIDES = [
  {
    title: 'La escuela',
    text: 'IFA es una institución dedicada a la formación y el desarrollo de la acrobacia aérea. Desde hace seis años, trabajamos para brindar una enseñanza integral que combina técnica, preparación física y expresión artística.',
    photo: '05-equipo-mejor-academia', position: 'center 60%', alt: 'El equipo de IFA celebrando el premio a Mejor Academia',
  },
  {
    title: 'Nace de una pasión.',
    text: 'Nuestra historia nace de una pasión: la acrobacia en telas. Su fundadora, profesora de Educación Física y con más de 13 años enseñando la disciplina, construyó este proyecto con el compromiso de formar atletas, acompañar procesos y promover el crecimiento de la acrobacia aérea.',
    photo: '01-premio-mejor-academia', position: 'center 62%', alt: 'IFA premiada como Mejor Academia',
  },
  {
    title: 'Cómo entrenamos.',
    text: 'Nos caracteriza una búsqueda constante de aprendizaje y perfeccionamiento. Diseñamos y adaptamos nuestros entrenamientos para ofrecer una formación progresiva, consciente y segura, atendiendo a las necesidades y objetivos de cada alumno.',
    photo: '02-copa-mejor-academia', position: 'center 60%', alt: 'Copa a la Mejor Academia',
  },
  {
    title: 'En qué creemos.',
    text: 'Creemos que enseñar es mucho más que transmitir movimientos: es brindar herramientas, desarrollar capacidades y acompañar a cada persona a descubrir su potencial.',
    photo: '05-equipo-mejor-academia', position: 'center 60%', alt: 'El equipo de IFA celebrando en el escenario',
  },
];

export default function SchoolStory() {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [held, setHeld] = useState(false);
  const press = useRef(null);
  const skipClick = useRef(false);

  const go = (n) => setIndex((n + SLIDES.length) % SLIDES.length);

  function down(e) {
    skipClick.current = false;
    press.current = { x: e.clientX, at: Date.now() };
    setHeld(true); // mientras se mantiene apretado, se pausa
  }
  function up(e) {
    setHeld(false);
    if (!press.current) return;
    const dx = e.clientX - press.current.x;
    if (Math.abs(dx) > 45) { skipClick.current = true; go(index + (dx < 0 ? 1 : -1)); }
    else if (Date.now() - press.current.at > 450) skipClick.current = true;
    press.current = null;
  }
  function cancel() { setHeld(false); press.current = null; }
  function tap(e) {
    if (skipClick.current || e.target.closest('button')) return;
    const box = e.currentTarget.getBoundingClientRect();
    go(index + (e.clientX - box.left < box.width / 3 ? -1 : 1));
  }

  return (
    <section
      className={`ifa-story${held ? ' held' : ''}`} id="escuela" aria-roledescription="carrusel" aria-label="La escuela"
      onClick={tap} onPointerDown={down} onPointerUp={up} onPointerCancel={cancel} onPointerLeave={cancel}
    >
      <div className="ifa-story-photos">
        {SLIDES.map((s, i) => (
          <img key={s.title} src={`/images/escuela/${s.photo}.jpg`} alt={i === index ? s.alt : ''} className={i === index ? 'on' : undefined} style={{ objectPosition: s.position }} loading="lazy" draggable="false" />
        ))}
      </div>
      <div className="ifa-story-body">
        <div className="ifa-story-bars">
          {SLIDES.map((s, i) => (
            <button type="button" key={s.title} aria-label={`Ir a: ${s.title}`} aria-current={i === index ? 'step' : undefined} onClick={() => go(i)}>
              <span
                className={i < index ? 'full' : i === index ? (playing ? 'play' : 'full') : undefined}
                onAnimationEnd={() => (index < SLIDES.length - 1 ? go(index + 1) : setPlaying(false))}
              />
            </button>
          ))}
        </div>
        <p className="ifa-eyebrow ifa-eyebrow-light">NUESTRA HISTORIA</p>
        <div className="ifa-story-slides" aria-live={playing ? 'off' : 'polite'}>
          {SLIDES.map((s, i) => (
            <div key={s.title} className={i === index ? 'on' : undefined}>
              <h2>{s.title}</h2>
              <p>{s.text}</p>
            </div>
          ))}
        </div>
        <button type="button" className={`ifa-button ifa-button-primary${index === 0 && !playing ? '' : ' ifa-story-hidden'}`} onClick={() => { setIndex(1); setPlaying(true); }}>
          Conocé nuestra historia
        </button>
      </div>
    </section>
  );
}
