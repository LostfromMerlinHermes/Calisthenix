// Module voile : courses, suivi, positions réelles, skippers.
import { $, $$, html, brut, rebours, jourAn, jourCourt, heureMin, dateHeure, aHeure, versDate, jourRelatif, ilYa, milles, nombre, vent, cardinal, position, slug, lienSur, sansAccent, JOUR } from '../util.js';
import { P, enregistrer, noterSuivi } from '../reglages.js';
import { icone, fleche, boutonFavori, provenance, chargement, vide, panne, lienSortant, ligneActu, portrait, chargerPortraits, lecteurWiki, message, chiffre, volets, telephone } from '../composants.js';
import { catalogue, etatDe, parDate, positions } from '../sources/catalogue.js';
import { actus, filtrer, categorie, CATEGORIES } from '../sources/actus.js';
import { mer } from '../sources/meteo.js';
import { resume, identite, chercher, page, sectionsUtiles } from '../sources/wiki.js';
import { telechargerAgenda } from '../alertes.js';
import { carteMarine, derouler, lisser, jeton } from '../cartes.js';
import { courbes } from '../graphiques.js';

export async function voile(zone, [sous, id]) {
  if (sous === 'course') return vueCourse(zone, id);
  if (sous === 'skipper') return vueSkipper(zone, id);
  if (sous === 'skippers') return vueSkippers(zone);
  const cat = await catalogue(), g = e => cat.courses.filter(c => etatDe(c) === e).sort(parDate);
  const live = g('encours'), av = g('avenir'), fin = [...g('termine').reverse(), ...cat.courses.filter(c => etatDe(c) === 'record')];
  const ligne = c => { const e = etatDe(c), r = c.releves?.at(-1), rb = c.depart && rebours(c.depart); return html`<li><a href="#/voile/course/${c.id}"><span class="c-quand">${e === 'avenir' ? html`<b>${rb.gros}</b> ${rb.unite}` : e === 'encours' ? html`<b class="vif">En course</b>` : e === 'record' ? html`<b class="mot">Record</b>` : html`<b class="mot">Finie</b>`}</span><span class="c-nom"><b>${c.nom}</b><small>${c.type}</small></span><span class="c-det">${e === 'encours' && r ? html`${r.leader} en tête<small>relevé du ${jourCourt(r.date)}</small>` : html`${c.depart ? `${c.departAConfirmer ? 'vers le ' : ''}${jourAn(c.depart)}` : 'Sans date'}<small>${c.arrivee && c.arrivee !== c.lieu ? `${c.lieu} vers ${c.arrivee}` : c.lieu || ''}</small>`}</span></a>${boutonFavori('course', c.id, c.nom)}</li>`; };
  zone.innerHTML = html`
    <header class="entete"><h1>Voile</h1><p>Les grandes courses, du départ à l'arrivée, avec le suivi officiel de chacune.</p><nav class="sous-nav"><a href="#/voile" aria-current="page">Courses</a><a href="#/voile/skippers">Skippers</a><button class="lien" id="ajout">${icone('plus', 18)} Ajouter une course</button></nav></header>${volets(zone, [[1, 'Courses'], [2, 'Terminées'], [3, 'Actus'], ['#/voile/skippers', 'Skippers']])}
    <form id="f-course" class="formulaire" hidden><h2>Ajouter une course</h2><div class="champs">
      <label class="champ"><span>Nom de la course</span><input name="nom" required maxlength="80"></label>
      <label class="champ"><span>Date de départ</span><input name="depart" type="date"></label>
      <label class="champ"><span>Date de fin prévue</span><input name="fin" type="date"></label>
      <label class="champ"><span>Port de départ</span><input name="lieu" maxlength="60"></label>
      <label class="champ"><span>Port d'arrivée</span><input name="arrivee" maxlength="60"></label>
      <label class="champ"><span>Adresse du suivi officiel</span><input name="suivi" type="url" placeholder="https://"></label></div>
      <p class="form-act"><button class="bt">Enregistrer la course</button><button type="button" class="bt discret" id="annuler">Annuler</button></p></form>
    ${live.length ? html`<section data-v="1"><h2>En course</h2><ul class="courses">${live.map(ligne)}</ul></section>` : ''}
    <section data-v="1"><h2>À venir</h2><ul class="courses">${av.map(ligne)}</ul><p class="tel-seul"><button class="bt discret" data-ajout-tel>${icone('plus', 18)} Ajouter une course</button></p></section>
    <section data-v="2"><h2>Terminées et records</h2><ul class="courses">${fin.map(ligne)}</ul></section>
    <section data-v="3"><header class="tete"><h2>Actualités</h2></header><div id="v-actus">${chargement()}</div></section>`;
  const f = $('#f-course', zone), montrer = v => { f.hidden = !v; if (v) f.nom.focus(); };
  $('[data-ajout-tel]', zone).onclick = () => montrer(true);
  $('#ajout', zone).onclick = () => montrer(f.hidden); $('#annuler', zone).onclick = () => montrer(false);
  f.onsubmit = e => { e.preventDefault(); const d = Object.fromEntries(new FormData(f)), c = { id: `perso-${slug(d.nom)}`, perso: true, nom: d.nom.trim(), court: d.nom.trim(), type: 'Course ajoutée par toi', depart: d.depart || null, finEstimee: d.fin || undefined, lieu: d.lieu, arrivee: d.arrivee, suivi: lienSur(d.suivi) && d.suivi ? d.suivi : '', site: d.suivi, libelleSuivi: 'Suivi officiel', motsCles: [d.nom.trim()], resume: '' }; enregistrer(p => { p.perso.courses = [...p.perso.courses.filter(x => x.id !== c.id), c]; if (!p.favoris.course.includes(c.id)) p.favoris.course.push(c.id); }); message('Course ajoutée'); location.hash = `#/voile/course/${c.id}`; };
  blocActus($('#v-actus', zone), a => a.univers === 'voile');
}

