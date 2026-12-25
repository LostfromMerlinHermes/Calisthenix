// Collecte automatique, lancée par GitHub Actions (.github/workflows/thomas-outdoor.yml). Aucune dépendance, aucune clé.
// Usage : node outils/collecte.mjs <dossier de sortie> [dossier de la collecte précédente]
// Produit actus.json (titres, courts extraits, liens et dates des flux RSS), positions/<course>.json (positions officielles)
// et sites.json avec sites/<paquet>.json (base des sites de vol de la FFVL).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { lireClasseur, lireClassementVendee, adresseVendee } from './vendee.mjs';
import { JEU, ecrireTerrains } from './ffvl.mjs';

const ICI = new URL('../', import.meta.url), [sortie = 'collecte', avant = sortie] = process.argv.slice(2);
const json = async (f, defaut) => { try { return JSON.parse(await readFile(f, 'utf8')); } catch { return defaut; } };
const JOUR = 864e5, maintenant = Date.now();
export const prendre = async (url, type = 'text') => {
  const r = await fetch(url, { headers: { 'user-agent': 'THOMAS-Outdoor/1.0 (lecteur RSS personnel)', accept: '*/*' }, signal: AbortSignal.timeout(20000), redirect: 'follow' });
  if (!r.ok) throw Object.assign(new Error(`réponse ${r.status}`), { statut: r.status });
  return type === 'octets' ? Buffer.from(await r.arrayBuffer()) : r.text();
};

