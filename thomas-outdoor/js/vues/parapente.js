// Module parapente : carte des sites, conditions détaillées, comparateur.
import { $, $$, html, vent, altitude, cardinal, azimut, heureMin, jourCourt, cleJour, nombre, ilYa, slug, attendre, JOUR, HEURE, lienSur, heureSeule, maj, ventDe, jourAn } from '../util.js';
import { P, enregistrer, noterConsultation } from '../reglages.js';
import { icone, fleche, boutonFavori, provenance, chargement, vide, panne, lienSortant, message, chiffre, volets } from '../composants.js';
import { sites, site as unSite, sitesFavoris, chercherSites, autour, typeSite, vents, statut, consignes, ficheFFVL } from '../sources/sites.js';
import { previsions, lecture, creneaux, modeles, accord, foehn, lireFoehn, balises, ciel, stabilite, orientations, chercherLieu, elevation } from '../sources/meteo.js';
import { bandeau, legendeNiveaux, NIVEAUX } from './accueil.js';
import { courbes, coupe } from '../graphiques.js';
import { carteTerre, jeton, bulle } from '../cartes.js';

const RAPPEL = html`<aside class="rappel">${icone('attention', 22)}<p><b>Une prévision n'autorise pas un vol.</b> Ces couleurs comparent des modèles météo à tes propres critères. L'observation sur place, les bulletins spécialisés, les consignes du site et ton jugement passent avant.</p></aside>`;
const nav = r => html`<nav class="sous-nav"><a href="#/parapente" ${r === 'c' ? html`aria-current="page"` : ''}>Carte des sites</a><a href="#/parapente/comparer" ${r === 'k' ? html`aria-current="page"` : ''}>Comparer</a><button class="lien" id="ajout">${icone('plus', 18)} Ajouter un site</button></nav>`;

export async function parapente(zone, [sous, id]) {
  if (sous === 'site') return vueSite(zone, id);
  if (sous === 'comparer') return vueComparer(zone);
  const base = await sites().catch(() => ({ sites: P.perso.sites }));
  zone.innerHTML = html`<header class="entete"><h1>Parapente</h1><p>Choisis un site : vent au sol et en altitude, thermiques, stabilité, orages et mesures des balises voisines.</p>${nav('c')}</header>
    ${formSite()}
    <div class="recherche-site"><label class="champ"><span>Chercher un site ou une ville</span><input id="qs" type="search" placeholder="Forclaz, Millau, Clermont-Ferrand" autocomplete="off"></label><button class="bt discret" id="ici">${icone('montagne', 18)} Autour de moi</button><ul id="props" class="propositions"></ul></div>
    <div id="carte" class="carte haute"></div>
    <p class="legende carte-leg"><span><i class="pt deco"></i>Décollage</span><span><i class="pt atterro"></i>Atterrissage</span><span><i class="pt mien"></i>Favori</span><span><i class="pt clos"></i>Interdit ou fermé</span></p>
    ${base.source ? provenance({ nom: base.source.n, url: base.source.u, date: base.date, verbe: 'version', note: `${nombre(base.sites.length)} sites` }) : ''}
    <section><header class="tete"><h2>Mes sites</h2></header><div id="miens">${chargement()}</div></section>${RAPPEL}`;
  const m = await carteTerre($('#carte', zone)); if (!m) return;
  const { l, c } = m, couche = l.layerGroup().addTo(c);
  const dessiner = () => {
    couche.clearLayers(); const z = c.getZoom(), b = c.getBounds().pad(.1), fav = new Set(P.favoris.site.map(String));
    const vus = base.sites.filter(s => fav.has(String(s.i)) || (b.contains([s.la, s.lo]) && (z >= 9 || s.t !== 'A')));
    for (const s of vus) {
      const f = fav.has(String(s.i)), at = s.t === 'A', st = statut(s), clos = st?.niveau === 2;
      l.circleMarker([s.la, s.lo], { radius: f ? 9 : z < 8 ? 3.5 : 6, weight: f ? 3 : 1.5, color: '#fff', fillColor: jeton(f ? '--orange' : clos ? '--clos' : at ? '--vert' : '--s1'), fillOpacity: 1 })
        .bindPopup(() => bulle(s.n, [st?.court, typeSite(s), s.a != null && `Altitude ${altitude(s.a, P.unites.altitude)}`, s.o && `Vent favorable : ${vents(s.o)}`], [`#/parapente/site/${s.i}`, 'Voir les conditions'])).addTo(couche);
    }
  };
  const favs = await sitesFavoris().catch(() => []);
  favs.length ? c.fitBounds(l.latLngBounds(favs.map(s => [s.la, s.lo])).pad(.3), { maxZoom: 11 }) : c.setView([46.3, 3.8], innerWidth < 700 ? 5.5 : 6);
  c.on('moveend zoomend', dessiner); dessiner();
  brancherForm(zone, c, l);
  const aller = (la, lo, z = 11) => c.setView([la, lo], z);
  $('#qs', zone).oninput = attendre(async e => {
    const q = e.target.value.trim(), u = $('#props', zone); if (q.length < 2) { u.innerHTML = ''; return; }
    const [s, v] = await Promise.all([chercherSites(q, 6).catch(() => []), chercherLieu(q).catch(() => [])]); if (e.target.value.trim() !== q) return;
    u.innerHTML = html`${s.map(x => html`<li><a href="#/parapente/site/${x.i}">${icone('parapente', 20)}<span><b>${x.n}</b><small>${[typeSite(x), x.a != null && altitude(x.a, P.unites.altitude), x.v].filter(Boolean).join(', ')}</small></span></a></li>`)}${v.slice(0, 4).map(x => html`<li><button type="button" data-la="${x.latitude}" data-lo="${x.longitude}">${icone('loupe', 20)}<span><b>${x.name}</b><small>${[x.admin2 || x.admin1, x.country].filter(Boolean).join(', ')}, voir les sites autour</small></span></button></li>`)}${!s.length && !v.length ? html`<li class="rien">Aucun site ni lieu à ce nom. Tu peux ajouter ton propre site.</li>` : ''}`;
  }, 280);
  zone.addEventListener('click', e => { const b = e.target.closest('[data-la]'); if (b) { aller(+b.dataset.la, +b.dataset.lo); $('#props', zone).innerHTML = ''; } });
  $('#ici', zone).onclick = () => navigator.geolocation?.getCurrentPosition(p => aller(p.coords.latitude, p.coords.longitude, 10), () => message('Position refusée ou introuvable'), { timeout: 10000 });
  listeMiens($('#miens', zone), favs);
  return () => c.remove();
}

