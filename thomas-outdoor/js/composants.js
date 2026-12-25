// Éléments d'interface réutilisés par toutes les vues.
import { html, brut, ilYa, echap, lienSur, cardinal, nombre, $ } from './util.js';
import { estFavori, basculerFavori, P } from './reglages.js';
import { page, sectionsUtiles, resume } from './sources/wiki.js';

const T = {
  accueil: '<path d="M4 11.5 12 5l8 6.5"/><path d="M6.5 10v9h11v-9"/>',
  voile: '<path d="M12.5 3v14"/><path d="M12.5 4.5c4 3 6 7 6.2 12h-6.2z"/><path d="M10.2 8 5.5 16.5h4.7z"/><path d="M4 19.5c2.6 1.6 5.3 1.6 8 0s5.4-1.6 8 0"/>',
  parapente: '<path d="M2.5 10C5 5.5 8.2 4 12 4s7 1.5 9.5 6c-3-1.3-6-1.9-9.5-1.9S5.5 8.7 2.5 10z"/><path d="M4.5 9.5 11.3 18M19.5 9.5 12.7 18M9 8.4l2.5 9M15 8.4l-2.5 9"/><circle cx="12" cy="19.5" r="1.5"/>',
  velo: '<circle cx="6" cy="16" r="3.8"/><circle cx="18" cy="16" r="3.8"/><path d="M6 16 9.5 9h6L18 16M9.5 9l3 7H6M12.5 16l3-7M14.5 6.5h2.3M8.3 7h2.6"/>',
  calendrier: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  actus: '<path d="M4.5 5h12v14H6a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M16.5 9h3v8.5a1.5 1.5 0 0 1-3 0M7.5 8.5h6M7.5 12h6M7.5 15.5h4"/>',
  question: '<path d="M4.5 5.5h15v11h-8l-4 3.5v-3.5h-3z"/><path d="M8.5 9.5h7M8.5 12.7h4.5"/>',
  etoile: '<path d="m12 4 2.4 5.1 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.8l5.6-.7z"/>',
  cloche: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4"/>',
  loupe: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
  reglages: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  journal: '<path d="M6 4h11.5v16H6a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 6 4zM8 4v16M11 8.5h4M11 12h4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', croix: '<path d="m6 6 12 12M18 6 6 18"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  ok: '<path d="m5 12.5 4.5 4.5L19 7.5"/>', attention: '<path d="M12 4.5 21 19.5H3z"/><path d="M12 10.5v4M12 17v.2"/>', stop: '<circle cx="12" cy="12" r="8"/><path d="M8 12h8"/>',
  dehors: '<path d="M13.5 5H19v5.5M19 5l-8.5 8.5M16.5 14v4.5h-11v-11H10"/>', suite: '<path d="m9 6 6 6-6 6"/>', retour: '<path d="m15 6-6 6 6 6"/>',
  jouer: '<path d="M8 5.5v13l10.5-6.5z"/>', pause: '<path d="M8.5 6v12M15.5 6v12"/>', recharger: '<path d="M19 12a7 7 0 1 1-2.3-5.2M19 4.5v4h-4"/>', montagne: '<path d="m3 19 6-11 3.5 6L15 10l6 9z"/>'
};
export const icone = (n, t = 22) => brut(`<svg class="ic" width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${T[n] || ''}</svg>`);
/** Flèche de vent : pointe vers là où le vent va. */
export const fleche = (dir, t = 18) => dir == null ? '' : brut(`<svg class="fleche" width="${t}" height="${t}" viewBox="0 0 20 20" style="transform:rotate(${Math.round(dir + 180)}deg)" role="img" aria-label="vent de ${cardinal(dir)}"><path d="M10 2.5 15 16l-5-3-5 3z" fill="currentColor"/></svg>`);

