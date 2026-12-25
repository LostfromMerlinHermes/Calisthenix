// Le globe de l'accueil et les cartes. Leaflet, d3-geo et le fond de carte sont livrés avec l'application.
import { local } from './reseau.js';
import { $, html, echap } from './util.js';

const scripts = new Map();
const script = src => { if (!scripts.has(src)) scripts.set(src, new Promise((ok, non) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { scripts.delete(src); non(new Error('module de carte absent')); }; document.head.append(s); })); return scripts.get(src); };
const jeton = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

/** Courbe douce passant par tous les points (Catmull-Rom), pour une route qui ressemble à une route. */
export const lisser = (pts, n = 10) => { if (pts.length < 3) return pts; const l = []; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i - 1] || pts[i], b = pts[i], c = pts[i + 1], d = pts[i + 2] || c; for (let k = 0; k < n; k++) { const t = k / n; l.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); } } l.push(pts.at(-1)); return l; };
/** Globe tournant : montre la route de la course choisie, l'ombre de la nuit réelle, se fait tourner au doigt. */
export async function globe(toile) {
  await script('lib/d3-array.min.js'); await script('lib/d3-geo.min.js'); await script('lib/topojson-client.min.js');
  const topo = await local('lib/land-110m.json'), d3 = window.d3, terre = window.topojson.feature(topo, topo.objects.land);
  const ctx = toile.getContext('2d'), proj = d3.geoOrthographic().clipAngle(90).precision(.5), chemin = d3.geoPath(proj, ctx);
  let route = null, bateaux = [], rot = [20, -10], cible = null, taille = 0, image, avance = 1, vivant = true, prend = null;
  const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const soleil = () => { const t = new Date(), an = Date.UTC(t.getUTCFullYear(), 0, 0), j = (t - an) / 864e5, dec = -23.44 * Math.cos(2 * Math.PI * (j + 10) / 365.25), lon = 180 - (t.getUTCHours() + t.getUTCMinutes() / 60) * 15; return [lon, dec]; };
  const dessiner = () => {
    const d = Math.min(2, devicePixelRatio || 1), t = toile.clientWidth; if (!t) return;
    if (taille !== t) { taille = t; toile.width = toile.height = t * d; }
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, t, t);
    proj.translate([t / 2, t / 2]).scale(t / 2 - 6).rotate(rot);
    const trace = (g, remplir, trait, l = 1) => { ctx.beginPath(); chemin(g); if (remplir) { ctx.fillStyle = remplir; ctx.fill(); } if (trait) { ctx.strokeStyle = trait; ctx.lineWidth = l; ctx.stroke(); } };
    trace({ type: 'Sphere' }, '#12406f');
    trace(d3.geoGraticule10(), null, 'rgba(190,220,240,.13)', .8);
    trace(terre, '#e9ebe2');
    const [sl, sd] = soleil(); trace(d3.geoCircle().center([sl + 180, -sd]).radius(90)(), 'rgba(4,14,32,.5)');
    if (route) {
      const c = route.map(p => [p[1], p[0]]), n = Math.max(2, Math.ceil(c.length * avance));
      ctx.lineJoin = ctx.lineCap = 'round';
      trace({ type: 'LineString', coordinates: c.slice(0, n) }, null, 'rgba(6,20,42,.55)', 6);
      trace({ type: 'LineString', coordinates: c.slice(0, n) }, null, '#7cc6f2', 2.6);
      const centre = proj.invert([t / 2, t / 2]);
      const vu = p => d3.geoDistance(p, centre) < Math.PI / 2 - .05;
      ctx.font = `600 ${t < 380 ? 12 : 13}px Archivo, sans-serif`; ctx.textBaseline = 'middle';
      const pris = [];
      for (const [nom, la, lo] of route.etapes || []) {
        if (!vu([lo, la])) continue; const [x, y] = proj([lo, la]);
        ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#0b2444'; ctx.lineWidth = 2; ctx.stroke();
        const l = ctx.measureText(nom).width, gauche = x + l + 14 > t - 10 || x > t * .62, tx = gauche ? x - l - 10 : x + 10;
        if (pris.some(p => Math.abs(p[1] - y) < 16 && tx < p[2] && tx + l > p[0])) continue; pris.push([tx, y, tx + l]);
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(8,28,56,.9)'; ctx.strokeText(nom, tx, y); ctx.fillStyle = '#fff'; ctx.fillText(nom, tx, y);
      }
      for (const b of bateaux) { if (!vu([b.lo, b.la])) continue; const [x, y] = proj([b.lo, b.la]); ctx.beginPath(); ctx.arc(x, y, 5, 0, 7); ctx.fillStyle = '#ff9a4d'; ctx.fill(); }
    }
    trace({ type: 'Sphere' }, null, 'rgba(160,205,235,.35)', 1.2);
  };
  const court = (a, b) => { let d = (b - a) % 360; return d > 180 ? d - 360 : d < -180 ? d + 360 : d; };
  const boucle = () => {
    if (!vivant || !toile.isConnected) { vivant = false; return; }
    if (cible) { const dl = court(rot[0], cible[0]), dp = cible[1] - rot[1]; rot = [rot[0] + dl * .09, rot[1] + dp * .09]; avance = Math.min(1, avance + .025); if (Math.abs(dl) < .1 && Math.abs(dp) < .1 && avance >= 1) cible = null; dessiner(); image = requestAnimationFrame(boucle); } else image = null;
  };
  const lancer = () => { image ??= requestAnimationFrame(boucle); };
  toile.addEventListener('pointerdown', e => { prend = [e.clientX, e.clientY, ...rot]; cible = null; avance = 1; toile.setPointerCapture(e.pointerId); });
  toile.addEventListener('pointermove', e => { if (!prend) return; const k = 180 / taille; rot = [prend[2] + (e.clientX - prend[0]) * k, Math.max(-85, Math.min(85, prend[3] - (e.clientY - prend[1]) * k))]; dessiner(); });
  const fin = () => { prend = null; }; toile.addEventListener('pointerup', fin); toile.addEventListener('pointercancel', fin);
  const ro = new ResizeObserver(dessiner); ro.observe(toile);
  document.fonts?.ready.then(dessiner);
  return {
    montrer(course, b = []) {
      route = course.route ? lisser(derouler(course.route)) : null; if (route) route.etapes = course.etapes; bateaux = b;
      const pts = (course.route || [[20, 0]]), c = pts.length > 1 ? d3.geoCentroid({ type: 'MultiPoint', coordinates: pts.map(p => [p[1], p[0]]) }) : [pts[0][1], pts[0][0]];
      // Tours du monde : on regarde l'Atlantique, là où tout commence et tout finit.
      const v = course.vue || (pts.length > 10 ? [18, -22] : c), but = [-v[1], -v[0]];
      const f = pts.length > 10 ? [18, 22] : [-c[0], -c[1]];
      cible = course.vue ? but : f; avance = calme ? 1 : .15;
      if (calme) { rot = cible; cible = null; dessiner(); } else lancer();
    },
    redessiner: dessiner
  };
}