/* ---------- Actualités ---------- */
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', eacute: 'é', egrave: 'è', agrave: 'à', ecirc: 'ê', ccedil: 'ç', rsquo: '’', lsquo: '‘', laquo: '«', raquo: '»', hellip: '…', ndash: '–', mdash: ' : ', ocirc: 'ô', icirc: 'î', ugrave: 'ù', acirc: 'â', euml: 'ë', iuml: 'ï', oelig: 'œ' };
const decoder = s => s.replace(/&(#x?[\da-f]+|\w+);/gi, (m, c) => c[0] === '#' ? String.fromCodePoint(/x/i.test(c[1]) ? parseInt(c.slice(2), 16) : +c.slice(1)) : ENT[c] ?? m);
const texte = s => decoder(decoder(String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const champ = (b, ...noms) => { for (const n of noms) { const m = b.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`, 'i')); if (m) return m[1]; } return ''; };
const couper = (t, n = 220) => t.length <= n ? t : t.slice(0, t.lastIndexOf(' ', n)).replace(/[\s,;:.]+$/, '') + '…';
export function lireFlux(xml, f) {
  return (xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi) || []).map(b => {
    const lien = texte(champ(b, 'link')) || (b.match(/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/i) || b.match(/<link[^>]*href="([^"]+)"/i) || [])[1] || texte(champ(b, 'guid'));
    const d = new Date(texte(champ(b, 'pubDate', 'published', 'dc:date', 'updated')));
    return { titre: texte(champ(b, 'title')), url: decoder(lien || ''), source: f.nom, date: isNaN(d) ? null : d.toISOString(), resume: couper(texte(champ(b, 'description', 'summary')).replace(/(The post .* appeared first on .*|L.article .* (?:est apparu en premier|a été publié) sur .*)$/, '')), univers: f.univers, ...(f.langue ? { langue: f.langue } : {}) };
  }).filter(a => a.titre && /^https?:/.test(a.url) && a.date && +new Date(a.date) < maintenant + JOUR);
}
async function actus() {
  const { flux } = await json(new URL('donnees/flux.json', ICI), { flux: [] }), vieux = [avant + '/actus.json', new URL('donnees/actus.json', ICI)]; // la collecte précédente, puis la copie livrée : un site qui refuse un passage ne perd pas ses articles
  const garder = (await Promise.all(vieux.map(f => json(f, { articles: [] })))).flatMap(x => x.articles);
  const lus = await Promise.all(flux.map(async f => { try { const l = lireFlux(await prendre(f.url), f); if (!l.length) throw new Error('flux vide'); return { f, l }; } catch (e) { return { f, l: [], erreur: e.message }; } }));
  const vus = new Set(), cle = a => a.titre.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '').slice(0, 70);
  // Les nouveautés d'abord, puis les articles déjà collectés depuis moins de 60 jours.
  const articles = [...lus.flatMap(x => x.l), ...garder].filter(a => maintenant - new Date(a.date) < 60 * JOUR).sort((a, b) => new Date(b.date) - new Date(a.date)).filter(a => { const k = cle(a), u = a.url.split('?')[0]; if (vus.has(k) || vus.has(u)) return false; vus.add(k); vus.add(u); return true; });
  const garde = ['voile', 'cyclisme', 'parapente'].flatMap(u => articles.filter(a => a.univers === u).slice(0, 140)).sort((a, b) => new Date(b.date) - new Date(a.date));
  for (const x of lus) console.log(x.erreur ? 'panne' : 'ok   ', x.f.nom, x.f.univers, x.erreur || x.l.length);
  if (!garde.length) { console.log('Aucun article : le fichier précédent est gardé.'); return; }
  await writeFile(`${sortie}/actus.json`, JSON.stringify({ genere: new Date().toISOString(), sources: lus.map(x => ({ nom: x.f.nom, univers: x.f.univers, ok: !x.erreur, nb: x.l.length, erreur: x.erreur })), articles: garde }));
}

/* ---------- Positions officielles ---------- */
// Chaque course de courses.json peut porter "collecte": { "type": "vendee", "source": "…" }. Pour une nouvelle source, ajouter une fonction ici.
const LECTEURS = {
  async vendee(c) {
    const pas = 4 * 36e5, dernier = Math.floor((maintenant - pas / 2) / pas) * pas + pas / 2;
    for (let i = 0; i < 6; i++) { const u = adresseVendee(dernier - i * pas); try { return { t: dernier - i * pas, url: u, lignes: lireClassementVendee(lireClasseur(await prendre(u, 'octets')), dernier - i * pas) }; } catch (e) { if (e.statut !== 404) console.log('Vendée Globe', e.message); } }
    return null;
  }
};
async function positions() {
  const { courses } = await json(new URL('donnees/courses.json', ICI), { courses: [] });
  for (const c of courses) {
    if (!c.collecte || !LECTEURS[c.collecte.type]) continue;
    const d = +new Date(c.depart), f = +new Date(c.finEstimee) + 20 * JOUR; if (maintenant < d || maintenant > f) continue;
    try {
      const r = await LECTEURS[c.collecte.type](c); if (!r?.lignes.length) { console.log(c.nom, 'pas de position'); continue; }
      const p = await json(`${avant}/positions/${c.id}.json`, { bateaux: [] });
      for (const l of r.lignes) { let b = p.bateaux.find(x => x.nom === l.nom); if (!b) p.bateaux.push(b = { nom: l.nom, bateau: l.bateau, pays: l.pays, points: [] }); b.rang = l.rang; b.abandon = l.abandon || undefined; if (l.point && !(b.points.at(-1)?.[0] >= l.point[0])) b.points.push(l.point); }
      Object.assign(p, { titre: c.nom, source: c.collecte.source, url: c.suivi, date: new Date(r.t).toISOString() });
      await mkdir(`${sortie}/positions`, { recursive: true }); await writeFile(`${sortie}/positions/${c.id}.json`, JSON.stringify(p)); console.log(c.nom, r.lignes.length, 'bateaux');
    } catch (e) { console.log(c.nom, 'panne', e.message); }
  }
}

/* ---------- Sites de vol de la FFVL ---------- */
async function terrains() {
  try {
    const r = JSON.parse(await prendre(JEU)).resources.find(x => /terrains\.json/.test(x.title)), vieux = await json(`${avant}/sites.json`, null);
    if (vieux?.date && +new Date(vieux.date) >= +new Date(r.last_modified)) { console.log('Sites FFVL déjà à jour'); return; }
    console.log('Sites FFVL', await ecrireTerrains(JSON.parse(await prendre(r.latest || r.url)), sortie, r.last_modified));
  } catch (e) { console.log('Sites FFVL panne', e.message); }
}

if (process.argv[1]?.endsWith('collecte.mjs')) { await mkdir(sortie, { recursive: true }); await Promise.all([actus(), positions(), terrains()]); }
