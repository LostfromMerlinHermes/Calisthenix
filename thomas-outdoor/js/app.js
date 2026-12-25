// Démarrage, navigation et barre supérieure.
import { $, $$, html, jourLong, heureMin, ilYa, attendre } from './util.js';
import { P, appliquerTheme, surChangement, importer, enregistrer } from './reglages.js';
import { icone, message } from './composants.js';
import * as A from './alertes.js';

const MENU = [['', 'Accueil', 'accueil'], ['voile', 'Voile', 'voile'], ['parapente', 'Parapente', 'parapente'], ['velo', 'Cyclisme', 'velo'], ['assistant', 'Assistant', 'question']];
const SUITE = [['actus', 'Actualités', 'actus'], ['calendrier', 'Calendrier', 'calendrier'], ['favoris', 'Favoris', 'etoile'], ['journal', 'Journal de bord', 'journal'], ['reglages', 'Réglages', 'reglages']];
const VUES = {
  '': () => import('./vues/accueil.js').then(m => m.accueil),
  voile: () => import('./vues/voile.js').then(m => m.voile),
  parapente: () => import('./vues/parapente.js').then(m => m.parapente),
  velo: () => import('./vues/velo.js').then(m => m.velo),
  actus: () => import('./vues/divers.js').then(m => m.vueActus),
  calendrier: () => import('./vues/divers.js').then(m => m.vueCalendrier),
  favoris: () => import('./vues/divers.js').then(m => m.vueFavoris),
  journal: () => import('./vues/divers.js').then(m => m.vueJournal),
  recherche: () => import('./vues/divers.js').then(m => m.vueRecherche),
  assistant: () => import('./vues/divers.js').then(m => m.vueAssistant),
  reglages: () => import('./vues/reglages.js').then(m => m.vueReglages)
};

const lien = ([r, n, i], actif) => html`<a href="#/${r}" ${actif === r ? html`aria-current="page"` : ''}>${icone(i, 24)}<span>${n}</span></a>`;
function cadre(route) {
  $('#nav').innerHTML = html`<a class="marque" href="#/" aria-label="THOMAS Outdoor, accueil"><b>THOMAS</b><span>Outdoor</span></a><div class="menu">${MENU.map(m => lien(m, route))}</div><div class="menu suite">${SUITE.map(m => lien(m, route))}</div>`;
}
function haut() {
  const n = A.nonLues().length, dit = `Alertes${n ? `, ${n} non lues` : ''}`, dedans = html`${icone('cloche')}${n ? html`<i>${n > 9 ? '9+' : n}</i>` : ''}`, cloche = $('#cloche');
  // Une fois la barre posée, seule la cloche change : le texte tapé dans la recherche reste en place.
  if (cloche) { cloche.innerHTML = dedans; cloche.setAttribute('aria-label', dit); return; }
  $('#haut').innerHTML = html`<form class="cherche" role="search"><label for="q" class="cache">Rechercher un skipper, un bateau, une course, un coureur, un site ou un lieu</label>${icone('loupe', 20)}<input id="q" type="search" placeholder="Skipper, course, coureur, site, lieu" autocomplete="off" enterkeyhint="search"></form>
    <time id="horloge"></time>
    <div class="outils"><a class="rond" href="#/favoris" aria-label="Mes favoris">${icone('etoile')}</a><button class="rond" id="cloche" aria-label="${dit}">${dedans}</button><button class="rond plus-menu" id="plus" aria-label="Plus de rubriques">${icone('menu')}</button></div>`;
  tic();
}
const tic = () => { const h = $('#horloge'); if (h) h.textContent = `${jourLong(Date.now())}, ${heureMin(Date.now())}`; };