let leaflet;
const L = async () => { leaflet ??= script('lib/leaflet.js'); await leaflet; return window.L; };

/** Les terres coupées par l'antiméridien sont déroulées, sinon leurs bords traversent toute la carte. */
const recoller = f => {
  const anneau = r => { const u = derouler(r.map(p => [p[1], p[0]])).map(p => [p[1], Math.max(-85, p[0])]), a = u[0], z = u.at(-1); return Math.abs(z[0] - a[0]) > 180 ? [...u, [z[0], -85], [a[0], -85], a] : u; };
  const geo = g => g.type === 'GeometryCollection' ? { ...g, geometries: g.geometries.map(geo) } : g.type === 'MultiPolygon' ? { ...g, coordinates: g.coordinates.map(p => p.map(anneau)) } : { ...g, coordinates: g.coordinates.map(anneau) };
  return f.type === 'FeatureCollection' ? { ...f, features: f.features.map(x => ({ ...x, geometry: geo(x.geometry) })) } : { ...f, geometry: geo(f.geometry) };
};
/** Carte marine : terres vectorielles, sans tuiles, utilisable hors connexion. */
/** Quitter un écran pendant un zoom ne doit pas laisser l'animation finir sur une carte retirée. */
const propre = c => { const oter = c.remove.bind(c); c.remove = () => { const dessin = c._renderer; c.stop(); c._animatingZoom = false; c.off(); oter(); if (dessin) dessin._clear = dessin._draw = () => { }; }; return c; };
export async function carteMarine(zone, { molette = false } = {}) {
  const l = await L(); await script('lib/topojson-client.min.js');
  const topo = await local('lib/land-50m.json'), terre = recoller(window.topojson.feature(topo, topo.objects.land));
  if (!zone.isConnected) return null;
  const c = propre(l.map(zone, { worldCopyJump: false, scrollWheelZoom: molette, attributionControl: true, zoomSnap: .25, minZoom: 0, maxZoom: 9, preferCanvas: true })).setView([20, 0], 2);
  c.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>').addAttribution('Terres : Natural Earth');
  const g = l.layerGroup().addTo(c);
  const poser = () => { g.clearLayers(); for (const dx of [-360, 0, 360]) l.geoJSON(terre, { interactive: false, coordsToLatLng: k => l.latLng(k[1], k[0] + dx), style: { stroke: true, weight: .6, color: jeton('--carte-cote'), fillColor: jeton('--carte-terre'), fillOpacity: 1 } }).addTo(g); };
  poser();
  return { l, c, poser };
}
/** Évite les sauts d'un bord à l'autre de la carte au passage de l'antiméridien. */
export const derouler = pts => { let d = 0, av = null; return pts.map(([la, lo]) => { if (av != null) { if (lo + d - av > 180) d -= 360; else if (lo + d - av < -180) d += 360; } av = lo + d; return [la, av]; }); };

/** Carte terrestre : fonds IGN pour la France, OpenStreetMap ailleurs. */
export async function carteTerre(zone, { molette = false } = {}) {
  const l = await L(); if (!zone.isConnected) return null;
  const c = propre(l.map(zone, { scrollWheelZoom: molette, zoomSnap: .5, preferCanvas: true })).setView([46.5, 2.5], 5);
  c.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
  const ign = (couche, ext, attr) => l.tileLayer(`https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&STYLE=normal&TILEMATRIXSET=PM&LAYER=${couche}&FORMAT=image/${ext}&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`, { maxZoom: 18, attribution: attr });
  const osm = l.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' });
  const plan = ign('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'png', '© IGN Géoplateforme'), photo = ign('ORTHOIMAGERY.ORTHOPHOTOS', 'jpeg', '© IGN Géoplateforme');
  osm.addTo(c);
  l.control.layers({ 'OpenStreetMap': osm, 'Plan IGN': plan, 'Photo aérienne': photo }, null, { position: 'topright' }).addTo(c);
  return { l, c };
}
export const bulle = (titre, lignes = [], lien) => `<b>${echap(titre)}</b>${lignes.filter(Boolean).map(x => `<br>${echap(x)}`).join('')}${lien ? `<br><a href="${echap(lien[0])}">${echap(lien[1])}</a>` : ''}`;
export { jeton, $, html };