/** Liste d'actualités avec filtre par rubrique. */
export async function blocActus(zone, garde, { n = telephone() ? 7 : 12, videTitre = 'Aucune actualité récente', filtres = true } = {}) {
  let type = '';
  try {
    const { articles, genere, selection } = await actus(), tous = articles.filter(garde);
    const dessiner = () => {
      const l = tous.filter(a => !type || categorie(a) === type).slice(0, n), dispo = CATEGORIES.filter(c => tous.some(a => categorie(a) === c[0]));
      zone.innerHTML = tous.length ? html`${filtres && dispo.length > 1 ? html`<div class="onglets" role="group" aria-label="Filtrer">${[['', 'Tout'], ...dispo].map(c => html`<button data-type="${c[0]}" aria-pressed="${type === c[0]}">${c[1]}</button>`)}</div>` : ''}<ul class="actus deux">${l.map(a => ligneActu(a))}</ul><p class="tel-seul"><a href="#/actus">Toutes les actualités</a></p>${provenance({ nom: selection ? "flux des médias cités, copie livrée avec l'application" : 'flux des médias cités', date: genere })}` : vide(videTitre, 'Les prochaines apparaîtront ici dès leur publication dans les médias suivis.');
    };
    zone.addEventListener('click', e => { const b = e.target.closest('[data-type]'); if (b) { type = b.dataset.type; dessiner(); } });
    dessiner();
  } catch (e) { zone.innerHTML = panne('Actualités', e); }
}

