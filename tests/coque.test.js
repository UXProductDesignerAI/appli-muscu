// La coque et le style : règles vérifiées en lisant les fichiers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { racine } from '../outils/empreinte.js';
import { ECRANS } from '../app/routes.js';
import { margeDuBasInutile } from '../app/ecran.js';

const lire = (chemin) => readFileSync(new URL(chemin, racine), 'utf8');
const page = lire('index.html');
const scripts = readdirSync(new URL('app/', racine)).filter((f) => f.endsWith('.js'));

test('Aucune couleur, aucun rayon, aucune taille en dur hors de la feuille de variables.', () => {
  const style = lire('app/style.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.deepEqual(style.match(/#[0-9a-f]{3,8}\b(?![^{}]*\{)|\b(rgb|hsl)a?\(/gi) ?? [], []);
  assert.deepEqual(style.match(/\d*\.?\d+(px|rem|em|pt)\b/g) ?? [], []);
  assert.doesNotMatch(page, /<style|\sstyle=/);
  // Seule exception : la couleur donnée au système, où une variable est impossible.
  // C'est le blanc de la barre du bas, pour que la bande sous la fenêtre se confonde avec elle.
  const carte = lire('app/theme.css').match(/--carte: (#[0-9a-f]{6});/)[1];
  assert.ok(page.includes(`<meta name="theme-color" content="${carte}">`));
  const manifeste = JSON.parse(lire('manifest.webmanifest'));
  assert.deepEqual([manifeste.theme_color, manifeste.background_color], [carte, carte]);
  const couleur = /#[0-9a-f]{6}\b|#[0-9a-f]{3}\b(?![\w/-])|\b(rgb|hsl)a?\(/i;
  assert.doesNotMatch(page.replace(/<meta name="theme-color"[^>]*>/, ''), couleur, 'index.html');
  for (const f of scripts) {
    assert.doesNotMatch(lire(`app/${f}`), couleur, f);
    assert.doesNotMatch(lire(`app/${f}`), /\.style\b|style:/, f);
  }
});

test('Le « + » et les boutons principaux partagent le même violet, réglé dans theme.css.', () => {
  const style = lire('app/style.css');
  for (const regle of ['#plus', '.bouton.principal']) {
    assert.ok(style.includes(`${regle} { background: var(--principal); color: var(--sur-principal); }`), regle);
  }
});

test('La page suit la fenêtre visible, jamais une hauteur plus grande qu\'elle.', () => {
  const style = lire('app/style.css');
  assert.match(style, /body \{[^}]*position: fixed;\s*inset: 0;/);
  assert.doesNotMatch(style, /\d(d|l|s)?vh\b/);
  assert.match(style, /html \{[^}]*background: var\(--carte\)/);
});

test('La marge du bas n\'est retirée que si la fenêtre s\'arrête déjà au-dessus de la barre d\'accueil.', () => {
  const iphone = { installee: true, ecran: 812, fenetre: 762, largeur: 375, zoneBas: 34 };
  assert.equal(margeDuBasInutile(iphone), true);
  const gardee = [
    { fenetre: 812 },                    // défaut corrigé : la fenêtre va jusqu'en bas
    { fenetre: 790 },                    // moins que la zone sûre sous la fenêtre
    { installee: false },                // Safari
    { fenetre: 325, largeur: 812 },      // téléphone couché
    { zoneBas: 0 },                      // iPhone à bouton
  ];
  for (const cas of gardee) assert.equal(margeDuBasInutile({ ...iphone, ...cas }), false, JSON.stringify(cas));
});

test('La barre du bas a quatre onglets, chacun avec une icône dessinée et un libellé.', () => {
  const barre = page.match(/<nav[\s\S]*?<\/nav>/)[0];
  const onglets = [...barre.matchAll(/<a href="#\/(\w+)" data-icone="(\w+)">([^<]+)<\/a>/g)].map((m) => m.slice(1));
  assert.deepEqual(onglets.map((o) => o[2]), ['Accueil', 'Blocs', 'Exercices', 'Stats']);
  const icones = lire('app/icones.js');
  for (const [, dessin] of onglets) assert.match(icones, new RegExp(`^  ${dessin}: '`, 'm'), dessin);
  assert.equal((barre.match(/<a /g) ?? []).length, 4);
});

test('Le « + » n\'est que sur Blocs et Exercices ; les entrées à venir sont inactives.', () => {
  assert.deepEqual(Object.keys(ECRANS).filter((nom) => ECRANS[nom].plus), ['blocs', 'exercices']);
  assert.equal(ECRANS.accueil.profil, true); // l'icône de profil est à cette place
  const feuille = page.match(/<dialog[\s\S]*?<\/dialog>/)[0];
  assert.match(feuille, /href="#\/exercices\/nouveau">Nouvel exercice</);
  for (const entree of ['Nouvelle séance libre', 'Nouveau bloc']) {
    assert.match(feuille, new RegExp(`<button [^>]*disabled>${entree} · bientôt<`), entree);
  }
});

test('Les champs de nombres demandent le clavier numérique de l\'iPhone.', () => {
  const champs = scripts.flatMap((f) => [...lire(`app/${f}`).matchAll(/const (\w+) = el\('input', \{([^}]*)\}/g)])
    .map((m) => ({ nom: m[1], attributs: m[2] }));
  const numeriques = champs.filter((c) => c.nom === 'coefficient' || c.nom === 'saisie');
  assert.equal(numeriques.length, 2); // le coefficient, et la case des réglages (1RM, coefficients, RPE)
  for (const c of numeriques) assert.match(c.attributs, /inputmode: 'decimal'/, c.nom);
  for (const f of scripts) assert.doesNotMatch(lire(`app/${f}`), /type: 'number'/, f);
});

test('L\'appli ne va rien chercher sur une adresse extérieure.', () => {
  const fichiers = ['index.html', 'manifest.webmanifest', 'app/style.css', 'app/theme.css', ...scripts.map((f) => `app/${f}`)];
  for (const f of fichiers) {
    const texte = lire(f).replaceAll('http://www.w3.org/2000/svg', '');
    assert.doesNotMatch(texte, /https?:\/\/|url\(\s*["']?\/\//, f);
  }
});
