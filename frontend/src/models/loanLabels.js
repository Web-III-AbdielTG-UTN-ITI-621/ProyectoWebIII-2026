const statuses = {
  pending_documents: 'Documentación pendiente',
  pending_review: 'En revisión',
  approved: 'Aprobada',
  rejected: 'No aprobada',
  delivered: 'Equipo entregado',
  returned: 'Equipo devuelto'
};

export function applicationStatus(status) {
  return statuses[status] || 'En seguimiento';
}

export const documents = [
  { type: 'enrollment', label: 'Boleta de matrícula (AVATAR)', detail: 'Adjuntá la boleta de matrícula descargada de AVATAR.' },
  { type: 'application', label: 'Formulario de solicitud', detail: 'Completá la plantilla que corresponde a tu condición de beca.' },
  { type: 'student_identification', label: 'Identificación del estudiante', detail: 'Incluí ambos lados en un único PDF.' },
  { type: 'guarantor', label: 'Compromiso de la persona garante', detail: 'Incluí ambos lados de su identificación al final del mismo PDF.' },
  { type: 'socioeconomic_support', label: 'Respaldos socioeconómicos', detail: 'Reuní los comprobantes que correspondan en un único PDF.' }
];

export function requiredDocuments(type) {
  return type === 'nonScholarship' ? documents : documents.filter(item => item.type !== 'socioeconomic_support');
}
