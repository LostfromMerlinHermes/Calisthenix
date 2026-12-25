// Wikipédia et Wikidata : fiches, palmarès et classements, toujours avec le lien et la date de la page.
import { charger } from '../reseau.js';
import { sansAccent, lienSur } from '../util.js';

const FR = 'https://fr.wikipedia.org';
const S = 'Wikipédia';

export async function resume(titre) {
  const r = await charger(`${FR}/api/rest_v1/page/summary/${encodeURIComponent(titre.replace(/ /g, '_'))}?redirect=true`, { duree: 12 * 36e5, source: S });
  const d = r.donnees;
  if (d.type === 'disambiguation') return null;
  return { titre: d.title, desc: d.description, texte: d.extract, photo: d.thumbnail?.source, grande: d.originalimage?.source, url: d.content_urls?.desktop?.page, maj: d.timestamp, qid: d.wikibase_item, recu: r.recu, perime: r.perime };
}

const actuel = (l = []) => l.filter(c => c.rank !== 'deprecated' && !c.qualifiers?.P582).sort((a, b) => (b.rank === 'preferred') - (a.rank === 'preferred') || String(b.qualifiers?.P580?.[0]?.datavalue?.value?.time || '').localeCompare(String(a.qualifiers?.P580?.[0]?.datavalue?.value?.time || '')));
const wd = (ids, props) => charger(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids}&props=${props}&languages=fr|en&format=json&origin=*`, { duree: 24 * 36e5, source: 'Wikidata' });
/** Nationalité, date de naissance et équipe, quand Wikidata les connaît. */
export async function identite(qid) {
  if (!qid) return {};
  const e = (await wd(qid, 'claims')).donnees.entities?.[qid]?.claims || {};
  const val = p => actuel(e[p])[0]?.mainsnak?.datavalue?.value;
  const naissance = val('P569')?.time?.slice(1, 11), pays = val('P27')?.id, equipe = val('P54')?.id;
  const ids = [pays, equipe].filter(Boolean);
  const noms = ids.length ? (await wd(ids.join('|'), 'labels')).donnees.entities : {};
  const nom = id => id && (noms[id]?.labels?.fr?.value || noms[id]?.labels?.en?.value);
  const complete = naissance && !naissance.endsWith('-00') ? naissance : null;
  let age = null;
  if (complete) { const n = new Date(complete), a = new Date(); age = a.getFullYear() - n.getFullYear() - (a < new Date(a.getFullYear(), n.getMonth(), n.getDate()) ? 1 : 0); }
  return { naissance: complete, age, pays: nom(pays), equipe: nom(equipe) };
}

export async function chercher(q, n = 6) {
  const d = (await charger(`${FR}/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(q)}&gsrlimit=${n}&prop=pageimages|description&piprop=thumbnail&pithumbsize=160&format=json&formatversion=2&origin=*`, { duree: 24 * 36e5, source: S })).donnees;
  return (d.query?.pages || []).sort((a, b) => a.index - b.index).map(p => ({ titre: p.title, desc: p.description, photo: p.thumbnail?.source }));
}

/* ---------- Lecture d'une page, section par section ---------- */
export async function page(titre) {
  const r = await charger(`${FR}/w/api.php?action=parse&page=${encodeURIComponent(titre)}&prop=text&redirects=1&disableeditsection=1&disabletoc=1&format=json&formatversion=2&origin=*`, {
    duree: 20 * 6e4, source: S, delai: 25000,
    transforme: d => { if (d.error) throw Object.assign(new Error(d.error.code === 'missingtitle' ? 'page absente' : d.error.info), { statut: d.error.code === 'missingtitle' ? 404 : 0 }); return { titre: d.parse.title, html: d.parse.text }; }
  });
  return { titre: r.donnees.titre, sections: decouper(r.donnees.html), url: `${FR}/wiki/${encodeURIComponent(r.donnees.titre.replace(/ /g, '_'))}`, recu: r.recu, perime: r.perime };
}

function decouper(source) {
  const doc = new DOMParser().parseFromString(source, 'text/html');
  const racine = doc.querySelector('.mw-parser-output') || doc.body;
  const l = []; let c = { titre: 'Présentation', niveau: 2, noeuds: [] };
  for (const n of [...racine.children]) {
    const h = /^H[23]$/.test(n.tagName) ? n : n.classList?.contains('mw-heading') ? n.querySelector('h2,h3') : null;
    if (h) { l.push(c); c = { titre: h.textContent.trim(), niveau: +h.tagName[1], noeuds: [] }; } else c.noeuds.push(n);
  }
  l.push(c);
  return l.map(s => ({ titre: s.titre, niveau: s.niveau, html: s.noeuds.map(nettoyer).join('') })).filter(s => s.html.trim());
}

const GARDE = new Set(['TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'CAPTION', 'P', 'UL', 'OL', 'LI', 'B', 'STRONG', 'I', 'EM', 'BR', 'H4', 'H5', 'DL', 'DT', 'DD', 'ABBR', 'SMALL', 'DIV', 'SPAN', 'A', 'IMG', 'TIME', 'SUP']);
const JETTE = '.infobox,.infobox_v2,.infobox_v3,.navbox,.navbox-container,.bandeau-container,.bandeau-portail,.reference,.mw-editsection,.thumb,figure,.noprint,.metadata,style,script,link,.homonymie,.toc,.mw-empty-elt,sup.reference,.references-small,.references,audio,video,.error';
const ech = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/** Ne laisse passer que des balises connues, sans style ni script. */
function nettoyer(n) {
  if (n.nodeType === 3) return ech(n.data);
  if (n.nodeType !== 1 || n.matches(JETTE)) return '';
  const dedans = [...n.childNodes].map(nettoyer).join(''), T = n.tagName;
  if (!GARDE.has(T)) return dedans;
  if (T === 'BR') return '<br>';
  if (T === 'SPAN' || T === 'DIV' || T === 'TIME' || T === 'ABBR' || T === 'SMALL') return T === 'DIV' ? `<div>${dedans}</div>` : dedans;
  if (T === 'IMG') {
    const u = lienSur((n.getAttribute('src') || '').replace(/^\/\//, 'https://')), w = +n.getAttribute('width') || 0;
    return u && new URL(u).hostname === 'upload.wikimedia.org' && w <= 32 ? `<img src="${ech(u)}" width="${w}" alt="${ech(n.getAttribute('alt') || '')}" loading="lazy">` : '';
  }
  if (T === 'A') {
    const u = lienSur(new URL(n.getAttribute('href') || '', FR).href);
    return u && dedans && !u.includes('redlink=1') ? `<a href="${ech(u)}" target="_blank" rel="noopener">${dedans}</a>` : dedans;
  }
  const t = T.toLowerCase();
  if (T === 'TD' || T === 'TH') { const a = k => { const v = Math.min(60, parseInt(n.getAttribute(k)) || 1); return v > 1 ? ` ${k}="${v}"` : ''; }; return `<${t}${a('colspan')}${a('rowspan')}>${dedans}</${t}>`; }
  if (T === 'TABLE') return `<div class="defile"><table class="wiki">${dedans}</table></div>`;
  return dedans.trim() ? `<${t}>${dedans}</${t}>` : '';
}

/** Sections dont le titre correspond à l'un des motifs, dans l'ordre des motifs. */
export const sectionsUtiles = (p, motifs) => {
  const l = [];
  for (const m of motifs) for (const s of p.sections) if (m.test(sansAccent(s.titre)) && !l.includes(s)) l.push(s);
  return l;
};
