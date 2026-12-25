// Actualités, calendrier, favoris, journal de bord, recherche et assistant.
import { $, $$, html, jourAn, jourCourt, plage, versDate, jourRelatif, ilYa, vent, cardinal, contient, sansAccent, rebours, altitude, JOUR, dateHeure } from '../util.js';
import { P, enregistrer } from '../reglages.js';
import { icone, fleche, provenance, chargement, vide, panne, ligneActu, portrait, chargerPortraits, boutonFavori, message, telephone } from '../composants.js';
import { catalogue, agenda, etatDe } from '../sources/catalogue.js';
import { actus, categorie, CATEGORIES, filtrer } from '../sources/actus.js';
import { chercherSites, sitesFavoris, typeSite } from '../sources/sites.js';
import { chercherLieu } from '../sources/meteo.js';
import { chercher } from '../sources/wiki.js';
import { telechargerAgenda } from '../alertes.js';
import { repondre, EXEMPLES } from '../assistant.js';

const UNIV = [['', 'Tout'], ['voile', 'Voile'], ['parapente', 'Parapente'], ['cyclisme', 'Cyclisme']];

export async function vueActus(zone) {
  let u = '', t = '', q = '', n = telephone() ? 15 : 30;
  zone.innerHTML = html`<header class="entete"><h1>Actualités</h1><p>Chaque titre renvoie vers le média qui l'a publié, avec sa date.</p></header><div class="filtres"><div class="onglets" role="group" aria-label="Univers">${UNIV.map(x => html`<button data-u="${x[0]}" aria-pressed="${x[0] === ''}">${x[1]}</button>`)}</div><label class="champ court"><span>Rubrique</span><select id="rub"><option value="">Rubriques</option>${CATEGORIES.map(c => html`<option value="${c[0]}">${c[1]}</option>`)}</select></label><label class="champ court"><span>Mot-clé</span><input id="mot" type="search" placeholder="Mot-clé"></label></div><div id="l">${chargement()}</div>`;
  const a = await actus();
  const des = () => { const l = a.articles.filter(x => (!u || x.univers === u) && (!t || categorie(x) === t) && (!q || contient(`${x.titre} ${x.resume}`, [q]))); $('#l', zone).innerHTML = l.length ? html`<ul class="actus deux">${l.slice(0, n).map(x => ligneActu(x, !u))}</ul>${l.length > n ? html`<button class="bt discret" id="plus-actus">Afficher la suite</button>` : ''}${provenance({ nom: a.selection ? "flux des médias cités, copie livrée avec l'application" : 'flux des médias cités', date: a.genere })}` : vide('Rien ne correspond', a.articles.length ? 'Élargis les filtres.' : 'La collecte automatique déposera les actualités ici à son prochain passage.'); };
  zone.addEventListener('click', e => { const b = e.target.closest('[data-u]'); if (b) { u = b.dataset.u; $$('[data-u]', zone).forEach(x => x.setAttribute('aria-pressed', x === b)); des(); } if (e.target.closest('#plus-actus')) { n += 30; des(); } });
  $('#rub', zone).onchange = e => { t = e.target.value; des(); }; $('#mot', zone).oninput = e => { q = e.target.value.trim(); des(); };
  des();
}

