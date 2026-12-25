// Alertes : calculées à partir des données réelles, triables par type, affichées dans l'application et par le système.
import { P, enregistrer } from './reglages.js';
import { agenda, catalogue } from './sources/catalogue.js';
import { actus, categorie, filtrer } from './sources/actus.js';
import { previsions, lecture, creneaux } from './sources/meteo.js';
import { sitesFavoris } from './sources/sites.js';
import { versDate, JOUR, HEURE, aHeure, heureMin, jourLong, jourRelatif, cleJour, vent, rebours } from './util.js';

export const TYPES = [
  ['depart', "Départ imminent d'une grande course"], ['etape', "Étape du Tour de France aujourd'hui"], ['arrivee', "Arrivée ou fin d'une course suivie"],
  ['classement', 'Mouvement en tête de course'], ['abandon', "Abandon ou avarie d'un favori"], ['actu', 'Nouvelle sur un favori'],
  ['resultat', "Résultat d'un coureur ou d'un skipper favori"], ['meteo', 'Météo qui évolue sur un site favori']
];
let liste = [];
const ecoute = new Set();
export const surAlertes = fn => { ecoute.add(fn); return () => ecoute.delete(fn); };
export const toutes = () => liste;
export const nonLues = () => liste.filter(a => !P.lues.includes(a.id));

export async function calculer() {
  const l = [], t = Date.now(), on = P.alertes;
  const [ag, cat, ac] = await Promise.all([agenda().catch(() => []), catalogue().catch(() => null), actus().catch(() => ({ articles: [] }))]);
  if (on.depart) for (const e of ag) {
    const dt = versDate(e.debut) - t, fav = P.favoris.course.includes(e.id) || P.favoris.epreuve.includes(e.id);
    if (dt > 0 && dt < (fav ? 7 : 2) * JOUR && (e.majeur || fav || e.manche)) l.push({ id: `depart-${e.id}-${dt < JOUR ? 'j' : 's'}`, type: 'depart', titre: `${e.nom} : départ ${jourRelatif(e.debut)}`, texte: aHeure(e.debut) ? `${jourLong(e.debut)} à ${heureMin(e.debut)}, heure de cet appareil.` : jourLong(e.debut), lien: e.lien, date: t, poids: dt });
  }
  if (cat) {
    if (on.etape) for (const e of cat.epreuves) for (const s of e.etapes || []) if (s[1] === cleJour(t)) l.push({ id: `etape-${e.id}-${s[0]}`, type: 'etape', titre: `${e.nom}, étape ${s[0]} aujourd'hui`, texte: `${s[2]} vers ${s[3]}, ${s[4]} km.`, lien: `#/velo/epreuve/${e.id}`, date: t });
    if (on.arrivee) for (const e of ag) { if (!e.fin || e.etat !== 'encours' || e.univers !== 'cyclisme') continue; const d = versDate(e.fin) - t; if (d < JOUR) l.push({ id: `fin-${e.id}`, type: 'arrivee', titre: `${e.nom} se termine ${jourRelatif(e.fin)}`, texte: e.detail, lien: e.lien, date: t }); }
    const gens = [...cat.skippers.filter(s => P.favoris.skipper.includes(s.id)).map(s => ({ ...s, lien: `#/voile/skipper/${s.id}` })), ...cat.coureurs.filter(s => P.favoris.coureur.includes(s.id)).map(s => ({ ...s, lien: `#/velo/coureur/${s.id}` }))];
    const suivies = cat.courses.filter(c => P.favoris.course.includes(c.id));
    for (const a of ac.articles || []) {
      if (t - versDate(a.date) > 3 * JOUR) continue;
      const qui = gens.find(g => filtrer([a], [g.nom, g.nom.split(' ').slice(1).join(' ')].filter(x => x.length > 4)).length), quoi = !qui && suivies.find(c => filtrer([a], c.motsCles).length);
      if (!qui && !quoi) continue;
      const c = categorie(a), type = c === 'abandon' ? 'abandon' : c === 'resultat' ? 'resultat' : 'actu';
      if (on[type] && !(quoi && type === 'actu')) l.push({ id: `actu-${a.url}`, type, titre: a.titre, texte: `${a.source}, à propos de ${qui?.nom || quoi.nom}.`, url: a.url, lien: qui?.lien || `#/voile/course/${quoi.id}`, date: +versDate(a.date) });
    }
    if (on.classement) for (const c of suivies) { const r = c.releves?.at(-1); if (r && t - versDate(r.date) < 15 * JOUR) l.push({ id: `tete-${c.id}-${r.leader}`, type: 'classement', titre: `${c.court} : ${r.leader} en tête`, texte: r.texte, lien: `#/voile/course/${c.id}`, date: +versDate(r.date) }); }
  }
  if (on.meteo) {
    const favs = await sitesFavoris().catch(() => []);
    await Promise.all(favs.slice(0, 8).map(async s => {
      try {
        const p = await previsions(s), demain = cleJour(t + JOUR, p.fuseau), auj = cleJour(t, p.fuseau);
        for (const j of [auj, demain]) {
          const hs = p.heures.filter(h => cleJour(h.t, p.fuseau) === j && h.is_day && h.t > t - HEURE); if (!hs.length) continue;
          const nom = j === auj ? "aujourd'hui" : 'demain', orage = hs.find(h => lecture(h, s, P.criteres).facteurs.some(f => f.cle === 'orage' && f.niveau === 2)), raf = Math.max(...hs.map(h => h.wind_gusts_10m ?? 0));
          if (orage) l.push({ id: `orage-${s.i}-${j}`, type: 'meteo', grave: true, titre: `${s.n} : risque d'orage ${nom}`, texte: `Signal dès ${heureMin(orage.t, p.fuseau)}.`, lien: `#/parapente/site/${s.i}`, date: t });
          else if (raf > P.criteres.rafaleMax * 1.3) l.push({ id: `raf-${s.i}-${j}`, type: 'meteo', grave: true, titre: `${s.n} : rafales à ${vent(raf, P.unites.vent)} ${nom}`, texte: 'Au-dessus de tes critères.', lien: `#/parapente/site/${s.i}`, date: t });
          else { const c = creneaux(hs, s, P.criteres, p.fuseau, j); if (c.length) l.push({ id: `cren-${s.i}-${j}`, type: 'meteo', titre: `${s.n} : vent dans tes critères ${nom}`, texte: `De ${heureMin(c[0].debut, p.fuseau)} à ${heureMin(c[0].fin, p.fuseau)}. À confirmer sur place.`, lien: `#/parapente/site/${s.i}`, date: t }); }
        }
      } catch { /* prévision indisponible : pas d'alerte */ }
    }));
  }
  const vus = new Set();
  liste = l.filter(a => !vus.has(a.id) && vus.add(a.id)).sort((a, b) => (b.grave || 0) - (a.grave || 0) || b.date - a.date || (a.poids || 0) - (b.poids || 0));
  ecoute.forEach(fn => fn(liste));
  avertir();
  return liste;
}
async function avertir() {
  if (!P.systeme || !('Notification' in window) || Notification.permission !== 'granted') return;
  const neuves = liste.filter(a => !P.vues.includes(a.id) && !P.lues.includes(a.id)).slice(0, 3); if (!neuves.length) return;
  const sw = await navigator.serviceWorker?.getRegistration();
  for (const a of neuves) try { sw ? await sw.showNotification(a.titre, { body: a.texte, icon: 'icones/icone-192.png', badge: 'icones/badge-96.png', tag: a.id, data: { lien: a.lien } }) : new Notification(a.titre, { body: a.texte }); } catch { /* refusé par le système */ }
  enregistrer(p => { p.vues = [...neuves.map(a => a.id), ...p.vues].slice(0, 300); });
}
export const lire = id => enregistrer(p => { p.lues = [...new Set([...(id ? [id] : liste.map(a => a.id)), ...p.lues])].slice(0, 500); });

