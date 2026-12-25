// Petits outils partagés : gabarits HTML échappés, dates, unités, géographie.

const REMPLACE = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const echap = v => String(v ?? '').replace(/[&<>"']/g, c => REMPLACE[c]);

class Brut { constructor(s) { this.s = s; } toString() { return this.s; } }
export const brut = s => new Brut(String(s));
const enTexte = v => v instanceof Brut ? v.s : Array.isArray(v) ? v.map(enTexte).join('') : v === false || v == null ? '' : echap(v);
/** Gabarit HTML : toute valeur insérée est échappée, sauf si elle vient elle-même de html`` ou brut(). */
export const html = (t, ...vals) => new Brut(t.reduce((s, part, i) => s + part + (i < vals.length ? typeof vals[i] === 'boolean' && /aria-[a-z]+="$/.test(part) ? vals[i] : enTexte(vals[i]) : ''), ''));

export const $ = (sel, racine = document) => racine.querySelector(sel);
export const $$ = (sel, racine = document) => [...racine.querySelectorAll(sel)];

export const sansAccent = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, "'").trim();
export const contient = (texte, mots) => { const t = sansAccent(texte); return (mots || []).some(m => m && t.includes(sansAccent(m))); };
export const slug = s => sansAccent(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'x' + Date.now();
/** « du Vendée Globe », « de la Route du Rhum », « de l'Arkéa Ultim Challenge », « de The Ocean Race ». */
const MASCULIN = /^(Vendée|Trophée|Tour|Giro|Critérium|Grand Prix|Championnat|Milan|Paris|Défi|Record)/, SANS = /^(The|Liège|Paris|Milan)/;
export const duNom = n => SANS.test(n) ? `de ${n}` : /^\d+e /.test(n) ? `de la ${n}` : /^[AEIOUÉÈÀ]/.test(n) ? `de l'${n}` : MASCULIN.test(n) ? `du ${n}` : `de la ${n}`;
/** « du Havre », « des Sables-d'Olonne », « d'Alicante » / « au Havre », « aux Sables-d'Olonne », « à Alicante ». */
export const deLieu = l => /^Les /.test(l) ? `des ${l.slice(4)}` : /^Le /.test(l) ? `du ${l.slice(3)}` : /^[AEIOUÉÈÀH]/.test(l) ? `d'${l}` : `de ${l}`;
/** « de Paul », « d'Ertan » */
export const de = n => /^[AEIOUYÉÈÊÀÎÔ]/i.test(n) ? `d'${n}` : `de ${n}`;
export const maj = t => t.charAt(0).toUpperCase() + t.slice(1);
export const aLieu = l => /^Les /.test(l) ? `aux ${l.slice(4)}` : /^Le /.test(l) ? `au ${l.slice(3)}` : `à ${l}`;
export const lienSur = u => { try { const x = new URL(u, location.href); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };

/* ---------- Dates ---------- */
export const JOUR = 864e5, HEURE = 36e5, MINUTE = 6e4;
/** « 2027-07-02 » devient minuit local ; une date avec heure garde son instant exact. */
export const versDate = d => !d ? null : d instanceof Date ? d : typeof d === 'number' ? new Date(d) : /^\d{4}-\d\d-\d\d$/.test(d) ? new Date(d + 'T00:00:00') : new Date(d);
export const aHeure = d => typeof d === 'string' && d.includes('T');
const f = (o, tz) => new Intl.DateTimeFormat('fr-FR', { ...o, ...(tz ? { timeZone: tz } : {}) });
const premier = t => t.replace(/(^|\s)1 (?=\p{L})/u, '$11er ');
export const jourLong = (d, tz) => premier(f({ weekday: 'long', day: 'numeric', month: 'long' }, tz).format(versDate(d)));
export const jourAn = d => premier(f({ day: 'numeric', month: 'long', year: 'numeric' }).format(versDate(d)));
export const jourCourt = (d, tz) => f({ weekday: 'short', day: 'numeric', month: 'short' }, tz).format(versDate(d));
export const heureMin = (d, tz) => f({ hour: '2-digit', minute: '2-digit' }, tz).format(versDate(d)).replace(':', ' h ');
export const heureSeule = (d, tz) => +f({ hour: 'numeric', hourCycle: 'h23' }, tz).format(versDate(d)).replace(/\D/g, '');
export const cleJour = (d, tz) => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', ...(tz ? { timeZone: tz } : {}) }).format(versDate(d));
export const dateHeure = d => `${jourCourt(d)} à ${heureMin(d)}`;
export const plage = (a, b) => {
  if (!b || b === a) return jourAn(a);
  const x = versDate(a), y = versDate(b), memeMois = x.getMonth() === y.getMonth() && x.getFullYear() === y.getFullYear();
  return `${memeMois ? 'du ' + (x.getDate() === 1 ? '1er' : x.getDate()) : 'du ' + f({ day: 'numeric', month: 'long' }).format(x)} au ${jourAn(b)}`;
};
export const ilYa = (d, maintenant = Date.now()) => {
  const s = (maintenant - versDate(d)) / 1000;
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  const j = Math.floor(s / 86400);
  return j < 31 ? `il y a ${j} jour${j > 1 ? 's' : ''}` : `le ${jourAn(d)}`;
};
export const jourRelatif = d => {
  const n = Math.round((new Date(versDate(d)).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / JOUR);
  return n === 0 ? "aujourd'hui" : n === 1 ? 'demain' : n === -1 ? 'hier' : n > 1 ? `dans ${n} jours` : `il y a ${-n} jours`;
};
/** Compte à rebours en un gros chiffre et son unité. */
export const rebours = (d, maintenant = Date.now()) => {
  const ms = versDate(d) - maintenant;
  if (ms <= 0) return null;
  const j = Math.floor(ms / JOUR), h = Math.floor(ms % JOUR / HEURE), m = Math.floor(ms % HEURE / MINUTE);
  if (!aHeure(d)) { const n = Math.round((versDate(d) - new Date(maintenant).setHours(0, 0, 0, 0)) / JOUR); return { gros: String(n), unite: n > 1 ? 'jours' : 'jour' }; }
  if (j >= 2) return { gros: String(Math.round((new Date(versDate(d)).setHours(0, 0, 0, 0) - new Date(maintenant).setHours(0, 0, 0, 0)) / JOUR)), unite: 'jours', detail: `${h} h ${String(m).padStart(2, '0')}` };
  const hh = j * 24 + h;
  return hh ? { gros: `${hh} h ${String(m).padStart(2, '0')}`, unite: '' } : { gros: String(Math.max(1, m)), unite: m > 1 ? 'minutes' : 'minute' };
};

/* ---------- Nombres et unités ---------- */
export const nombre = (n, dec = 0) => n == null || !isFinite(n) ? '–' : new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: dec }).format(n);
export const vitesse = (kmh, u) => kmh == null ? null : u === 'nds' ? kmh / 1.852 : u === 'ms' ? kmh / 3.6 : kmh;
export const UNITE_VENT = { kmh: 'km/h', nds: 'nœuds', ms: 'm/s' };
export const vent = (kmh, u = 'kmh', avecUnite = true) => kmh == null ? '–' : `${nombre(vitesse(kmh, u), u === 'ms' ? 1 : 0)}${avecUnite ? ' ' + UNITE_VENT[u] : ''}`;
export const altitude = (m, u = 'm') => m == null ? '–' : u === 'pi' ? `${nombre(Math.round(m * 3.28084 / 10) * 10)} pi` : `${nombre(Math.round(m))} m`;
export const milles = (nm, u = 'nm') => nm == null ? '–' : u === 'km' ? `${nombre(Math.round(nm * 1.852))} km` : `${nombre(Math.round(nm))} milles`;

const ROSE = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];
export const cardinal = deg => deg == null ? '–' : ROSE[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16];
/** « vent d'ouest », « vent de sud-ouest » */
export const ventDe = deg => deg == null ? 'de direction inconnue' : de(cardinal(deg).replace(/./g, c => ({ N: 'nord-', S: 'sud-', E: 'est-', O: 'ouest-' })[c]).slice(0, -1));
/** Azimut d'un point cardinal, noté à la française (O) ou à l'anglaise (W). */
export const azimut = c => { const i = ROSE.indexOf(String(c).trim().toUpperCase().replace(/W/g, 'O')); return i < 0 ? null : i * 22.5; };
export const ecartAngle = (a, b) => { const d = Math.abs(((a - b) % 360 + 360) % 360); return d > 180 ? 360 - d : d; };

/* ---------- Géographie ---------- */
const rad = d => d * Math.PI / 180;
export const distanceKm = (la1, lo1, la2, lo2) => {
  const a = Math.sin(rad(la2 - la1) / 2) ** 2 + Math.cos(rad(la1)) * Math.cos(rad(la2)) * Math.sin(rad(lo2 - lo1) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
};
export const position = (lat, lon) => {
  const un = (v, p, m) => { const a = Math.abs(v), d = Math.floor(a), mi = (a - d) * 60; return `${d}° ${mi.toFixed(1).replace('.', ',')}' ${v >= 0 ? p : m}`; };
  return `${un(lat, 'N', 'S')}, ${un(lon, 'E', 'O')}`;
};
export const attendre = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