async function listeMiens(z, favs) {
  if (!favs.length) { z.innerHTML = vide('Pas encore de site favori', 'Touche un point sur la carte, ouvre ses conditions, puis touche l\'étoile.'); return; }
  const r = await Promise.allSettled(favs.map(s => previsions(s))), t = Date.now(); if (!z.isConnected) return;
  z.innerHTML = html`<ul class="sites-meteo">${favs.map((s, i) => { const p = r[i].value, hs = p?.heures.filter(h => h.t > t - HEURE).slice(0, 48), m = hs?.[0]; return html`<li><a href="#/parapente/site/${s.i}"><span class="sm-nom"><b>${s.n}</b><small>${[statut(s)?.court, s.a != null && altitude(s.a, P.unites.altitude), s.o && `face ${vents(s.o)}`].filter(Boolean).join(', ')}</small></span>${m ? html`<span class="sm-vent">${fleche(m.wind_direction_10m, 22)}<span><b>${vent(m.wind_speed_10m, P.unites.vent)}</b><small>rafales ${vent(m.wind_gusts_10m, P.unites.vent, false)}, ${cardinal(m.wind_direction_10m)}</small></span></span>${bandeau(hs, s, p.fuseau)}` : html`<span class="sm-vent"><small>Prévision indisponible</small></span>`}</a></li>`; })}</ul>${legendeNiveaux()}`;
}

/* ---------- Ajout d'un site ---------- */
const formSite = () => html`<form id="f-site" class="formulaire" hidden><h2>Ajouter un site</h2><p>Déplace la carte pour placer le repère, ou saisis les coordonnées.</p><div class="champs">
  <label class="champ"><span>Nom</span><input name="n" required maxlength="70"></label><label class="champ"><span>Latitude</span><input name="la" required inputmode="decimal"></label><label class="champ"><span>Longitude</span><input name="lo" required inputmode="decimal"></label>
  <label class="champ"><span>Altitude en mètres (calculée si vide)</span><input name="a" inputmode="numeric"></label></div>
  <fieldset class="roses"><legend>Vents favorables au décollage</legend>${['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'].map(o => html`<label><input type="checkbox" name="o" value="${o}"><span>${o}</span></label>`)}</fieldset>
  <p class="form-act"><button class="bt">Enregistrer le site</button><button type="button" class="bt discret" id="annuler">Annuler</button></p></form>`;
function brancherForm(zone, c, l) {
  const f = $('#f-site', zone); let croix;
  const suivre = () => { const p = c.getCenter(); f.la.value = p.lat.toFixed(5); f.lo.value = p.lng.toFixed(5); croix?.setLatLng(p); };
  const montrer = v => { f.hidden = !v; if (v) { croix = l.marker(c.getCenter(), { interactive: false, icon: l.divIcon({ className: 'mire', iconSize: [34, 34] }) }).addTo(c); c.on('move', suivre); suivre(); f.n.focus(); } else { c.off('move', suivre); croix?.remove(); } };
  $('#ajout', zone).onclick = () => montrer(f.hidden); $('#annuler', zone).onclick = () => montrer(false);
  f.onsubmit = async e => {
    e.preventDefault(); const d = new FormData(f), n = x => parseFloat(String(d.get(x)).replace(',', '.')), la = n('la'), lo = n('lo');
    if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180)) return message('Coordonnées à corriger');
    let a = n('a'); if (!isFinite(a)) a = await elevation(la, lo).catch(() => null);
    const s = { i: `perso-${slug(d.get('n'))}`, n: d.get('n').trim(), la, lo, a: a == null ? null : Math.round(a), o: d.getAll('o').join(','), t: 'D', perso: true };
    enregistrer(p => { p.perso.sites = [...p.perso.sites.filter(x => x.i !== s.i), s]; if (!p.favoris.site.includes(s.i)) p.favoris.site.push(s.i); });
    message('Site ajouté aux favoris'); location.hash = `#/parapente/site/${s.i}`;
  };
}