export const boutonFavori = (type, id, nom) => html`<button class="fav" data-fav="${type}" data-id="${id}" aria-pressed="${estFavori(type, id)}" aria-label="${estFavori(type, id) ? 'Retirer' : 'Ajouter'} ${nom} ${estFavori(type, id) ? 'des' : 'aux'} favoris">${icone('etoile')}</button>`;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-fav]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const oui = basculerFavori(b.dataset.fav, b.dataset.id);
  document.querySelectorAll(`[data-fav="${b.dataset.fav}"][data-id="${CSS.escape(b.dataset.id)}"]`).forEach(x => x.setAttribute('aria-pressed', oui));
  message(oui ? 'Ajouté aux favoris' : 'Retiré des favoris');
});

/** Ligne de provenance : source, lien, heure de mise à jour, et alerte si la donnée est ancienne. */
export const provenance = ({ nom, url, recu, date, perime, note, verbe = 'mis à jour' }) => {
  const u = lienSur(url || '');
  return html`<p class="prov${perime ? ' vieux' : ''}">${perime ? icone('attention', 16) : ''}<span>${perime ? 'Source injoignable, dernière copie. ' : ''}Source : ${url && u ? html`<a href="${u}" target="_blank" rel="noopener">${nom}</a>` : nom}${recu || date ? html`, ${verbe} ${ilYa(recu || date)}` : ''}${note ? html`. ${note}` : ''}</span></p>`;
};
export const chargement = t => html`<p class="attente" role="status"><i></i>${t || 'Chargement'}</p>`;
export const vide = (titre, texte, action) => html`<div class="vide"><b>${titre}</b>${texte ? html`<p>${texte}</p>` : ''}${action || ''}</div>`;
export const panne = (quoi, e) => html`<div class="vide panne"><b>${quoi} : ${e?.message || 'indisponible'}</b><p>Rien n'est affiché à la place. L'application réessaiera à la prochaine ouverture.</p><button class="bt discret" data-reessayer>${icone('recharger', 18)} Réessayer</button></div>`;
export const lienSortant = (url, texte, classe = 'bt') => { const u = lienSur(url); return u ? html`<a class="${classe}" href="${u}" target="_blank" rel="noopener">${texte} ${icone('dehors', 18)}</a>` : ''; };

let minuterie;
export function message(texte) {
  let z = $('#message'); z.textContent = texte; z.classList.add('la');
  clearTimeout(minuterie); minuterie = setTimeout(() => z.classList.remove('la'), 2600);
}

export const ligneActu = (a, univers) => html`<li class="actu"><a href="${lienSur(a.url)}" target="_blank" rel="noopener"><span class="actu-t">${a.titre}</span>${a.resume ? html`<span class="actu-r">${a.resume}</span>` : ''}<span class="actu-s">${univers ? html`<b>${{ voile: 'Voile', cyclisme: 'Cyclisme', parapente: 'Parapente' }[a.univers] || a.univers}</b> ` : ''}${a.source}, ${ilYa(a.date)}${a.langue === 'en' ? ', en anglais' : ''}</span></a></li>`;

/** Portrait : photo Wikipédia si elle existe, initiales sinon. */
export const portrait = (nom, photo, t = 56) => {
  const ini = nom.split(/[\s-]+/).map(x => x[0]).slice(0, 2).join('');
  return html`<span class="portrait" style="--t:${t}px" data-photo-de="${nom}">${photo ? html`<img src="${photo}" alt="" loading="lazy">` : ini}</span>`;
};
/** Remplit après coup les portraits d'une zone. */
export async function chargerPortraits(zone, gens) {
  for (const g of gens) {
    if (!g.wiki) continue;
    resume(g.wiki).then(r => { if (r?.photo) zone.querySelectorAll(`[data-photo-de="${CSS.escape(g.nom)}"]`).forEach(s => { s.innerHTML = `<img src="${echap(r.photo)}" alt="" loading="lazy">`; }); }).catch(() => { });
  }
}

