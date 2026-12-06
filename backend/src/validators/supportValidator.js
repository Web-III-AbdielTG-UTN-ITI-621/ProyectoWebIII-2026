export const SUPPORT_CATEGORIES = ['application', 'documents', 'equipment', 'access', 'other'];

export function cleanSupportText(value, max = 1200) {
  return typeof value === 'string' ? value.trim().slice(0, max + 1) : '';
}

export function validateSupportTicket(input = {}) {
  const category = input.category;
  const subject = cleanSupportText(input.subject, 100);
  const description = cleanSupportText(input.description, 1200);
  if (!SUPPORT_CATEGORIES.includes(category)) throw Object.assign(new Error('Seleccioná una categoría.'), { status: 400 });
  if (subject.length < 4 || subject.length > 100) throw Object.assign(new Error('Escribí un asunto de 4 a 100 caracteres.'), { status: 400 });
  if (description.length < 10 || description.length > 1200) throw Object.assign(new Error('Describí el problema en 10 a 1200 caracteres.'), { status: 400 });
  return { category, subject, description };
}

export function validateSupportMessage(input = {}, hasFile = false) {
  const text = cleanSupportText(input.text, 1200);
  if (text.length > 1200 || (!hasFile && text.length < 1)) throw Object.assign(new Error('Escribí un mensaje o adjuntá una imagen.'), { status: 400 });
  return text;
}

export function checkSupportImage(file) {
  if (!file) return null;
  const b = file.buffer;
  if (!b || b.length > 5 * 1024 * 1024) throw Object.assign(new Error('La imagen debe pesar hasta 5 MB.'), { status: 400 });
  const png = b.length > 8 && b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const jpeg = b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const webp = b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP';
  const type = png ? 'image/png' : jpeg ? 'image/jpeg' : webp ? 'image/webp' : null;
  if (!type) throw Object.assign(new Error('Adjuntá una imagen PNG, JPG o WebP válida.'), { status: 400 });
  return { type, extension: png ? 'png' : jpeg ? 'jpg' : 'webp' };
}