/* ---------- Fiche d'une course ---------- */
async function vueCourse(zone, id) {
  const cat = await catalogue(), c = cat.courses.find(x => x.id === id);
  if (!c) { zone.innerHTML = html`<h1>Course introuvable</h1><p><a href="#/voile">Revenir aux courses</a></p>`; return; }
  noterSuivi('course', c.id, c.nom);
  const e = etatDe(c), rb = e === 'avenir' && rebours(c.depart), r = c.releves?.at(-1), jours = e === 'encours' && Math.floor((Date.now() - versDate(c.depart)) / JOUR);
  zone.innerHTML = html`
    <a class="retour" href="#/voile">${icone('retour', 18)} Voile</a>
    <header class="entete course"><div><h1>${c.nom}</h1><p class="type">${c.type}</p></div>${boutonFavori('course', c.id, c.nom)}</header>
    <div class="etat-course ${e}">
      <div>${e === 'avenir' ? html`<p class="gros">${rb.gros} <small>${rb.unite}</small></p><p>Départ ${c.departAConfirmer ? 'probable ' : ''}${aHeure(c.depart) ? `le ${jourAn(c.depart)} à ${heureMin(c.depart)}, heure de cet appareil` : `le ${jourAn(c.depart)}`}</p>` : e === 'encours' ? html`<p class="gros">${jours < 1 ? 'Jour 1' : `Jour ${jours + 1}`}</p><p>En course depuis le ${jourAn(c.depart)}</p>` : e === 'record' ? html`<p class="gros">Record</p><p>Sans date fixe : les équipages partent quand la météo le permet</p>` : html`<p class="gros">Terminée</p><p>Partie le ${jourAn(c.depart)}</p>`}</div>
      <div class="etat-act">${c.suivi ? lienSortant(c.suivi, c.libelleSuivi || 'Suivi officiel', 'bt clair') : ''}${e === 'avenir' ? html`<button class="bt contour" id="agenda">${icone('calendrier', 18)} Ajouter à mon agenda</button>` : ''}</div>
    </div>
    ${volets(zone, [[1, 'Résumé'], (c.route || c.relecture || (e !== 'termine' && c.etapes?.length)) && [2, c.relecture ? 'Relecture' : 'Carte'], (c.engages || c.resultats || c.wiki) && [3, 'Classement'], [4, 'Actus']])}
    ${c.resume ? html`<p class="chapeau" data-v="1">${c.resume}</p>` : ''}
    ${r ? html`<section data-v="1"><h2>Dernier relevé</h2><p class="date-releve">${jourAn(r.date)}, ${ilYa(r.date)}. Ce n'est pas une position en direct.</p>
      <dl class="chiffres">${chiffre(r.leader, '', 'En tête', r.bateau)}${chiffre(milles(r.restant, P.unites.mer), '', "Reste jusqu'à l'arrivée")}${chiffre(milles(r.parcouru, P.unites.mer), '', 'Déjà parcourus')}${r.ecart ? chiffre(milles(r.ecart, P.unites.mer), '', `Avance sur ${r.second}`) : ''}</dl>
      <div class="jauge" role="img" aria-label="${Math.round(r.parcouru / (r.parcouru + r.restant) * 100)} % du parcours"><i style="width:${r.parcouru / (r.parcouru + r.restant) * 100}%"></i></div>
      <p>${r.texte}</p>${provenance({ nom: r.source, url: r.url, date: r.date, verbe: 'relevé', note: r.source2 })}</section>` : ''}
    <section id="s-carte" data-v="2"><h2>Carte</h2><div id="carte" class="carte"></div><div id="sous-carte"></div></section>
    ${e !== 'termine' && c.etapes?.length ? html`<section data-v="2"><h2>État de la mer</h2><div id="mer">${chargement('Lecture du vent et des vagues')}</div></section>` : ''}
    ${c.manches ? html`<section data-v="1"><h2>Programme</h2><ol class="manches">${c.manches.map(m => html`<li class="${versDate(m[0]) < Date.now() ? 'passe' : ''}"><time>${jourAn(m[0])}</time><b>${/Cup|Coupe|Match/.test(m[1]) ? `${m[1]}, ${m[2]}` : `${m[1]} vers ${m[2]}`}</b>${m[3] ? html`<span>${m[3]}</span>` : ''}</li>`)}</ol></section>` : ''}
    ${c.engages ? html`<section data-v="3"><h2>Engagés</h2>${c.noteEngages ? html`<p>${c.noteEngages}</p>` : ''}<ul class="gens large">${c.engages.map(x => html`<li>${x.skipper ? html`<a href="#/voile/skipper/${x.skipper}">` : brut('<div>')}${portrait(x.nom, null, 56)}<b>${x.nom}</b><small>${[x.bateau, x.pays].filter(Boolean).join(', ')}</small>${x.skipper ? brut('</a>') : brut('</div>')}</li>`)}</ul></section>` : ''}
    ${c.resultats ? html`<section data-v="3"><h2>${c.resultats.titre}</h2><div class="defile"><table><thead><tr><th>${/^\d/.test(c.resultats.lignes[0][0]) ? 'Rang' : 'Classe'}</th><th>Skipper</th><th>Bateau</th><th>Temps ou écart</th></tr></thead><tbody>${c.resultats.lignes.map(l => html`<tr>${l.map((x, i) => html`<td>${i === 1 ? html`<b>${x}</b>` : x}</td>`)}</tr>`)}</tbody></table></div>${provenance({ nom: c.resultats.source.n, url: c.resultats.source.u, note: c.resultats.note })}</section>` : ''}
    ${c.faits ? html`<section data-v="1"><h2>À savoir</h2><ul class="faits">${c.faits.map(f => html`<li>${f.t} <a href="${f.u}" target="_blank" rel="noopener">${f.s}</a></li>`)}</ul></section>` : ''}
    ${c.wiki ? html`<section data-v="3"><h2>Classement détaillé</h2><div id="wiki"></div></section>` : ''}
    <section data-v="4"><h2>Actualités</h2><div id="c-actus">${chargement()}</div></section>
    <p class="pied-fiche" data-v="1">${c.site ? lienSortant(c.site, 'Site officiel', 'bt discret') : ''}${c.source ? html`<span>Dates et parcours : <a href="${c.source.u}" target="_blank" rel="noopener">${c.source.n}</a>, vérifiés le ${jourAn(cat.verifie)}.</span>` : ''}${c.perso ? html`<button class="bt discret" id="suppr">Supprimer cette course</button>` : ''}</p>`;
  $('#agenda', zone)?.addEventListener('click', () => { telechargerAgenda([{ id: c.id, nom: c.nom, debut: c.depart, fin: c.depart, detail: `${c.lieu || ''}${c.arrivee ? ' vers ' + c.arrivee : ''}. Suivi : ${c.suivi || ''}`, aConfirmer: c.departAConfirmer }], c.id); message('Rappel prêt : ouvre le fichier pour l\'ajouter'); });
  $('#suppr', zone)?.addEventListener('click', () => { enregistrer(p => { p.perso.courses = p.perso.courses.filter(x => x.id !== c.id); p.favoris.course = p.favoris.course.filter(x => x !== c.id); }); location.hash = '#/voile'; });
  if (c.engages) chargerPortraits(zone, c.engages.filter(x => x.skipper).map(x => cat.skippers.find(s => s.id === x.skipper)).filter(Boolean));
  if (c.wiki) lecteurWiki($('#wiki', zone), c.wiki, [/^classement/, /resultat/, /^(concurrents|participants|engages|inscrits|equipages|bateaux)/, /palmares/, /abandon/, /^parcours/, /^(deroulement|recit|course)/, /record/, /^presentation/]);
  blocActus($('#c-actus', zone), a => filtrer([a], c.motsCles).length, { filtres: true });
  const fin = c.route || c.relecture ? await carteCourse(zone, c).catch(err => { $('#s-carte', zone).innerHTML = panne('Carte', err); }) : ($('#s-carte', zone).remove(), null);
  return fin;
}

