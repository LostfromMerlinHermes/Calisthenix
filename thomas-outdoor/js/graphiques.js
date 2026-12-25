// Graphiques SVG : courbes avec repère et bulle, profil vertical, profil d'altitude.
import { nombre, echap } from './util.js';

const NS = 'http://www.w3.org/2000/svg';
const el = (n, a = {}, parent, texte) => { const e = document.createElementNS(NS, n); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); if (texte != null) e.textContent = texte; parent?.append(e); return e; };
const pasRond = (max, n = 4) => { const b = max / n, p = 10 ** Math.floor(Math.log10(b || 1)), m = b / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p; };

/**
 * Courbes sur un axe unique.
 * series : [{ nom, classe, points:[[x,y]], bande:[[x,min,max]] }], x en millisecondes ou en nombre.
 */
export function courbes(zone, { series, x = v => v, y = v => nombre(v), unite = '', seuils = [], hauteur = 220, bas = 0, zones = [], libelle, repere, inverse }) {
  zone.classList.add('graphe');
  const dessiner = () => {
    const L = zone.clientWidth; if (!L) return;
    zone.innerHTML = '';
    const M = { h: 14, d: 14, b: 26, g: 44 }, H = hauteur;
    const pts = series.flatMap(s => [...(s.points || []), ...(s.bande || []).flatMap(b => [[b[0], b[1]], [b[0], b[2]]])]).filter(p => p[1] != null);
    if (!pts.length) return;
    const xs = pts.map(p => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
    let y0 = bas ?? Math.min(...pts.map(p => p[1])), y1 = Math.max(...pts.map(p => p[1]), ...seuils.map(s => s.v));
    const pas = pasRond(y1 - y0 || 1); if (bas == null) y0 = Math.floor(y0 / pas) * pas; y1 = Math.ceil(y1 / pas) * pas || pas;
    const X = v => M.g + (v - x0) / ((x1 - x0) || 1) * (L - M.g - M.d), Y = v => inverse ? M.h + (v - y0) / (y1 - y0) * (H - M.h - M.b) : H - M.b - (v - y0) / (y1 - y0) * (H - M.h - M.b);
    const s = el('svg', { width: L, height: H, viewBox: `0 0 ${L} ${H}`, role: 'img', 'aria-label': libelle || '' });
    for (const z of zones) el('rect', { x: X(Math.max(x0, z[0])), y: M.h, width: Math.max(0, X(Math.min(x1, z[1])) - X(Math.max(x0, z[0]))), height: H - M.h - M.b, class: 'g-nuit' }, s);
    for (let v = y0; v <= y1 + 1e-9; v += pas) { el('line', { x1: M.g, x2: L - M.d, y1: Y(v), y2: Y(v), class: 'g-grille' }, s); el('text', { x: M.g - 8, y: Y(v) + 4, class: 'g-axe', 'text-anchor': 'end' }, s, y(v)); }
    const xsU = [...new Set(xs)].sort((a, b) => a - b), n = Math.max(2, Math.min(xsU.length, Math.floor((L - M.g) / 74))), saut = Math.max(1, Math.ceil(xsU.length / n));
    for (let i = 0; i < xsU.length; i += saut) el('text', { x: X(xsU[i]), y: H - 8, class: 'g-axe', 'text-anchor': i ? 'middle' : 'start' }, s, x(xsU[i]));
    for (const c of series) {
      if (c.bande?.length) el('path', { d: 'M' + c.bande.map(b => `${X(b[0])},${Y(b[2])}`).join('L') + 'L' + [...c.bande].reverse().map(b => `${X(b[0])},${Y(b[1])}`).join('L') + 'Z', class: `g-bande ${c.classe}` }, s);
      if (c.points?.length) {
        const ok = c.points.filter(p => p[1] != null), d = 'M' + ok.map(p => `${X(p[0])},${Y(p[1])}`).join('L');
        if (c.aire) el('path', { d: `${d}L${X(ok.at(-1)[0])},${Y(y0)}L${X(ok[0][0])},${Y(y0)}Z`, class: `g-aire ${c.classe}` }, s);
        el('path', { d, class: `g-ligne ${c.classe}` }, s);
      }
    }
    for (const q of seuils) { el('line', { x1: M.g, x2: L - M.d, y1: Y(q.v), y2: Y(q.v), class: 'g-seuil' }, s); el('text', { x: L - M.d, y: Y(q.v) - 5, class: 'g-axe halo', 'text-anchor': 'end' }, s, q.nom); }
    if (repere != null) el('line', { x1: X(repere), x2: X(repere), y1: M.h, y2: H - M.b, class: 'g-repere' }, s);
    const vis = el('line', { y1: M.h, y2: H - M.b, class: 'g-visee', visibility: 'hidden' }, s), ronds = series.filter(c => c.points).map(c => el('circle', { r: 4.5, class: `g-rond ${c.classe}`, visibility: 'hidden' }, s));
    zone.append(s);
    const bulle = Object.assign(document.createElement('div'), { className: 'g-bulle', hidden: true }); zone.append(bulle);
    const montrer = px => {
      const v = x0 + (px - M.g) / (L - M.g - M.d) * (x1 - x0), xi = xsU.reduce((m, q) => Math.abs(q - v) < Math.abs(m - v) ? q : m, xsU[0]);
      vis.setAttribute('x1', X(xi)); vis.setAttribute('x2', X(xi)); vis.setAttribute('visibility', 'visible');
      const lignes = []; let k = 0;
      for (const c of series) {
        if (c.points) { const p = c.points.find(q => q[0] === xi), r = ronds[k++]; if (p?.[1] != null) { r.setAttribute('cx', X(xi)); r.setAttribute('cy', Y(p[1])); r.setAttribute('visibility', 'visible'); lignes.push(`<span><i class="${c.classe}"></i>${echap(c.nom)} <b>${y(p[1])}${unite ? ' ' + unite : ''}</b></span>`); } else r.setAttribute('visibility', 'hidden'); }
        if (c.bande) { const b = c.bande.find(q => q[0] === xi); if (b) lignes.push(`<span><i class="${c.classe}"></i>${echap(c.nom)} <b>${y(b[1])} à ${y(b[2])}${unite ? ' ' + unite : ''}</b></span>`); }
      }
      bulle.innerHTML = `<em>${echap(x(xi, true))}</em>${lignes.join('')}`; bulle.hidden = false;
      bulle.style.left = Math.min(L - bulle.offsetWidth - 4, Math.max(4, X(xi) - bulle.offsetWidth / 2)) + 'px';
    };
    const cacher = () => { bulle.hidden = true; vis.setAttribute('visibility', 'hidden'); ronds.forEach(r => r.setAttribute('visibility', 'hidden')); };
    s.addEventListener('pointermove', e => montrer(e.clientX - s.getBoundingClientRect().left));
    s.addEventListener('pointerdown', e => montrer(e.clientX - s.getBoundingClientRect().left));
    s.addEventListener('pointerleave', cacher);
    if (series.length > 1) { const lg = Object.assign(document.createElement('div'), { className: 'g-legende' }); lg.innerHTML = series.map(c => `<span><i class="${c.classe}${c.bande && !c.points ? ' large' : ''}"></i>${echap(c.nom)}</span>`).join(''); zone.append(lg); }
  };
  const ro = new ResizeObserver(() => dessiner()); ro.observe(zone);
  dessiner();
  return () => ro.disconnect();
}

/** Coupe verticale de l'atmosphère au-dessus d'un site. */
export function coupe(zone, h, alt, { fmtVent, cardinal }) {
  zone.classList.add('graphe');
  const L = zone.clientWidth || 340, H = 330, M = { h: 16, b: 18, g: 58, d: 12 };
  const niv = [{ alt, vent: h.wind_speed_10m, dir: h.wind_direction_10m, sol: true }, ...h.profil.filter(p => p.alt > alt + 120)];
  const haut = Math.min(5800, Math.max(alt + 3200, ...niv.slice(0, 5).map(n => n.alt))), vus = niv.filter(n => n.alt <= haut);
  const Y = a => H - M.b - (a - alt) / (haut - alt) * (H - M.h - M.b);
  zone.innerHTML = '';
  const s = el('svg', { width: L, height: H, viewBox: `0 0 ${L} ${H}`, role: 'img', 'aria-label': "Vent selon l'altitude, base des nuages et plafond des thermiques" });
  if (h.plafond > alt + 60) el('rect', { x: M.g, y: Y(Math.min(haut, h.plafond)), width: L - M.g - M.d, height: Y(alt) - Y(Math.min(haut, h.plafond)), class: 'c-therm' }, s);
  el('line', { x1: M.g, x2: L - M.d, y1: Y(alt), y2: Y(alt), class: 'c-sol' }, s);
  let dernier = 1e9; const lignes = [];
  for (const n of vus) {
    const y = Y(n.alt); if (dernier - y < 24 && !n.sol) continue; dernier = y; lignes.push(y);
    el('text', { x: M.g - 8, y: y + 4, class: 'g-axe', 'text-anchor': 'end' }, s, `${nombre(Math.round(n.alt / 10) * 10)} m`);
    const larg = Math.min(1, (n.vent || 0) / 100) * (L - M.g - M.d - 130);
    el('rect', { x: M.g + 34, y: y - 4, width: Math.max(2, larg), height: 8, rx: 4, class: 'c-vent' }, s);
    const g = el('g', { transform: `translate(${M.g + 16} ${y}) rotate(${(n.dir ?? 0) + 180})` }, s); el('path', { d: 'M0-8 5 6 0 3-5 6z', class: 'c-fleche' }, g);
    el('text', { x: M.g + 34 + Math.max(2, larg) + 8, y: y + 4, class: 'c-val' }, s, `${cardinal(n.dir)} ${fmtVent(n.vent)}`);
  }
  const trait = (a, t, c) => { if (a > alt + 60 && a < haut) { el('line', { x1: M.g, x2: L - M.d, y1: Y(a), y2: Y(a), class: `c-trait ${c}` }, s); const gene = lignes.some(y => y < Y(a) + 3 && y > Y(a) - 22); el('text', { x: L - M.d, y: Y(a) + (gene ? 15 : -5), class: 'g-axe fort', 'text-anchor': 'end' }, s, `${t} ${nombre(Math.round(a / 50) * 50)} m`); } };
  trait(h.base, 'Base des nuages', 'nuage');
  if (!(h.base > alt + 60 && h.base < haut) || Math.abs(Y(h.base) - Y(h.plafond)) > 16) trait(h.plafond, 'Plafond thermique', 'therm');
  zone.append(s);
}
