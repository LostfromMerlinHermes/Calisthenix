// Lecture des classements officiels du Vendée Globe (fichiers Excel publiés toutes les 4 heures par vendeeglobe.org).
import { inflateRawSync } from 'node:zlib';

const deux = n => String(n).padStart(2, '0');
/** Les fichiers portent l'heure universelle du classement : 2, 6, 10, 14, 18 et 22 h. */
export const adresseVendee = t => { const d = new Date(t); return `https://www.vendeeglobe.org/sites/default/files/ranking/vendeeglobe_leaderboard_${d.getUTCFullYear()}${deux(d.getUTCMonth() + 1)}${deux(d.getUTCDate())}_${deux(d.getUTCHours())}0000.xlsx`; };

/** Lecteur xlsx minimal : renvoie la première feuille sous forme de lignes { A: '…', B: '…' }. */
export function lireClasseur(o) {
  if (o.readUInt32LE(0) !== 0x04034b50) throw new Error('ce fichier n\'est pas un classeur');
  let fin = o.length - 22; while (fin > 0 && o.readUInt32LE(fin) !== 0x06054b50) fin--;
  const f = {}; let p = o.readUInt32LE(fin + 16);
  for (let i = 0, n = o.readUInt16LE(fin + 10); i < n; i++) {
    const mode = o.readUInt16LE(p + 10), t = o.readUInt32LE(p + 20), ln = o.readUInt16LE(p + 28), le = o.readUInt16LE(p + 30), lc = o.readUInt16LE(p + 32), ou = o.readUInt32LE(p + 42), nom = o.toString('utf8', p + 46, p + 46 + ln);
    f[nom] = () => { const d = ou + 30 + o.readUInt16LE(ou + 26) + o.readUInt16LE(ou + 28), b = o.subarray(d, d + t); return (mode ? inflateRawSync(b) : b).toString('utf8'); };
    p += 46 + ln + le + lc;
  }
  const net = s => s.replace(/&#(x?)([\da-f]+);/gi, (_, x, c) => String.fromCodePoint(parseInt(c, x ? 16 : 10))).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const textes = b => net([...b.replace(/<t(?:\s[^>]*)?\/>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => m[1]).join(''));
  const propre = t => t.replace(/\r/g, '');
  const partages = f['xl/sharedStrings.xml'] ? [...f['xl/sharedStrings.xml']().matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => propre(textes(m[1]))) : [];
  const feuille = Object.keys(f).filter(k => /^xl\/worksheets\/[^/]+\.xml$/.test(k)).sort()[0];
  return [...f[feuille]().matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map(r => { const l = {}; for (const m of r[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) { const v = m[3] || '', x = (v.match(/<v>([\s\S]*?)<\/v>/) || [])[1]; l[m[1]] = /t="s"/.test(m[2]) ? partages[+x] ?? '' : /t="inlineStr"/.test(m[2]) ? textes(v) : x == null ? '' : net(x); } return l; });
}
const nombre = s => { const m = String(s ?? '').replace(/\s/g, '').replace(',', '.').match(/-?\d+(\.\d+)?/); return m ? +m[0] : null; };
/** « 46°24.46'N » en degrés. */
export const angle = s => { const m = String(s || '').match(/(\d+)\s*°\s*([\d.,]+)\s*['’′]?\s*(?:([\d.,]+)\s*["”″])?\s*([NSEWO])/i); if (!m) return null; const v = +m[1] + nombre(m[2]) / 60 + (nombre(m[3]) || 0) / 3600; return /[SWO]/i.test(m[4]) ? -v : v; };

/** Une ligne par bateau : rang, skipper, bateau, et point [t, lat, lon, reste, vitesse, cap]. Le relevé précède le classement de 30 minutes. */
export function lireClassementVendee(lignes, t) {
  const l = [];
  for (const r of lignes) {
    const cles = Object.keys(r).sort((a, b) => a.length - b.length || a.localeCompare(b)), v = cles.map(k => r[k]), iLat = v.findIndex(x => /°.*[NS]\s*$/i.test(x));
    const rang = v.find(x => /^(\d{1,2}|RET|ABD|NL|ARV)\s*$/i.test(String(x).trim()) || /^\s*(RET|ABD|ARV)/i.test(x));
    // Skipper et bateau partagent une cellule, sur deux lignes.
    const qui = v.find(x => /\n/.test(x) && !/\d{2}:\d{2}/.test(x) && !/^[A-Z]{3}\s*\n/.test(x)), voile = v.find(x => /^[A-Z]{3}\s*\n?\s*[A-Z]{0,3}\s*\d+/.test(x));
    if (!qui || rang == null) continue;
    const [nom, bateau] = qui.split(/\n/).map(x => x.trim()), pays = voile?.trim().slice(0, 3), abandon = /RET|ABD/i.test(rang);
    if (iLat < 0) { l.push({ nom, bateau, pays, rang: null, abandon }); continue; }
    const suite = v.slice(iLat + 2).map(nombre); // cap, vitesse, VMG, distance (30 min) ; idem depuis le dernier pointage ; idem 24 h ; reste ; écart
    l.push({ nom, bateau, pays, rang: nombre(rang), abandon, point: [t - 18e5, +angle(v[iLat]).toFixed(4), +angle(v[iLat + 1]).toFixed(4), suite[12], suite[1], suite[0]] });
  }
  return l;
}
