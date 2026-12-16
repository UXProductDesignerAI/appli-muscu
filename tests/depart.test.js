// Fichier de départ : chargé depuis le fichier d'exemple (inventé).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { racine } from '../outils/empreinte.js';
import { ouvrirDepot, lireSauvegarde } from '../stockage/depot.js';
import { rangementMemoire } from '../stockage/memoire.js';
import { donneesVides, verifier, VERSION_SCHEMA } from '../stockage/schema.js';
import { lireDepart, planDepart, appliquerDepart } from '../stockage/depart.js';
import { ajouterExercice } from '../calcul/exercices.js';

const texte = readFileSync(new URL('exemples/depart-exemple-invente.json', racine), 'utf8');
const horloge = { maintenant: () => new Date('2030-03-04T18:00:00Z') };
const charger = (depot, contenu = texte) => {
  const depart = lireDepart(contenu);
  return depot.ecrire((d) => appliquerDepart(d, depart, horloge));
};
const ajouter = (nom, id) => (d) => ajouterExercice(d, { nom, categorie: 'A' }, { nouvelId: () => id });

test('Le fichier d\'exemple, marqué inventé, se charge et date les 1RM.', async () => {
  const depot = ouvrirDepot(rangementMemoire(), horloge);
  assert.match(lireDepart(texte).avertissement, /EXEMPLE INVENTÉ/);
  await charger(depot);
  const d = verifier(await depot.lire());
  assert.equal(d.exercices.length, 8);
  assert.equal(d.prDepart.length, 3);
  assert.equal(d.reglages.tableauRPE[5][8], 45);
  assert.ok(d.mouvements.every((m) => m.modifieLe === '2030-03-04T18:00:00.000Z'));
});

test('Un chargement peut être annulé, et recharger le même fichier ne change rien.', async () => {
  const depot = ouvrirDepot(rangementMemoire(), horloge);
  await depot.ecrire(ajouter('Mon exercice', 'a-moi'));
  const avant = await depot.lire();
  await charger(depot);
  await charger(depot);
  assert.equal(await depot.annuler(), true);
  assert.deepEqual(await depot.lire(), avant);
});

test('Avant de charger, l\'appli annonce les exercices ajoutés à la main qui seront remplacés ou disparaîtront.', async () => {
  const depot = ouvrirDepot(rangementMemoire(), horloge);
  await depot.ecrire(ajouter('curl HALTERES', 'a-moi'));
  await depot.ecrire(ajouter('Mon exercice', 'a-moi-2'));
  const plan = planDepart(await depot.lire(), lireDepart(texte));
  assert.deepEqual(plan.remplaces, ['curl HALTERES']);
  assert.deepEqual(plan.disparaissent, ['Mon exercice']);
  await charger(depot);
  const noms = (await depot.lire()).exercices.map((e) => e.nom);
  assert.ok(noms.includes('Curl haltères') && !noms.includes('curl HALTERES') && !noms.includes('Mon exercice'));
});

test('Dès qu\'un bloc ou une séance existe, le chargement est refusé sans toucher aux données.', async () => {
  for (const contenu of [
    { blocs: [{ id: 'b', nom: 'Bloc', semaines: 4 }] },
    { seances: [{ id: 's', libre: true }] },
  ]) {
    const depot = ouvrirDepot(rangementMemoire(), horloge);
    await depot.ecrire(() => ({ ...donneesVides(), ...contenu }));
    const avant = await depot.lire();
    await assert.rejects(charger(depot), { code: 'seances-presentes' });
    assert.throws(() => planDepart(avant, lireDepart(texte)), { code: 'seances-presentes' });
    assert.deepEqual(await depot.lire(), avant);
  }
});

test('Un fichier de départ abîmé ou d\'un autre format est refusé sans toucher aux données.', async () => {
  const depot = ouvrirDepot(rangementMemoire(), horloge);
  await charger(depot);
  const avant = await depot.lire();
  const abimes = [
    (f) => { f.versionDepart = 2; },
    (f) => { f.appli = 'autre'; },
    (f) => { delete f.tableauRPE; },
    (f) => { f.seances = []; },
    (f) => { f.exercices[0].coeficient = 1; },
    (f) => { f.exercices[0].zones = ['jambes']; },
    (f) => { f.exercices[1].nom = 'SQUAT'; },
    (f) => { f.exercices[1].id = f.exercices[0].id; },
    (f) => { f.mouvements[0].unRM = '200'; },
    (f) => { f.mouvements.push({ id: 'presse', unRM: 10 }); },
    (f) => { f.mouvements.push({ ...f.mouvements[0] }); },
    (f) => { f.prDepart[0].exerciceId = 'inconnu'; },
    (f) => { f.tableauRPE[11] = { 8: 50 }; },
    (f) => { f.tableauRPE[5][8] = 101; },
  ];
  for (const [i, abimer] of abimes.entries()) {
    const fichier = JSON.parse(texte);
    abimer(fichier);
    assert.throws(() => charger(depot, JSON.stringify(fichier)), { name: 'Refus' }, `abîmé n° ${i}`);
  }
  for (const contenu of [texte.slice(0, 100), 'null', '[]']) {
    assert.throws(() => lireDepart(contenu), { name: 'Refus' });
  }
  assert.deepEqual(await depot.lire(), avant);
});

test('Une sauvegarde et un fichier de départ ne se confondent pas.', () => {
  const sauvegarde = JSON.stringify({ appli: 'appli-muscu', versionSchema: VERSION_SCHEMA, donnees: donneesVides() });
  assert.throws(() => lireDepart(sauvegarde), /sauvegarde/);
  assert.throws(() => lireSauvegarde(texte), { code: 'pas-une-sauvegarde' });
});

test('Aucun fichier privé « donnees-privees » n\'est suivi par Git.', () => {
  const git = (...args) => execFileSync('git', args, { cwd: racine, encoding: 'utf8' });
  const prives = (liste) => liste.split('\n').filter((c) => /(^|\/)donnees-privees/.test(c));
  assert.deepEqual(prives(git('ls-files')), []);
  // Et Git refuse de lui-même d'en ajouter un.
  git('check-ignore', '--no-index', 'donnees-privees.json', 'exemples/donnees-privees-copie.json');
});
