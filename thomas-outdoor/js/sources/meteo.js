// Météo : Open-Meteo (modèles Météo-France, DWD, ECMWF, NOAA), balises de vent, état de la mer.
import { charger } from '../reseau.js';
import { statut } from './sites.js';
import { distanceKm, ecartAngle, azimut, cleJour } from '../util.js';

const API = 'https://api.open-meteo.com/v1/forecast';
const NIVEAUX = [950, 925, 900, 850, 800, 700, 600, 500];
const HORAIRES = ['temperature_2m', 'relative_humidity_2m', 'dew_point_2m', 'precipitation', 'precipitation_probability', 'weather_code', 'pressure_msl', 'cloud_cover', 'cloud_cover_low', 'cloud_cover_mid', 'cloud_cover_high', 'visibility', 'wind_speed_10m', 'wind_direction_10m', 'wind_gusts_10m', 'cape', 'lifted_index', 'boundary_layer_height', 'freezing_level_height', 'is_day'];

const FRAGILES = ['lifted_index', 'boundary_layer_height', 'freezing_level_height', 'cape'];

const parHeures = (h, cles) => h.time.map((t, i) => { const o = { t: t * 1000 }; for (const k of cles) o[k] = h[k]?.[i] ?? null; return o; });

/** Prévision complète d'un site, sur 4 jours, heure par heure. */
export async function previsions(site, force) {
  const profil = NIVEAUX.flatMap(n => ['temperature', 'wind_speed', 'wind_direction', 'geopotential_height'].map(v => `${v}_${n}hPa`));
  const demander = v => charger(`${API}?latitude=${site.la.toFixed(4)}&longitude=${site.lo.toFixed(4)}${site.a != null ? `&elevation=${Math.round(site.a)}` : ''}&hourly=${v.join(',')}&daily=sunrise,sunset&timezone=auto&forecast_days=4&wind_speed_unit=kmh&timeformat=unixtime`, { duree: 30 * 6e4, source: 'Open-Meteo', force });
  // Si le service refuse une variable (réponse 400), on redemande l'essentiel plutôt que de tout perdre.
  const r = await demander([...HORAIRES, ...profil]).catch(e => { if (e.statut !== 400) throw e; return demander(HORAIRES.filter(v => !FRAGILES.includes(v))); });
  const d = r.donnees;
  const heures = parHeures(d.hourly, HORAIRES).map((h, i) => ({
    ...h,
    profil: NIVEAUX.map(n => ({ hPa: n, alt: d.hourly[`geopotential_height_${n}hPa`]?.[i], temp: d.hourly[`temperature_${n}hPa`]?.[i], vent: d.hourly[`wind_speed_${n}hPa`]?.[i], dir: d.hourly[`wind_direction_${n}hPa`]?.[i] })).filter(x => x.alt != null && x.vent != null)
  }));
  const alt = site.a ?? d.elevation;
  return {
    alt, fuseau: d.timezone, recu: r.recu, perime: r.perime, erreur: r.erreur,
    heures: heures.map(h => ({ ...h, ...derives(h, alt) })),
    soleil: (d.daily?.time || []).map((_, i) => ({ lever: d.daily.sunrise[i] * 1000, coucher: d.daily.sunset[i] * 1000 }))
  };
}

