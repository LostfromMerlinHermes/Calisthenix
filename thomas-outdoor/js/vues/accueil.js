// Page d'accueil : le centre de contrôle.
import { $, $$, html, rebours, jourAn, jourCourt, heureMin, aHeure, versDate, JOUR, cleJour, plage, vent, cardinal, jourRelatif, ilYa, milles, dateHeure, duNom, deLieu, aLieu } from '../util.js';
import { P } from '../reglages.js';
import { icone, fleche, provenance, chargement, vide, panne, ligneActu, portrait, chargerPortraits } from '../composants.js';
import { catalogue, etatDe, parDate, agenda } from '../sources/catalogue.js';
import { actus, filtrer, categorie, nomCategorie } from '../sources/actus.js';
import { sitesFavoris } from '../sources/sites.js';
import { previsions, lecture, creneaux, ciel } from '../sources/meteo.js';
import { globe } from '../cartes.js';

export async function accueil(zone) {
  const cat = await catalogue(), ag = await agenda();
  const live = cat.courses.filter(c => etatDe(c) === 'encours').sort(parDate), avenir = cat.courses.filter(c => etatDe(c) === 'avenir').sort(parDate);
  const une = [...live, ...avenir].slice(0, 5);
  zone.innerHTML = html`
    <section class="hero" aria-label="Grandes courses">
      <canvas id="globe" aria-label="Globe : route de la course choisie. Fais glisser pour tourner." role="img"></canvas>
      <div class="hero-texte">
        <h1 data-titre="Accueil">Bonjour ${P.prenom}</h1>
        <div id="une"></div>
        <div class="une-liste" role="tablist" aria-label="Choisir une course">${une.map((c, i) => html`<button role="tab" data-une="${i}"><b>${c.court}</b><span>${etatDe(c) === 'encours' ? 'En course' : jourRelatif(c.depart)}</span></button>`)}</div>
      </div>
    </section>
    <section class="resume" aria-labelledby="t-resume"><h2 id="t-resume">À retenir aujourd'hui</h2><div class="trois"><article id="r-voile"></article><article id="r-parapente"></article><article id="r-velo"></article></div></section>
    <section class="deux-tiers">
      <div><header class="tete"><h2>Météo de tes sites</h2><a href="#/parapente/comparer">Comparer</a></header><div id="b-meteo">${chargement('Lecture des prévisions')}</div></div>
      <div><header class="tete"><h2>Prochains rendez-vous</h2><a href="#/calendrier">Calendrier</a></header><ol class="agenda-court">${ag.filter(e => e.etat === 'avenir' && (e.majeur || e.manche)).slice(0, 7).map(e => html`<li><a href="${e.lien}"><time>${jourCourt(e.debut)}</time><span><b>${e.nom}</b>${e.detail ? html`<small>${e.detail}</small>` : ''}</span><em>${jourRelatif(e.debut)}</em></a></li>`)}</ol></div>
    </section>
    <section><header class="tete"><h2>Mes favoris</h2><a href="#/favoris">Tout voir</a></header><div id="b-favoris"></div></section>
    <section><header class="tete"><h2>Actualités</h2><a href="#/actus">Toutes les actualités</a></header><div id="b-actus">${chargement('Lecture des actualités')}</div></section>`;

  /* La une et le globe */
  let choisi = 0, g;
  const uneMontre = () => {
    const c = une[choisi]; if (!c) return; const e = etatDe(c), r = c.releves?.at(-1), rb = rebours(c.depart), seul = c.engages?.length === 1 && c.engages[0];
    $$('[data-une]', zone).forEach((b, i) => b.setAttribute('aria-selected', i === choisi));
    $('#une', zone).innerHTML = e === 'encours'
      ? html`<p class="gros">${r ? r.leader : seul ? seul.nom : c.court}</p><p class="sous">${r ? html`En tête ${duNom(c.nom)} au relevé du ${jourAn(r.date)}${r.ecart ? html`, avec environ ${milles(r.ecart, P.unites.mer)} d'avance` : ''}. ${milles(r.restant, P.unites.mer)} restaient à courir.` : html`${seul ? `${c.type}, en mer` : `${c.nom} : la flotte est en mer`} depuis le ${jourAn(c.depart)}. ${seul && c.faits?.[0] ? c.faits[0].t : 'Positions sur le suivi officiel.'}`}</p><p class="hero-act"><a class="bt clair" href="#/voile/course/${c.id}">Suivre la course</a></p>`
      : html`<p class="gros">${rb.gros}${rb.unite ? html` <small>${rb.unite}</small>` : ''}</p><p class="sous">avant le départ ${c.departAConfirmer ? 'probable ' : ''}${duNom(c.nom)}, ${aHeure(c.depart) ? dateHeure(c.depart) : jourAn(c.depart)}, ${c.arrivee && c.arrivee !== c.lieu ? `${deLieu(c.lieu)} ${aLieu(c.arrivee)}` : c.lieu ? aLieu(c.lieu) : ''}.</p><p class="hero-act"><a class="bt clair" href="#/voile/course/${c.id}">Ouvrir la course</a></p>`;
    g?.montrer(c);
  };
  zone.addEventListener('click', e => { const b = e.target.closest('[data-une]'); if (b) { choisi = +b.dataset.une; uneMontre(); } });
  uneMontre();
  globe($('#globe', zone)).then(x => { g = x; g.montrer(une[choisi] || {}); }).catch(() => $('#globe', zone)?.remove());
  const horloge = setInterval(() => { if (etatDe(une[choisi]) === 'avenir') { const r = rebours(une[choisi].depart), p = $('#une .gros', zone); if (r && p) p.innerHTML = html`${r.gros}${r.unite ? html` <small>${r.unite}</small>` : ''}`; } }, 20e3);

  /* Résumé du jour */
  const ac = actus();
  const phraseVoile = async () => {
    const { articles } = await ac, l = articles.filter(a => a.univers === 'voile'), c = live[0], p = avenir[0], r = c?.releves?.at(-1);
    $('#r-voile', zone).innerHTML = html`<h3>${icone('voile', 26)} Voile</h3><ul>${c ? html`<li><a href="#/voile/course/${c.id}">${r ? `${r.leader} mène la ${c.court}` : `${c.nom} est en cours`}</a>${r ? html`<small>Relevé du ${jourAn(r.date)}</small>` : ''}</li>` : ''}${p ? html`<li><a href="#/voile/course/${p.id}">${p.court} : départ ${jourRelatif(p.depart)}${aHeure(p.depart) && versDate(p.depart) - Date.now() < 3 * JOUR ? ` à ${heureMin(p.depart)}` : ''}</a></li>` : ''}${l[0] ? html`<li><a href="${l[0].url}" target="_blank" rel="noopener">${l[0].titre}</a><small>${l[0].source}, ${ilYa(l[0].date)}</small></li>` : ''}</ul>`;
  };
  const phraseVelo = async () => {
    const { articles } = await ac, l = articles.filter(a => a.univers === 'cyclisme'), en = cat.epreuves.filter(e => etatDe(e) === 'encours'), pr = cat.epreuves.filter(e => etatDe(e) === 'avenir').sort(parDate), gr = pr.find(e => e.majeur && e.id !== pr[0]?.id), auj = cat.epreuves.flatMap(e => (e.etapes || []).filter(s => s[1] === cleJour(Date.now())).map(s => ({ e, s })))[0];
    $('#r-velo', zone).innerHTML = html`<h3>${icone('velo', 26)} Cyclisme</h3><ul>${auj ? html`<li><a href="#/velo/epreuve/${auj.e.id}">Étape ${auj.s[0]} aujourd'hui, ${auj.s[2]} vers ${auj.s[3]}</a></li>` : ''}${en.slice(0, 2).map(e => html`<li><a href="#/velo/epreuve/${e.id}">${e.nom} est en cours</a><small>${plage(e.debut, e.fin)}</small></li>`)}${pr[0] ? html`<li><a href="#/velo/epreuve/${pr[0].id}">${en.length ? 'Ensuite' : 'Prochaine course'} : ${pr[0].nom}, ${jourRelatif(pr[0].debut)}</a></li>` : ''}${l[0] ? html`<li><a href="${l[0].url}" target="_blank" rel="noopener">${l[0].titre}</a><small>${l[0].source}, ${ilYa(l[0].date)}</small></li>` : gr ? html`<li><a href="#/velo/epreuve/${gr.id}">${gr.nom}, ${jourRelatif(gr.debut)}</a></li>` : ''}</ul>`;
  };
  phraseVoile().catch(console.warn); phraseVelo().catch(console.warn);

  /* Météo des sites favoris : une ligne par site, 48 h en bandeau */
  const meteo = async () => {
    const l = await sitesFavoris().catch(() => []), b = $('#b-meteo', zone), rp = $('#r-parapente', zone), titre = html`<h3>${icone('parapente', 26)} Parapente</h3>`;
    if (!l.length) {
      b.innerHTML = vide('Aucun site favori pour le moment', 'Choisis tes décollages sur la carte. Leur vent, leurs rafales et leurs meilleures heures s\'afficheront ici.', html`<a class="bt" href="#/parapente">Choisir mes sites</a>`);
      rp.innerHTML = html`${titre}<ul><li><a href="#/parapente">Ajoute tes décollages favoris pour lire leurs conditions du jour</a></li></ul>`; return;
    }
    const res = await Promise.allSettled(l.slice(0, 6).map(s => previsions(s)));
    if (!zone.isConnected) return;
    if (res.every(r => r.status === 'rejected')) { b.innerHTML = panne('Prévisions', res[0].reason); rp.innerHTML = html`${titre}<ul><li>Prévisions indisponibles pour le moment.</li></ul>`; return; }
    const ok = l.map((s, i) => ({ s, p: res[i]?.value })).filter(x => x.p), t = Date.now();
    b.innerHTML = html`<ul class="sites-meteo">${ok.map(({ s, p }) => {
      const hs = p.heures.filter(h => h.t > t - 36e5).slice(0, 48), m = hs[0]; if (!m) return '';
      return html`<li><a href="#/parapente/site/${s.i}"><span class="sm-nom"><b>${s.n}</b><small>${ciel(m.weather_code)}, ${Math.round(m.temperature_2m)} °C</small></span><span class="sm-vent">${fleche(m.wind_direction_10m, 22)}<span><b>${vent(m.wind_speed_10m, P.unites.vent)}</b><small>rafales ${vent(m.wind_gusts_10m, P.unites.vent, false)}, ${cardinal(m.wind_direction_10m)}</small></span></span>${bandeau(hs, s, p.fuseau)}</a></li>`;
    })}</ul>${legendeNiveaux()}${provenance({ nom: 'Open-Meteo', url: 'https://open-meteo.com/', recu: ok[0].p.recu, perime: ok[0].p.perime, note: 'Prévision, pas une autorisation de voler' })}`;
    rp.innerHTML = html`${titre}<ul>${ok.slice(0, 3).map(({ s, p }) => {
      const j = [0, 1].map(d => cleJour(t + d * JOUR, p.fuseau)), c = j.map(x => creneaux(p.heures.filter(h => h.t > t - 36e5), s, P.criteres, p.fuseau, x)), i = c[0].length ? 0 : c[1].length ? 1 : -1;
      return html`<li><a href="#/parapente/site/${s.i}">${s.n} : ${i < 0 ? "pas d'heure dans tes critères d'ici demain" : `dans tes critères ${i ? 'demain' : "aujourd'hui"} de ${heureMin(c[i][0].debut, p.fuseau)} à ${heureMin(c[i][0].fin, p.fuseau)}`}</a></li>`;
    })}</ul>`;
  };
  meteo().catch(e => { $('#b-meteo', zone).innerHTML = panne('Prévisions', e); });

  /* Favoris */
  const gens = [...cat.skippers.filter(s => P.favoris.skipper.includes(s.id)).map(s => ({ ...s, l: `#/voile/skipper/${s.id}`, d: s.bateau || 'Skipper' })), ...cat.coureurs.filter(s => P.favoris.coureur.includes(s.id)).map(s => ({ ...s, l: `#/velo/coureur/${s.id}`, d: s.equipe || 'Coureur' }))];
  const autres = [...cat.courses.filter(c => P.favoris.course.includes(c.id)).map(c => ({ n: c.nom, l: `#/voile/course/${c.id}`, d: etatDe(c) === 'encours' ? 'En course' : c.depart ? jourRelatif(c.depart) : 'Record' })), ...cat.epreuves.filter(c => P.favoris.epreuve.includes(c.id)).map(c => ({ n: c.nom, l: `#/velo/epreuve/${c.id}`, d: jourRelatif(c.debut) }))];
  $('#b-favoris', zone).innerHTML = gens.length + autres.length ? html`${gens.length ? html`<ul class="gens">${gens.slice(0, 12).map(x => html`<li><a href="${x.l}">${portrait(x.nom, null, 64)}<b>${x.nom}</b><small>${x.d}</small></a></li>`)}</ul>` : ''}${autres.length ? html`<ul class="puces">${autres.map(x => html`<li><a href="${x.l}"><b>${x.n}</b> ${x.d}</a></li>`)}</ul>` : ''}`
    : html`<div class="suggestions"><p>Touche l'étoile d'un skipper, d'un coureur ou d'une course pour le retrouver ici. Quelques idées :</p><ul class="gens">${[...cat.skippers.slice(0, 4).map(s => ({ ...s, l: `#/voile/skipper/${s.id}`, d: s.bateau || 'Skipper' })), ...cat.coureurs.filter(c => ['paul-seixas', 'tadej-pogacar'].includes(c.id)).map(s => ({ ...s, l: `#/velo/coureur/${s.id}`, d: s.equipe }))].map(x => html`<li><a href="${x.l}">${portrait(x.nom, null, 64)}<b>${x.nom}</b><small>${x.d}</small></a></li>`)}</ul></div>`;
  chargerPortraits($('#b-favoris', zone), gens.length ? gens : [...cat.skippers.slice(0, 4), ...cat.coureurs.slice(0, 4)]);

  /* Actualités : d'abord ce qui touche aux favoris, puis le plus récent, en gardant les trois univers */
  ac.then(({ articles, genere, selection }) => {
    const b = $('#b-actus', zone); if (!b) return;
    const noms = [...gens.map(x => x.nom), ...cat.courses.filter(c => P.favoris.course.includes(c.id) || etatDe(c) === 'encours').flatMap(c => c.motsCles)], perso = new Set(filtrer(articles, noms));
    const l = [...articles].sort((x, y) => (perso.has(y) * 2 * JOUR + +versDate(y.date)) - (perso.has(x) * 2 * JOUR + +versDate(x.date))), pris = [], n = {};
    for (const a of l) { if ((n[a.univers] = (n[a.univers] || 0) + 1) <= 4) pris.push(a); if (pris.length === 8) break; }
    b.innerHTML = pris.length ? html`<ul class="actus deux">${pris.map(a => ligneActu(a, true))}</ul>${provenance({ nom: selection ? "flux des médias cités, copie livrée avec l'application" : 'flux des médias cités', date: genere })}` : vide('Pas encore d\'actualités', 'La collecte automatique les déposera ici à son prochain passage.');
  }).catch(e => { $('#b-actus', zone).innerHTML = panne('Actualités', e); });
  return () => clearInterval(horloge);
}
export const NIVEAUX = ['Dans tes critères', 'À surveiller', 'Hors critères'];
export const bandeau = (hs, s, fuseau, choisi) => html`<span class="bandeau" role="img" aria-label="${resumerBandeau(hs, s, fuseau)}">${hs.map(h => { const x = lecture(h, s, P.criteres); return html`<i class="n${x.niveau ?? 'x'}${x.nuit ? ' nuit' : ''}${choisi === h.t ? ' ici' : ''}"></i>`; })}</span>`;
const resumerBandeau = (hs, s, f) => { const c = creneaux(hs, s, P.criteres, f); return c.length ? `Dans tes critères : ${c.slice(0, 4).map(x => `${jourCourt(x.debut, f)} de ${heureMin(x.debut, f)} à ${heureMin(x.fin, f)}`).join(', ')}` : 'Aucune heure de jour dans tes critères'; };
export const legendeNiveaux = () => html`<p class="legende">${NIVEAUX.map((n, i) => html`<span><i class="n${i}"></i>${n}</span>`)}<span><i class="n0 nuit"></i>Nuit</span></p>`;
export { categorie, nomCategorie };