export async function vueCalendrier(zone) {
  const ag = (await agenda()).filter(e => e.etat !== 'termine'); let u = '';
  zone.innerHTML = html`<header class="entete"><h1>Calendrier</h1><p>Les grandes dates à venir, avec leur compte à rebours.</p></header><div class="filtres"><div class="onglets" role="group" aria-label="Univers">${UNIV.filter(x => x[0] !== 'parapente').map(x => html`<button data-u="${x[0]}" aria-pressed="${x[0] === ''}">${x[1]}</button>`)}</div><button class="bt" id="tout">${icone('calendrier', 18)} Tout ajouter à mon agenda</button></div><p class="aide">Le fichier s'ouvre dans l'agenda du téléphone, avec un rappel avant chaque départ, même si l'application est fermée.</p><div id="l"></div>`;
  const des = () => { const l = ag.filter(e => !u || e.univers === u); let mois = ''; $('#l', zone).innerHTML = html`<ol class="calendrier">${l.map(e => { const m = e.etat === 'encours' ? 'En ce moment' : new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(versDate(e.debut)), nouveau = m !== mois; mois = m; const r = rebours(e.debut); return html`${nouveau ? html`<li class="mois"><h2>${m}</h2></li>` : ''}<li class="${e.majeur ? 'majeur' : ''}"><a href="${e.lien}"><span class="cal-n">${r ? html`<b>${r.gros}</b> ${r.unite}` : html`<b class="vif">En cours</b>`}</span><span><b>${e.nom}</b><small>${e.detail || ''}</small></span><span class="cal-d">${e.aConfirmer ? 'vers le ' : ''}${e.univers === 'cyclisme' ? plage(e.debut, e.fin) : jourAn(e.debut)}</span>${icone(e.univers === 'voile' ? 'voile' : 'velo', 24)}</a></li>`; })}</ol>`; };
  zone.addEventListener('click', e => { const b = e.target.closest('[data-u]'); if (b) { u = b.dataset.u; $$('[data-u]', zone).forEach(x => x.setAttribute('aria-pressed', x === b)); des(); } if (e.target.closest('#tout')) { telechargerAgenda(ag.filter(x => x.etat === 'avenir' && (!u || x.univers === u))); message('Fichier prêt : ouvre-le pour remplir ton agenda'); } });
  des();
}

export async function vueFavoris(zone) {
  const cat = await catalogue(), F = P.favoris, st = await sitesFavoris().catch(() => []);
  const bloc = (titre, l, videT, lien) => html`<section><h2>${titre}</h2>${l.length ? l : html`<p class="aide">${videT} <a href="${lien[0]}">${lien[1]}</a></p>`}</section>`;
  const gens = (l, ch, t) => l.length ? [html`<ul class="gens grille">${l.map(s => html`<li><a href="${ch}${s.id}">${portrait(s.nom, null, 80)}<b>${s.nom}</b><small>${s.bateau || s.equipe || ''}</small></a>${boutonFavori(t, s.id, s.nom)}</li>`)}</ul>`] : [];
  const ev = (l, ch, t) => l.length ? [html`<ul class="courses">${l.map(c => html`<li><a href="${ch}${c.id}"><span class="c-nom"><b>${c.nom}</b><small>${c.type || c.genre}</small></span><span class="c-det">${etatDe(c) === 'encours' ? 'En cours' : etatDe(c) === 'avenir' ? jourRelatif(c.depart || c.debut) : ''}</span></a>${boutonFavori(t, c.id, c.nom)}</li>`)}</ul>`] : [];
  const sk = cat.skippers.filter(x => F.skipper.includes(x.id)), co = cat.coureurs.filter(x => F.coureur.includes(x.id));
  zone.innerHTML = html`<header class="entete"><h1>Mes favoris</h1><p>Ils pilotent l'accueil, les alertes et l'assistant.</p></header>
    ${bloc('Sites de parapente', st.length ? [html`<ul class="courses">${st.map(s => html`<li><a href="#/parapente/site/${s.i}"><span class="c-nom"><b>${s.n}</b><small>${typeSite(s)}</small></span><span class="c-det">${s.a != null ? altitude(s.a, P.unites.altitude) : ''}</span></a>${boutonFavori('site', String(s.i), s.n)}</li>`)}</ul>`] : [], 'Aucun site pour le moment.', ['#/parapente', 'Choisir sur la carte'])}
    ${bloc('Skippers', gens(sk, '#/voile/skipper/', 'skipper'), 'Aucun skipper pour le moment.', ['#/voile/skippers', 'Parcourir les skippers'])}
    ${bloc('Courses à la voile', ev(cat.courses.filter(x => F.course.includes(x.id)), '#/voile/course/', 'course'), 'Aucune course pour le moment.', ['#/voile', 'Parcourir les courses'])}
    ${bloc('Coureurs', gens(co, '#/velo/coureur/', 'coureur'), 'Aucun coureur pour le moment.', ['#/velo/coureurs', 'Parcourir les coureurs'])}
    ${bloc('Compétitions cyclistes', ev(cat.epreuves.filter(x => F.epreuve.includes(x.id)), '#/velo/epreuve/', 'epreuve'), 'Aucune compétition pour le moment.', ['#/velo', 'Parcourir les compétitions'])}`;
  chargerPortraits(zone, [...sk, ...co]);
}