/** Grandeurs calculées à partir de la prévision. Chaque formule est expliquée à l'écran. */
export function derives(h, alt) {
  const o = {};
  // Base des nuages convectifs : 125 m par degré d'écart entre température et point de rosée.
  if (h.temperature_2m != null && h.dew_point_2m != null) o.base = alt + 125 * Math.max(0, h.temperature_2m - h.dew_point_2m);
  const au = h.profil.filter(p => p.alt > alt + 80 && p.temp != null);
  // Plafond des thermiques : une bulle part du sol et se refroidit de 9,8 °C par km jusqu'à rejoindre la température de l'air.
  if (h.temperature_2m != null && au.length) {
    let pa = alt, pt = h.temperature_2m, plafond = alt;
    for (const p of au) {
      const bulle = h.temperature_2m - 0.0098 * (p.alt - alt);
      if (bulle > p.temp) { plafond = p.alt; pa = p.alt; pt = p.temp; continue; }
      const bulleAvant = h.temperature_2m - 0.0098 * (pa - alt), dAvant = bulleAvant - pt, dApres = bulle - p.temp;
      plafond = pa + (p.alt - pa) * Math.max(0, dAvant) / ((Math.max(0, dAvant) - dApres) || 1);
      break;
    }
    o.plafond = plafond;
  }
  // Gradient de température sur 1500 m environ au-dessus du site.
  const haut = au.filter(p => p.alt <= alt + 2000).pop() || au[0];
  if (haut && h.temperature_2m != null && haut.alt > alt + 300) o.gradient = (h.temperature_2m - haut.temp) / ((haut.alt - alt) / 100);
  // Vent à ~1000 m au-dessus du site et cisaillement.
  const mille = au.reduce((m, p) => !m || Math.abs(p.alt - alt - 1000) < Math.abs(m.alt - alt - 1000) ? p : m, null);
  if (mille) { o.ventAlt = mille; if (h.wind_speed_10m != null) o.cisaillement = Math.abs(mille.vent - h.wind_speed_10m); }
  if (h.wind_gusts_10m != null && h.wind_speed_10m != null) o.ecart = Math.max(0, h.wind_gusts_10m - h.wind_speed_10m);
  return o;
}
export const stabilite = g => g == null ? null : g < 0.5 ? 'Stable' : g < 0.75 ? 'Peu instable' : g < 0.95 ? 'Instable' : 'Très instable';

const LIB = { 0: 'Ciel clair', 1: 'Plutôt clair', 2: 'Partiellement nuageux', 3: 'Couvert', 45: 'Brouillard', 48: 'Brouillard givrant', 51: 'Bruine légère', 53: 'Bruine', 55: 'Bruine forte', 56: 'Bruine verglaçante', 57: 'Bruine verglaçante', 61: 'Pluie faible', 63: 'Pluie', 65: 'Forte pluie', 66: 'Pluie verglaçante', 67: 'Pluie verglaçante', 71: 'Neige faible', 73: 'Neige', 75: 'Forte neige', 77: 'Grains de neige', 80: 'Averses faibles', 81: 'Averses', 82: 'Fortes averses', 85: 'Averses de neige', 86: 'Fortes averses de neige', 95: 'Orage', 96: 'Orage avec grêle', 99: 'Orage avec grêle' };
export const ciel = c => LIB[c] || '–';

/** Lecture d'une heure au regard des critères de Thomas. Niveaux : 0 dans les critères, 1 à surveiller, 2 hors critères. Ce n'est jamais un feu vert. */
export function lecture(h, site, crit) {
  const f = [], v = h.wind_speed_10m, r = h.wind_gusts_10m, st = statut(site);
  const seuil = (x, max) => x == null ? null : x > max ? 2 : x > max * .8 ? 1 : 0;
  const ajoute = (cle, nom, niveau) => { if (niveau != null) f.push({ cle, nom, niveau }); };
  if (st) ajoute('statut', 'Statut du site', st.niveau);
  ajoute('vent', 'Vent moyen', seuil(v, crit.ventMax));
  ajoute('rafales', 'Rafales', seuil(r, crit.rafaleMax));
  ajoute('ecart', 'Écart entre vent et rafales', h.ecart == null ? null : h.ecart > crit.ecartMax * 1.6 ? 2 : h.ecart > crit.ecartMax ? 1 : 0);
  const or = orientations(site);
  if (or.length && v != null && v >= 6) { const e = Math.min(...or.map(a => ecartAngle(a, h.wind_direction_10m))); ajoute('orientation', 'Orientation du décollage', e <= 34 ? 0 : e <= 67 ? 1 : 2); }
  ajoute('pluie', 'Précipitations', h.precipitation == null ? null : h.precipitation >= .4 ? 2 : h.precipitation > 0 ? 1 : 0);
  ajoute('orage', "Risque d'orage", h.weather_code >= 95 ? 2 : h.cape > 1200 || h.lifted_index < -4 ? 2 : h.cape > 400 || h.lifted_index < -1 ? 1 : h.cape == null && h.lifted_index == null ? null : 0);
  ajoute('visibilite', 'Visibilité', h.visibility == null ? null : h.visibility < 1500 ? 2 : h.visibility < 5000 ? 1 : 0);
  if (h.base != null && h.cloud_cover_low > 50) ajoute('base', 'Base des nuages', h.base < (site.a ?? 0) + 150 ? 2 : h.base < (site.a ?? 0) + 400 ? 1 : 0);
  return { niveau: f.length ? Math.max(...f.map(x => x.niveau)) : null, facteurs: f, nuit: h.is_day === 0 };
}
export const orientations = site => String(site.o || '').split(/[,;/ ]+/).map(azimut).filter(a => a != null);

