// Module cyclisme : compétitions, étapes, classements, coureurs, lecture de traces GPX.
import { $, $$, html, rebours, jourAn, jourCourt, plage, versDate, jourRelatif, nombre, distanceKm, cleJour, slug, JOUR } from '../util.js';
import { P, noterSuivi } from '../reglages.js';
import { icone, boutonFavori, provenance, chargement, vide, panne, lienSortant, portrait, chargerPortraits, lecteurWiki, message, chiffre, volets } from '../composants.js';
import { catalogue, etatDe, parDate } from '../sources/catalogue.js';
import { filtrer } from '../sources/actus.js';
import { blocActus, fichePersonne, formRecherche, brancherRecherche } from './voile.js';
import { telechargerAgenda } from '../alertes.js';
import { carteTerre, jeton } from '../cartes.js';
import { courbes } from '../graphiques.js';

const nav = r => html`<nav class="sous-nav"><a href="#/velo" ${r === 'c' ? html`aria-current="page"` : ''}>Compétitions</a><a href="#/velo/coureurs" ${r === 'r' ? html`aria-current="page"` : ''}>Coureurs</a><a href="#/velo/trace" ${r === 't' ? html`aria-current="page"` : ''}>Lire une trace GPX</a></nav>`;
export async function velo(zone, [sous, id]) {
  if (sous === 'epreuve') return vueEpreuve(zone, id);
  if (sous === 'coureur') return vueCoureur(zone, id);
  if (sous === 'coureurs') return vueCoureurs(zone);
  if (sous === 'trace') return vueTrace(zone);
  const cat = await catalogue(), g = e => cat.epreuves.filter(c => etatDe(c) === e).sort(parDate), live = g('encours'), uci = cat.classementUCI.lignes.map(i => cat.coureurs.find(c => c.id === i)).filter(Boolean);
  const ligne = c => { const e = etatDe(c), rb = rebours(c.debut); return html`<li><a href="#/velo/epreuve/${c.id}"><span class="c-quand">${e === 'avenir' ? html`<b>${rb.gros}</b> ${rb.unite}` : e === 'encours' ? html`<b class="vif">En cours</b>` : html`<b class="mot">Fini</b>`}</span><span class="c-nom"><b>${c.nom}</b><small>${c.genre}${c.ancienNom ? `, ex-${c.ancienNom}` : ''}</small></span><span class="c-det">${plage(c.debut, c.fin)}<small>${c.pays}</small></span></a>${boutonFavori('epreuve', c.id, c.nom)}</li>`; };
  zone.innerHTML = html`<header class="entete"><h1>Cyclisme</h1><p>Les grands tours, les monuments et les Mondiaux, avec les classements lus le jour même.</p>${nav('c')}</header>${volets(zone, [[1, 'Courses'], [2, 'Classement'], [3, 'Actus'], ['#/velo/coureurs', 'Coureurs']])}
    ${live.length ? html`<section data-v="1"><h2>En ce moment</h2><ul class="courses">${live.map(ligne)}</ul></section>` : ''}
    <section class="deux-tiers"><div data-v="1"><h2>À venir</h2><ul class="courses serre">${g('avenir').map(ligne)}</ul>${provenance({ nom: cat.sourceCalendrier.n, url: cat.sourceCalendrier.u, date: cat.verifie, verbe: 'vérifié' })}</div>
    <div data-v="2"><h2>${cat.classementUCI.titre}</h2><ol class="uci">${uci.map((c, i) => html`<li><a href="#/velo/coureur/${c.id}"><em>${i + 1}</em>${portrait(c.nom, null, 40)}<span><b>${c.nom}</b><small>${c.equipe || ''}</small></span></a></li>`)}</ol>${provenance({ nom: cat.classementUCI.source.n, url: cat.classementUCI.source.u })}</div></section>
    ${g('termine').length ? html`<section data-v="1"><h2>Terminées</h2><ul class="courses">${g('termine').reverse().map(ligne)}</ul></section>` : ''}
    <p class="tel-seul" data-v="1"><a class="bt discret" href="#/velo/trace">${icone('montagne', 18)} Lire une trace GPX</a></p>
    <section data-v="3"><h2>Actualités</h2><div id="v-actus">${chargement()}</div></section>`;
  chargerPortraits(zone, uci); blocActus($('#v-actus', zone), a => a.univers === 'cyclisme');
}

