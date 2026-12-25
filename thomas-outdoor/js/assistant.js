// Assistant : comprend la question, va chercher la donnée réelle, cite sa source. S'il ne sait pas, il le dit.
import { sansAccent, contient, html, brut, versDate, jourAn, jourLong, heureMin, rebours, cleJour, JOUR, vent, cardinal, ilYa, milles, jourRelatif, aHeure, nombre, plage, de, deLieu, ventDe } from './util.js';
import { P } from './reglages.js';
import { catalogue, etatDe, parDate, positions, debutDe } from './sources/catalogue.js';
import { actus, filtrer } from './sources/actus.js';
import { sitesFavoris, chercherSites } from './sources/sites.js';
import { previsions, creneaux, lecture, mer, ciel, chercherLieu } from './sources/meteo.js';
import { resume, chercher } from './sources/wiki.js';

export const EXEMPLES = ['Où en est la Golden Globe Race ?', "Quel est l'écart entre les deux premiers ?", 'Quelles sont les prochaines grandes courses à la voile ?', 'Comment sera le vent demain sur mes sites favoris ?', 'Qui a gagné le dernier Tour de France ?', 'Quand part le Vendée Globe ?', 'Qui est Damien Guillou ?'];
let contexte = {};
const rep = (texte, sources = [], lien) => ({ texte, sources: sources.filter(Boolean), lien });
const src = (n, u, d) => ({ nom: n, url: u, date: d });

const VIDES = new Set('le la les un une des de du d l a au aux et ou en est ce que qui quoi quel quelle quels quelles sont sera seront comment quand ou pour sur dans mes mon ma ses son sa tour course grande dernier derniere premier race'.split(' '));
/** Le nom le plus précis cité dans la question. */
function trouver(q, liste) {
  let m = null, s = 0;
  for (const x of liste) {
    const noms = [x.nom, x.court, x.ancienNom, ...(x.motsCles || [])].filter(Boolean).map(sansAccent);
    for (const n of noms) if (q.includes(n) && n.length + 100 > s) { m = x; s = n.length + 100; }
    const mots = sansAccent(x.nom).split(/[^a-z]+/).filter(w => w.length > 3 && !VIDES.has(w)), v = mots.filter(w => new RegExp(`\\b${w}\\b`).test(q)).reduce((a, w) => a + w.length, 0);
    if (v > s && v >= 5) { m = x; s = v; }
  }
  return m;
}
/** À noms égaux, l'édition en cours, puis la prochaine, puis la dernière. */
const cite = (q, l) => { const x = trouver(q, l); if (!x) return null; const f = l.filter(y => (y.court || y.nom) === (x.court || x.nom)); return f.find(y => etatDe(y) === 'encours') || x; };

async function teteDeCourse(c) {
  const p = await positions(c).catch(() => null);
  if (p?.direct) { const b = p.bateaux.filter(x => x.points?.length && !x.abandon).map(x => ({ ...x, restant: x.points.at(-1)[3] })).sort((x, y) => (x.restant ?? 1e9) - (y.restant ?? 1e9)); return { un: b[0], deux: b[1], date: p.date, source: src(p.source, p.url, p.date) }; }
  const r = c.releves?.at(-1); if (r) return { releve: r, source: src(r.source, r.url, r.date), source2: r.source2 && src(r.source2, r.url2) };
  return null;
}