/** Plages horaires de jour restées dans les critères. */
export function creneaux(heures, site, crit, fuseau, jour) {
  const l = []; let c = null;
  for (const h of heures) {
    if (jour && cleJour(h.t, fuseau) !== jour) continue;
    const x = lecture(h, site, crit);
    if (x.niveau === 0 && !x.nuit) { c ? c.fin = h.t + 36e5 : c = { debut: h.t, fin: h.t + 36e5 }; } else if (c) { l.push(c); c = null; }
  }
  if (c) l.push(c);
  return l;
}

const MODELES = { meteofrance_seamless: 'Météo-France (AROME, ARPEGE)', icon_seamless: 'DWD (ICON)', ecmwf_ifs025: 'ECMWF (IFS)', gfs_seamless: 'NOAA (GFS)' };
/** Le même vent vu par quatre centres météo : plus ils s'accordent, plus la prévision est solide. */
export async function modeles(site) {
  const u = `${API}?latitude=${site.la.toFixed(4)}&longitude=${site.lo.toFixed(4)}${site.a != null ? `&elevation=${Math.round(site.a)}` : ''}&hourly=wind_speed_10m,wind_gusts_10m,wind_direction_10m&models=${Object.keys(MODELES).join(',')}&timezone=auto&forecast_days=4&wind_speed_unit=kmh&timeformat=unixtime`;
  const r = await charger(u, { duree: 60 * 6e4, source: 'Open-Meteo, comparaison des modèles' });
  const h = r.donnees.hourly;
  return {
    recu: r.recu, perime: r.perime, noms: MODELES,
    heures: h.time.map((t, i) => {
      const m = Object.keys(MODELES).map(k => ({ k, vent: h[`wind_speed_10m_${k}`]?.[i], raf: h[`wind_gusts_10m_${k}`]?.[i], dir: h[`wind_direction_10m_${k}`]?.[i] })).filter(x => x.vent != null);
      const v = m.map(x => x.vent);
      return { t: t * 1000, m, min: Math.min(...v), max: Math.max(...v), moy: v.reduce((a, b) => a + b, 0) / v.length };
    }).filter(x => x.m.length > 1)
  };
}
export const accord = (hs, echeanceH) => {
  if (!hs.length) return null;
  const e = hs.reduce((s, h) => s + (h.max - h.min), 0) / hs.length;
  const n = (e < 7 ? 0 : e < 14 ? 1 : 2) + (echeanceH > 60 ? 1 : 0);
  return { ecart: e, texte: n <= 0 ? 'Bonne' : n === 1 ? 'Moyenne' : 'Faible' };
};

/** Différence de pression de part et d'autre des Alpes (Turin moins Lyon), repère classique du foehn. */
export async function foehn(site) {
  if (!(site.la > 43.4 && site.la < 47.6 && site.lo > 5.2 && site.lo < 10.5)) return null;
  const r = await charger(`${API}?latitude=45.07,45.76&longitude=7.69,4.84&hourly=pressure_msl&timezone=auto&forecast_days=4&timeformat=unixtime`, { duree: 60 * 6e4, source: 'Open-Meteo, pression des Alpes' });
  const [turin, lyon] = r.donnees;
  return turin.hourly.time.map((t, i) => ({ t: t * 1000, dp: turin.hourly.pressure_msl[i] - lyon.hourly.pressure_msl[i] })).filter(x => isFinite(x.dp));
}
export const lireFoehn = dp => { const a = Math.abs(dp); return { niveau: a >= 8 ? 2 : a >= 4 ? 1 : 0, texte: a < 4 ? 'Pas de signal de foehn' : `${a >= 8 ? 'Foehn probable' : 'Foehn possible'} ${dp > 0 ? 'côté français et suisse (vent de sud)' : 'côté italien (vent de nord)'}` }; };

