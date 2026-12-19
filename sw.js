// Garde une copie de l'appli pour qu'elle s'ouvre sans réseau.
// Après toute modification d'un fichier de l'appli : « npm run version » (un test le vérifie).
const VERSION = '2026-12-19-11915d81';

const PREFIXE = 'appli-muscu-';
const COPIE = PREFIXE + VERSION;
const FICHIERS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'icon-180.png',
  'icon-512.png',
  'app/accueil.js',
  'app/app.js',
  'app/blocs.js',
  'app/donnees.js',
  'app/dom.js',
  'app/entete.js',
  'app/icones.js',
  'app/exercices.js',
  'app/reglages.js',
  'app/seance.js',
  'app/maj.js',
  'app/routes.js',
  'app/stats.js',
  'app/style.css',
  'app/theme.css',
  'app/polices/InterVariable.woff2',
  'app/polices/LICENSE.txt',
  'calcul/blocs.js',
  'calcul/charges.js',
  'calcul/commun.js',
  'calcul/exercices.js',
  'calcul/pr.js',
  'calcul/reglages.js',
  'calcul/saisie.js',
  'calcul/seances.js',
  'calcul/tonnage.js',
  'calcul/zones.js',
  'stockage/depart.js',
  'stockage/depot.js',
  'stockage/durable.js',
  'stockage/indexeddb.js',
  'stockage/memoire.js',
  'stockage/schema.js',
];

self.addEventListener('install', (evenement) => {
  // « reload » : on contourne la mémoire courte du navigateur. Tout ou rien.
  evenement.waitUntil(
    caches.open(COPIE).then((copie) =>
      copie.addAll(FICHIERS.map((fichier) => new Request(fichier, { cache: 'reload' })))),
  );
});

// Le ménage ne concerne que les anciennes copies de fichiers, jamais les bases de données.
self.addEventListener('activate', (evenement) => {
  evenement.waitUntil(
    caches.keys().then((noms) => Promise.all(
      noms.filter((nom) => nom.startsWith(PREFIXE) && nom !== COPIE).map((nom) => caches.delete(nom)),
    )),
  );
});

self.addEventListener('message', (evenement) => {
  if (evenement.data === 'activer') self.skipWaiting();
  if (evenement.data === 'version') evenement.ports[0].postMessage(VERSION);
});

self.addEventListener('fetch', (evenement) => {
  if (evenement.request.method !== 'GET') return;
  evenement.respondWith(
    caches.open(COPIE)
      .then((copie) => copie.match(evenement.request, { ignoreSearch: true }))
      .then((reponse) => reponse ?? fetch(evenement.request)),
  );
});