export async function activerSysteme() {
  if (!('Notification' in window)) throw new Error("Ce navigateur n'affiche pas de notifications. Sur iPhone, installe d'abord l'application sur l'écran d'accueil.");
  const r = await Notification.requestPermission();
  if (r !== 'granted') throw new Error('Les notifications sont bloquées dans les réglages du téléphone.');
  enregistrer(p => { p.systeme = true; });
  const sw = await navigator.serviceWorker?.ready;
  let fond = false;
  try { await sw.periodicSync.register('veille', { minInterval: 6 * HEURE }); fond = true; } catch { /* seulement sur Chrome Android, application installée */ }
  return fond;
}

/* ---------- Agenda du téléphone ---------- */
const ics = d => aHeure(d) ? new Date(d).toISOString().replace(/[-:]|\.\d{3}/g, '') : d.replace(/-/g, '');
const net = s => String(s || '').replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
export function fichierAgenda(evts) {
  const lignes = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//THOMAS Outdoor//FR', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:THOMAS Outdoor'];
  for (const e of evts) {
    const j = !aHeure(e.debut), fin = j ? cleJour(+versDate(e.fin || e.debut) + 1.5 * JOUR) : new Date(+new Date(e.debut) + 2 * HEURE).toISOString();
    lignes.push('BEGIN:VEVENT', `UID:${e.id}@thomas-outdoor`, `DTSTAMP:${ics(new Date().toISOString())}`, `DTSTART${j ? ';VALUE=DATE' : ''}:${ics(e.debut)}`, `DTEND${j ? ';VALUE=DATE' : ''}:${ics(fin)}`, `SUMMARY:${net(e.nom)}`, `DESCRIPTION:${net(e.detail + (e.aConfirmer ? ' (date à confirmer)' : ''))}`,
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${net(e.nom)}`, `TRIGGER:${j ? '-PT14H' : '-PT1H'}`, 'END:VALARM', 'END:VEVENT');
  }
  return [...lignes, 'END:VCALENDAR'].join('\r\n');
}
export function telechargerAgenda(evts, nom = 'thomas-outdoor') {
  const u = URL.createObjectURL(new Blob([fichierAgenda(evts)], { type: 'text/calendar' }));
  const a = Object.assign(document.createElement('a'), { href: u, download: `${nom}.ics` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000);
}
export { rebours };