async function vueEpreuve(zone, id) {
  const cat = await catalogue(), c = cat.epreuves.find(x => x.id === id);
  if (!c) { zone.innerHTML = html`<h1>Compétition introuvable</h1><p><a href="#/velo">Revenir au cyclisme</a></p>`; return; }
  noterSuivi('epreuve', c.id, c.nom);
  const e = etatDe(c), rb = rebours(c.debut), pd = c.podium, auj = c.etapes?.find(s => s[1] === cleJour(Date.now()));
  zone.innerHTML = html`<a class="retour" href="#/velo">${icone('retour', 18)} Cyclisme</a>
    <header class="entete course"><div><h1>${c.nom} ${c.debut.slice(0, 4)}</h1><p class="type">${c.genre}, ${c.pays}${c.ancienNom ? `. Anciennement ${c.ancienNom}` : ''}</p></div>${boutonFavori('epreuve', c.id, c.nom)}</header>
    <div class="etat-course ${e}"><div>${e === 'avenir' ? html`<p class="gros">${rb.gros} <small>${rb.unite}</small></p>` : e === 'encours' ? html`<p class="gros">${auj ? `Étape ${auj[0]}` : 'En cours'}</p>` : html`<p class="gros">Terminé</p>`}<p>${plage(c.debut, c.fin).replace(/^./, x => x.toUpperCase())}${c.finAConfirmer ? ' (fin à confirmer)' : ''}</p></div><div class="etat-act">${lienSortant(c.site, 'Site officiel', 'bt clair')}${e === 'avenir' ? html`<button class="bt contour" id="agenda">${icone('calendrier', 18)} Ajouter à mon agenda</button>` : ''}</div></div>
    ${volets(zone, [[1, 'Résumé'], c.etapes && [2, 'Parcours'], [3, 'Classement'], [4, 'Actus']])}
    ${c.resume ? html`<p class="chapeau" data-v="1">${c.resume}</p>` : ''}
    ${pd ? html`<section data-v="1"><h2>Édition ${pd.annee}</h2><ol class="podium">${pd.noms.map((n, i) => { const g = cat.coureurs.find(x => x.nom === n); return html`<li>${g ? html`<a href="#/velo/coureur/${g.id}">${portrait(n, null, 72)}<b>${n}</b></a>` : html`${portrait(n, null, 72)}<b>${n}</b>`}<small>${i ? `${i + 1}e` : 'Vainqueur'}${pd.temps ? `, ${pd.temps[i]}` : ''}</small></li>`; })}</ol>${pd.maillots ? html`<p>${pd.maillots.map(m => html`<b>${m[0]}</b> : ${m[1]}. `)}${pd.derniere || ''}</p>` : ''}${provenance({ nom: pd.s, url: pd.u })}</section>` : ''}
    ${c.etapes ? html`<section data-v="2"><h2>Parcours</h2><div id="carte" class="carte"></div><p class="prov"><span>Les traits relient départ et arrivée en ligne droite. Le tracé exact et les profils officiels sont sur <a href="${c.parcours || c.site}" target="_blank" rel="noopener">le site de l'épreuve</a>.</span></p>
      <div class="defile"><table class="etapes"><thead><tr><th>Étape</th><th>Date</th><th>Parcours</th><th>Distance</th><th>Profil</th><th>Dénivelé</th></tr></thead><tbody>${c.etapes.map(s => html`<tr class="${s[1] === cleJour(Date.now()) ? 'auj' : ''}" data-etape="${s[0]}" tabindex="0"><td><b>${s[0]}</b></td><td>${jourCourt(s[1])}</td><td>${s[2] === s[3] ? `${s[2]}, boucle` : `${s[2]} vers ${s[3]}`}</td><td>${s[4]} km</td><td>${s[5] ? html`<span class="prf ${slug(s[5])}">${s[5]}</span>` : ''}</td><td>${s[6] ? `${nombre(s[6])} m` : ''}</td></tr>`)}</tbody></table></div>${provenance({ nom: c.sourceEtapes.n, url: c.sourceEtapes.u, date: cat.verifie, verbe: 'vérifié', note: 'Les cases vides ne sont pas encore confirmées par deux sources' })}</section>` : ''}
    <section data-v="3"><h2>Classements</h2><div id="wiki"></div></section>
    <section data-v="4"><h2>Actualités</h2><div id="c-actus">${chargement()}</div></section>`;
  $('#agenda', zone)?.addEventListener('click', () => { telechargerAgenda(c.etapes ? c.etapes.map(s => ({ id: `${c.id}-${s[0]}`, nom: `${c.nom}, étape ${s[0]}`, debut: s[1], detail: `${s[2]} vers ${s[3]}, ${s[4]} km` })) : [{ id: c.id, nom: c.nom, debut: c.debut, fin: c.fin, detail: c.pays }], c.id); message(c.etapes ? 'Toutes les étapes sont prêtes pour ton agenda' : 'Rappel prêt : ouvre le fichier pour l\'ajouter'); });
  chargerPortraits(zone, cat.coureurs.filter(x => pd?.noms.includes(x.nom)));
  lecteurWiki($('#wiki', zone), c.wiki, [/classement general/, /^classements? ?(final|finaux)?/, /^resultat/, /^(etapes|parcours)/, /point/, /montagne|grimpeur/, /jeune/, /equipes?|participants|partants/, /favori/, /deroulement|recit/, /palmares/, /^presentation/], 'Pas encore de classement publié');
  blocActus($('#c-actus', zone), a => filtrer([a], c.motsCles).length);
  if (c.etapes) {
    const m = await carteTerre($('#carte', zone)); if (!m) return;
    const lignes = {}, col = { 'Contre-la-montre': '--s2', Montagne: '--s1' };
    for (const s of c.etapes) {
      const k = jeton(col[s[5]] || '--s1'), memes = s[2] === s[3];
      lignes[s[0]] = memes ? m.l.circle(s[7], { radius: 16000, color: k, weight: 3, fill: false }) : m.l.polyline([s[7], s[8]], { color: k, weight: 3.5 });
      lignes[s[0]].bindTooltip(`Étape ${s[0]} : ${s[2]} vers ${s[3]}, ${s[4]} km`, { sticky: true, className: 'etiquette' }).addTo(m.c);
      m.l.marker(s[8], { icon: m.l.divIcon({ className: 'num-etape', html: String(s[0]), iconSize: [24, 24] }), title: `Arrivée de l'étape ${s[0]}, ${s[3]}` }).on('click', () => montrer(s[0])).addTo(m.c);
    }
    m.c.fitBounds(m.l.latLngBounds(c.etapes.flatMap(s => [s[7], s[8]])), { padding: [20, 20] });
    const montrer = n => { const s = c.etapes.find(x => x[0] === +n); $$('[data-etape]', zone).forEach(t => t.classList.toggle('choisie', t.dataset.etape === String(n))); m.c.fitBounds(m.l.latLngBounds([s[7], s[8]]).pad(.6), { maxZoom: 10 }); lignes[n].openTooltip(); };
    zone.addEventListener('click', ev => { const t = ev.target.closest('[data-etape]'); if (t) { montrer(t.dataset.etape); $('#carte', zone).scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } });
    zone.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.matches('[data-etape]')) montrer(ev.target.dataset.etape); });
    return () => m.c.remove();
  }
}