/* ---------- Conditions d'un site ---------- */
const rose = (s, h) => {
  const or = orientations(s), def = String(s.d || '').split(/[,;/ ]+/).map(azimut).filter(a => a != null), P2 = (a, r) => [60 + r * Math.sin(a * Math.PI / 180), 60 - r * Math.cos(a * Math.PI / 180)].map(v => v.toFixed(1)).join(' ');
  const part = (a, c) => html`<path class="${c}" d="M60 60 L${P2(a - 22.5, 44)} A44 44 0 0 1 ${P2(a + 22.5, 44)} Z"/>`;
  return html`<svg class="rose" viewBox="0 0 120 120" role="img" aria-label="${or.length ? `Vents favorables : ${vents(s.o)}` : 'Orientation non renseignée'}${h ? `. Vent prévu de ${cardinal(h.wind_direction_10m)}` : ''}"><circle cx="60" cy="60" r="44" class="r-fond"/>${def.map(a => part(a, 'r-def'))}${or.map(a => part(a, 'r-fav'))}<circle cx="60" cy="60" r="44" class="r-bord"/>${['N', 'E', 'S', 'O'].map((t, i) => html`<text x="${[60, 113, 60, 7][i]}" y="${[11, 64, 118, 64][i]}">${t}</text>`)}${h?.wind_direction_10m != null ? html`<g transform="rotate(${Math.round(h.wind_direction_10m + 180)} 60 60)"><path class="r-vent" d="M60 22 70 50 60 45 50 50z M58.5 45h3v36h-3z"/></g>` : ''}</svg>`;
};
const ICN = ['ok', 'attention', 'stop'];

