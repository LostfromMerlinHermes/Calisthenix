// Sites de vol libre : base de la FFVL (données ouvertes) et sites ajoutés par Thomas.
import { local, charger } from '../reseau.js';
import { adresseCollecte } from './catalogue.js';
import { P } from '../reglages.js';
import { sansAccent, distanceKm } from '../util.js';

/* Format compact : i identifiant, n nom, la, lo, a altitude, o orientations favorables, d défavorables, v commune, p pratique si ce n'est pas le parapente,
   t types (D décollage, A atterrissage, P pente-école, T treuil), e statut (interdit, sauf, ferme, demande), m message d'alerte. */
let base;
export const sites = async () => {
  // La copie rafraîchie chaque jour par la collecte, sinon celle livrée avec l'application.
  base ??= (async () => {
    const adr = await adresseCollecte();
    if (adr) try { const r = await charger(`${adr}sites.json`, { duree: 12 * 36e5, source: 'Base des sites FFVL' }); if (r.donnees?.sites?.length) return { ...r.donnees, dossier: adr }; } catch { /* la collecte n'a pas encore tourné */ }
    return local('donnees/sites.json');
  })().catch(e => { base = null; throw e; });
  const b = await base;
  return { ...b, sites: [...P.perso.sites, ...b.sites] };
};
export const site = async id => (await sites()).sites.find(s => String(s.i) === String(id));
export const sitesFavoris = async () => { const { sites: l } = await sites(); return P.favoris.site.map(id => l.find(s => String(s.i) === String(id))).filter(Boolean); };
export const chercherSites = async (q, n = 12) => {
  const m = sansAccent(q).split(/[\s'-]+/).filter(Boolean); if (!m.length) return [];
  const { sites: l } = await sites(), r = [];
  for (const s of l) { const t = sansAccent(`${s.n} ${s.v || ''}`); if (m.every(x => t.includes(x))) r.push({ s, p: (sansAccent(s.n).startsWith(m[0]) ? 0 : 2) + (s.t?.includes('D') ? 0 : 1) }); }
  return r.sort((a, b) => a.p - b.p || a.s.n.length - b.s.n.length).slice(0, n).map(x => x.s);
};
export const autour = async (la, lo, km = 40, n = 12) => (await sites()).sites.map(s => ({ ...s, km: distanceKm(la, lo, s.la, s.lo) })).filter(s => s.km < km).sort((a, b) => a.km - b.km).slice(0, n);
/** « W,NW » devient « O, NO ». */
export const vents = o => String(o || '').split(/[,;/ ]+/).filter(Boolean).join(', ').replace(/W/g, 'O');
const TYPES = { D: 'décollage', A: 'atterrissage', P: 'pente-école', T: 'treuil' };
export const typeSite = s => { const l = [...(s.t || '')].map(x => TYPES[x]).filter(Boolean), t = l.length ? l.join(l.length > 2 ? ', ' : ' et ') : 'site de vol'; return t[0].toUpperCase() + t.slice(1) + (s.p ? ', delta seulement' : ''); };
/** Statut officiel, quand le site n'est pas librement ouvert. Niveau 2 : on n'y vole pas. */
export const STATUTS = {
  interdit: { niveau: 2, court: 'Interdit', texte: 'Site interdit selon la FFVL.' },
  ferme: { niveau: 2, court: 'Fermé pour le moment', texte: 'Site temporairement non praticable selon la FFVL.' },
  sauf: { niveau: 1, court: 'Interdit sauf autorisation', texte: 'Site interdit sauf autorisation, selon la FFVL.' },
  demande: { niveau: 1, court: 'Autorisation à demander', texte: 'Autorisation à demander avant chaque vol, selon la FFVL.' }
};
export const statut = s => STATUTS[s.e] || null;
export const ficheFFVL = s => typeof s.i === 'number' ? `https://federation.ffvl.fr/terrain/${s.i}` : null;
/** Consignes publiées par les gestionnaires : dangers, restrictions, règles, conditions, accès. */
export async function consignes(s) {
  if (typeof s.i !== 'number') return null;
  const b = await sites(), f = `sites/${s.i % 32}.json`;
  const l = b.dossier ? (await charger(b.dossier + f, { duree: 12 * 36e5, source: 'Base des sites FFVL' })).donnees : await local(`donnees/${f}`);
  return l[s.i] || null;
}
