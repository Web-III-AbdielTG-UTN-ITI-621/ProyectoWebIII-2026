import { useState } from 'react';
import Support from './Support';
import Incidents from './Incidents';
import '../styles/support-center.css';

export default function SupportCenter() {
  const [activeTab, setActiveTab] = useState('incidents');

  return (
    <div className="support-center">
      <div className="support-center-header">
        <h1>Ayuda y soporte</h1>
        <p>
          Gestiona incidencias y comunícate con el personal de ApoyoTec.
        </p>
      </div>

      <div className="support-center-tabs">
        <button
          type="button"
          className={activeTab === 'incidents' ? 'active' : ''}
          onClick={() => setActiveTab('incidents')}
        >
          Incidencias
        </button>

        <button
          type="button"
          className={activeTab === 'messages' ? 'active' : ''}
          onClick={() => setActiveTab('messages')}
        >
          Mensajes
        </button>
      </div>

      <div className="support-center-content">
        {activeTab === 'incidents'
          ? <Incidents />
          : <Support />}
      </div>
    </div>
  );
}