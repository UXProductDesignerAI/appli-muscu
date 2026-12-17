// Exercices et réglages (US-10, 21, 22, 28). Données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fabrique, tableauFactice, unRMInventes } from './fabrique.js';
import { donneesVides, verifier, unRMDe, prDeDepart, ZONES } from '../stockage/schema.js';
import {
  ajouterExercice, renommerExercice, listeExercices, ficheExercice, raisonNonSupprimable, supprimerExercice,
} from '../calcul/exercices.js';
import { changer1RM, changerCoefficient, changerCaseRPE, lireNombre } from '../calcul/reglages.js';
import { suggestionPoids } from '../calcul/charges.js';
import { tableauPR } from '../calcul/pr.js';
import { tonnage } from '../calcul/tonnage.js';

const horloge = { maintenant: () => new Date('2030-03-04T18:00:00Z') };
const nom = (d, id) => d.exercices.find((e) => e.id === id).nom;

// Un bloc en cours avec un squat et un rowing notés, et un PR de départ.
function jeu() {
  const f = fabrique();
  const seance = f.seance();
  const squat = f.ligne(seance, 'squat');
  const rowing = f.ligne(seance, 'rowing');
  f.noter(squat, [5, 100, '2030-03-01T17:00:00Z']);
  f.noter(rowing, [10, 50, '2030-03-01T17:10:00Z']);
  const donnees = structuredClone({
    ...donneesVides(),
    ...f.donnees,
    mouvements: Object.entries(unRMInventes).map(([id, unRM]) => ({ id, nom: id, unRM })),
    prDepart: [{ exerciceId: 'squat', reps: 3, charge: 135.5 }],
    reglages: { tableauRPE: tableauFactice(), derniereSauvegarde: null },
  });
  donnees.blocs[0].etat = 'en cours';
  return verifier(donnees);
}

test('Changer le 1RM du squat ne change aucune ligne déjà saisie, mais les suggestions suivantes.', () => {
  const avant = jeu();
  const apres = verifier(changer1RM(avant, 'squat', lireNombre('202,5'), horloge));
  assert.deepEqual(apres.lignes, avant.lignes);
  assert.deepEqual(apres.series, avant.series);
  // La suggestion d'une ligne écrite après suit le nouveau 1RM : 50 % de 200 = 100, de 202,5 = 102,5.
  const suggerer = (d) => suggestionPoids({
    exercice: d.exercices[0], ligne: { ...avant.lignes[0], rpe: 9 },
    tableauRPE: d.reglages.tableauRPE, unRM: unRMDe(d),
  });
  assert.equal(suggerer(avant), 100);
  assert.equal(suggerer(apres), 102.5);
  assert.equal(apres.mouvements.find((m) => m.id === 'squat').unRM, 202.5);
});

test('La date de modification d\'un 1RM est remplie seulement quand la valeur change.', () => {
  const avant = jeu();
  assert.equal(changer1RM(avant, 'squat', 200, horloge), avant);
  const apres = changer1RM(avant, 'squat', 202.5, horloge);
  assert.equal(apres.mouvements.find((m) => m.id === 'squat').modifieLe, '2030-03-04T18:00:00.000Z');
  assert.equal(apres.mouvements.find((m) => m.id === 'couche').modifieLe, undefined);
});

test('Un coefficient ou une case du tableau RPE se change sans toucher aux lignes saisies ; une valeur impossible est refusée.', () => {
  const avant = jeu();
  let apres = changerCoefficient(avant, 'squatPause', 0.8);
  apres = changerCaseRPE(apres, 5, 7, 66);
  apres = verifier(changerCaseRPE(apres, 5, 7.5, null));
  assert.deepEqual(apres.lignes, avant.lignes);
  assert.equal(apres.exercices.find((e) => e.id === 'squatPause').coefficient, 0.8);
  assert.equal(apres.reglages.tableauRPE[5][7], 66);
  assert.equal(apres.reglages.tableauRPE[5][7.5], undefined);
  for (const essai of [
    () => changerCoefficient(avant, 'squat', 0.8), () => changerCoefficient(avant, 'squatPause', 0),
    () => changerCaseRPE(avant, 5, 7, 120), () => changer1RM(avant, 'squat', 0, horloge), () => lireNombre('abc'),
  ]) assert.throws(essai, { name: 'Refus' });
});

test('Un exercice ajouté apparaît dans la liste et dans le sélecteur, y compris dans une appli vide.', () => {
  const apres = verifier(ajouterExercice(donneesVides(),
    { nom: '  Squat   tempo ', categorie: 'S', zones: ['quadriceps'], coefficient: 0.5 }, { nouvelId: () => 'neuf' }));
  assert.deepEqual(listeExercices(apres).map((e) => e.nom), ['Squat tempo']);
  assert.equal(apres.exercices[0].mouvement, 'squat');
  assert.equal(apres.mouvements.length, 3);
});

test('Renommer un exercice garde son historique, ses PR et son tonnage, et le nouveau nom s\'affiche.', () => {
  const avant = jeu();
  const apres = verifier(renommerExercice(avant, 'squat', 'Squat barre basse'));
  assert.deepEqual(apres.lignes, avant.lignes);
  assert.deepEqual(apres.series, avant.series);
  assert.deepEqual(tableauPR(apres, prDeDepart(apres)), tableauPR(avant, prDeDepart(avant)));
  assert.equal(tonnage(apres, { exerciceId: 'squat' }), tonnage(avant, { exerciceId: 'squat' }));
  assert.equal(nom(apres, 'squat'), 'Squat barre basse');
  assert.ok(listeExercices(apres).some((e) => e.nom === 'Squat barre basse'));
  assert.equal(ficheExercice(apres, 'squat', '2030-03-04').exercice.nom, 'Squat barre basse');
});