async function carteCourse(zone, c) {
  const [m, pos] = await Promise.all([carteMarine($('#carte', zone)), positions(c).catch(() => null)]); if (!m) return;
  const { l, c: carte } = m, sc = $('#sous-carte', zone), dans = [];
  if (c.route?.length > 1) {
    const r = derouler(c.route);
    l.polyline(lisser(r), { color: jeton('--route'), weight: 2, dashArray: '2 7', lineCap: 'round' }).addTo(carte);
    dans.push(...r);
  }
  const repere = (la, lo) => { const ref = c.route?.length > 1 ? derouler(c.route) : null; if (!ref) return [la, lo]; let b = [la, lo], d = 1e9; for (const k of [-360, 0, 360]) for (const p of ref) { const q = Math.hypot(p[0] - la, p[1] - lo - k); if (q < d) { d = q; b = [la, lo + k]; } } return b; };
  for (const [n, la, lo] of c.etapes || []) { const p = repere(la, lo); dans.push(p); l.circleMarker(p, { radius: 5, color: jeton('--carte-point'), weight: 2, fillColor: '#fff', fillOpacity: 1 }).bindTooltip(n, { permanent: innerWidth > 700 || (c.etapes.length < 5), direction: 'top', className: 'etiquette' }).addTo(carte); }
  const cadrer = p => p.length > 1 ? carte.fitBounds(l.latLngBounds(p), { padding: [26, 26] }) : carte.setView(p[0] || [20, 0], 5);
  cadrer(dans);
  let arret;
  if (pos?.bateaux?.length) arret = lecteurPositions(sc, m, pos, c, cadrer);
  else sc.innerHTML = html`<p class="prov"><span>Le trait montre la route habituelle, à titre indicatif. ${etatDe(c) === 'encours' ? "L'organisateur ne publie pas ses positions sous une forme réutilisable : elles sont à lire sur son suivi officiel." : etatDe(c) === 'avenir' ? 'Les bateaux apparaîtront ici si l\'organisateur publie ses positions sous une forme réutilisable.' : ''}</span></p>${etatDe(c) === 'encours' && c.suivi ? lienSortant(c.suivi, 'Voir les positions officielles') : ''}`;
  if ($('#mer', zone)) mer(c.etapes.map(p => [p[1], p[2]])).then(x => {
    if (!$('#mer', zone)?.isConnected) return;
    x.points.forEach((p, i) => { if (p.vent == null) return; const q = repere(p.la, p.lo); l.marker(q, { interactive: false, icon: l.divIcon({ className: 'vent-carte', html: String(fleche(p.dir, 26)), iconSize: [26, 26], iconAnchor: [13, -6] }) }).addTo(carte); });
    $('#mer', zone).innerHTML = html`<div class="defile"><table><thead><tr><th>Lieu</th><th>Vent (nœuds)</th><th>Rafales</th><th>Vagues</th><th>Période</th></tr></thead><tbody>${x.points.map((p, i) => html`<tr><td><b>${c.etapes[i][0]}</b></td><td>${fleche(p.dir)} ${vent(p.vent, 'nds', false)} ${cardinal(p.dir)}</td><td>${vent(p.raf, 'nds', false)}</td><td>${p.vague == null ? 'Près de la côte' : nombre(p.vague, 1) + ' m'}</td><td>${p.periode == null ? '–' : nombre(p.periode) + ' s'}</td></tr>`)}</tbody></table></div>${provenance({ nom: 'Open-Meteo et Open-Meteo Marine', url: 'https://open-meteo.com/en/docs/marine-weather-api', recu: x.recu, perime: x.perime, note: 'Valeurs de modèle aux points de passage, pas à la position des bateaux' })}`;
  }).catch(e => { const z = $('#mer', zone); if (z) z.innerHTML = panne('État de la mer', e); });
  const ob = new MutationObserver(() => { m.poser(); }); ob.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => { arret?.(); ob.disconnect(); carte.remove(); };
}

