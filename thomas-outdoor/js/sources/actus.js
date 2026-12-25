// Actualités collectées depuis les flux RSS des médias (voir outils/collecte.mjs).
import { charger, local } from '../reseau.js';
import { adresseCollecte } from './catalogue.js';
import { contient } from '../util.js';

export async function actus(force) {
  const adr = await adresseCollecte();
  if (adr) try {
    const r = await charger(`${adr}actus.json`, { duree: 10 * 6e4, source: 'Actualités collectées', force });
    return { articles: r.donnees.articles, genere: r.donnees.genere, sources: r.donnees.sources, perime: r.perime };
  } catch { /* la collecte n'a pas encore tourné : on se rabat sur la sélection livrée */ }
  const s = await local('donnees/actus.json').catch(() => null);
  return s ? { articles: s.articles, genere: s.genere, sources: s.sources || [], selection: true } : { articles: [], genere: null, sources: [] };
}
export const CATEGORIES = [
  ['abandon', 'Abandons et avaries', ['abandon', 'démât', 'avarie', 'collision', 'chavir', 'secour', 'retire', 'dismast', 'rescue', 'blessé', 'blessure', 'forfait', 'chute', 'injur']],
  ['resultat', 'Résultats', ['vainqueur', 'remporte', 'victoire', 'gagne', 's\'impose', 'podium', 'classement', 'résultat', 'wins', 'victory', 'winner', 'standings']],
  ['transfert', 'Transferts', ['transfert', 'signe chez', 'rejoint', 'prolonge', 'contrat', 'recrute']],
  ['meteo', 'Météo et stratégie', ['météo', 'dépression', 'anticyclone', 'routage', 'stratégie', 'trajectoire', 'option', 'weather', 'forecast']],
  ['interview', 'Interviews et vidéos', ['interview', 'entretien', 'vidéo', 'podcast', 'portrait', '« ']]
];
export const categorie = a => CATEGORIES.find(c => contient(`${a.titre} ${a.resume || ''}`, c[2]))?.[0] || 'actu';
export const nomCategorie = c => CATEGORIES.find(x => x[0] === c)?.[1] || 'Actualité';
export const filtrer = (articles, mots) => articles.filter(a => contient(`${a.titre} ${a.resume || ''}`, mots));
