const templates = {
  scholarship: 'scholarship-application.pdf',
  'non-scholarship': 'non-scholarship-application.pdf',
  guarantor: 'guarantor-commitment.pdf',
  avatar: 'Guía-AVATAR.pdf',
  socioeconomic: 'socioeconomic-supporting-documents.pdf'
};

export function getTemplatePath(type) {
  const fileName = templates[type];

  if (!fileName) {
    throw Object.assign(new Error('Unknown template.'), { status: 404 });
  }

  return `public/templates/${fileName}`;
}

export function getTemplateFileName(type) {
  getTemplatePath(type);
  return templates[type];
}
