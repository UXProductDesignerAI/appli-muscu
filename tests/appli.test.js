import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { racine, LIGNE_VERSION, listeFichiers, empreinte } from '../outils/empreinte.js';
import { ECRANS, ecranDe } from '../app/routes.js';

const lire = (chemin) => readFileSync(new URL(chemin, racine), 'utf8');
const source = lire('sw.js');

// Tout fichier du dossier fait partie de l'appli, sauf ce qui est nommé ici.
const horsAppli = (chemin) =>
  /^(\.git|tests|outils|exemples)\//.test(chemin) ||
  /(^|\/)(\.DS_Store|donnees-privees.*)$/.test(chemin) ||
  /^[^/]+\.md$/.test(chemin) ||
  ['.gitignore', 'package.json', 'sw.js'].includes(chemin);

const fichiersDuDossier = () =>
  readdirSync(racine, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => `${e.parentPath ?? e.path}/${e.name}`.slice(decodeURIComponent(racine.pathname).length))
    .map((c) => c.replace(/^\/+/, ''))
    .filter((c) => !horsAppli(c));

const oublies = (presents, liste) => presents.filter((f) => !liste.includes(f));

// Fait tourner sw.js avec un faux navigateur, sans réseau réel.
function fauxNavigateur(copies = new Map()) {
  const ecoutes = {};
  const journal = { passeDevant: 0, reseau: [], demandes: [] };
  const adresse = (r) => new URL(r.url ?? r, 'https://exemple.test/appli/').href.split('?')[0];
  const caches = {
    open: async (nom) => {
      if (!copies.has(nom)) copies.set(nom, new Map());
      const contenu = copies.get(nom);
      return {
        addAll: async (demandes) => {
          for (const d of demandes) {
            journal.demandes.push(d);
            contenu.set(adresse(d), `copie de ${d.url}`);
          }
        },
        match: async (demande) => contenu.get(adresse(demande)),
      };
    },
    keys: async () => [...copies.keys()],
    delete: async (nom) => copies.delete(nom),
  };
  class Request {
    constructor(url, options = {}) { Object.assign(this, { url, method: 'GET' }, options); }
  }
  vm.runInNewContext(source, {
    caches,
    Request,
    fetch: async (d) => { journal.reseau.push(d.url); throw new Error('pas de réseau'); },
    self: {
      addEventListener: (type, f) => { ecoutes[type] = f; },
      skipWaiting: () => { journal.passeDevant += 1; },
    },
  });
  const declencher = async (type, champs = {}) => {
    let attente;
    ecoutes[type]({ ...champs, waitUntil: (p) => { attente = p; }, respondWith: (p) => { attente = p; } });
    return attente;
  };
  return { copies, journal, declencher, Request };
}

test('L\'installation met en copie tous les fichiers de l\'appli, sans passer par la mémoire du navigateur.', async () => {
  const n = fauxNavigateur();
  await n.declencher('install');
  const demandes = n.journal.demandes.map((d) => d.url);
  for (const fichier of ['./', ...fichiersDuDossier()]) assert.ok(demandes.includes(fichier), fichier);
  assert.ok(n.journal.demandes.every((d) => d.cache === 'reload'));
});

test('Un fichier ajouté à l\'appli mais oublié dans la liste est repéré.', () => {
  const liste = listeFichiers(source);
  assert.deepEqual(oublies(fichiersDuDossier(), liste), []);
  assert.deepEqual(oublies([...fichiersDuDossier(), 'app/nouveau.js'], liste), ['app/nouveau.js']);
});

test('Chaque fichier de la liste existe, et aucun fichier privé ou de test n\'y est.', () => {
  for (const fichier of listeFichiers(source).filter((f) => f !== './')) {
    assert.ok(existsSync(new URL(fichier, racine)), fichier);
    assert.equal(horsAppli(fichier), false, fichier);
  }
});

test('Un fichier modifié sans nouveau numéro de version est repéré (lancer « npm run version »).', () => {
  assert.ok(source.match(LIGNE_VERSION)[1].endsWith(empreinte(source)), 'lancer : npm run version');
});

test('Sans réseau, l\'appli et chacun de ses fichiers sont servis depuis la copie.', async () => {
  const n = fauxNavigateur();
  await n.declencher('install');
  for (const fichier of listeFichiers(source)) {
    const reponse = await n.declencher('fetch', { request: new n.Request(fichier) });
    assert.equal(reponse, `copie de ${fichier}`);
  }
  assert.deepEqual(n.journal.reseau, []);
});

