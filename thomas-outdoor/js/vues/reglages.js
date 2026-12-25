// Réglages, alertes, transfert entre appareils, état des sources.
import { $, html, ilYa, vent, nombre } from '../util.js';
import { P, enregistrer, appliquerTheme, exporter, toutEffacer } from '../reglages.js';
import { icone, interrupteur, message, lienSortant } from '../composants.js';
import { TYPES, activerSysteme, calculer } from '../alertes.js';
import { etatSources, viderCache } from '../reseau.js';
import { actus } from '../sources/actus.js';

const choix = (nom, titre, opts, val) => html`<fieldset class="choix-seg"><legend>${titre}</legend>${opts.map(o => html`<label><input type="radio" name="${nom}" value="${o[0]}" ${val === o[0] ? 'checked' : ''}><span>${o[1]}</span></label>`)}</fieldset>`;
export async function vueReglages(zone, [cible]) {
  const C = P.criteres, inst = matchMedia('(display-mode: standalone)').matches || navigator.standalone, ios = /iPhone|iPad/.test(navigator.userAgent);
  zone.innerHTML = html`<header class="entete"><h1>Réglages</h1></header>
    <section><h2>Installer l'application</h2>${inst ? html`<p>${icone('ok', 18)} Elle est installée sur cet appareil.</p>` : html`<p>${ios ? 'Dans Safari : touche le bouton Partager, puis « Sur l\'écran d\'accueil ».' : 'Ajoute-la à l\'écran d\'accueil pour l\'ouvrir comme une application, même avec peu de réseau.'}</p><button class="bt" data-installer ${window.installer ? '' : 'hidden'}>Installer</button>`}</section>
    <section><h2>Critères de vol</h2><p>Ils décident des couleurs du module parapente. Règle-les selon ton niveau et ta voile : ils ne remplacent ni l'observation ni ton jugement.</p>
      ${[['ventMax', 'Vent moyen maximal', 8, 45], ['rafaleMax', 'Rafales maximales', 10, 60], ['ecartMax', 'Écart maximal entre vent et rafales', 5, 30]].map(([k, t, a, b]) => html`<label class="curseur"><span>${t}</span><output id="o-${k}">${vent(C[k], P.unites.vent)}</output><input type="range" data-crit="${k}" min="${a}" max="${b}" value="${C[k]}"></label>`)}</section>
    <section id="alertes"><h2>Alertes</h2><p>Dans l'application, elles se rangent sous la cloche. Choisis ce qui mérite de te prévenir.</p><div class="inters">${TYPES.map(([k, t]) => interrupteur(`al-${k}`, t, P.alertes[k]))}</div>
      <h3>Sur le téléphone</h3>${interrupteur('systeme', 'Afficher aussi des notifications système', P.systeme, 'Elles arrivent quand l\'application est ouverte ou en arrière-plan récent. Pour un rappel garanti avant un départ, ajoute les courses à ton agenda depuis le calendrier.')}</section>
    <section><h2>Affichage</h2>${choix('theme', 'Thème', [['auto', 'Automatique'], ['clair', 'Clair'], ['sombre', 'Sombre']], P.theme)}${choix('vent', 'Vent en parapente', [['kmh', 'km/h'], ['nds', 'nœuds'], ['ms', 'm/s']], P.unites.vent)}${choix('altitude', 'Altitude', [['m', 'mètres'], ['pi', 'pieds']], P.unites.altitude)}${choix('mer', 'Distances en mer', [['nm', 'milles nautiques'], ['km', 'kilomètres']], P.unites.mer)}
      ${interrupteur('passionne', 'Mode passionné', P.passionne, 'Ajoute le détail modèle par modèle et les heures de nuit dans la météo.')}<label class="champ court"><span>Prénom affiché</span><input id="prenom" value="${P.prenom}" maxlength="30"></label></section>
    <section><h2>Retrouver ses favoris sur un autre appareil</h2><p>Copie ce lien et ouvre-le sur l'autre appareil. Favoris, réglages et journal suivront.</p><p class="form-act"><button class="bt" id="copier">Copier le lien de transfert</button></p></section>
    <section id="sources"><h2>Sources et état</h2><p>Chaque donnée affichée vient d'une de ces sources. Une source en panne est signalée, jamais remplacée par une valeur inventée.</p><div id="l-src"></div><ul class="liens"><li>${lienSortant('https://open-meteo.com/', 'Open-Meteo : prévisions de Météo-France, DWD, ECMWF et NOAA', '')}</li><li>${lienSortant('https://www.data.gouv.fr/datasets/terrains-de-pratique-de-la-ffvl-federation-francaise-de-vol-libre', 'FFVL : sites de vol libre, statuts et consignes (Licence Ouverte 2.0)', '')}</li><li>${lienSortant('https://www.vendeeglobe.org/classement', 'Vendée Globe : positions officielles', '')}</li><li>${lienSortant('https://www.openwindmap.org/', 'OpenWindMap et winds.mobi : balises de vent', '')}</li><li>${lienSortant('https://fr.wikipedia.org/', 'Wikipédia et Wikidata : fiches, classements, photos (CC BY-SA)', '')}</li><li>${lienSortant('https://geoservices.ign.fr/', 'IGN et OpenStreetMap : fonds de carte', '')}</li></ul></section>
    <section><h2>Données de l'appareil</h2><p class="form-act"><button class="bt discret" id="vider">Vider le cache</button><button class="bt discret danger" id="effacer">Effacer favoris, journal et réglages</button></p></section>`;
  const src = async () => {
    const a = await actus().catch(() => null), l = [...Object.entries(etatSources).map(([n, e]) => [n, e.ok, e.ok ? ilYa(e.date) : e.erreur]), ...(a?.sources || []).map(s => [`${s.nom} (${s.univers})`, s.ok, s.ok ? `${nombre(s.nb)} articles` : s.erreur])];
    const z = $('#l-src', zone); if (z) z.innerHTML = l.length ? html`<ul class="etat-src">${l.map(([n, ok, d]) => html`<li class="${ok ? 'n0' : 'n1'}">${icone(ok ? 'ok' : 'attention', 18)}<b>${n}</b><span>${d}</span></li>`)}</ul>` : html`<p class="aide">L'état s'affiche dès la première consultation d'une source.</p>`;
  };
  src();
  zone.addEventListener('input', e => { const t = e.target; if (t.dataset.crit) { $(`#o-${t.dataset.crit}`, zone).textContent = vent(+t.value, P.unites.vent); enregistrer(p => { p.criteres[t.dataset.crit] = +t.value; }); } if (t.id === 'prenom') enregistrer(p => { p.prenom = t.value.trim() || 'Thomas'; }); });
  zone.addEventListener('change', async e => {
    const t = e.target;
    if (t.name === 'theme') { enregistrer(p => { p.theme = t.value; }); appliquerTheme(); }
    if (['vent', 'altitude', 'mer'].includes(t.name)) { enregistrer(p => { p.unites[t.name] = t.value; }); ['ventMax', 'rafaleMax', 'ecartMax'].forEach(k => { $(`#o-${k}`, zone).textContent = vent(P.criteres[k], P.unites.vent); }); }
    if (t.id === 'passionne') enregistrer(p => { p.passionne = t.checked; });
    if (t.id.startsWith('al-')) enregistrer(p => { p.alertes[t.id.slice(3)] = t.checked; });
    if (t.id === 'systeme') { if (!t.checked) return enregistrer(p => { p.systeme = false; }); try { const f = await activerSysteme(); message(f ? 'Notifications activées, même en arrière-plan' : 'Notifications activées'); calculer(); } catch (err) { t.checked = false; message(err.message); } }
  });
  zone.addEventListener('click', async e => {
    if (e.target.closest('[data-installer]') && window.installer) { window.installer.prompt(); window.installer = null; }
    if (e.target.closest('#copier')) { const u = `${location.href.split('#')[0]}#/import/${exporter()}`; try { await navigator.clipboard.writeText(u); message('Lien copié'); } catch { const i = document.createElement('input'); i.value = u; i.readOnly = true; i.className = 'a-copier'; e.target.closest('p').append(i); i.select(); message('Copie le lien affiché'); } }
    if (e.target.closest('#vider')) { await viderCache(); enregistrer(); message('Cache vidé'); }
    const ef = e.target.closest('#effacer'); if (ef) { if (ef.dataset.sur) { toutEffacer(); appliquerTheme(); message('Tout est effacé'); ef.textContent = 'Effacer favoris, journal et réglages'; delete ef.dataset.sur; } else { ef.dataset.sur = 1; ef.textContent = 'Toucher encore pour confirmer'; } }
  });
  if (cible) setTimeout(() => document.getElementById(cible)?.scrollIntoView(), 60);
}
