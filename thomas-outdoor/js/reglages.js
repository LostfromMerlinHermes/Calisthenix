// Préférences, favoris, ajouts personnels et journal. Tout reste sur l'appareil.
import { ecrireCache } from './reseau.js';

const CLE = 'thomas-outdoor:v1';
export const DEFAUT = {
  prenom: 'Thomas', theme: 'auto', passionne: false,
  unites: { vent: 'kmh', altitude: 'm', mer: 'nm' },
  criteres: { ventMax: 25, rafaleMax: 35, ecartMax: 15 },
  favoris: { course: [], skipper: [], epreuve: [], coureur: [], site: [] },
  perso: { courses: [], skippers: [], epreuves: [], coureurs: [], sites: [] },
  alertes: { depart: true, classement: true, abandon: true, arrivee: true, actu: true, meteo: true, etape: true, resultat: true },
  systeme: false, lues: [], vues: [],
  journal: [], consultations: [], suivis: {}
};
const fusion = (base, ajout) => {
  const r = { ...base };
  for (const [k, v] of Object.entries(ajout || {})) r[k] = v && typeof v === 'object' && !Array.isArray(v) && base[k] && !Array.isArray(base[k]) ? fusion(base[k], v) : v ?? base[k];
  return r;
};
const lire = () => { try { return fusion(DEFAUT, JSON.parse(localStorage.getItem(CLE) || '{}')); } catch { return fusion(DEFAUT, {}); } };
export let P = lire();

const ecoute = new Set();
export const surChangement = fn => { ecoute.add(fn); return () => ecoute.delete(fn); };
export function enregistrer(modif) {
  if (modif) modif(P);
  try { localStorage.setItem(CLE, JSON.stringify(P)); } catch { /* stockage indisponible : la session continue */ }
  ecrireCache('prefs', { alertes: P.alertes, systeme: P.systeme, favoris: P.favoris, perso: P.perso, prenom: P.prenom }); // lu par le service worker
  ecoute.forEach(fn => fn(P));
}

export const estFavori = (type, id) => P.favoris[type].includes(id);
export function basculerFavori(type, id) {
  enregistrer(p => { const l = p.favoris[type], i = l.indexOf(id); i < 0 ? l.push(id) : l.splice(i, 1); });
  return estFavori(type, id);
}
export const noterSuivi = (type, id, nom) => { P.suivis[`${type}:${id}`] = { type, id, nom, date: Date.now(), fois: (P.suivis[`${type}:${id}`]?.fois || 0) + 1 }; enregistrer(); };
export const noterConsultation = c => {
  const jour = new Date().toDateString();
  P.consultations = [{ ...c, date: Date.now() }, ...P.consultations.filter(x => !(x.site === c.site && new Date(x.date).toDateString() === jour))].slice(0, 120);
  enregistrer();
};

/* Transfert d'un appareil à l'autre : tout tient dans un lien. */
export const exporter = () => {
  const { lues, vues, consultations, suivis, ...reste } = P;
  return btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(reste)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
export const importer = code => {
  const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
  if (!o || typeof o !== 'object' || !o.favoris) throw new Error('lien illisible');
  const permis = Object.fromEntries(Object.keys(DEFAUT).filter(k => k in o).map(k => [k, o[k]]));
  P = fusion(P, permis);
  enregistrer();
};
export const toutEffacer = () => { P = fusion(DEFAUT, {}); enregistrer(); };

export function appliquerTheme() {
  const sombre = P.theme === 'sombre' || (P.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = sombre ? 'sombre' : 'clair';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', sombre ? '#071730' : '#0b2444');
}