async function vueSite(zone, id) {
  const s = await unSite(id).catch(() => P.perso.sites.find(x => x.i === id));
  if (!s) { zone.innerHTML = html`<h1>Site introuvable</h1><p><a href="#/parapente">Revenir à la carte</a></p>`; return; }
  const st = statut(s), fiche = ficheFFVL(s);
  zone.innerHTML = html`<a class="retour" href="#/parapente">${icone('retour', 18)} Parapente</a>
    <header class="entete course"><div><h1>${s.n}</h1><p class="type">${[typeSite(s), s.a != null && altitude(s.a, P.unites.altitude), s.v].filter(Boolean).join(', ')}</p></div>${boutonFavori('site', String(s.i), s.n)}</header>
    ${st ? html`<aside class="rappel ${st.niveau === 2 ? 'clos' : ''}">${icone('stop', 22)}<p><b>${st.texte}</b> Vérifie la fiche officielle et le club gestionnaire avant tout déplacement.</p></aside>` : ''}<div id="alerte"></div>
    ${volets(zone, [[1, 'Prévision'], [2, 'Détails'], [3, 'Balises'], [4, 'Le site']])}
    ${RAPPEL}<div id="previ" data-v="1 2">${chargement('Lecture des prévisions')}</div>
    <section data-v="3"><h2>Mesuré en ce moment</h2><div id="bal">${chargement('Lecture des balises')}</div></section>
    <section class="deux-tiers" data-v="4"><div><h2>Le lieu</h2><div id="carte" class="carte"></div></div><div><h2>Sur place</h2>${s.info ? html`<p>${s.info}</p>` : ''}<dl class="identite">${s.o ? html`<div><dt>Vents favorables</dt><dd>${vents(s.o)}</dd></div>` : ''}${s.d ? html`<div><dt>Vents défavorables</dt><dd>${vents(s.d)}</dd></div>` : ''}</dl><ul class="liens">
      ${fiche ? html`<li>${lienSortant(fiche, 'Fiche officielle FFVL', '')}</li>` : ''}<li>${lienSortant('https://meteofrance.com/meteo-montagne', 'Bulletin montagne Météo-France', '')}</li><li>${lienSortant(`https://www.meteoblue.com/fr/meteo/semaine/${s.la.toFixed(3)}N${s.lo.toFixed(3)}E`, 'Meteoblue sur ce point', '')}</li><li>${lienSortant(`https://www.windy.com/${s.la.toFixed(3)}/${s.lo.toFixed(3)}?${s.la.toFixed(3)},${s.lo.toFixed(3)},11`, 'Windy sur ce point', '')}</li><li>${lienSortant('https://www.sia.aviation-civile.gouv.fr/', 'Espaces aériens et NOTAM (SIA)', '')}</li></ul>
      ${s.perso ? html`<button class="bt discret" id="suppr">Supprimer ce site</button>` : ''}</div></section>
    <section id="consignes" data-v="4" hidden></section>
    <section data-v="4"><h2>À proximité</h2><ul id="proches" class="puces"></ul></section>`;
  if (fiche) Promise.all([consignes(s), sites()]).then(([c, b]) => montrerConsignes(zone, c, b, fiche)).catch(() => { });
  $('#suppr', zone)?.addEventListener('click', () => { enregistrer(p => { p.perso.sites = p.perso.sites.filter(x => x.i !== s.i); p.favoris.site = p.favoris.site.filter(x => x !== s.i); }); location.hash = '#/parapente'; });
  autour(s.la, s.lo, 30, 9).then(l => { const z = $('#proches', zone); if (z) z.innerHTML = l.filter(x => x.i !== s.i).map(x => html`<li><a href="#/parapente/site/${x.i}"><b>${x.n}</b> ${typeSite(x).toLowerCase()}, ${nombre(x.km, 1)} km</a></li>`).join('') || '<li>Aucun autre site à moins de 30 km.</li>'; }).catch(() => { });
  const net = []; const m = await carteTerre($('#carte', zone)); if (!m) return; net.push(() => m.c.remove());
  m.c.setView([s.la, s.lo], 13); m.l.circleMarker([s.la, s.lo], { radius: 9, weight: 3, color: '#fff', fillColor: jeton('--orange'), fillOpacity: 1 }).bindTooltip(s.n, { className: 'etiquette' }).addTo(m.c);
  balises(s.la, s.lo).then(l => {
    const z = $('#bal', zone); if (!z?.isConnected) return; const t = Date.now();
    z.innerHTML = l.length ? html`<div class="defile"><table><thead><tr><th>Balise</th><th class="bur">Distance</th><th>Vent</th><th>Rafales</th><th class="bur">Mesuré</th></tr></thead><tbody>${l.map(b => html`<tr class="${t - b.date > 2 * HEURE ? 'sorti' : ''}"><td><a href="${lienSur(b.url)}" target="_blank" rel="noopener"><b>${b.nom}</b></a><small><span class="tel-seul">${ilYa(b.date)}, à ${nombre(b.km, 1)} km, </span>${b.src}${b.alt ? `, ${altitude(b.alt, P.unites.altitude)}` : ''}</small></td><td class="bur">${nombre(b.km, 1)} km</td><td>${fleche(b.dir)} ${vent(b.vent, P.unites.vent)} ${cardinal(b.dir)}</td><td>${vent(b.raf, P.unites.vent)}</td><td class="bur">${ilYa(b.date)}</td></tr>`)}</tbody></table></div>${provenance({ nom: 'OpenWindMap et winds.mobi', url: 'https://winds.mobi/', note: 'Mesures réelles. Une balise peut être abritée ou plus basse que le décollage' })}` : vide('Aucune balise à moins de 35 km', 'Pour ce site, seule la prévision est disponible.');
    for (const b of l) m.l.marker([b.la, b.lo], { icon: m.l.divIcon({ className: 'vent-carte', html: String(fleche(b.dir, 26)), iconSize: [26, 26] }) }).bindPopup(bulle(b.nom, [`${vent(b.vent, P.unites.vent)} ${cardinal(b.dir)}, rafales ${vent(b.raf, P.unites.vent)}`, ilYa(b.date)])).addTo(m.c);
  }).catch(e => { const z = $('#bal', zone); if (z) z.innerHTML = panne('Balises', e); });

  let p; try { p = await previsions(s); } catch (e) { $('#previ', zone).innerHTML = panne('Prévisions', e); return () => net.forEach(f => f()); }
  if (!zone.isConnected) return () => net.forEach(f => f());
  const F = p.fuseau, jours = [...new Set(p.heures.map(h => cleJour(h.t, F)))].slice(0, 4), t = Date.now(), noms = ["Aujourd'hui", 'Demain'];
  let jour = jours[0], H = p.heures.reduce((a, h) => Math.abs(h.t - t) < Math.abs(a.t - t) ? h : a);
  if (!p.heures.some(h => cleJour(h.t, F) === jour && h.t > t && h.is_day) && jours[1]) { jour = jours[1]; H = p.heures.find(h => cleJour(h.t, F) === jour && heureSeule(h.t, F) === 13) || H; }
  const mod = modeles(s).catch(() => null), fo = foehn(s).catch(() => null);
  noterConsultation({ site: String(s.i), nom: s.n, vent: H.wind_speed_10m, raf: H.wind_gusts_10m, dir: H.wind_direction_10m, pour: H.t });
  $('#previ', zone).innerHTML = html`<div class="onglets jours" role="tablist" aria-label="Jour">${jours.map((j, i) => { const m = p.heures.find(h => cleJour(h.t, F) === j); return html`<button role="tab" data-j="${j}">${noms[i] || maj(jourCourt(m.t, F))}<small>${bandeauJour(p, s, j, F)}</small></button>`; })}</div><div id="jour"></div>
    <section data-v="2"><h2>Vent sur 72 heures</h2><div id="g-vent"></div></section><section id="s-mod" data-v="2"></section>`;
  const dessiner = () => {
    const hs = p.heures.filter(h => cleJour(h.t, F) === jour), x = lecture(H, s, P.criteres), cr = creneaux(p.heures, s, P.criteres, F, jour), U = P.unites;
    $$('[data-j]', zone).forEach(b => b.setAttribute('aria-selected', b.dataset.j === jour));
    const st = stabilite(H.gradient);
    $('#jour', zone).innerHTML = html`
      <p class="chapeau" data-v="1">${cr.length ? html`Vent et météo dans tes critères ${cr.map((c, i) => html`${i ? (i === cr.length - 1 ? ' et ' : ', ') : ''}de ${heureMin(c.debut, F)} à ${heureMin(c.fin, F)}`)}.` : 'Aucun créneau dans la journée.'}</p>
      <div class="heures" role="group" aria-label="Heure">${hs.map(h => { const y = lecture(h, s, P.criteres); return html`<button data-h="${h.t}" aria-pressed="${h.t === H.t}" class="n${y.niveau ?? 'x'}${y.nuit ? ' nuit' : ''}" aria-label="${heureMin(h.t, F)}, ${NIVEAUX[y.niveau] || ''}, vent ${vent(h.wind_speed_10m, U.vent)}"><span>${heureSeule(h.t, F)} h</span>${fleche(h.wind_direction_10m, 18)}<b>${vent(h.wind_speed_10m, U.vent, false)}</b><small>${vent(h.wind_gusts_10m, U.vent, false)}</small></button>`; })}</div>
      ${legendeNiveaux()}
      <div class="lecture-h" data-v="1"><div class="lh-vent">${rose(s, H)}<div><p class="gros">${vent(H.wind_speed_10m, U.vent, false)} <small>${vent(1, U.vent).replace(/^\S+ /, '')}</small></p><p>${ventDe(H.wind_direction_10m)}, rafales ${vent(H.wind_gusts_10m, U.vent)}</p><p>${heureMin(H.t, F)}, ${ciel(H.weather_code).toLowerCase()}, ${nombre(H.temperature_2m)} °C</p></div></div>
        <div><h3>${x.nuit ? 'Il fait nuit à cette heure' : NIVEAUX[x.niveau] || 'Lecture'}</h3><ul class="facteurs">${x.facteurs.map(f => html`<li class="n${f.niveau}">${icone(ICN[f.niveau], 20)}<span>${f.nom}</span><b>${valeurFacteur(f.cle, H, U, s)}</b></li>`)}</ul>${!orientations(s).length ? html`<p class="aide">L'orientation de ce site n'est pas renseignée : vérifie-la avant d'interpréter le vent.</p>` : ''}</div></div>
      <div class="deux-tiers inv" data-v="2"><div><h2>L'air au-dessus du site</h2><div id="g-coupe"></div>${provenance({ nom: 'Open-Meteo, niveaux de pression', url: 'https://open-meteo.com/', recu: p.recu, perime: p.perime })}</div>
        <div><h2>Aérologie</h2><dl class="chiffres deux">
          ${chiffre(H.base != null ? altitude(Math.round(H.base / 50) * 50, U.altitude) : '–', '', 'Base des nuages', 'Estimée : 125 m par degré entre température et point de rosée')}
          ${chiffre(H.plafond != null ? altitude(Math.round(H.plafond / 50) * 50, U.altitude) : '–', '', 'Plafond des thermiques', H.plafond > (p.alt + 100) ? `${altitude(H.plafond - p.alt, U.altitude)} au-dessus du site, estimé d'après le profil de température` : 'Pas de convection attendue à cette heure')}
          ${chiffre(st || '–', '', "Stabilité de l'air", H.gradient != null ? `${nombre(H.gradient, 2)} °C par 100 m sur les 2 000 premiers mètres` : '')}
          ${chiffre(H.ventAlt ? vent(H.ventAlt.vent, U.vent) : '–', '', 'Vent 1 000 m plus haut', H.ventAlt ? `${ventDe(H.ventAlt.dir)}, vers ${altitude(H.ventAlt.alt, U.altitude)}` : '')}
          ${chiffre(H.cisaillement != null ? (H.cisaillement > 25 || H.ecart > 20 ? 'Élevée' : H.cisaillement > 13 || H.ecart > 11 ? 'Modérée' : 'Faible') : '–', '', 'Turbulence probable', H.cisaillement != null ? `${vent(H.cisaillement, U.vent)} d'écart entre le sol et 1 000 m plus haut, ${vent(H.ecart, U.vent)} entre vent et rafales` : '')}
          ${chiffre(H.weather_code >= 95 || H.cape > 1200 ? 'Marqué' : H.cape > 400 || H.lifted_index < -1 ? 'À surveiller' : H.cape == null ? '–' : 'Faible', '', "Risque d'orage", [H.cape != null && `CAPE ${nombre(H.cape)} J/kg`, H.lifted_index != null && `indice de soulèvement ${nombre(H.lifted_index, 1)}`].filter(Boolean).join(', '))}
        </dl><div id="foehn"></div></div></div>
      <section data-v="2"><h2>Heure par heure</h2><div class="defile"><table class="hph${P.passionne ? ' complet' : ''}"><thead><tr><th class="fixe">Heure</th><th>Ciel</th><th>Temp.</th><th>Vent</th><th>Rafales</th><th>Nuages</th><th>Pluie</th><th>Visibilité</th><th>Humidité</th><th>Pression</th></tr></thead><tbody>${hs.filter(h => h.is_day !== 0 || P.passionne).map(h => html`<tr class="${h.t === H.t ? 'auj' : ''}"><td class="fixe"><b>${heureMin(h.t, F)}</b></td><td>${ciel(h.weather_code)}</td><td>${nombre(h.temperature_2m)} °C</td><td>${fleche(h.wind_direction_10m, 16)} ${vent(h.wind_speed_10m, U.vent, false)} ${cardinal(h.wind_direction_10m)}</td><td>${vent(h.wind_gusts_10m, U.vent, false)}</td><td>${nombre(h.cloud_cover)} %</td><td>${h.precipitation ? `${nombre(h.precipitation, 1)} mm` : 'Non'}</td><td>${h.visibility == null ? '–' : h.visibility >= 10000 ? 'plus de 10 km' : `${nombre(h.visibility / 1000, 1)} km`}</td><td>${nombre(h.relative_humidity_2m)} %</td><td>${nombre(h.pressure_msl)} hPa</td></tr>`)}</tbody></table></div><p class="aide">Vent en ${vent(1, U.vent).replace(/^\S+ /, '')}.${P.passionne ? '' : ' Les heures de nuit sont masquées. Le mode passionné les affiche.'}</p></section>`;
    coupe($('#g-coupe', zone), H, p.alt, { fmtVent: v => vent(v, U.vent), cardinal });
    const b = $(`[data-h="${H.t}"]`, zone); if (b) b.parentNode.scrollLeft = b.offsetLeft - b.parentNode.clientWidth / 2 + 30;
    fo.then(l => { const z = $('#foehn', zone), y = l?.find(q => q.t === H.t); if (z && y) { const r = lireFoehn(y.dp); z.innerHTML = html`<p class="foehn n${r.niveau}">${icone(ICN[r.niveau], 20)}<span><b>${r.texte}</b><small>Turin moins Lyon : ${nombre(y.dp, 1)} hPa. Repère grossier, à croiser avec un bulletin.</small></span></p>`; } });
  };
  $('#previ', zone).addEventListener('click', e => { const j = e.target.closest('[data-j]'), h = e.target.closest('[data-h]'); if (j) { jour = j.dataset.j; const hr = heureSeule(H.t, F); H = p.heures.find(q => cleJour(q.t, F) === jour && heureSeule(q.t, F) === hr) || p.heures.find(q => cleJour(q.t, F) === jour); dessiner(); } if (h) { H = p.heures.find(q => q.t === +h.dataset.h); const g = $('.heures', zone).scrollLeft; dessiner(); $('.heures', zone).scrollLeft = g; } });
  dessiner();
  const u = P.unites.vent, conv = v => u === 'nds' ? v / 1.852 : u === 'ms' ? v / 3.6 : v, h72 = p.heures.filter(h => h.t >= t - HEURE && h.t <= t + 72 * HEURE), nuits = p.soleil.map((x, i) => [x.coucher, p.soleil[i + 1]?.lever ?? x.coucher + 14 * HEURE]);
  net.push(courbes($('#g-vent', zone), { series: [{ nom: 'Rafales', classe: 's2', points: h72.map(h => [h.t, h.wind_gusts_10m == null ? null : conv(h.wind_gusts_10m)]) }, { nom: 'Vent moyen', classe: 's1', aire: true, points: h72.map(h => [h.t, conv(h.wind_speed_10m)]) }], x: (v, l) => l ? `${jourCourt(v, F)}, ${heureMin(v, F)}` : heureSeule(v, F) === 0 ? jourCourt(v, F).replace(/ \S+$/, '') : `${heureSeule(v, F)} h`, unite: vent(1, u).replace(/^\S+ /, ''), hauteur: 240, zones: nuits, seuils: [{ v: conv(P.criteres.ventMax), nom: `Ton vent maximal, ${nombre(conv(P.criteres.ventMax))}` }], libelle: 'Vent moyen et rafales sur 72 heures' }));
  mod.then(x => {
    const z = $('#s-mod', zone); if (!z) return; if (!x?.heures.length) { z.innerHTML = html`<h2>Fiabilité de la prévision</h2>${vide('Comparaison des modèles indisponible')}`; return; }
    const ech = [24, 48, 72].map(n => ({ n, a: accord(x.heures.filter(h => h.t > t + (n - 24) * HEURE && h.t <= t + n * HEURE), n) })).filter(e => e.a), v = x.heures.filter(h => h.t >= t - HEURE && h.t <= t + 72 * HEURE);
    z.innerHTML = html`<h2>Fiabilité de la prévision</h2><p>Quatre centres météo calculent le même vent. Plus ils s'accordent, plus la prévision est solide.</p><dl class="chiffres">${ech.map(e => chiffre(e.a.texte, '', `À ${e.n} heures`, `${vent(e.a.ecart, u)} d'écart moyen entre modèles`))}</dl><div id="g-mod"></div>
      ${P.passionne ? html`<h3>Modèle par modèle, à l'heure choisie</h3><div id="t-mod"></div>` : ''}${provenance({ nom: Object.values(x.noms).join(', ') + ', via Open-Meteo', url: 'https://open-meteo.com/en/docs', recu: x.recu, perime: x.perime })}`;
    net.push(courbes($('#g-mod', zone), { series: [{ nom: 'Écart entre modèles', classe: 's1', bande: v.map(h => [h.t, conv(h.min), conv(h.max)]) }, { nom: 'Moyenne', classe: 's1', points: v.map(h => [h.t, conv(h.moy)]) }], x: (q, l) => l ? `${jourCourt(q, F)}, ${heureMin(q, F)}` : heureSeule(q, F) === 0 ? jourCourt(q, F).replace(/ \S+$/, '') : `${heureSeule(q, F)} h`, unite: vent(1, u).replace(/^\S+ /, ''), hauteur: 200, zones: nuits, libelle: 'Fourchette du vent moyen selon quatre modèles' }));
    if (P.passionne) { const tm = () => { const y = x.heures.find(h => h.t === H.t), q = $('#t-mod', zone); if (q && y) q.innerHTML = html`<div class="defile"><table><thead><tr><th>Modèle</th><th>Vent</th><th>Rafales</th><th>Direction</th></tr></thead><tbody>${y.m.map(k => html`<tr><td><b>${x.noms[k.k]}</b></td><td>${vent(k.vent, u)}</td><td>${vent(k.raf, u)}</td><td>${fleche(k.dir, 16)} ${cardinal(k.dir)}</td></tr>`)}</tbody></table></div>`; }; tm(); $('#previ', zone).addEventListener('click', tm); }
  });
  return () => net.forEach(f => f?.());
}
const RUBRIQUES = [['restrictions', 'Restrictions'], ['dangers', 'Dangers'], ['regles', 'Règles de vol'], ['ideal', 'Conditions idéales'], ['acces', 'Accès']];
function montrerConsignes(zone, c, b, fiche) {
  const z = $('#consignes', zone); if (!z || !c) return;
  if (c.alerte) $('#alerte', zone).innerHTML = html`<aside class="rappel clos">${icone('attention', 22)}<p><b>Alerte du gestionnaire.</b> ${c.alerte}</p></aside>`;
  const l = RUBRIQUES.filter(([k]) => c[k]); if (!l.length && !c.niveau) return;
  z.hidden = false;
  z.innerHTML = html`<h2>Consignes du site</h2>${c.niveau ? html`<p>Niveau conseillé par la FFVL : <b>IPPI ${c.niveau}</b>.</p>` : ''}${l.map(([k, n]) => html`<details ${k === 'restrictions' || k === 'dangers' ? 'open' : ''}><summary>${n}</summary><p class="consigne">${c[k]}</p></details>`)}${provenance({ nom: 'FFVL, fiche du site', url: fiche, date: c.maj, verbe: 'modifiée', note: `Base ${b.date ? `du ${jourAn(b.date)}` : 'livrée'}. La fiche officielle fait foi` })}`;
}
const bandeauJour = (p, s, j, F) => { const c = creneaux(p.heures.filter(h => h.t > Date.now() - HEURE), s, P.criteres, F, j), n = c.reduce((a, x) => a + (x.fin - x.debut) / HEURE, 0); return n ? `${n} h dans tes critères` : 'Aucun créneau'; };
const valeurFacteur = (k, h, U, s) => ({ statut: statut(s)?.court, vent: vent(h.wind_speed_10m, U.vent), rafales: vent(h.wind_gusts_10m, U.vent), ecart: vent(h.ecart, U.vent), orientation: cardinal(h.wind_direction_10m), pluie: h.precipitation ? `${nombre(h.precipitation, 1)} mm` : h.precipitation_probability != null ? `${nombre(h.precipitation_probability)} % de risque` : 'Non', orage: h.cape != null ? `${nombre(h.cape)} J/kg` : ciel(h.weather_code), visibilite: h.visibility >= 10000 ? 'plus de 10 km' : `${nombre(h.visibility / 1000, 1)} km`, base: altitude(Math.round(h.base / 50) * 50, U.altitude) }[k]);