/** Lecteur de page Wikipédia : édition au choix, rubrique au choix, texte nettoyé, date et lien. */
export function lecteurWiki(zone, editions, motifs, titreVide) {
  let e = 0, choix = 0;
  const dessiner = async () => {
    const barre = editions.length > 1 ? html`<div class="onglets" role="tablist" aria-label="Édition">${editions.map((x, i) => html`<button role="tab" aria-selected="${i === e}" data-e="${i}">${x.l}</button>`)}</div>` : '';
    zone.innerHTML = html`${barre}${chargement('Lecture de la page')}`;
    const mien = e; let corps;
    try {
      const p = await page(editions[e].t), l = sectionsUtiles(p, motifs), r = await resume(p.titre).catch(() => null);
      if (mien !== e || !zone.isConnected) return;
      choix = Math.min(choix, Math.max(0, l.length - 1));
      corps = l.length ? html`<label class="champ court"><span>Rubrique</span><select data-rub>${l.map((s, i) => html`<option value="${i}" ${i === choix ? 'selected' : ''}>${s.titre}</option>`)}</select></label><div class="wiki-corps">${brut(l[choix].html)}</div>${provenance({ nom: `Wikipédia, « ${p.titre} »`, url: p.url, date: r?.maj, recu: r?.maj ? null : p.recu, perime: p.perime, verbe: r?.maj ? 'page modifiée' : 'lue' })}`
        : vide(titreVide || 'Pas encore de classement publié', `La page « ${p.titre} » existe, mais elle ne contient pas encore ces rubriques.`, lienSortant(p.url, 'Ouvrir la page', 'bt discret'));
    } catch (err) {
      if (mien !== e) return;
      if (err.statut === 404 && e < editions.length - 1 && !zone.dataset.fixe) { e++; return dessiner(); }
      corps = err.statut === 404 ? vide('Cette édition n\'a pas encore de page', 'Elle apparaîtra ici dès sa publication sur Wikipédia.') : panne('Classements', err);
    }
    zone.innerHTML = html`${barre}${corps}`;
  };
  zone.addEventListener('click', ev => { const b = ev.target.closest('[data-e]'); if (b) { zone.dataset.fixe = 1; e = +b.dataset.e; choix = 0; dessiner(); } if (ev.target.closest('[data-reessayer]')) dessiner(); });
  zone.addEventListener('change', ev => { if (ev.target.matches('[data-rub]')) { choix = +ev.target.value; dessiner(); } });
  return dessiner();
}

/* ---------- Volets : sur téléphone, une page longue se lit en onglets ---------- */
/** l : [[numéro ou adresse, nom]]. Les blocs portent data-v="numéro". Sur grand écran, la barre disparaît et tout est visible. */
export const volets = (zone, l) => { const a = zone.dataset.actif ||= '1'; return html`<nav class="volets" aria-label="Rubriques de la page">${l.filter(Boolean).map(([k, n]) => String(k)[0] === '#' ? html`<a href="${k}">${n}</a>` : html`<button type="button" data-volet="${k}" aria-pressed="${a === String(k)}">${n}</button>`)}</nav>`; };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-volet]'); if (!b) return;
  const n = b.parentNode, page = n.closest('.page'); page.dataset.actif = b.dataset.volet;
  n.querySelectorAll('[data-volet]').forEach(x => x.setAttribute('aria-pressed', x === b));
  const haut = n.previousElementSibling.getBoundingClientRect().bottom + scrollY - $('#haut').offsetHeight;
  if (scrollY > haut) scrollTo(0, haut);
});
export const telephone = () => matchMedia('(max-width: 720px)').matches;

export const interrupteur = (id, texte, actif, aide) => html`<label class="inter"><input type="checkbox" id="${id}" ${actif ? 'checked' : ''}><i></i><span>${texte}${aide ? html`<small>${aide}</small>` : ''}</span></label>`;
export const passionne = () => P.passionne;
export const chiffre = (valeur, unite, nom, aide) => html`<div class="chiffre"><dt>${nom}</dt><dd>${valeur}${unite ? html` <small>${unite}</small>` : ''}</dd>${aide ? html`<p>${aide}</p>` : ''}</div>`;
export { nombre };
