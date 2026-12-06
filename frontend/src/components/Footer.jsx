import { Link } from 'react-router-dom';

export default function Footer() {
  return <footer className="footer">
    <div className="container-width footer-inner">
      <span>© {new Date().getFullYear()} ApoyoTec</span>
      <nav aria-label="Enlaces del pie de página">
        <Link to="/">Inicio</Link>
        <Link to="/how-it-works">Proceso</Link>
        <Link to="/about">Nosotros</Link>
      </nav>
      <span className="footer-location">Costa Rica</span>
    </div>
  </footer>;
}
