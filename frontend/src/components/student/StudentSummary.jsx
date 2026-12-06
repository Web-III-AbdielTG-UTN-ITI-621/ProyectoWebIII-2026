import React from 'react';
import { scenarios, toneFor } from './scenarios.js';
import './student-summary.css';
export default function StudentSummary({name='estudiante',scenario=0,onAction}) {
 const index=Number.isInteger(scenario)&&scenarios[scenario]?scenario:0;
 const [,title,description,action,note,dateLabel,date]=scenarios[index];
 return <section className="at-summary" aria-label="Resumen del estudiante">
 <h1>Hola, {name}.</h1><div className={'at-status '+toneFor(index)}><h2>{title}</h2><p>{description}</p></div>
 {index===1&&<div className="at-progress"><progress value="3" max="5" aria-label="Documentos adjuntos"/><small>3 de 5 documentos adjuntos</small></div>}
 {date&&<div className="at-date"><small>{dateLabel}</small><strong>{date}</strong></div>}
 {note&&<p className="at-note">{note}</p>}
 {onAction&&<button className="at-action" type="button" onClick={()=>onAction(action,index)}>{action}<span aria-hidden="true"> →</span></button>}
 </section>;
}