/**
 * Positions réelles sur la carte : trajectoires, classement, vitesse, cap, écart, progression.
 * pos = { titre, source, url, date, direct, distance, bateaux:[{ nom, bateau, pays, abandon, points:[[t, lat, lon, restant, vitesse, cap, parcouru]] }] }
 */
const jours = ms => { const h = Math.floor(ms / 36e5), j = Math.floor(h / 24); return j ? `${j} j ${h % 24} h` : `${h} h ${String(Math.floor(ms / 6e4) % 60).padStart(2, '0')}`; };
function lecteurPositions(zone, { l, c: carte }, pos, course, cadrer) {
  const B = pos.bateaux.filter(b => b.points?.length), temps = [...new Set(B.flatMap(b => b.points.map(p => p[0])))].sort((a, b) => a - b);
  let i = pos.direct ? temps.length - 1 : 0, jeu = null, vus = new Set(B.slice(0, 3).map(b => b.nom)), traits = [], tous = false;
  const loin = B.some(b => b.points.some(p => p[6] != null)), TEINTES = ['s1', 's2', 's3'], teinte = b => { const k = [...vus].indexOf(b.nom); return k >= 0 && k < 3 ? TEINTES[k] : null; };
  for (const b of B) b.route = derouler(b.points.map(p => [p[1], p[2]]));
  zone.innerHTML = html`
    <p class="statut-pos ${pos.direct ? 'direct' : ''}">${pos.direct ? html`<b>Positions officielles</b> du ${dateHeure(pos.date)}, ${ilYa(pos.date)}.${pos.perime || Date.now() - versDate(pos.date) > 12 * 36e5 ? ' Cette donnée est ancienne : regarde le suivi officiel.' : ''}` : html`<b>${pos.titre}</b> : positions réelles de l'édition passée, à rejouer. Ce n'est pas du direct.`}</p>
    <div class="lecture"><button class="rond plein" id="jouer" aria-label="Lire la course">${icone('jouer')}</button><input type="range" id="temps" min="0" max="${temps.length - 1}" value="${i}" aria-label="Moment de la course"><output id="moment"></output></div>
    <div id="rang"></div>
    <div class="prog"><h3>Distance restante</h3><div id="g-restant"></div></div>
    ${provenance({ nom: pos.source, url: pos.url, date: pos.direct ? pos.date : null, note: pos.note })}`;
  const etat = t => B.map(b => { let k = -1; for (let j = 0; j < b.points.length && b.points[j][0] <= t; j++) k = j; const p = b.points[Math.max(0, k)]; return { b, k, p, sorti: b.points.at(-1)[0] < t - 2 * JOUR && b.abandon }; }).sort((x, y) => (x.sorti || 0) - (y.sorti || 0) || (x.p[3] ?? 1e9) - (y.p[3] ?? 1e9) || x.p[0] - y.p[0]);
  const dessiner = () => {
    const t = temps[i], cl = etat(t), tete = cl[0];
    traits.forEach(x => x.remove()); traits = [];
    for (const { b, k, sorti } of [...cl].reverse()) {
      if (k < 0) continue; const s = teinte(b), col = s ? jeton(`--${s}`) : jeton('--discret');
      if (s) traits.push(l.polyline(b.route.slice(0, k + 1), { color: col, weight: 2.2, opacity: .95, interactive: false }).addTo(carte));
      if (!sorti) traits.push(l.circleMarker(b.route[k], { radius: s ? 6 : 3.5, color: jeton('--carte-mer'), weight: s ? 2 : 1, fillColor: col, fillOpacity: 1 }).bindTooltip(`${b.nom}, ${b.bateau || ''}`, { className: 'etiquette' }).addTo(carte));
    }
    $('#moment', zone).textContent = pos.direct ? dateHeure(t) : `${jourAn(t)}, ${heureMin(t)}`; $('#temps', zone).value = i;
    const n = tous ? cl.length : 10;
    $('#rang', zone).innerHTML = html`<div class="defile"><table class="rang"><thead><tr><th>Rang</th><th>Skipper</th><th>Reste</th><th>Écart</th>${loin ? html`<th>Parcouru</th>` : ''}<th>Vitesse</th><th>Cap</th><th>Position</th></tr></thead><tbody>${cl.slice(0, n).map(({ b, p, sorti }, k) => html`<tr class="${sorti ? 'sorti' : ''}"><td>${sorti ? 'Abandon' : k + 1}</td><td><button class="choix" data-b="${b.nom}" aria-pressed="${vus.has(b.nom)}"><i class="${teinte(b) || ''}"></i><span><b>${b.nom}</b><small>${b.bateau || ''}</small></span></button></td><td>${p[3] === 0 ? 'Arrivé' : milles(p[3], P.unites.mer)}</td><td>${k && !sorti ? (p[3] === 0 ? `+ ${jours(p[0] - tete.p[0])}` : milles(p[3] - tete.p[3], P.unites.mer)) : ''}</td>${loin ? html`<td>${p[6] != null ? milles(p[6], P.unites.mer) : '–'}</td>` : ''}<td>${p[4] != null ? `${nombre(p[4], 1)} nds` : '–'}</td><td>${p[5] != null ? `${Math.round(p[5])}° ${cardinal(p[5])}` : '–'}</td><td class="posi">${position(p[1], p[2])}</td></tr>`)}</tbody></table></div><p class="form-act">${B.length > 10 ? html`<button class="bt discret" id="tous">${tous ? 'Voir les 10 premiers' : `Voir les ${B.length} bateaux`}</button>` : ''}<span class="aide">Touche un nom pour suivre sa trajectoire (3 au maximum).</span></p>`;
  };
  let stopG; const graphe = () => { stopG?.(); stopG = courbes($('#g-restant', zone), { series: B.filter(b => vus.has(b.nom)).map(b => ({ nom: b.nom, classe: teinte(b), points: b.points.map(p => [p[0], P.unites.mer === 'km' ? p[3] * 1.852 : p[3]]) })), x: (t, long) => long ? dateHeure(t) : jourCourt(t).replace(/^\S+ /, ''), unite: P.unites.mer === 'km' ? 'km' : 'milles', hauteur: 240, libelle: 'Distance restante au fil de la course' }); };
  const jouer = on => { clearInterval(jeu); jeu = null; if (on) { if (i >= temps.length - 1) i = 0; jeu = setInterval(() => { i = Math.min(temps.length - 1, i + Math.max(1, Math.round(temps.length / 260))); dessiner(); if (i >= temps.length - 1) jouer(false); }, 110); } const b = $('#jouer', zone); if (b) { b.innerHTML = icone(jeu ? 'pause' : 'jouer'); b.setAttribute('aria-label', jeu ? 'Mettre en pause' : 'Lire la course'); } };
  zone.addEventListener('click', e => {
    if (e.target.closest('#jouer')) return jouer(!jeu);
    if (e.target.closest('#tous')) { tous = !tous; return dessiner(); }
    const b = e.target.closest('[data-b]'); if (b) { const n = b.dataset.b; if (vus.has(n)) vus.delete(n); else { if (vus.size > 2) vus.delete([...vus][0]); vus.add(n); } dessiner(); graphe(); }
  });
  $('#temps', zone).addEventListener('input', e => { jouer(false); i = +e.target.value; dessiner(); });
  if (!pos.direct) i = Math.floor(temps.length * .55);
  dessiner(); graphe(); cadrer(B.slice(0, 3).flatMap(b => b.route));
  return () => { clearInterval(jeu); stopG?.(); };
}