test('Un nom déjà pris par un autre exercice est refusé, même avec d\'autres majuscules ou accents.', () => {
  const avant = jeu();
  for (const essai of ['Rowing', ' rOWING ', 'developpe  COUCHE', '   ']) {
    assert.throws(() => renommerExercice(avant, 'squat', essai), { name: 'Refus' }, essai);
  }
  assert.throws(() => ajouterExercice(avant, { nom: 'curl', categorie: 'A' }, { nouvelId: () => 'x' }),
    { code: 'nom-pris' });
  assert.equal(nom(renommerExercice(avant, 'squat', 'SQUAT'), 'squat'), 'SQUAT'); // son propre nom
});

test('Le schéma n\'accepte que les sept zones ; un exercice sans zone est accepté.', () => {
  assert.equal(ZONES.length, 7);
  for (const zone of ['jambes', 'abdominaux', 'mollets', 'fessiers', 'bas du dos']) {
    assert.throws(() => verifier(ajouterExercice(donneesVides(),
      { nom: 'x', categorie: 'A', zones: [zone] }, { nouvelId: () => 'x' })), { code: 'donnees-invalides' }, zone);
  }
  verifier(ajouterExercice(donneesVides(), { nom: 'x', categorie: 'A', zones: [] }, { nouvelId: () => 'x' }));
});

test('La liste se filtre par zone et par type.', () => {
  const d = jeu();
  const ids = (filtres) => listeExercices(d, filtres).map((e) => e.id).sort();
  assert.deepEqual(ids({ zone: 'dos' }), ['rowing', 'terre']);
  assert.deepEqual(ids({ type: 'accessoire' }), ['curl', 'gainage', 'rowing']);
  assert.deepEqual(ids({ zone: 'dos', type: 'force' }), ['terre']);
});

test('La fiche dit le bloc en cours, le record, et les jours depuis la dernière fois seulement hors bloc en cours.', () => {
  const d = jeu();
  const dedans = ficheExercice(d, 'squat', '2030-03-04');
  assert.equal(dedans.dansBlocEnCours, true);
  assert.equal(dedans.joursDepuis, null);
  assert.deepEqual(dedans.record, { charge: 135.5, reps: 3 }); // le PR de départ
  d.blocs[0].etat = 'archivé';
  const dehors = ficheExercice(d, 'rowing', '2030-03-04');
  assert.equal(dehors.dansBlocEnCours, false);
  assert.equal(dehors.joursDepuis, 3);
  assert.deepEqual(dehors.record, { charge: 50, reps: 10 });
  assert.deepEqual(ficheExercice(d, 'curl', '2030-03-04'),
    { exercice: d.exercices.find((e) => e.id === 'curl'), dansBlocEnCours: false, record: null, joursDepuis: null });
});

const refuse = (donnees, id, phrase) => {
  assert.equal(raisonNonSupprimable(donnees, id), phrase);
  assert.throws(() => supprimerExercice(donnees, id), { name: 'Refus', message: phrase });
};

test('Un exercice ajouté à la main et jamais utilisé se supprime, et quitte la liste (US-33).', () => {
  const avec = ajouterExercice(jeu(), { nom: 'Essai inventé', categorie: 'A', zones: ['dos'] }, { nouvelId: () => 'essai' });
  assert.equal(raisonNonSupprimable(avec, 'essai'), null);
  const apres = verifier(supprimerExercice(avec, 'essai'));
  assert.deepEqual(apres, jeu()); // rien d'autre ne bouge
  assert.ok(!listeExercices(apres).some((e) => e.id === 'essai'));
});

test('Un exercice utilisé dans un bloc, une séance libre ou un PR de départ reste, et l\'appli dit pourquoi.', () => {
  const donnees = jeu();
  refuse(donnees, 'rowing', 'Impossible de le supprimer : il sert dans un bloc.');
  const libre = structuredClone(donnees);
  libre.seances.push({ id: 'sl', libre: true });
  libre.lignes.push({ id: 'll', seanceId: 'sl', exerciceId: 'curl', ordre: 1 });
  refuse(verifier(libre), 'curl', 'Impossible de le supprimer : il sert dans une séance.');
  const pr = structuredClone(donnees);
  pr.prDepart.push({ exerciceId: 'gainage', reps: 1, charge: 10 });
  refuse(verifier(pr), 'gainage', 'Impossible de le supprimer : il a un PR de départ.');
  pr.prDepart.push({ exerciceId: 'rowing', reps: 1, charge: 10 });
  refuse(verifier(pr), 'rowing', 'Impossible de le supprimer : il sert dans un bloc et il a un PR de départ.');
});

test('Les trois exercices de compétition ne se suppriment jamais, même inutilisés.', () => {
  const donnees = { ...jeu(), lignes: [], series: [], prDepart: [] };
  for (const id of ['squat', 'couche', 'terre']) {
    refuse(donnees, id, 'Exercice de compétition : il ne se supprime jamais.');
  }
  assert.equal(raisonNonSupprimable(donnees, 'squatPause'), null);
});
