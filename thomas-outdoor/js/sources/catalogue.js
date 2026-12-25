// Le catalogue : fichiers de donnees/ complétés par les ajouts personnels.
import { local, charger } from '../reseau.js';
import { P } from '../reglages.js';
import { versDate, JOUR, aHeure } from '../util.js';

let base;
/** Où la collecte automatique dépose ses fichiers. Déduit de l'adresse GitHub Pages, ou fixé dans donnees/config.json. */
export async function adresseCollecte() {
  const c = await local('donnees/config.json').catch(() => ({}));
  if (c.collecte) return c.collecte;
  const m = location.hostname.match(/^([^.]+)\.github\.io$/);
  const depot = location.pathname.split('/')[1];
  return m && depot ? `https://raw.githubusercontent.com/${m[1]}/${depot}/${c.branche || 'thomas-donnees'}/` : null;
}
export async function catalogue() {
  base ??= Promise.all(['courses', 'skippers', 'cyclisme'].map(n => local(`donnees/${n}.json`))).then(([c, s, v]) => ({ c, s, v })).catch(e => { base = null; throw e; });
  const { c, s, v } = await base;
  return {
    courses: [...c.courses, ...P.perso.courses], skippers: [...s.skippers, ...P.perso.skippers],
    epreuves: [...v.epreuves, ...P.perso.epreuves], coureurs: [...v.coureurs, ...P.perso.coureurs],
    classementUCI: v.classementUCI, sourceCalendrier: v.sourceCalendrier, verifie: c.verifie
  };
}

export const debutDe = x => x.depart ?? x.debut ?? null;
export const finDe = x => { const d = x.finEstimee ?? x.fin ?? debutDe(x); return d ? new Date(+versDate(d) + (aHeure(d) ? 0 : JOUR - 1)) : null; };
/** 'encours' | 'avenir' | 'termine' | 'record' */
export const etatDe = (x, t = Date.now()) => {
  const d = debutDe(x);
  if (!d) return 'record';
  if (versDate(d) > t) return 'avenir';
  return +finDe(x) >= t ? 'encours' : 'termine';
};
export const parDate = (a, b) => versDate(debutDe(a)) - versDate(debutDe(b));

/** Agenda unique, voile et vélo réunis. */
export async function agenda() {
  const { courses, epreuves } = await catalogue();
  const l = [];
  for (const c of courses) {
    if (!c.depart) continue;
    l.push({ id: c.id, univers: 'voile', nom: c.nom, detail: c.arrivee && c.arrivee !== c.lieu ? `${c.lieu} vers ${c.arrivee}` : c.lieu, debut: c.depart, fin: c.finEstimee, aConfirmer: c.departAConfirmer, lien: `#/voile/course/${c.id}`, etat: etatDe(c), majeur: true });
    for (const m of (c.manches || []).slice(1)) l.push({ id: `${c.id}-${m[0]}`, univers: 'voile', nom: `${c.court} : ${m[1]}${m[2] ? ' vers ' + m[2] : ''}`.replace(/ vers (première|sélections|Naples)/, ', $1'), detail: m[3] || '', debut: m[0], lien: `#/voile/course/${c.id}`, etat: etatDe({ depart: m[0] }), manche: true });
  }
  for (const e of epreuves) l.push({ id: e.id, univers: 'cyclisme', nom: e.nom, detail: e.pays, debut: e.debut, fin: e.fin, lien: `#/velo/epreuve/${e.id}`, etat: etatDe(e), majeur: e.majeur });
  return l.sort((a, b) => versDate(a.debut) - versDate(b.debut));
}

/** Positions réelles : fichier livré (relecture d'une édition passée) ou déposé par la collecte (course en direct). */
export async function positions(course) {
  // Seules les courses collectées et en mer ont un fichier de positions : inutile de le demander pour les autres.
  const adr = course.collecte && etatDe(course) === 'encours' ? await adresseCollecte() : null;
  if (adr) try {
    const r = await charger(`${adr}positions/${course.id}.json`, { duree: 10 * 6e4, source: 'Positions officielles collectées' });
    if (r.donnees?.bateaux?.length) return { ...r.donnees, recu: r.recu, perime: r.perime, direct: true };
  } catch { /* pas de positions collectées pour cette course */ }
  if (course.relecture) try { return { ...await local(course.relecture), direct: false }; } catch { /* fichier absent */ }
  return null;
}