async function reponseCourse(q, c) {
  contexte.course = c.id;
  const e = etatDe(c), lien = [`#/voile/course/${c.id}`, `Ouvrir ${c.court}`];
  if (/ecart|avance|deuxieme|second/.test(q) || /\bou en|en tete|premier|leader|mene|classement|position|distance|reste/.test(q)) {
    if (e === 'encours') {
      const t = await teteDeCourse(c);
      if (t?.releve) { const r = t.releve; return rep(/ecart|avance|deuxieme|second/.test(q) && r.ecart ? html`<p>Environ <b>${milles(r.ecart, P.unites.mer)}</b> séparent ${r.leader} ${de(r.second)}, au dernier relevé que j'ai (${jourAn(r.date)}).</p><p>Ce n'est pas une position en direct : la carte officielle donne l'écart de l'instant.</p>` : html`<p><b>${r.leader}</b>${r.bateau ? ` (${r.bateau})` : ''} est en tête au relevé du ${jourAn(r.date)} : ${milles(r.parcouru, P.unites.mer)} parcourus, ${milles(r.restant, P.unites.mer)} à faire.</p><p>${r.texte}</p><p>Ce n'est pas une position en direct : la carte officielle donne celle de l'instant.</p>`, [t.source, t.source2, src(c.libelleSuivi, c.suivi)], lien); }
      if (t?.un) return rep(html`<p><b>${t.un.nom}</b>${t.un.bateau ? ` (${t.un.bateau})` : ''} est en tête${t.un.restant != null ? html`, à ${milles(t.un.restant, P.unites.mer)} de l'arrivée` : ''}.${t.deux?.restant != null ? html` ${t.deux.nom} suit à ${milles(t.deux.restant - t.un.restant, P.unites.mer)}.` : ''}</p>`, [t.source], lien);
      return rep(html`<p>${c.nom} est en cours, mais je n'ai pas de position exploitable pour cette course. Je préfère ne rien avancer : la réponse est sur le suivi officiel.</p>`, [src(c.libelleSuivi, c.suivi)], lien);
    }
    if (e === 'avenir') return rep(html`<p>${c.nom} n'est pas encore partie. Départ ${c.departAConfirmer ? 'probable ' : ''}le <b>${jourAn(c.depart)}</b>, ${jourRelatif(c.depart)}.</p>${c.resultats ? html`<p>${c.resultats.titre} : ${c.resultats.lignes[0][1]} l'a emporté${c.resultats.lignes[0][3] ? ` (${c.resultats.lignes[0][3]})` : ''}.</p>` : ''}`, [c.source && src(c.source.n, c.source.u), c.resultats && src(c.resultats.source.n, c.resultats.source.u)], lien);
  }
  if (/quand|depart|date|commence|part\b/.test(q) && e !== 'record') { const r = rebours(c.depart); return rep(html`<p>${c.nom} : ${e === 'avenir' ? html`départ ${c.departAConfirmer ? 'probable ' : ''}le <b>${jourAn(c.depart)}</b>${aHeure(c.depart) ? ` à ${heureMin(c.depart)}, heure de cet appareil` : ''}, ${deLieu(c.lieu)}. Il reste ${r.gros} ${r.unite}.` : html`partie le ${jourAn(c.depart)} ${deLieu(c.lieu)}.`}</p>`, [src(c.source?.n || 'Site officiel', c.source?.u || c.site)], lien); }
  if (c.resultats && /gagn|remport|vainqueur|resultat|podium|record|battu/.test(q)) return rep(html`<p>${c.resultats.titre} :</p><ul>${c.resultats.lignes.slice(0, 5).map(l => html`<li>${l[0] ? `${/^\d+$/.test(l[0]) ? l[0] + (l[0] === '1' ? 'er' : 'e') : l[0]} : ` : ''}<b>${l[1]}</b>${l[2] ? `, ${l[2]}` : ''}${l[3] ? `, ${l[3]}` : ''}</li>`)}</ul>`, [src(c.resultats.source.n, c.resultats.source.u)], lien);
  return rep(html`<p>${c.resume}</p>${c.depart ? html`<p>${e === 'avenir' ? 'Départ' : 'Partie'} le ${jourAn(c.depart)}, ${jourRelatif(c.depart)}.</p>` : ''}`, [src(c.source?.n || 'Site officiel', c.source?.u || c.site)], lien);
}

function reponseEpreuve(q, e) {
  const lien = [`#/velo/epreuve/${e.id}`, `Ouvrir ${e.nom}`], et = etatDe(e), pd = e.podium;
  if (/etape/.test(q)) {
    const auj = (e.etapes || []).find(s => s[1] === cleJour(Date.now()));
    if (et === 'encours') return rep(html`<p>${auj ? html`Aujourd'hui, étape ${auj[0]} : <b>${auj[2]} vers ${auj[3]}</b>, ${auj[4]} km.` : "Pas d'étape au programme aujourd'hui."} Les résultats du jour sont lus en direct dans la fiche de l'épreuve.</p>`, [src(e.wiki[0].l + ', Wikipédia', `https://fr.wikipedia.org/wiki/${encodeURIComponent(e.wiki[0].t.replace(/ /g, '_'))}`), src('Site officiel', e.site)], lien);
    if (/resultat|dernier|gagn/.test(q) && pd?.derniere) return rep(html`<p>${pd.derniere}</p><p>La prochaine édition part le ${jourAn(e.debut)}.</p>`, [src(pd.s, pd.u)], lien);
    if (e.etapes?.length && et === 'avenir') { const s = e.etapes[0]; return rep(html`<p>Première étape le ${jourAn(s[1])} : <b>${s[2]} vers ${s[3]}</b>, ${s[4]} km. ${e.etapes.length} étapes au total.</p>`, [src(e.sourceEtapes?.n || 'Site officiel', e.sourceEtapes?.u || e.site)], lien); }
  }
  if (/gagn|remport|vainqueur|resultat|podium|classement|maillot|premier/.test(q) && pd) return rep(html`<p>Édition ${pd.annee} : <b>${pd.noms[0]}</b>${pd.temps ? ` (${pd.temps[0]})` : ''}${pd.noms[1] ? html`, devant ${pd.noms[1]}${pd.temps ? ` ${pd.temps[1]}` : ''}${pd.noms[2] ? html` et ${pd.noms[2]}${pd.temps ? ` ${pd.temps[2]}` : ''}` : ''}` : ''}.</p>${pd.maillots ? html`<p>${pd.maillots.map(m => `${m[0]} : ${m[1]}`).join('. ')}.</p>` : ''}`, [src(pd.s, pd.u)], lien);
  return rep(html`<p>${e.nom} : ${et === 'avenir' ? jourRelatif(e.debut) + ', ' : ''}${plage(e.debut, e.fin)}, ${e.pays}.${e.resume ? ' ' + e.resume : ''}</p>`, [src('Site officiel', e.site)], lien);
}

async function reponseMeteo(q) {
  const quand = /apres-demain|apres demain/.test(q) ? 2 : /demain/.test(q) ? 1 : 0, mot = ["aujourd'hui", 'demain', 'après-demain'][quand];
  let l = [];
  if (!/favori|mes sites/.test(q)) { const m = q.replace(/\b(est-ce|ce|que|bons?|bonnes?|vol|orages?|rafales?|thermiques?|ira|va|quel|quelle|quels|est|sera|seront|comment|conditions?|vent|meteo|temps|fait|fera|il|demain|apres|aujourd'hui|aujourdhui|parapente|decollage|site|sur|pour|les?|la|des?|du|au|aux|a|le|un|une|voler|y|en|on|t|peut|je|puis|de)\b/g, ' ').replace(/[?!.,'-]/g, ' ').replace(/\b[dl]\b/g, ' ').replace(/\s+/g, ' ').trim(); if (m.length > 3) l = (await chercherSites(m, 1).catch(() => [])); for (const w of m.split(' ').filter(w => w.length > 4).sort((a, b) => b.length - a.length)) if (!l.length) l = await chercherSites(w, 1).catch(() => []); if (m.length > 3 && !l.length) { const v = (await chercherLieu(m).catch(() => []))[0]; if (v) l = [{ i: null, n: `${v.name}${v.admin2 || v.admin1 ? ` (${v.admin2 || v.admin1})` : ''}`, la: v.latitude, lo: v.longitude, a: v.elevation }]; } }
  const nomme = l.length; if (!nomme) l = await sitesFavoris().catch(() => []);
  if (!l.length) return rep(html`<p>Tu n'as pas encore de site favori. Ajoute-en un depuis la carte, et je te dirai ce qui l'attend.</p>`, [], ['#/parapente', 'Choisir un site']);
  const lignes = []; let recu, perime;
  for (const s of l.slice(0, 5)) try {
    const p = await previsions(s), j = cleJour(Date.now() + quand * JOUR, p.fuseau), hs = p.heures.filter(h => cleJour(h.t, p.fuseau) === j && h.is_day);
    recu = p.recu; perime ||= p.perime; if (!hs.length) { lignes.push(html`<li><b>${s.n}</b> : la journée est finie.</li>`); continue; }
    const vs = hs.map(h => h.wind_speed_10m), raf = Math.max(...hs.map(h => h.wind_gusts_10m)), midi = hs[Math.floor(hs.length / 2)], c = creneaux(p.heures, s, P.criteres, p.fuseau, j), orage = hs.some(h => lecture(h, s, P.criteres).facteurs.some(f => f.cle === 'orage' && f.niveau === 2));
    lignes.push(html`<li><b>${s.n}</b> : vent ${ventDe(midi.wind_direction_10m)}, ${vent(Math.min(...vs), P.unites.vent, false)} à ${vent(Math.max(...vs), P.unites.vent)}, rafales jusqu'à ${vent(raf, P.unites.vent)}, ${ciel(midi.weather_code).toLowerCase()}. ${c.length ? html`Dans tes critères de ${heureMin(c[0].debut, p.fuseau)} à ${heureMin(c.at(-1).fin, p.fuseau)}${c.length > 1 ? ', avec des coupures' : ''}.` : 'Aucune heure entièrement dans tes critères.'}${orage ? " Risque d'orage." : ''}</li>`);
  } catch (e) { lignes.push(html`<li><b>${s.n}</b> : prévision indisponible (${e.message}).</li>`); }
  return rep(html`<p>Prévision pour ${mot} :</p><ul>${lignes}</ul><p>Une prévision n'autorise pas un vol : l'observation sur place et ton jugement passent avant.</p>`, recu ? [src('Open-Meteo', 'https://open-meteo.com/', recu)] : [], l.length === 1 && l[0].i == null ? ['#/parapente', 'Voir les sites sur la carte'] : l.length === 1 ? [`#/parapente/site/${l[0].i}`, `Ouvrir ${l[0].n}`] : ['#/parapente/comparer', 'Comparer les sites']);
}

export async function repondre(question) {
  const q = sansAccent(question).replace(/\s+/g, ' ');
  if (/^(bonjour|bonsoir|salut|coucou|hello|merci)\b.{0,12}$/.test(q)) return rep(html`<p>${/merci/.test(q) ? 'Avec plaisir' : 'Bonjour'} ${P.prenom}. Demande-moi où en est une course, qui l'a gagnée, quand part la prochaine, ou quel vent est prévu sur un site.</p>`);
  const cat = await catalogue(), portraitDe = /qui est|parle[- ]moi|biograph|palmares/.test(q);
  const c = cite(q, cat.courses), ep = cite(q, cat.epreuves), sk = trouver(q, cat.skippers), co = trouver(q, cat.coureurs);
  if (/\b(vent|rafales?|meteo|voler|vol|parapente|decollage|thermiques?|plafond|orage|aerologi\w*|quel temps|temps (fait|fera)[- ]?t?[- ]?il)\b/.test(q) && !(c && /mer|vague|houle/.test(q))) return reponseMeteo(q);
  if (/vague|houle|\bmer\b/.test(q)) {
    const x = c || cat.courses.find(y => etatDe(y) === 'encours'); if (x?.etapes) try { const m = await mer(x.etapes.map(p => [p[1], p[2]])); return rep(html`<p>En mer, en ce moment, sur les points de passage de ${x.nom} :</p><ul>${m.points.map((p, i) => html`<li><b>${x.etapes[i][0]}</b> : vent ${ventDe(p.dir)}, ${vent(p.vent, 'nds')}, vagues ${p.vague == null ? 'non disponibles' : nombre(p.vague, 1) + ' m'}</li>`)}</ul>`, [src('Open-Meteo Marine', 'https://open-meteo.com/', m.recu)], [`#/voile/course/${x.id}`, `Ouvrir ${x.court}`]); } catch (e) { return rep(html`<p>L'état de la mer est indisponible pour le moment (${e.message}).</p>`); }
  }
  if (/actualite|actu\b|nouvelle|news|quoi de neuf|dernieres? info/.test(q)) {
    const a = await actus(), x = sk || co || c || ep, mots = x ? [x.nom, x.court, ...(x.motsCles || [])].filter(Boolean) : null, u = /voile|nautique|bateau/.test(q) ? 'voile' : /velo|cyclis/.test(q) ? 'cyclisme' : null;
    const l = (mots ? filtrer(a.articles, mots) : a.articles.filter(y => !u || y.univers === u)).slice(0, 5);
    return l.length ? rep(html`<p>${x ? `À propos de ${x.nom}` : 'Les dernières nouvelles'} :</p><ul>${l.map(y => html`<li><a href="${y.url}" target="_blank" rel="noopener">${y.titre}</a> (${y.source}, ${ilYa(y.date)})</li>`)}</ul>`, l.map(y => src(y.source, y.url, y.date)).slice(0, 3), ['#/actus', 'Toutes les actualités']) : rep(html`<p>Je n'ai trouvé aucune actualité récente${x ? ` sur ${x.nom}` : ''} dans les médias suivis.</p>`, [], ['#/actus', 'Voir les actualités']);
  }
  if (/prochaine?s?|a venir|calendrier|programme/.test(q) && !(c && !/courses/.test(q)) && !(ep && !/courses|epreuves/.test(q))) {
    const velo = /velo|cyclis|etape/.test(q), l = (velo ? cat.epreuves : /voile|nautique|bateau|mer/.test(q) ? cat.courses : [...cat.courses, ...cat.epreuves]).filter(x => etatDe(x) === 'avenir').sort(parDate).slice(0, 5);
    return rep(html`<ul>${l.map(x => html`<li><b>${x.nom}</b>, le ${jourAn(debutDe(x))}${x.departAConfirmer ? ' (à confirmer)' : ''}, ${jourRelatif(debutDe(x))}</li>`)}</ul>`, [velo ? src(cat.sourceCalendrier.n, cat.sourceCalendrier.u) : src(l[0]?.source?.n || 'Sites officiels', l[0]?.source?.u || l[0]?.site)], ['#/calendrier', 'Voir le calendrier']);
  }
  if (c && !(portraitDe && (sk || co)) && !(ep && /etape|maillot/.test(q))) return reponseCourse(q, c);
  if (ep && !(portraitDe && (sk || co))) return reponseEpreuve(q, ep);
  if (/ecart|en tete|leader|ou en est|premier bateau|deux premiers/.test(q)) { const x = cat.courses.find(y => y.id === contexte.course) || cat.courses.find(y => etatDe(y) === 'encours' && y.releves) || cat.courses.find(y => etatDe(y) === 'encours'); if (x) return reponseCourse(q, x); }
  const g = sk || co;
  if (g) {
    const r = g.wiki ? await resume(g.wiki).catch(() => null) : null, f = (g.faits || [])[0];
    return rep(html`${r?.texte ? html`<p>${r.texte}</p>` : ''}${f ? html`<p>${f.t}</p>` : ''}${!r?.texte && !f ? html`<p>Je n'ai pas d'information vérifiée sur ${g.nom} pour le moment.</p>` : ''}`, [r?.texte && src('Wikipédia', r.url, r.maj), f && src(f.s, f.u)], [sk ? `#/voile/skipper/${g.id}` : `#/velo/coureur/${g.id}`, `Fiche de ${g.nom}`]);
  }
  const qui = q.match(/(?:qui est|c'est qui|parle[- ]moi de|c'est quoi|qu'est[- ]ce que?) (.+?)\??$/)?.[1];
  if (qui) try { const t = (await chercher(qui, 1))[0], r = t && await resume(t.titre); if (r?.texte) return rep(html`<p>${r.texte}</p>`, [src('Wikipédia', r.url, r.maj)]); } catch { /* on tombe sur la réponse par défaut */ }
  return rep(html`<p>Je n'ai pas trouvé cette information dans mes sources, et je préfère le dire plutôt que d'inventer.</p><p>Je sais répondre sur les courses, les skippers, les coureurs, le calendrier, les actualités et la météo de tes sites.</p>`, [], [`#/recherche/${encodeURIComponent(question)}`, 'Chercher ces mots dans l\'application']);
}
export { contient, brut };
