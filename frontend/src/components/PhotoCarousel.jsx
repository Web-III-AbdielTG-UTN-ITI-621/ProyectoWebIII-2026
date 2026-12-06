import { useEffect, useState } from 'react';
import classroom from '../assets/students-classroom.webp';
import equipment from '../assets/students-equipment.webp';
import laboratory from '../assets/computer-lab.webp';

const photos = [
  { image: classroom, alt: 'Estudiantes utilizando computadoras portátiles en un aula.' },
  { image: equipment, alt: 'Estudiantes con computadoras portátiles durante una actividad educativa.' },
  { image: laboratory, alt: 'Sala de computadoras destinada al estudio y al trabajo académico.' }
];

export default function PhotoCarousel() {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const interval = window.setInterval(() => setCurrent(index => (index + 1) % photos.length), 7000);
    return () => window.clearInterval(interval);
  }, [paused]);

  function changePhoto(direction) {
    setCurrent(index => (index + direction + photos.length) % photos.length);
  }

  return <section className="home-gallery-section" aria-labelledby="home-gallery-title">
    <div className="container-width home-gallery-layout">
      <div className="home-gallery-intro">
        <p className="micro">TECNOLOGÍA Y EDUCACIÓN</p>
        <h2 id="home-gallery-title">Herramientas para seguir avanzando.</h2>
        <p>El acceso a un dispositivo puede marcar una diferencia en las actividades de aprendizaje. En ApoyoTec queremos acercar esa oportunidad a más estudiantes.</p>
        <div className="gallery-navigation" aria-label="Controles del carrusel">
          <button type="button" onClick={() => changePhoto(-1)} aria-label="Mostrar imagen anterior">Anterior</button>
          <span className="gallery-counter" aria-live="polite">{String(current + 1).padStart(2, '0')} / {String(photos.length).padStart(2, '0')}</span>
          <button type="button" onClick={() => changePhoto(1)} aria-label="Mostrar imagen siguiente">Siguiente</button>
        </div>
      </div>
      <div className="gallery-viewport" aria-roledescription="carrusel" aria-label="Imágenes de educación y tecnología"
        onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}>
        <div className="gallery-track" style={{ transform: `translateX(-${current * 100}%)` }}>
          {photos.map((photo, index) => <div className="gallery-slide" key={photo.image} aria-hidden={index !== current}>
            <img src={photo.image} alt={index === current ? photo.alt : ''} loading="lazy" decoding="async" />
          </div>)}
        </div>
      </div>
    </div>
  </section>;
}
