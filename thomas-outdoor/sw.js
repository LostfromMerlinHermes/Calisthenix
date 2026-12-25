// Fonctionnement hors connexion et notifications en arrière-plan.
const VERSION = 'thomas-outdoor-3';
const COQUILLE = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'css/telephone.css', 'polices/archivo-latin-wdth-normal.woff2',
  'lib/leaflet.js', 'lib/leaflet.css', 'lib/d3-array.min.js', 'lib/d3-geo.min.js', 'lib/topojson-client.min.js', 'lib/land-110m.json', 'lib/land-50m.json',
  'js/app.js', 'js/util.js', 'js/reseau.js', 'js/reglages.js', 'js/composants.js', 'js/graphiques.js', 'js/cartes.js', 'js/alertes.js', 'js/assistant.js',
  'js/sources/catalogue.js', 'js/sources/meteo.js', 'js/sources/wiki.js', 'js/sources/actus.js', 'js/sources/sites.js',
  'js/vues/accueil.js', 'js/vues/voile.js', 'js/vues/parapente.js', 'js/vues/velo.js', 'js/vues/divers.js', 'js/vues/reglages.js',
  'donnees/config.json', 'donnees/courses.json', 'donnees/skippers.json', 'donnees/cyclisme.json', 'donnees/actus.json', 'donnees/sites.json', 'icones/icone.svg', 'icones/icone-192.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => Promise.allSettled(COQUILLE.map(f => c.add(new Request(f, { cache: 'reload' }))))).then(() => self.skipWaiting())));
// On n'efface que ses propres anciens caches : d'autres applications peuvent partager la même adresse.
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('thomas-outdoor-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));

// Réseau d'abord, copie locale si le réseau tarde ou manque. Les données externes ont leur propre cache, daté, dans l'application.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSION), garde = await c.match(e.request, { ignoreSearch: true });
    const reseau = fetch(e.request).then(r => { if (r.ok && r.status === 200) c.put(e.request, r.clone()); return r; });
    if (!garde) return reseau.catch(async err => (e.request.mode === 'navigate' && await c.match('index.html')) || Promise.reject(err));
    reseau.catch(() => { });
    return Promise.race([reseau.then(r => r.ok ? r : garde).catch(() => garde), new Promise(ok => setTimeout(() => ok(garde), 2500))]);
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const but = new URL(e.notification.data?.lien || '#/', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async l => { const c = l.find(x => x.url.startsWith(self.registration.scope)); if (c) { await c.navigate(but).catch(() => { }); return c.focus(); } return self.clients.openWindow(but); }));
});

/* Veille en arrière-plan : Chrome sur Android, application installée. */
const prefs = () => new Promise(ok => { const r = indexedDB.open('thomas-outdoor', 1); r.onupgradeneeded = () => r.result.createObjectStore('cache'); r.onerror = () => ok(null); r.onsuccess = () => { const q = r.result.transaction('cache').objectStore('cache').get('prefs'); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); }; });
self.addEventListener('periodicsync', e => { if (e.tag === 'veille') e.waitUntil(veiller()); });
async function veiller() {
  const p = await prefs(); if (!p?.systeme) return;
  const lire = async f => { const r = await caches.match(new URL(f, self.registration.scope).href); return r ? r.json() : (await fetch(f)).json(); };
  const [v, c] = await Promise.all([lire('donnees/courses.json'), lire('donnees/cyclisme.json')]), t = Date.now(), J = 864e5, l = [];
  if (p.alertes.depart) for (const x of [...v.courses, ...(p.perso?.courses || [])]) { const d = x.depart && +new Date(x.depart) - t; if (d > 0 && d < 1.5 * J) l.push([`depart-${x.id}-j`, `${x.nom} : départ imminent`, new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...(x.depart.includes('T') ? { hour: '2-digit', minute: '2-digit' } : {}) }).format(new Date(x.depart)), `#/voile/course/${x.id}`]); }
  const jour = new Intl.DateTimeFormat('en-CA').format(t);
  if (p.alertes.etape) for (const x of c.epreuves) for (const s of x.etapes || []) if (s[1] === jour) l.push([`etape-${x.id}-${s[0]}`, `${x.nom}, étape ${s[0]} aujourd'hui`, `${s[2]} vers ${s[3]}, ${s[4]} km.`, `#/velo/epreuve/${x.id}`]);
  const deja = (await self.registration.getNotifications()).map(n => n.tag), memo = await caches.open(VERSION);
  for (const [tag, titre, body, lien] of l) { const cle = `veille/${tag}`; if (deja.includes(tag) || await memo.match(cle)) continue; await self.registration.showNotification(titre, { body, tag, icon: 'icones/icone-192.png', badge: 'icones/badge-96.png', data: { lien } }); await memo.put(cle, new Response('')); }
}
