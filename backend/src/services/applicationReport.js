
import pdfLib from 'pdf-lib';
import { readFile } from 'node:fs/promises';

const { PDFDocument, StandardFonts, rgb } = pdfLib;

const logoPath = new URL(
  '../../../frontend/src/assets/apoyotec-logo.png',
  import.meta.url
);

export async function createApplicationReport(
  records,
  { actor = 'Administrador' } = {}
) {
  const pdf = await PDFDocument.create();

  pdf.setTitle('Reporte de solicitudes - ApoyoTec');
  pdf.setAuthor('ApoyoTec');

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await pdf.embedPng(await readFile(logoPath));

  const ink = rgb(.145, .212, .267);
  const muted = rgb(.34, .40, .43);
  const orange = rgb(.72, .345, .165);
  const pale = rgb(.94, .95, .95);
  const line = rgb(.86, .88, .88);

  const W = 841.89;
  const H = 595.28;
  const M = 32;

  const columns = [
    ['Estudiante', 210],
    ['Cuatrimestre', 140],
    ['Sede', 135],
    ['Estado', 155],
    ['Fecha', 137]
  ];

  const states = {
  draft: 'Sin enviar',
  pending_documents: 'Documentos pendientes',
  submitted: 'Enviada',
  pending: 'Pendiente',
  approved: 'Aprobada',
  rejected: 'Rechazada',
  cancelled: 'Cancelada',
  returned: 'Devuelta',
  completed: 'Completada',
  closed: 'Cerrada',
  pending_review: 'Pendiente de revisión',
};

  const stamp = new Intl.DateTimeFormat('es-CR', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Costa_Rica'
  }).format(new Date());

  function printable(value) {
    return Array.from(String(value ?? '—'))
      .map(c => {
        try {
          regular.encodeText(c);
          return c;
        } catch {
          return '?';
        }
      }).join('').replace(/\s+/g, ' ');
  }

  function fit(value, width, size = 9) {
    let text = printable(value);

    if (regular.widthOfTextAtSize(text, size) <= width) {
      return text;
    }

    while (
      text &&
      regular.widthOfTextAtSize(text + '...', size) > width
    ) {
      text = text.slice(0, -1);
    }

    return text + '...';
  }

  let page;
  let y;

  function draw(value, x, position, size = 9, font = regular, color = ink) {
    page.drawText(printable(value), {
      x,
      y: position,
      size,
      font,
      color
    });
  }

  function newPage() {
    page = pdf.addPage([W, H]);

    const dim = logo.scaleToFit(140, 43);

    page.drawImage(logo, {
      x: M,
      y: H - 22 - dim.height,
      width: dim.width,
      height: dim.height
    });

    draw('Reporte de solicitudes', 190, H - 37, 19, bold);
    draw('Programa de préstamo de equipos', 190, H - 54, 10, regular, muted);

    draw(`Emisión: ${stamp}`, 585, H - 35, 9);
    draw(fit(`Generado por: ${actor}`, 220), 585, H - 50, 9);

    page.drawLine({
      start: { x: M, y: H - 75 },
      end: { x: W - M, y: H - 75 },
      thickness: 1.15,
      color: orange
    });

    y = H - 110;

    page.drawRectangle({
      x: M,
      y: y - 23,
      width: W - 2 * M,
      height: 23,
      color: pale
    });

    let x = M;

    for (const [label, width] of columns) {
      draw(label, x + 5, y - 15, 9, bold);
      x += width;
    }

    y -= 23;
  }

  function formatDate(record) {
    const value = record.submittedAt || record.createdAt;

    if (!value) return '—';

    const seconds = value.seconds ?? value._seconds;

    const date = typeof value.toDate === 'function'
      ? value.toDate()
      : seconds != null
        ? new Date(seconds * 1000)
        : new Date(value);

    return Number.isNaN(date.getTime())
      ? '—'
      : date.toLocaleDateString('es-CR', {
          timeZone: 'America/Costa_Rica'
        });
  }

  newPage();

  for (const record of records) {
    if (y < 90) newPage();

    const values = [
    record.applicantName || 'Estudiante',
    record.academicTerm || record.term ||
        record.periodId || 'Sin registrar',
    record.academicCampus ||
        (record.status === 'pending_documents'
        ? 'Pendiente de validar'
        : 'Sin registrar'),
    states[record.status] || record.status || '—',
    formatDate(record)
    ];

    let x = M;

    values.forEach((value, index) => {
      const width = columns[index][1];
      draw(fit(value, width - 10), x + 5, y - 17);
      x += width;
    });

    y -= 28;

    page.drawLine({
      start: { x: M, y },
      end: { x: W - M, y },
      thickness: .5,
      color: line
    });
  }

  if (y < 90) newPage();

  draw(`Total de solicitudes: ${records.length}`, M, y - 25, 11, bold);

  const pages = pdf.getPages();

  pages.forEach((current, index) => {
    current.drawText('ApoyoTec | Gestión de solicitudes', {
      x: M,
      y: 25,
      size: 9,
      font: regular,
      color: muted
    });

    current.drawText(`Página ${index + 1} de ${pages.length}`, {
      x: W - 125,
      y: 25,
      size: 9,
      font: regular,
      color: muted
    });
  });

  return pdf.save();
}