async function vueCoureurs(zone) {
  const cat = await catalogue();
  zone.innerHTML = html`<header class="entete"><h1>Coureurs</h1><p>Touche l'étoile pour suivre un coureur : résultats et nouvelles arriveront dans tes alertes.</p>${nav('r')}</header>${formRecherche('coureur', 'Chercher un autre coureur')}<ul class="gens grille">${cat.coureurs.map(s => html`<li><a href="#/velo/coureur/${s.id}">${portrait(s.nom, null, 96)}<b>${s.nom}</b><small>${s.equipe || ''}</small></a>${boutonFavori('coureur', s.id, s.nom)}</li>`)}</ul>`;
  chargerPortraits(zone, cat.coureurs); brancherRecherche(zone, 'coureur');
}
async function vueCoureur(zone, id) {
  const cat = await catalogue(), s = cat.coureurs.find(x => x.id === id);
  if (!s) { zone.innerHTML = html`<h1>Coureur introuvable</h1><p><a href="#/velo/coureurs">Revenir aux coureurs</a></p>`; return; }
  const r = cat.classementUCI.lignes.indexOf(s.id);
  await fichePersonne(zone, s, { type: 'coureur', retour: ['#/velo/coureurs', 'Coureurs'], infos: [s.equipe && ['Équipe', s.equipe], r >= 0 && ['Classement UCI 2026', `${r + 1}${r ? 'e' : 'er'}`]].filter(Boolean), motifs: [/^palmares/, /palmares sur route/, /resultats? sur les (grands|classiques|courses)/, /grands tours/, /classiques/, /classements? (mondiaux|mondial|uci)/, /profil|style|caracteristique/, /biographie|carriere/] });
}

