import { API_URL } from '../services/api';
import {campusLabels} from '../models/campusCatalog';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import Header from '../components/Header';
import Footer from '../components/Footer';
import ScheduleHours from '../components/ScheduleHours';
import '../styles/announcement.css';
import {usePeriod,publicAnnouncement} from '../controllers/usePeriod';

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
  return <><Header /><main className="container-width section inside">
    <p className="micro">NUESTRA RAZÓN DE SER</p><h1>Tecnología al servicio de la educación</h1>
    <p className="long-text">ApoyoTec facilita el préstamo gratuito de dispositivos tecnológicos a estudiantes universitarios que necesitan herramientas para continuar su formación.</p>
    <p className="long-text">Nuestro propósito es acompañar sus necesidades académicas con un proceso de solicitud, entrega y seguimiento claro y accesible.</p>
  </main><Footer /></>;
}
