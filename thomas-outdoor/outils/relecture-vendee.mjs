// Fabrique la relecture d'une édition passée du Vendée Globe à partir des classements officiels téléchargés.
// Usage : node outils/relecture-vendee.mjs <dossier des classements, nommés <instant en ms>.xlsx> <classement final.xlsx> <sortie.json>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { lireClasseur, lireClassementVendee } from './vendee.mjs';

const [dossier, final, sortie] = process.argv.slice(2), B = new Map();
for (const f of readdirSync(dossier).sort()) {
  const t = +f.split('.')[0];
  for (const l of lireClassementVendee(lireClasseur(readFileSync(`${dossier}/${f}`)), t)) {
    if (!B.has(l.nom)) B.set(l.nom, { nom: l.nom, bateau: l.bateau, pays: l.pays, points: [] });
    const b = B.get(l.nom); if (l.abandon) b.abandon = true;
    if (l.point?.slice(0, 4).every(Number.isFinite)) b.points.push(l.point);
  }
}
// Arrivées : date officielle, sur la ligne des Sables-d'Olonne.
for (const r of lireClasseur(readFileSync(final))) {
  const [nom] = (r.D || '').split('\n'), m = (r.H || '').match(/(\d\d)\/(\d\d)\/(\d{4}) (\d\d):(\d\d):(\d\d) FR/), b = B.get(nom); if (!b) continue;
  const rang = parseInt(r.B); if (rang) b.rang = rang;
  if (m) { const t = Date.UTC(+m[3], m[2] - 1, +m[1], m[4] - 1, +m[5], +m[6]); b.points = b.points.filter(p => p[0] < t); b.points.push([t, 46.47, -1.84, 0, null, null]); b.arrivee = t; }
}
const bateaux = [...B.values()].filter(b => b.points.length).sort((a, b) => (a.rang || 99) - (b.rang || 99));
writeFileSync(sortie, JSON.stringify({ titre: 'Vendée Globe 2024-2025', source: 'Classements officiels du Vendée Globe (calculs Géovoile)', url: 'https://www.vendeeglobe.org/classement', note: 'Un relevé toutes les 12 heures. Entre deux relevés, le trait est tiré droit', bateaux }));
console.log(bateaux.length, 'bateaux,', bateaux.reduce((s, b) => s + b.points.length, 0), 'points'); for (const b of bateaux) console.log(b.rang || '-', b.nom, b.abandon ? 'abandon' : '', b.points.length, b.arrivee ? new Date(b.arrivee).toISOString() : '', JSON.stringify(b.points.at(-2)));