/* ---------- Trace GPX : parcours, profil, distance, dénivelé ---------- */
async function vueTrace(zone) {
  zone.innerHTML = html`<header class="entete"><h1>Lire une trace GPX</h1><p>Ouvre le fichier d'une étape ou d'une de tes sorties : la carte, le profil et le dénivelé s'affichent. Le fichier reste sur ton appareil.</p>${nav('t')}</header>
    <label class="depot" id="depot"><input type="file" id="gpx" accept=".gpx,application/gpx+xml,text/xml"><b>${icone('montagne', 28)} Choisir un fichier GPX</b><span>ou dépose-le ici</span></label><div id="res"></div>`;
  let m;
  const lire = async f => {
    const z = $('#res', zone);
    try {
      const d = new DOMParser().parseFromString(await f.text(), 'application/xml'), pts = [...d.getElementsByTagName('*')].filter(n => n.localName === 'trkpt' || n.localName === 'rtept').map(n => [+n.getAttribute('lat'), +n.getAttribute('lon'), +[...n.children].find(x => x.localName === 'ele')?.textContent]).filter(p => isFinite(p[0]) && isFinite(p[1]));
      if (pts.length < 2) throw new Error('aucun parcours trouvé dans ce fichier');
      let km = 0; const prof = pts.map((p, i) => { if (i) km += distanceKm(pts[i - 1][0], pts[i - 1][1], p[0], p[1]); return [km, p[2]]; }), alt = prof.every(p => isFinite(p[1]));
      // Dénivelé : altitude lissée, variations de moins de 3 m ignorées (bruit du GPS).
      let dp = 0, dm = 0; if (alt) { const l = prof.map((_, i) => { const a = prof.slice(Math.max(0, i - 3), i + 4); return a.reduce((s, p) => s + p[1], 0) / a.length; }); let ref = l[0]; for (const h of l) { if (h - ref > 3) { dp += h - ref; ref = h; } else if (ref - h > 3) { dm += ref - h; ref = h; } } }
      const nom = [...d.getElementsByTagName('*')].find(n => n.localName === 'name')?.textContent || f.name, pas = Math.max(1, Math.ceil(prof.length / 600)), leger = prof.filter((_, i) => i % pas === 0 || i === prof.length - 1);
      m?.c.remove();
      z.innerHTML = html`<section><h2>${nom}</h2><dl class="chiffres">${chiffre(nombre(km, 1), 'km', 'Distance')}${alt ? chiffre(nombre(dp), 'm', 'Montée') : ''}${alt ? chiffre(nombre(dm), 'm', 'Descente') : ''}${alt ? chiffre(nombre(Math.max(...prof.map(p => p[1]))), 'm', 'Point haut') : ''}</dl><div id="carte" class="carte"></div>${alt ? html`<h3>Profil</h3><div id="profil"></div>` : html`<p>Ce fichier ne contient pas d'altitude : pas de profil possible.</p>`}</section>`;
      m = await carteTerre($('#carte', zone)); const t = m.l.polyline(pts.map(p => [p[0], p[1]]), { color: jeton('--s1'), weight: 4 }).addTo(m.c); m.c.fitBounds(t.getBounds(), { padding: [20, 20] });
      if (alt) courbes($('#profil', zone), { series: [{ nom: 'Altitude', classe: 's1', aire: true, points: leger }], x: v => `${nombre(v, 1)} km`, unite: 'm', bas: null, hauteur: 230, libelle: 'Profil altimétrique' });
    } catch (e) { z.innerHTML = vide('Ce fichier ne se lit pas', e.message); }
  };
  $('#gpx', zone).onchange = e => e.target.files[0] && lire(e.target.files[0]);
  const dep = $('#depot', zone); dep.ondragover = e => { e.preventDefault(); dep.classList.add('sur'); }; dep.ondragleave = () => dep.classList.remove('sur'); dep.ondrop = e => { e.preventDefault(); dep.classList.remove('sur'); e.dataTransfer.files[0] && lire(e.dataTransfer.files[0]); };
  return () => m?.c.remove();
}
export { jourAn, versDate, jourRelatif, JOUR, P, panne };
