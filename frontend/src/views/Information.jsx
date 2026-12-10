import { API_URL } from '../services/api';
import {campusLabels} from '../models/campusCatalog';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import Header from '../components/Header';
import Footer from '../components/Footer';
import ScheduleHours from '../components/ScheduleHours';
import '../styles/announcement.css';
import {usePeriod,publicAnnouncement} from '../controllers/usePeriod';
import '../styles/about.css';

const contactEmail = import.meta.env.VITE_CONTACT_EMAIL?.trim();
const templates = {
  scholarship: `${API_URL}/api/templates/scholarship`, nonScholarship: `${API_URL}/api/templates/non-scholarship`,
  guarantor: `${API_URL}/api/templates/guarantor`, avatar: `${API_URL}/api/templates/avatar`, socioeconomic: `${API_URL}/api/templates/socioeconomic`
};
function TemplateLink({ href, description, label = 'Ver plantilla' }) {
  return <a className="template-link" href={href} target="_blank" rel="noopener noreferrer" aria-label={`Consultar PDF: ${description}`}>{label}</a>;
}
function NumberedStep({ number, title, children }) {
  return <div className="instruction-row"><span className="number">{String(number).padStart(2, '0')}</span><div><h3>{title}</h3>{children}</div></div>;
}
export function HowItWorks() {
  const {data,error}=usePeriod();const p=data?.period;const announcement=publicAnnouncement(p);
  const [studentType, setStudentType] = useState('scholarship');
  const hasScholarship = studentType === 'scholarship';
  return <><Header /><main className="container-width guide-page inside">
    <header className="guide-heading">
      <p className="micro">APOYOTEC · GUÍA DE SOLICITUD</p>
      <h1>Antes de comenzar</h1>
      <p className="guide-lead">Consulta los requisitos y prepara tus documentos para solicitar un préstamo tecnológico gratuito.</p>
      <p className="guide-disclaimer">Se da prioridad a estudiantes con beca socioeconómica vigente, sin excluir a quienes no la poseen.</p>
      <div className="process-period" aria-label="Estado de la convocatoria" aria-live="polite">
        <div className="process-period-heading"><span className="process-period-label">{error?'Convocatoria':!data?'Convocatoria':announcement.label}</span>{(error||!data||announcement.description)&&<span className="process-period-date">{error?'No se pudo consultar el estado.':!data?'Consultando fechas…':announcement.description}</span>}</div>
        {announcement.phase&&p?.sites?.length>0&&<p className="process-period-note">Sedes participantes: {p.sites.map(s=>campusLabels[s]||s).join(' · ')}</p>}
        {['delivery','returns'].includes(announcement.phase)&&<ScheduleHours title="Horarios de atención" schedule={p[announcement.phase]} showRange={false}/>}
      </div>
    </header>
    <section className="guide-section" aria-labelledby="student-type-title">
      <p className="micro">01 · CONDICIÓN DEL ESTUDIANTE</p>
      <h2 id="student-type-title">¿Cuentas con beca socioeconómica?</h2>
      <p className="guide-description">Selecciona tu condición para consultar la documentación correspondiente.</p>
      <div className="student-options" role="group" aria-label="Condición de beca">
        <button type="button" aria-pressed={hasScholarship} className={hasScholarship ? 'selected' : ''} onClick={() => setStudentType('scholarship')}>Con beca vigente</button>
        <button type="button" aria-pressed={!hasScholarship} className={!hasScholarship ? 'selected' : ''} onClick={() => setStudentType('nonScholarship')}>Sin beca socioeconómica</button>
      </div>
    </section>
    <section className="guide-section" aria-labelledby="documents-title">
      <p className="micro">02 · DOCUMENTACIÓN</p><h2 id="documents-title">Documentos necesarios</h2>
      <p className="guide-description">{hasScholarship ? 'Documentación para estudiantes con beca socioeconómica vigente.' : 'Documentación para estudiantes sin beca socioeconómica, incluidos los respaldos que correspondan.'}</p>
      <div className="document-list">
        <div className="document-entry">
          <div><span className="document-kind">DOCUMENTO 01 · OBLIGATORIO</span><h3>Boleta de matrícula</h3><p>Boleta de matrícula proporcionada por la plataforma AVATAR de la UTN.</p></div><span className="document-origin">PDF</span>
        </div>
        <div className="document-entry">
          <div><span className="document-kind">DOCUMENTO 02 · OBLIGATORIO</span><h3>Formulario de solicitud de préstamo</h3><p>Este formulario debe completarse exclusivamente de forma digital, incluida la firma. No se aceptan versiones escritas a mano.</p></div>
          <TemplateLink href={hasScholarship ? templates.scholarship : templates.nonScholarship} description={hasScholarship ? 'solicitud para estudiantes con beca' : 'solicitud para estudiantes sin beca'} />
        </div>
        <div className="document-entry">
          <div><span className="document-kind">DOCUMENTO 03 · OBLIGATORIO</span><h3>Identificación del estudiante</h3><p>Presenta tu cédula o documento de identificación vigente, por ambos lados cuando corresponda, en un archivo PDF independiente.</p></div><span className="document-origin">PDF independiente</span>
        </div>
        <div className="document-entry">
          <div><span className="document-kind">DOCUMENTO 04 · OBLIGATORIO</span><h3>Compromiso de la persona garante</h3><p>Se requiere al menos una persona garante. Completá y firmá el formulario digitalmente o a mano; si es a mano, escanealo. Adjuntá ambos lados de su identificación vigente al final del mismo PDF.</p></div>
          <TemplateLink href={templates.guarantor} description="compromiso de la persona garante" />
        </div>
        {!hasScholarship && <div className="document-entry">
          <div><span className="document-kind">DOCUMENTO 05 · SEGÚN CORRESPONDA</span><h3>Respaldos socioeconómicos</h3><p>Consulta los requisitos y reúne los comprobantes de ingresos y situación familiar aplicables a tu caso en un único PDF.</p></div>
          <TemplateLink href={templates.socioeconomic} description="requisitos de respaldos socioeconómicos" label="Ver requisitos" />
        </div>}
      </div>
    </section>
    <section className="guide-section" aria-labelledby="steps-title">
      <p className="micro">03 · PASO A PASO</p><h2 id="steps-title">Cómo presentar tu solicitud</h2>
      <div className="instruction-list">
        <NumberedStep number={1} title="Prepara tu boleta de matrícula">
          <p>Obtén el PDF desde AVATAR y consérvalo tal como lo proporciona la plataforma.</p>
          <details className="guide-details"><summary>¿Dónde obtenerla?</summary><p>En la plataforma AVATAR de la UTN. Consulta los pasos para obtener tu boleta de matrícula en la siguiente guía.</p><a className="simple-link d-inline-block mt-3" href={templates.avatar} download="Guia-AVATAR.pdf">Descargar guía AVATAR (PDF)</a></details>
        </NumberedStep>
        <NumberedStep number={2} title="Completa los documentos correspondientes"><p>Completa las plantillas y reúne los documentos indicados según tu condición de beca.</p></NumberedStep>
        <NumberedStep number={3} title="Presenta tu solicitud en ApoyoTec"><p>Inicia sesión, presenta los documentos y consulta el estado de tu solicitud.</p></NumberedStep>
      </div>
    </section>
    <section className="guide-end" aria-labelledby="continue-title">
      <p className="micro">SIGUIENTE PASO</p><h2 id="continue-title">¿Todo listo?</h2>
      <p>Inicia sesión para presentar tus documentos y dar seguimiento a tu solicitud.</p>
      <p className="guide-contact">¿Tienes consultas? {contactEmail ? <>Escríbenos a <a href={`mailto:${contactEmail}`}>{contactEmail}</a> o comunícate con un supervisor al acceder a tu cuenta.</> : 'Comunícate con un supervisor al acceder a tu cuenta.'}</p>
      <Link className="primary-button" to="/login">Iniciar sesión y continuar</Link>
    </section>
  </main><Footer /></>;
}
export function About() {

  const members = [
    { name: 'Stacy Montero', initials: 'SM' },
    { name: 'Daniel López', initials: 'DL' },
    { name: 'Siany Solís', initials: 'SS' },
    { name: 'Abdiel Torres', initials: 'AT' }
  ];

  const technologies = [
    {
      name: 'React',
      description: 'Desarrollo de interfaces y componentes visuales.'
    },
    {
      name: 'Vite',
      description: 'Entorno de desarrollo y compilación del frontend.'
    },
    {
      name: 'Node.js',
      description: 'Entorno de ejecución del servidor.'
    },
    {
      name: 'Express',
      description: 'Desarrollo de la API REST y lógica del sistema.'
    },
    {
      name: 'Firebase Authentication',
      description: 'Registro, autenticación y gestión de identidad.'
    },
    {
      name: 'Cloud Firestore',
      description: 'Almacenamiento y gestión de datos en la nube.'
    },
    {
      name: 'Firebase Hosting',
      description: 'Publicación y alojamiento de la aplicación web.'
    },
    {
      name: 'Firebase Cloud Messaging',
      description: 'Envío de notificaciones push a los usuarios.'
    },
    {
      name: 'Cloudflare R2',
      description: 'Almacenamiento de documentos y archivos.'
    },
    {
      name: 'Render',
      description: 'Alojamiento y ejecución del backend.'
    },
    {
      name: 'GitHub',
      description: 'Control de versiones y colaboración del equipo.'
    },
    {
      name: 'Mermaid',
      description: 'Elaboración de diagramas UML de secuencia.'
    }
  ];

  return (
    <>
      <Header />

      <main className="container-width section inside about-page">

        <header className="about-intro">
          <p className="micro">ACERCA DE NOSOTROS</p>

          <h1>Tecnología al servicio de la educación</h1>

          <p className="long-text">
            ApoyoTec es una plataforma web desarrollada para facilitar
            la gestión de préstamos gratuitos de equipos tecnológicos
            a estudiantes de la Universidad Técnica Nacional.
          </p>

          <p className="long-text">
            El sistema centraliza las solicitudes de préstamo, la
            revisión de documentos, la administración del inventario,
            las entregas, devoluciones y el mantenimiento de equipos.
            También incorpora notificaciones que permiten a los
            usuarios mantenerse informados sobre sus trámites.
          </p>
        </header>

        <section className="about-section">

          <p className="micro">01 · NUESTRO PROYECTO</p>
          <h2>ApoyoTec</h2>

          <p className="long-text">
            Nuestro propósito es contribuir a la continuidad académica
            de los estudiantes mediante un proceso de préstamo
            organizado, accesible y seguro, facilitando el acceso a
            herramientas tecnológicas necesarias para su formación.
          </p>

        </section>

        <section className="about-section">

          <p className="micro">02 · EQUIPO DE DESARROLLO</p>
          <h2>Conoce a nuestro equipo</h2>

          <p className="long-text">
            Proyecto desarrollado por estudiantes de Ingeniería en
            Tecnologías de Información de la Universidad Técnica
            Nacional, Sede del Pacífico.
          </p>

          <div className="about-team-grid">

            {members.map(member => (
              <article
                className="about-member"
                key={member.name}
              >

                <div className="about-member-avatar">
                  {member.initials}
                </div>

                <h3>{member.name}</h3>

                

              </article>
            ))}

          </div>

        </section>

        <section className="about-section">

          <p className="micro">03 · TECNOLOGÍAS UTILIZADAS</p>

          <h2>Herramientas que hacen posible ApoyoTec</h2>

          <p className="long-text">
            Para el desarrollo del proyecto utilizamos tecnologías
            web y servicios en la nube que permiten integrar la
            interfaz, la lógica del negocio, el almacenamiento y
            la comunicación con los usuarios.
          </p>

          <div className="about-tech-grid">

            {technologies.map(technology => (
              <article
                className="about-tech-card"
                key={technology.name}
              >

                <h3>{technology.name}</h3>

                <p>{technology.description}</p>

              </article>
            ))}

          </div>

        </section>

        <section className="about-section about-academic">

          <p className="micro">04 · INFORMACIÓN ACADÉMICA</p>

          <h2>Universidad Técnica Nacional</h2>

          <p>Sede del Pacífico</p>
          <p>Ingeniería en Tecnologías de Información</p>
          <p>ITI-621 – Tecnologías y Sistemas Web III</p>
          <p>III Cuatrimestre, 2026</p>

        </section>

      </main>

      <Footer />
    </>
  );
}

