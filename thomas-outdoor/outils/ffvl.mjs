// Sites de vol libre : base officielle de la FFVL publiée chaque jour sur data.gouv.fr (Licence Ouverte 2.0).
// Usage direct : node outils/ffvl.mjs <terrains.json> <dossier de sortie> <date de la version>
import { readFile, writeFile, mkdir } from 'node:fs/promises';

export const JEU = 'https://www.data.gouv.fr/api/1/datasets/terrains-de-pratique-de-la-ffvl-federation-francaise-de-vol-libre/';
/** Les consignes sont rangées en paquets, pour ne charger que celui du site ouvert. */
export const PAQUETS = 32;

const PETITS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'd', 'l', 'et', 'sur', 'sous', 'en', 'à', 'a', 'au', 'aux', 'lès', 'par', 'pour']);
/** « COL DE LA FORCLAZ - MONTMIN » devient « Col de la Forclaz, Montmin ». */
export const joli = s => String(s || '').replace(/\s+/g, ' ').trim().split(' - ').map(t => {
  const nu = t.replace(/\(.*?\)/g, ''), crie = /\p{L}{3}/u.test(nu) && nu.toUpperCase() === nu;
  let debut = true;
  return crie ? t.toLowerCase().replace(/[\p{L}\d]+/gu, (m, i, tout) => {
    const v = debut || tout[i - 1] === '('; debut = false;
    return !v && PETITS.has(m) ? m : /^(ne|se|no|so|ii|iii|iv|vi|ulm)$/.test(m) ? m.toUpperCase() : m[0].toUpperCase() + m.slice(1);
  }) : t;
}).join(', ');
const TEL = /(?:(?:\+|00)33[\s.]?(?:\(0\))?|\b0)[\s.]?[1-9](?:[\s.\-/]*\d{2}){4}\b/g, MAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const propre = s => { const t = String(s || '').replace(/<[^>]+>/g, ' ').replace(TEL, '(numéro sur la fiche FFVL)').replace(MAIL, '(adresse sur la fiche FFVL)').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim(); return /\p{L}{2}/u.test(t) && !/^(ras|r\.a\.s\.?|néant|neant|aucune?|sans|non|rien)\W*$/i.test(t) ? t : undefined; };
const ETATS = { interdit: 'interdit', interdit_sauf_autorisation: 'sauf', non_praticable_temporaire: 'ferme', actif_autorisation_systematique_requise: 'demande' };
const vents = s => String(s || '').split(';').filter(Boolean).join(',') || undefined;

/** Rend { sites, consignes } : la liste compacte et, par paquet, les consignes de chaque site. */
export function lireTerrains(l) {
  const sites = [], consignes = Array.from({ length: PAQUETS }, () => ({}));
  for (const x of l) {
    if (!/parapente|delta|speed/.test(x.possible_usages_text || '') || !x.latitude || !x.longitude) continue;
    const f = x.flying_functions || 0;
    sites.push({ i: x.suid, n: joli(x.toponym), la: +(+x.latitude).toFixed(5), lo: +(+x.longitude).toFixed(5), a: x.altitude ?? null, o: vents(x.wind_orientations_ok), d: vents(x.wind_orientations_nok), t: `${f & 1 ? 'D' : ''}${f & 2 ? 'A' : ''}${f & 4 ? 'P' : ''}${f & 8 ? 'T' : ''}` || undefined, v: joli(x.city), e: ETATS[x.status], m: x.alert_msg ? 1 : undefined, p: /parapente/.test(x.possible_usages_text) ? undefined : 'delta' });
    const c = { alerte: propre(x.alert_msg), restrictions: propre(x.restrictions), dangers: propre(x.warnings), ideal: propre(x.ideal_conditions_description), regles: propre(x.flying_rules_description), acces: propre(x.access_description), marche: x.walking_time_from_parking_minutes || undefined, niveau: x.terrain_experience_conseillee ? +String(x.terrain_experience_conseillee).slice(-1) : undefined, maj: x.last_modification_datetime?.slice(0, 10) };
    consignes[x.suid % PAQUETS][x.suid] = c;
  }
  return { sites, consignes };
}
export async function ecrireTerrains(l, dossier, date) {
  const { sites, consignes } = lireTerrains(l); if (sites.length < 1500) throw new Error(`base FFVL incomplète : ${sites.length} sites`);
  await mkdir(`${dossier}/sites`, { recursive: true });
  await writeFile(`${dossier}/sites.json`, JSON.stringify({ date, source: { n: 'FFVL, terrains de pratique (Licence Ouverte 2.0)', u: 'https://www.data.gouv.fr/datasets/terrains-de-pratique-de-la-ffvl-federation-francaise-de-vol-libre' }, sites }));
  await Promise.all(consignes.map((c, i) => writeFile(`${dossier}/sites/${i}.json`, JSON.stringify(c))));
  return sites.length;
}
if (process.argv[1]?.endsWith('ffvl.mjs')) { const [f, d, date] = process.argv.slice(2); console.log(await ecrireTerrains(JSON.parse(await readFile(f, 'utf8')), d, date), 'sites'); }