export async function vueJournal(zone) {
  const S = Object.values(P.suivis).sort((a, b) => b.date - a.date), ch = { course: '#/voile/course/', skipper: '#/voile/skipper/', epreuve: '#/velo/epreuve/', coureur: '#/velo/coureur/' };
  const l = t => S.filter(x => t.includes(x.type)).slice(0, 12);
  zone.innerHTML = html`<header class="entete"><h1>Journal de bord</h1><p>Tes notes, les courses que tu as suivies et tes consultations météo. Tout reste sur cet appareil.</p></header>
    <form id="note" class="formulaire"><div class="champs"><label class="champ"><span>Date</span><input type="date" name="date" required></label><label class="champ"><span>Univers</span><select name="u"><option>Voile</option><option>Parapente</option><option>Cyclisme</option></select></label></div><label class="champ"><span>Ce que tu veux retenir</span><textarea name="texte" rows="3" required maxlength="1500" placeholder="Un vol, une arrivée, une étape"></textarea></label><p class="form-act"><button class="bt">Ajouter au journal</button></p></form>
    <section><h2>Événements marquants</h2><div id="notes"></div></section>
    <section class="deux-tiers egal"><div><h2>Courses et compétitions suivies</h2>${l(['course', 'epreuve']).length ? html`<ul class="puces">${l(['course', 'epreuve']).map(x => html`<li><a href="${ch[x.type]}${x.id}"><b>${x.nom}</b> ${ilYa(x.date)}</a></li>`)}</ul>` : html`<p class="aide">Les courses que tu ouvres s'inscrivent ici.</p>`}</div><div><h2>Marins et coureurs consultés</h2>${l(['skipper', 'coureur']).length ? html`<ul class="puces">${l(['skipper', 'coureur']).map(x => html`<li><a href="${ch[x.type]}${x.id}"><b>${x.nom}</b> ${ilYa(x.date)}</a></li>`)}</ul>` : html`<p class="aide">Les fiches que tu ouvres s'inscrivent ici.</p>`}</div></section>
    <section><h2>Consultations météo</h2>${P.consultations.length ? html`<div class="defile"><table><thead><tr><th>Consulté</th><th>Site</th><th>Prévision pour</th><th>Vent</th><th>Rafales</th></tr></thead><tbody>${P.consultations.slice(0, 40).map(c => html`<tr><td>${jourCourt(c.date)}</td><td><a href="#/parapente/site/${c.site}"><b>${c.nom}</b></a></td><td>${dateHeure(c.pour)}</td><td>${fleche(c.dir, 16)} ${vent(c.vent, P.unites.vent)} ${cardinal(c.dir)}</td><td>${vent(c.raf, P.unites.vent)}</td></tr>`)}</tbody></table></div>` : html`<p class="aide">Chaque site consulté garde ici la prévision du moment.</p>`}</section>`;
  const f = $('#note', zone); f.date.valueAsDate = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4);
  const des = () => { $('#notes', zone).innerHTML = P.journal.length ? html`<ul class="notes">${[...P.journal].sort((a, b) => b.date.localeCompare(a.date)).map(x => html`<li><time>${jourAn(x.date)}</time><b>${x.u}</b><p>${x.texte}</p><button class="lien" data-suppr="${x.id}">Supprimer</button></li>`)}</ul>` : vide('Ton journal est vide', 'Note un vol ou une arrivée marquante pour la retrouver plus tard.'); };
  f.onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(f)); enregistrer(p => p.journal.push({ ...d, id: Date.now() })); f.texte.value = ''; message('Ajouté au journal'); des(); };
  zone.addEventListener('click', e => { const b = e.target.closest('[data-suppr]'); if (b) { enregistrer(p => { p.journal = p.journal.filter(x => String(x.id) !== b.dataset.suppr); }); des(); } });
  des();
}