/* ---------- Tiroir : alertes et menu mobile ---------- */
let rendreFocus;
function ouvrirTiroir(contenu, titre) {
  rendreFocus = document.activeElement;
  const t = $('#tiroir'); t.hidden = false;
  t.innerHTML = html`<div class="voile-fond" data-fermer></div><section role="dialog" aria-modal="true" aria-label="${titre}"><header><h2>${titre}</h2><button class="rond" data-fermer aria-label="Fermer">${icone('croix')}</button></header>${contenu}</section>`;
  t.querySelector('section button')?.focus(); document.body.classList.add('fige');
}
const fermerTiroir = () => { const t = $('#tiroir'); if (t.hidden) return; t.hidden = true; t.innerHTML = ''; document.body.classList.remove('fige'); rendreFocus?.focus?.(); };
function tiroirAlertes() {
  const l = A.toutes();
  ouvrirTiroir(html`${l.length ? html`<button class="bt discret" id="toutlu">${icone('ok', 18)} Tout marquer comme lu</button><ul class="alertes">${l.map(a => html`<li class="${P.lues.includes(a.id) ? 'lue' : ''}${a.grave ? ' grave' : ''}"><a href="${a.url || a.lien}" ${a.url ? html`target="_blank" rel="noopener"` : ''} data-alerte="${a.id}"><b>${a.titre}</b><span>${a.texte}</span><small>${ilYa(a.date)}</small></a></li>`)}</ul>` : html`<div class="vide"><b>Rien à signaler</b><p>Ajoute des favoris : leurs départs, leurs résultats et leur météo arriveront ici.</p></div>`}<a class="bt discret" href="#/reglages">${icone('reglages', 18)} Choisir mes alertes</a>`, 'Alertes');
}
document.addEventListener('click', e => {
  if (e.target.closest('#cloche')) return tiroirAlertes();
  if (e.target.closest('#plus')) return ouvrirTiroir(html`<div class="menu vertical">${SUITE.map(m => lien(m))}</div>`, 'Plus de rubriques');
  if (e.target.closest('#toutlu')) { A.lire(); haut(); return tiroirAlertes(); }
  const a = e.target.closest('[data-alerte]'); if (a) { A.lire(a.dataset.alerte); haut(); }
  if (e.target.closest('[data-fermer]') || e.target.closest('#tiroir a')) fermerTiroir();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') fermerTiroir(); if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) { e.preventDefault(); $('#q')?.focus(); } });
document.addEventListener('submit', e => { if (e.target.matches('.cherche')) { e.preventDefault(); const v = $('#q').value.trim(); if (v) location.hash = `#/recherche/${encodeURIComponent(v)}`; $('#q').blur(); } });
document.addEventListener('input', attendre(e => { if (e.target.id === 'q' && location.hash.startsWith('#/recherche') && e.target.value.trim().length > 1) history.replaceState(null, '', `#/recherche/${encodeURIComponent(e.target.value.trim())}`), afficher(true); }, 350));

/* ---------- Navigation ---------- */
let menage, tour = 0;
async function afficher(garder) {
  const morceaux = location.hash.replace(/^#\/?/, '').split('/').map(x => { try { return decodeURIComponent(x); } catch { return x; } });
  if (morceaux[0] === 'import') {
    try { importer(morceaux[1]); appliquerTheme(); message('Réglages et favoris récupérés'); } catch { message('Ce lien de transfert est illisible'); }
    return location.replace('#/favoris');
  }
  const route = morceaux[0] in VUES ? morceaux[0] : '', moi = ++tour, zone = $('#vue');
  menage?.(); menage = null;
  cadre(route);
  const ancien = zone.firstElementChild;
  if (!garder) zone.innerHTML = '';
  const page = document.createElement('div'); page.className = `page page-${route || 'accueil'}`; if (garder && ancien?.dataset.actif) page.dataset.actif = ancien.dataset.actif;
  try {
    const vue = await VUES[route]();
    if (moi !== tour) return;
    if (garder && ancien) ancien.remove();
    zone.replaceChildren(page);
    const m = await vue(page, morceaux.slice(1));
    if (moi === tour) menage = typeof m === 'function' ? m : null; else if (typeof m === 'function') m();
  } catch (e) {
    console.error(e);
    if (moi === tour) { zone.replaceChildren(page); page.innerHTML = html`<div class="vide panne"><b>Cette page ne s'est pas ouverte</b><p>${e.message}. Vérifie la connexion, puis réessaie.</p><button class="bt" onclick="location.reload()">Recharger</button></div>`; }
  }
  const h1 = $('h1', page); document.title = h1 ? `${h1.dataset.titre || h1.textContent.trim()} | THOMAS Outdoor` : 'THOMAS Outdoor';
  if (!garder) { scrollTo(0, 0); if (moi > 1) zone.focus({ preventScroll: true }); }
}
document.addEventListener('click', e => { if (e.target.closest('[data-reessayer]') && !e.target.closest('[data-seul]')) afficher(); });
addEventListener('hashchange', () => afficher());

/* ---------- Départ ---------- */
appliquerTheme();
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', appliquerTheme);
$('#pied').innerHTML = html`<p>Une application faite pour Thomas. Les données viennent de sources publiques, citées à chaque fois. <a href="#/reglages/sources">Voir les sources</a></p>`;
haut(); afficher();
A.surAlertes(haut);
surChangement(() => { clearTimeout(window.__al); window.__al = setTimeout(() => A.calculer().catch(() => { }), 1200); });
setInterval(tic, 15e3);
const veille = () => A.calculer().catch(e => console.warn('alertes', e));
setTimeout(veille, 1500); setInterval(veille, 10 * 6e4);
let vuLe = Date.now();
document.addEventListener('visibilitychange', () => { if (document.hidden) { vuLe = Date.now(); return; } tic(); if (Date.now() - vuLe > 15 * 6e4) { veille(); afficher(true); } });
addEventListener('online', () => message('Connexion retrouvée')); addEventListener('offline', () => message('Hors connexion : dernières données gardées'));
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(e => console.warn('sw', e));
addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.installer = e; $$('[data-installer]').forEach(b => { b.hidden = false; }); });
enregistrer();