test('Le ménage n\'efface que les anciennes copies de l\'appli.', async () => {
  const n = fauxNavigateur(new Map([['appli-muscu-ancienne', new Map()], ['autre-page', new Map()]]));
  await n.declencher('install');
  await n.declencher('activate');
  const version = source.match(LIGNE_VERSION)[1];
  assert.deepEqual([...n.copies.keys()].sort(), [`appli-muscu-${version}`, 'autre-page']);
});

test('Une nouvelle version attend mon accord avant de prendre la place de l\'ancienne.', async () => {
  const n = fauxNavigateur();
  await n.declencher('install');
  await n.declencher('activate');
  assert.equal(n.journal.passeDevant, 0);
  await n.declencher('message', { data: 'activer' });
  assert.equal(n.journal.passeDevant, 1);
});

test('Les huit écrans existent et sont tous accessibles depuis l\'accueil.', () => {
  const page = lire('index.html');
  const liens = (texte) => [...texte.matchAll(/href="(#\/[\w/]+)"/g)].map((m) => ecranDe(m[1]));
  const sections = Object.fromEntries(
    [...page.matchAll(/<section data-ecran="(\w+)"[\s\S]*?<\/section>/g)].map((m) => [m[1], liens(m[0])]),
  );
  assert.deepEqual(Object.keys(sections).sort(), Object.keys(ECRANS).sort());
  assert.equal(Object.keys(ECRANS).length, 8);
  // L'accueil est construit par le code : ses liens (historique, modifier le bloc, séance) sont lus là.
  const accueil = lire('app/accueil.js');
  assert.match(accueil, /href: '#\/historique'/);
  assert.match(accueil, /adresseBloc\(bloc\.id\)/);
  assert.match(accueil, /adresseSeance\(seance\.id\)/);
  sections.accueil.push('historique', 'blocs', 'edition', 'seance');
  // Le « + » ouvre la feuille : « Nouveau bloc ».
  sections.accueil.push(...liens(page.match(/<dialog id="feuille"[\s\S]*?<\/dialog>/)[0]));
  assert.doesNotMatch(page, /id="profil"/); // plus d'icône de profil : c'est un onglet
  const barre = liens(page.match(/<nav[\s\S]*<\/nav>/)[0]);
  assert.deepEqual(barre, ['accueil', 'stats', 'reglages']);
  const vus = new Set(['accueil']);
  for (const ecran of vus) {
    for (const suivant of [...barre, ...sections[ecran]]) vus.add(suivant);
  }
  assert.equal(vus.size, 8);
  assert.equal(ecranDe('#/inconnu'), 'accueil');
  assert.equal(ecranDe(''), 'accueil');
});

test('Les couleurs du thème ont un contraste suffisant.', () => {
  const css = lire('app/theme.css');
  const couleur = Object.fromEntries([...css.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
  const clarte = (hex) => {
    const [r, v, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * v + 0.0722 * b;
  };
  const contraste = (a, b) => {
    assert.ok(couleur[a] && couleur[b], `couleur absente : ${a} ou ${b}`);
    const [haut, bas] = [clarte(couleur[a]), clarte(couleur[b])].sort((x, y) => y - x);
    return (haut + 0.05) / (bas + 0.05);
  };
  const exiger = (minimum, paires) => {
    for (const [a, b] of paires) assert.ok(contraste(a, b) >= minimum, `${a} sur ${b} : ${contraste(a, b).toFixed(2)}`);
  };
  // Les textes.
  exiger(4.5, [
    ['texte', 'fond'], ['texte', 'carte'], ['texte', 'puce'], ['texte', 'onglet-actif'], ['texte', 'champ'],
    ['texte', 'a-completer'], ['texte', 'jauge-vide'], ['discret', 'champ'], ['discret', 'fond'], ['discret', 'carte'],
    ['discret', 'jauge-vide'], ['sur-principal', 'principal'], ['sur-fort', 'fort'], ['sur-vert', 'vert-clair'],
  ]);
  // Les éléments d'interface : « + » et son icône, bords de champs, jauge, sélection, contour de focus.
  exiger(3, [
    ['principal', 'fond'], ['principal', 'carte'], ['principal', 'puce'], ['bord-champ', 'carte'], ['bord-champ', 'champ'],
    ['bord-champ', 'fond'], ['jauge-pleine', 'jauge-vide'], ['fort', 'carte'], ['fort', 'fond'], ['texte', 'fond'],
  ]);
});

test('Au lancement, l\'appli demande le stockage durable.', () => {
  const app = lire('app/app.js');
  assert.match(app, /import \{ demanderDurable \} from '\.\.\/stockage\/durable\.js';/);
  assert.match(app, /^demanderDurable\(\);$/m);
});