/* ---------- Balises de vent, mesures réelles ---------- */
export async function balises(la, lo, rayon = 35) {
  const pio = charger('https://api.pioupiou.fr/v1/live-with-meta/all', {
    duree: 4 * 6e4, source: 'OpenWindMap (balises Pioupiou)', transforme: d => d.data.filter(b => b.location?.latitude != null && b.measurements?.date).map(b => ({
      id: `p${b.id}`, nom: b.meta?.name || `Balise ${b.id}`, la: b.location.latitude, lo: b.location.longitude, date: +new Date(b.measurements.date),
      vent: b.measurements.wind_speed_avg, raf: b.measurements.wind_speed_max, dir: b.measurements.wind_heading, src: 'OpenWindMap', url: `https://www.openwindmap.org/pioupiou-${b.id}` }))
  }).then(r => r.donnees.map(x => ({ ...x, perime: r.perime })));
  const mobi = charger(`https://winds.mobi/api/2.3/stations/?near-lat=${la.toFixed(3)}&near-lon=${lo.toFixed(3)}&near-distance=${rayon * 1000}&limit=12`, {
    duree: 4 * 6e4, source: 'winds.mobi (balises FFVL, Holfuy, aérodromes)', transforme: d => d.filter(s => s.last && s.loc?.coordinates).map(s => ({
      id: s._id, nom: s.short || s.name, la: s.loc.coordinates[1], lo: s.loc.coordinates[0], alt: s.alt, date: s.last._id * 1000,
      vent: s.last['w-avg'], raf: s.last['w-max'], dir: s.last['w-dir'], src: s['pv-name'] || 'winds.mobi', url: `https://winds.mobi/stations/list/${s._id}` }))
  }).then(r => r.donnees);
  const res = await Promise.allSettled([mobi, pio]);
  if (res.every(x => x.status === 'rejected')) throw res[0].reason;
  const tous = res.flatMap(x => x.status === 'fulfilled' ? x.value : []).map(b => ({ ...b, km: distanceKm(la, lo, b.la, b.lo) })).filter(b => b.km <= rayon).sort((a, b) => a.km - b.km);
  const l = [];
  // Une même balise peut arriver par les deux services : on garde la mesure la plus fraîche.
  for (const b of tous) { const k = l.findIndex(x => distanceKm(x.la, x.lo, b.la, b.lo) < .15); if (k < 0) l.push(b); else if (b.date > l[k].date) l[k] = { ...b, alt: b.alt ?? l[k].alt }; }
  return l.slice(0, 8);
}

/* ---------- Mer ---------- */
export async function mer(points) {
  const la = points.map(p => p[0].toFixed(2)).join(','), lo = points.map(p => p[1].toFixed(2)).join(',');
  const [v, m] = await Promise.all([
    charger(`${API}?latitude=${la}&longitude=${lo}&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=kmh&timeformat=unixtime`, { duree: 30 * 6e4, source: 'Open-Meteo' }),
    charger(`https://marine-api.open-meteo.com/v1/marine?latitude=${la}&longitude=${lo}&current=wave_height,wave_period,wave_direction&timeformat=unixtime`, { duree: 30 * 6e4, source: 'Open-Meteo Marine' }).catch(() => null)
  ]);
  const tab = x => Array.isArray(x) ? x : [x];
  const vs = tab(v.donnees), ms = m ? tab(m.donnees) : [];
  return { recu: v.recu, perime: v.perime, points: points.map((p, i) => ({ la: p[0], lo: p[1], vent: vs[i]?.current?.wind_speed_10m, raf: vs[i]?.current?.wind_gusts_10m, dir: vs[i]?.current?.wind_direction_10m, vague: ms[i]?.current?.wave_height, periode: ms[i]?.current?.wave_period })) };
}

/* ---------- Lieux ---------- */
export const chercherLieu = async q => (await charger(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=fr&format=json`, { duree: 30 * 864e5, source: 'Open-Meteo, lieux' })).donnees.results || [];
export const elevation = async (la, lo) => (await charger(`https://api.open-meteo.com/v1/elevation?latitude=${la.toFixed(4)}&longitude=${lo.toFixed(4)}`, { duree: 365 * 864e5, source: 'Open-Meteo, relief' })).donnees.elevation?.[0] ?? null;