export async function vueRecherche(zone, [q = '']) {
  const champ = $('#q'); if (champ && champ.value !== q && document.activeElement !== champ) champ.value = q;
  const cat = await catalogue(), m = sansAccent(q).split(/[\s'-]+/).filter(x => x.length > 1), ok = (...t) => m.length && m.every(w => sansAccent(t.join(' ')).includes(w));
  const L = [
    ['Skippers et bateaux', cat.skippers.filter(s => ok(s.nom, s.bateau)).map(s => [`#/voile/skipper/${s.id}`, s.nom, s.bateau || 'Skipper', 'voile'])],
    ['Courses à la voile', cat.courses.filter(c => ok(c.nom, c.ancienNom, c.type, c.lieu, c.arrivee, ...(c.motsCles || []), ...(c.engages || []).map(e => `${e.nom} ${e.bateau || ''}`))).map(c => [`#/voile/course/${c.id}`, c.nom, c.depart ? jourAn(c.depart) : c.type, 'voile'])],
    ['Coureurs et équipes', cat.coureurs.filter(s => ok(s.nom, s.equipe)).map(s => [`#/velo/coureur/${s.id}`, s.nom, s.equipe || 'Coureur', 'velo'])],
    ['Compétitions cyclistes', cat.epreuves.filter(c => ok(c.nom, c.ancienNom, c.pays, ...(c.motsCles || []), ...(c.etapes || []).flatMap(s => [s[2], s[3]]))).map(c => [`#/velo/epreuve/${c.id}`, c.nom, plage(c.debut, c.fin), 'velo'])],
    ['Sites de parapente', (await chercherSites(q, 12).catch(() => [])).map(s => [`#/parapente/site/${s.i}`, s.n, [typeSite(s), s.a != null && altitude(s.a, P.unites.altitude), s.v].filter(Boolean).join(', '), 'parapente'])]
  ].filter(x => x[1].length);
  zone.innerHTML = html`<header class="entete"><h1>Recherche</h1><p>${q ? `Résultats pour « ${q} »` : 'Tape un nom dans la barre du haut.'}</p></header>${L.map(([t, l]) => html`<section><h2>${t}</h2><ul class="resultats">${l.slice(0, 12).map(x => html`<li><a href="${x[0]}">${icone(x[3], 24)}<span><b>${x[1]}</b><small>${x[2]}</small></span></a></li>`)}</ul></section>`)}<div id="autres">${q ? chargement('Recherche des lieux, des actualités et de Wikipédia') : ''}</div>`;
  if (!q) return;
  const [lieux, ac, wk] = await Promise.all([chercherLieu(q).catch(() => []), actus().then(a => filtrer(a.articles, [q]).slice(0, 6)).catch(() => []), L.length > 2 ? [] : chercher(q, 4).catch(() => [])]);
  const z = $('#autres', zone); if (!z) return;
  z.innerHTML = html`${ac.length ? html`<section><h2>Actualités</h2><ul class="actus deux">${ac.map(a => ligneActu(a, true))}</ul></section>` : ''}${lieux.length ? html`<section><h2>Lieux</h2><ul class="resultats">${lieux.slice(0, 5).map(x => html`<li><button data-lieu='${JSON.stringify({ n: x.name, la: x.latitude, lo: x.longitude, a: x.elevation })}'>${icone('montagne', 24)}<span><b>${x.name}</b><small>${[x.admin1, x.country].filter(Boolean).join(', ')}. Ajouter ce lieu à mes sites météo</small></span></button></li>`)}</ul></section>` : ''}${wk.length ? html`<section><h2>Sur Wikipédia</h2><ul class="resultats">${wk.map(x => html`<li><a href="https://fr.wikipedia.org/wiki/${encodeURIComponent(x.titre.replace(/ /g, '_'))}" target="_blank" rel="noopener">${portrait(x.titre, x.photo, 40)}<span><b>${x.titre}</b><small>${x.desc || ''}</small></span></a></li>`)}</ul></section>` : ''}${!L.length && !ac.length && !lieux.length && !wk.length ? vide('Aucun résultat', 'Essaie un nom plus court, ou pose la question à l\'assistant.') : ''}<p><a class="bt discret" href="#/assistant/${encodeURIComponent(q)}">${icone('question', 18)} Poser la question à l'assistant</a></p>`;
  z.addEventListener('click', e => { const b = e.target.closest('[data-lieu]'); if (!b) return; const s = JSON.parse(b.dataset.lieu), i = `perso-${sansAccent(s.n).replace(/[^a-z0-9]+/g, '-')}`; enregistrer(p => { if (!p.perso.sites.some(x => x.i === i)) p.perso.sites.push({ i, n: s.n, la: s.la, lo: s.lo, a: s.a ?? null, o: '', t: '', perso: true }); if (!p.favoris.site.includes(i)) p.favoris.site.push(i); }); location.hash = `#/parapente/site/${i}`; });
}

let fil = [];
export async function vueAssistant(zone, [question]) {
  zone.innerHTML = html`<header class="entete"><h1>Assistant</h1><p>Il cherche dans les données de l'application et cite ses sources. S'il ne trouve pas, il le dit.</p></header><div id="fil" class="fil" aria-live="polite"></div><form id="demande" class="demande"><label class="cache" for="dq">Ta question</label><input id="dq" name="q" autocomplete="off" placeholder="Pose ta question" enterkeyhint="send" required><button class="bt">Demander</button></form><ul class="exemples">${EXEMPLES.map(x => html`<li><button type="button" data-ex="${x}">${x}</button></li>`)}</ul>`;
  const z = $('#fil', zone);
  const des = () => { z.innerHTML = fil.map(x => html`<div class="qr"><p class="moi">${x.q}</p><div class="rep">${x.r ? html`${x.r.texte}${x.r.lien ? html`<p><a class="bt discret" href="${x.r.lien[0]}">${x.r.lien[1]}</a></p>` : ''}${x.r.sources.length ? html`<p class="prov"><span>Sources : ${x.r.sources.map((s, i) => html`${i ? ', ' : ''}<a href="${s.url}" target="_blank" rel="noopener">${s.nom}</a>${s.date ? ` (${ilYa(s.date)})` : ''}`)}</span></p>` : ''}` : chargement('Je cherche')}</div></div>`).join(''); };
  const demander = async q => { const x = { q, r: null }; fil = [...fil, x].slice(-40); des(); try { x.r = await repondre(q); } catch (e) { x.r = { texte: html`<p>Je n'ai pas pu chercher : ${e.message}. Réessaie dans un instant.</p>`, sources: [] }; } if (z.isConnected) { des(); z.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } };
  $('#demande', zone).onsubmit = e => { e.preventDefault(); const q = e.target.q.value.trim(); if (q) { e.target.q.value = ''; demander(q); } };
  zone.addEventListener('click', e => { const b = e.target.closest('[data-ex]'); if (b) demander(b.dataset.ex); });
  des(); if (question && fil.at(-1)?.q !== question) demander(question);
}
export { panne, JOUR };