/* ---------- Skippers ---------- */
async function vueSkippers(zone) {
  const cat = await catalogue();
  zone.innerHTML = html`<header class="entete"><h1>Skippers</h1><p>Touche l'étoile pour suivre un marin : ses nouvelles remonteront sur l'accueil et dans les alertes.</p><nav class="sous-nav"><a href="#/voile">Courses</a><a href="#/voile/skippers" aria-current="page">Skippers</a></nav></header>
    ${formRecherche('skipper', 'Chercher un autre marin')}
    <ul class="gens grille">${cat.skippers.map(s => html`<li><a href="#/voile/skipper/${s.id}">${portrait(s.nom, null, 96)}<b>${s.nom}</b><small>${s.bateau || ''}</small></a>${boutonFavori('skipper', s.id, s.nom)}</li>`)}</ul>`;
  chargerPortraits(zone, cat.skippers); brancherRecherche(zone, 'skipper');
}
export const formRecherche = (type, texte) => html`<form class="ajout-personne" data-ajout="${type}"><label class="champ"><span>${texte}</span><input name="q" type="search" required minlength="3" placeholder="Prénom et nom"></label><button class="bt">Chercher</button><div class="res"></div></form>`;
export function brancherRecherche(zone, type) {
  const f = $('[data-ajout]', zone), cle = type === 'skipper' ? 'skippers' : 'coureurs', chemin = type === 'skipper' ? '#/voile/skipper/' : '#/velo/coureur/';
  f.onsubmit = async e => { e.preventDefault(); const z = $('.res', f); z.innerHTML = chargement('Recherche sur Wikipédia'); try { const l = await chercher(f.q.value); z.innerHTML = l.length ? html`<ul class="propositions">${l.map(p => html`<li>${portrait(p.titre, p.photo, 44)}<span><b>${p.titre}</b><small>${p.desc || ''}</small></span><button type="button" class="bt discret" data-titre="${p.titre}">Ajouter</button></li>`)}</ul>` : vide('Personne à ce nom', 'Vérifie l\'orthographe ou essaie le nom seul.'); } catch (err) { z.innerHTML = panne('Recherche', err); } };
  f.addEventListener('click', async e => { const b = e.target.closest('[data-titre]'); if (!b) return; const nom = b.dataset.titre.replace(/ \(.*\)$/, ''), cat = await catalogue(), deja = cat[cle].find(x => sansAccent(x.nom) === sansAccent(nom)), id = deja?.id || slug(nom); enregistrer(p => { if (!deja) p.perso[cle].push({ id, nom, wiki: b.dataset.titre, faits: [], courses: [], perso: true }); if (!p.favoris[type].includes(id)) p.favoris[type].push(id); }); message(`${nom} ajouté aux favoris`); location.hash = chemin + id; });
}

