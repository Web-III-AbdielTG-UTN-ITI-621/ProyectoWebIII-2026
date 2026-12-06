export const campusLabels = Object.freeze({
  'Central': 'Sede Central (Alajuela)',
  'Atenas': 'Sede de Atenas',
  'Guanacaste': 'Sede de Guanacaste',
  'Pacífico': 'Sede del Pacífico',
  'San Carlos': 'Sede de San Carlos'
});
const normalizeCampus = value => String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase().replace(/\s+/g, ' ');
const aliases = new Map([
  ['central','Central'], ['alajuela','Central'], ['central (alajuela)','Central'], ['sede central','Central'], ['sede central (alajuela)','Central'],
  ['atenas','Atenas'], ['sede de atenas','Atenas'], ['sede regional de atenas','Atenas'],
  ['guanacaste','Guanacaste'], ['sede de guanacaste','Guanacaste'], ['sede regional de guanacaste','Guanacaste'],
  ['pacifico','Pacífico'], ['sede pacifico','Pacífico'], ['sede del pacifico','Pacífico'], ['sede regional del pacifico','Pacífico'], ['sede regional de pacifico','Pacífico'],
  ['san carlos','San Carlos'], ['sede de san carlos','San Carlos'], ['sede regional de san carlos','San Carlos']
]);
export const canonicalCampus = value => aliases.get(normalizeCampus(value)) || '';
export const campusLabel = value => campusLabels[canonicalCampus(value)] || String(value || 'Sin sede registrada');
export const matchesCampus = (value, filter) => filter === 'all' || canonicalCampus(value) === filter;
