// Accès au réseau : cache local (IndexedDB), données anciennes signalées, état de chaque source.

const BASE = 'thomas-outdoor', MAGASIN = 'cache';
let bd;
const ouvrir = () => bd ??= new Promise((ok, non) => {
  const r = indexedDB.open(BASE, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(MAGASIN);
  r.onsuccess = () => ok(r.result);
  r.onerror = () => non(r.error);
});
const secours = new Map();
export async function lireCache(cle) {
  try {
    const b = await ouvrir();
    return await new Promise((ok, non) => { const r = b.transaction(MAGASIN).objectStore(MAGASIN).get(cle); r.onsuccess = () => ok(r.result); r.onerror = () => non(r.error); });
  } catch { return secours.get(cle); }
}
export async function ecrireCache(cle, valeur) {
  secours.set(cle, valeur);
  try {
    const b = await ouvrir();
    await new Promise((ok, non) => { const t = b.transaction(MAGASIN, 'readwrite'); t.objectStore(MAGASIN).put(valeur, cle); t.oncomplete = ok; t.onerror = () => non(t.error); });
  } catch { /* le cache mémoire suffit */ }
}
export async function viderCache() {
  secours.clear();
  try { const b = await ouvrir(); await new Promise(ok => { const t = b.transaction(MAGASIN, 'readwrite'); t.objectStore(MAGASIN).clear(); t.oncomplete = ok; }); } catch { /* rien à vider */ }
}

/** État des sources pour la page « Sources » : { nom: { ok, date, erreur } } */
export const etatSources = {};
const noter = (nom, ok, erreur) => { if (nom) etatSources[nom] = { ok, date: Date.now(), erreur }; };

const enCours = new Map();
/**
 * Charge une ressource. Renvoie { donnees, recu, perime, erreur }.
 * - moins vieille que `duree` : servie depuis le cache, sans requête ;
 * - sinon : requête. En cas d'échec, la copie ancienne est rendue avec perime = true.
 */
export async function charger(url, { duree = 10 * 6e4, source, format = 'json', transforme, delai = 15000, force = false, cle = url } = {}) {
  const garde = await lireCache(cle);
  if (!force && garde && Date.now() - garde.recu < duree) return { ...garde, perime: false };
  if (enCours.has(cle)) return enCours.get(cle);
  const tache = (async () => {
    try {
      const rep = await fetch(url, { signal: AbortSignal.timeout(delai) });
      if (!rep.ok) throw Object.assign(new Error(`réponse ${rep.status}`), { statut: rep.status });
      let donnees = format === 'texte' ? await rep.text() : await rep.json();
      if (transforme) donnees = transforme(donnees);
      const objet = { donnees, recu: Date.now() };
      await ecrireCache(cle, objet);
      noter(source, true);
      return { ...objet, perime: false };
    } catch (e) {
      const erreur = e.name === 'TimeoutError' ? 'délai dépassé' : e.statut === 429 ? 'trop de demandes pour le moment, à réessayer plus tard' : navigator.onLine === false ? 'appareil hors connexion' : e.message === 'Failed to fetch' || e.name === 'TypeError' ? 'source injoignable' : e.message;
      noter(source, false, erreur);
      if (garde) return { ...garde, perime: true, erreur };
      throw Object.assign(new Error(erreur), { statut: e.statut, source });
    } finally { enCours.delete(cle); }
  })();
  enCours.set(cle, tache);
  return tache;
}

const locaux = new Map();
/** Fichier livré avec l'application (dossier donnees/). */
export const local = chemin => {
  if (!locaux.has(chemin)) locaux.set(chemin, fetch(chemin).then(r => { if (!r.ok) throw new Error(`${chemin} : ${r.status}`); return r.json(); }).catch(e => { locaux.delete(chemin); throw e; }));
  return locaux.get(chemin);
};