/** Fiche commune aux skippers et aux coureurs. */
export async function fichePersonne(zone, g, { type, retour, infos = [], motifs, avant = '' }) {
  noterSuivi(type, g.id, g.nom);
  zone.innerHTML = html`<a class="retour" href="${retour[0]}">${icone('retour', 18)} ${retour[1]}</a>
    <header class="fiche"><div id="photo">${portrait(g.nom, null, 168)}</div><div><h1>${g.nom}</h1><p id="desc" class="type"></p><dl class="identite" id="ident">${infos.map(x => html`<div><dt>${x[0]}</dt><dd>${x[1]}</dd></div>`)}</dl></div>${boutonFavori(type, g.id, g.nom)}</header>
    ${volets(zone, [[1, 'Profil'], [2, 'Palmarès'], [3, 'Actus']])}
    ${g.faits?.length ? html`<section data-v="1"><h2>L'essentiel</h2><ul class="faits">${g.faits.map(f => html`<li>${f.t} <a href="${f.u}" target="_blank" rel="noopener">${f.s}</a></li>`)}</ul></section>` : ''}
    <div data-v="1">${avant}</div>
    <section data-v="1"><h2>Biographie</h2><div id="bio">${chargement()}</div></section>
    <section data-v="2"><h2>Palmarès</h2><div id="palm">${chargement()}</div></section>
    <section data-v="3"><h2>Actualités</h2><div id="p-actus">${chargement()}</div></section>`;
  blocActus($('#p-actus', zone), a => filtrer([a], [g.nom]).length, { videTitre: `Rien de récent sur ${g.nom}` });
  if (!g.wiki) { $('#bio', zone).innerHTML = vide('Pas de biographie disponible'); $('#palm', zone).innerHTML = vide('Pas de palmarès disponible'); return; }
  try {
    const r = await resume(g.wiki); if (!zone.isConnected) return;
    if (!r) throw Object.assign(new Error('page à préciser'), { statut: 404 });
    if (r.photo) $('#photo', zone).innerHTML = html`<img class="photo" src="${r.photo}" alt="${g.nom}"><small class="credit"><a href="${r.url}" target="_blank" rel="noopener">Photo Wikimedia Commons</a></small>`;
    $('#desc', zone).textContent = r.desc || '';
    $('#bio', zone).innerHTML = html`<p class="bio">${r.texte}</p>${provenance({ nom: 'Wikipédia', url: r.url, date: r.maj, perime: r.perime, verbe: 'page modifiée' })}`;
    identite(r.qid).then(i => { const l = [i.pays && ['Pays', i.pays], i.age && ['Âge', `${i.age} ans`], i.equipe && !infos.some(x => x[0] === 'Équipe') && ['Équipe', i.equipe]].filter(Boolean); $('#ident', zone)?.insertAdjacentHTML('beforeend', l.map(x => html`<div><dt>${x[0]}</dt><dd>${x[1]}</dd></div>`).join('')); }).catch(() => { });
  } catch (e) { $('#bio', zone).innerHTML = e.statut === 404 ? vide('Pas encore de page Wikipédia en français', 'La biographie apparaîtra ici dès qu\'elle existera.') : panne('Biographie', e); }
  try {
    const p = await page(g.wiki), l = sectionsUtiles(p, motifs); if (!zone.isConnected) return;
    $('#palm', zone).innerHTML = l.length ? html`${l.slice(0, 8).map((s, i) => html`<details ${i ? '' : 'open'}><summary>${s.titre}</summary><div class="wiki-corps">${brut(s.html)}</div></details>`)}${provenance({ nom: `Wikipédia, « ${p.titre} »`, url: p.url, recu: p.recu, perime: p.perime, verbe: 'lue' })}` : vide('Pas de palmarès détaillé', 'La page Wikipédia n\'a pas de rubrique palmarès.', lienSortant(p.url, 'Ouvrir la page', 'bt discret'));
  } catch (e) { $('#palm', zone).innerHTML = e.statut === 404 ? vide('Pas de palmarès disponible') : panne('Palmarès', e); }
}
async function vueSkipper(zone, id) {
  const cat = await catalogue(), s = cat.skippers.find(x => x.id === id);
  if (!s) { zone.innerHTML = html`<h1>Skipper introuvable</h1><p><a href="#/voile/skippers">Revenir aux skippers</a></p>`; return; }
  const cs = (s.courses || []).map(i => cat.courses.find(c => c.id === i)).filter(Boolean), live = cs.find(c => etatDe(c) === 'encours'), r = live?.releves?.at(-1);
  const pos = live ? await positions(live).catch(() => null) : null, b = pos?.direct && [...pos.bateaux].map(x => ({ x, p: x.points.at(-1) })).sort((m, n) => m.p[3] - n.p[3]), k = b ? b.findIndex(x => sansAccent(x.x.nom) === sansAccent(s.nom)) : -1;
  await fichePersonne(zone, s, {
    type: 'skipper', retour: ['#/voile/skippers', 'Skippers'], infos: s.bateau ? [['Bateau', s.bateau]] : [], motifs: [/palmares/, /resultat/, /record/, /course/, /carriere/, /biographie|parcours/],
    avant: html`${live ? html`<section class="en-mer"><h2>En course : ${live.nom}</h2><p>${k >= 0 ? `${k + 1}${k ? 'e' : 'er'}, à ${milles(b[k].p[3], P.unites.mer)} de l'arrivée (${dateHeure(pos.date)}).` : r && sansAccent(r.leader) === sansAccent(s.nom) ? `En tête au relevé du ${jourAn(r.date)}, avec ${milles(r.restant, P.unites.mer)} à courir.` : 'Position à lire sur le suivi officiel.'}</p><a class="bt" href="#/voile/course/${live.id}">Suivre la course</a></section>` : ''}${cs.length ? html`<section><h2>Ses courses</h2><ul class="puces">${cs.map(c => html`<li><a href="#/voile/course/${c.id}"><b>${c.nom}</b> ${etatDe(c) === 'avenir' ? jourRelatif(c.depart) : etatDe(c) === 'encours' ? 'en course' : ''}</a></li>`)}</ul></section>` : ''}`
  });
  if (s.perso) zone.insertAdjacentHTML('beforeend', html`<p><button class="bt discret" id="oter">Retirer cette fiche</button></p>`), $('#oter', zone).onclick = () => { enregistrer(p => { p.perso.skippers = p.perso.skippers.filter(x => x.id !== s.id); p.favoris.skipper = p.favoris.skipper.filter(x => x !== s.id); }); location.hash = '#/voile/skippers'; };
}
export { $$ };
