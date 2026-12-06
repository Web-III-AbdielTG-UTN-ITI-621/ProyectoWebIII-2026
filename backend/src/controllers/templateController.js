import { readFileStream } from '../config/r2.js';
import { getTemplatePath, getTemplateFileName } from '../services/templateService.js';

export async function openTemplate(request, response, next) {
  try {
    const key = getTemplatePath(request.params.type);
    const stream = await readFileStream(key);
    const fileName = getTemplateFileName(request.params.type);
    const safeName = fileName.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    response.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${safeName}"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff'
    });
    stream.on('error', next);
    stream.pipe(response);
  } catch (error) {
    if (error.name === 'NoSuchKey' || error.name === 'NotFound' || error.$metadata?.httpStatusCode === 404) {
      return response.status(404).type('text/plain').send('This template has not been published yet.');
    }
    if (String(error.message).includes('Configure the R2 environment variables')) {
      return response.status(503).type('text/plain').send('Public templates are not configured yet.');
    }
    next(error);
  }
}