/* ---------- Comparateur ---------- */
async function vueComparer(zone) {
  const favs = await sitesFavoris().catch(() => []); let choix = favs.slice(0, 4), jour = 0;
  zone.innerHTML = html`<header class="entete"><h1>Comparer les sites</h1><p>Jusqu'à cinq sites, même jour, mêmes critères.</p><nav class="sous-nav"><a href="#/parapente">Carte des sites</a><a href="#/parapente/comparer" aria-current="page">Comparer</a></nav></header>
    <div class="recherche-site"><label class="champ"><span>Ajouter un site à la comparaison</span><input id="qs" type="search" placeholder="Nom du site" autocomplete="off"></label><ul id="props" class="propositions"></ul></div><div id="comp"></div>${RAPPEL}`;
  const dessiner = async () => {
    const z = $('#comp', zone); if (!choix.length) { z.innerHTML = vide('Rien à comparer pour le moment', 'Cherche un site ci-dessus, ou mets des sites en favoris : ils arriveront ici.'); return; }
    if (!z.innerHTML) z.innerHTML = chargement('Lecture des prévisions');
    const r = await Promise.allSettled(choix.map(s => previsions(s))); if (!zone.isConnected) return;
    const l = choix.map((s, i) => { const p = r[i].value; if (!p) return { s }; const j = cleJour(Date.now() + jour * JOUR, p.fuseau), hs = p.heures.filter(h => cleJour(h.t, p.fuseau) === j && h.is_day), cr = creneaux(p.heures, s, P.criteres, p.fuseau, j); return { s, p, hs, cr, duree: cr.reduce((a, c) => a + (c.fin - c.debut) / HEURE, 0) }; }).sort((a, b) => (b.duree ?? -1) - (a.duree ?? -1));
    const U = P.unites, bornes = (hs, k) => { const v = hs.map(h => h[k]).filter(x => x != null); return v.length ? [Math.min(...v), Math.max(...v)] : [null, null]; };
    z.innerHTML = html`<div class="onglets" role="tablist" aria-label="Jour">${["Aujourd'hui", 'Demain', 'Après-demain'].map((n, i) => html`<button role="tab" data-d="${i}" aria-selected="${i === jour}">${n}</button>`)}</div>
      <div class="defile"><table class="compare"><thead><tr><th class="fixe">Site</th><th>Heures de jour</th><th>Dans tes critères</th><th>Vent</th><th>Rafales max.</th><th>Plafond thermique</th><th>Base des nuages</th><th>Pluie</th><th><span class="cache">Retirer</span></th></tr></thead><tbody>${l.map(({ s, p, hs, cr, duree }) => { if (!hs?.length) return html`<tr><td class="fixe"><a href="#/parapente/site/${s.i}"><b>${s.n}</b></a></td><td colspan="7">${p ? 'La journée est terminée.' : 'Prévision indisponible.'}</td><td><button class="rond petit" data-oter="${s.i}" aria-label="Retirer ${s.n}">${icone('croix', 18)}</button></td></tr>`; const v = bornes(hs, 'wind_speed_10m'), m = hs[Math.floor(hs.length / 2)], pl = bornes(hs, 'plafond')[1]; return html`<tr><td class="fixe"><a href="#/parapente/site/${s.i}"><b>${s.n}</b></a><small>${statut(s) ? `${statut(s).court}, ` : ''}${s.a != null ? altitude(s.a, U.altitude) : ''}${s.o ? `, ${vents(s.o)}` : ''}</small></td><td>${bandeau(hs, s, p.fuseau)}<small>${heureSeule(hs[0].t, p.fuseau)} h à ${heureSeule(hs.at(-1).t, p.fuseau) + 1} h</small></td><td><b>${duree ? `${duree} h` : 'Aucune'}</b><small>${cr[0] ? `dès ${heureMin(cr[0].debut, p.fuseau)}` : ''}</small></td><td>${fleche(m.wind_direction_10m)} ${vent(v[0], U.vent, false)} à ${vent(v[1], U.vent)}</td><td>${vent(bornes(hs, 'wind_gusts_10m')[1], U.vent)}</td><td>${pl > p.alt + 100 ? altitude(Math.round(pl / 50) * 50, U.altitude) : 'Pas de thermique'}</td><td>${altitude(Math.round(m.base / 50) * 50, U.altitude)}</td><td>${(x => x ? `${nombre(x, 1)} mm` : 'Non')(hs.reduce((a, h) => a + (h.precipitation || 0), 0))}</td><td><button class="rond petit" data-oter="${s.i}" aria-label="Retirer ${s.n}">${icone('croix', 18)}</button></td></tr>`; })}</tbody></table></div>${legendeNiveaux()}${l[0]?.p ? provenance({ nom: 'Open-Meteo', url: 'https://open-meteo.com/', recu: l[0].p.recu, perime: l[0].p.perime }) : ''}`;
  };
  zone.addEventListener('click', e => { const d = e.target.closest('[data-d]'), o = e.target.closest('[data-oter]'), a = e.target.closest('[data-plus]'); if (d) { jour = +d.dataset.d; dessiner(); } if (o) { choix = choix.filter(s => String(s.i) !== o.dataset.oter); dessiner(); } if (a) unSite(a.dataset.plus).then(s => { if (!choix.some(x => x.i === s.i)) choix = [...choix, s].slice(-5); $('#qs', zone).value = ''; $('#props', zone).innerHTML = ''; dessiner(); }); });
  $('#qs', zone).oninput = attendre(async e => { const l = e.target.value.trim().length > 1 ? await chercherSites(e.target.value, 7).catch(() => []) : []; $('#props', zone).innerHTML = l.map(s => html`<li><button type="button" data-plus="${s.i}">${icone('plus', 18)}<span><b>${s.n}</b><small>${[typeSite(s), s.a != null && altitude(s.a, P.unites.altitude), s.v].filter(Boolean).join(', ')}</small></span></button></li>`).join(''); }, 250);
  return dessiner();
}
