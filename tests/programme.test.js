import test from 'node:test';
import assert from 'node:assert/strict';
import { fabrique, tableauFactice } from './fabrique.js';
import {
  creerBloc, ajouterCopie, ajouterSeance, enregistrerLigne, deplacerLigne, planGeneration, genererDansBloc,
  supprimerSeance, supprimerBloc, planRegeneration, regenererDansBloc,
} from '../calcul/blocs.js';
import { detailSuggestion } from '../calcul/charges.js';
import { donneesVides, verifier, MOUVEMENTS } from '../stockage/schema.js';

// Jeu complet et valide au sens du stockage.
function monde() {
  const f = fabrique();
  const mouvements = MOUVEMENTS.map(({ id, nom }, i) => ({ id, nom, unRM: [200, 120, 240][i] }));
  const exercices = f.donnees.exercices.map((e) => ({ mouvement: null, ...e }));
  const donnees = {
    ...donneesVides(), ...f.donnees, mouvements, exercices,
    blocs: [{ id: 'b1', nom: 'Bloc test', semaines: 4, etat: 'en cours' }],
    reglages: { tableauRPE: tableauFactice(), derniereSauvegarde: null },
  };
  return { f, donnees };
}
let n = 0;
const ids = { nouvelId: () => `neuf${(n += 1)}` };
const ligneSaisie = { exerciceId: 'squat', seriesPrevues: 3, repsMin: 5, rpe: 7, chargeCible: 80, note: ' lent ' };

test('Créer un bloc : nom obligatoire, 1 à 6 semaines, le précédent passe à « passé ».', () => {
  const { donnees } = monde();
  const d = verifier(creerBloc(donnees, { nom: '  Bloc  neuf ', semaines: 6 }, ids));
  assert.deepEqual(d.blocs.map((b) => [b.nom, b.etat]), [['Bloc test', 'passé'], ['Bloc neuf', 'en cours']]);
  for (const faux of [{ nom: ' ', semaines: 4 }, { nom: 'a', semaines: 7 }, { nom: 'a', semaines: 2.5 }]) {
    assert.throws(() => creerBloc(donnees, faux, ids), { name: 'Refus' });
  }
});

test('La séance ajoutée prend le premier numéro libre, six au plus.', () => {
  let { donnees } = monde();
  for (let i = 0; i < 6; i += 1) donnees = ajouterSeance(donnees, 'b1', 1, ids);
  assert.deepEqual(donnees.seances.map((s) => s.numero), [1, 2, 3, 4, 5, 6]);
  assert.throws(() => ajouterSeance(donnees, 'b1', 1, ids), { name: 'Refus' });
  const troue = supprimerSeance(donnees, donnees.seances[1].id);
  assert.equal(ajouterSeance(troue, 'b1', 1, ids).seances.at(-1).numero, 2);
});

test('Lignes : ajout en fin, modification sur place, déplacement, saisies refusées.', () => {
  let d = ajouterSeance(monde().donnees, 'b1', 1, ids);
  const seance = d.seances[0].id;
  d = enregistrerLigne(d, seance, null, ligneSaisie, ids);
  d = enregistrerLigne(d, seance, null, { ...ligneSaisie, exerciceId: 'curl', repsMin: 8, repsMax: 10 }, ids);
  verifier(d);
  const [a, b] = d.lignes;
  assert.deepEqual([a.ordre, a.repsMax, a.pasRpe, a.note], [1, 5, 0.5, 'lent']);
  d = enregistrerLigne(d, seance, a.id, { ...ligneSaisie, chargeCible: null }, ids);
  assert.deepEqual([d.lignes.length, d.lignes[0].id, d.lignes[0].chargeCible], [2, a.id, null]);
  d = deplacerLigne(d, b.id, -1);
  assert.deepEqual(d.lignes.map((l) => [l.id, l.ordre]), [[a.id, 2], [b.id, 1]]);
  assert.equal(deplacerLigne(d, b.id, -1), d);
  for (const faux of [{ exerciceId: 'x' }, { seriesPrevues: 0 }, { repsMin: null }, { repsMax: 4 }, { rpe: 7.3 }, { pasRpe: 0.25 }]) {
    assert.throws(() => enregistrerLigne(d, seance, null, { ...ligneSaisie, ...faux }, ids), { name: 'Refus' });
  }
});

test('Générer : annonce les semaines créées, gardées et les lignes de force sans charge.', () => {
  const { f, donnees } = monde();
  f.ligne(f.seance(), 'squat', { repsMin: 4, repsMax: 6 });
  f.seance({ semaine: 3 });
  const plan = planGeneration(donnees, 'b1', ids);
  assert.deepEqual([plan.semaines, plan.gardees, plan.sansCharge], [[2, 4], [3], 2]);
  assert.equal(genererDansBloc(donnees, 'b1', ids).seances.length, 4);
});

test('Générer est refusé tant qu\'une séance de la semaine 1 est vide.', () => {
  const { f, donnees } = monde();
  assert.throws(() => planGeneration(donnees, 'b1', ids), { name: 'Refus' });
  f.seance();
  assert.throws(() => planGeneration(donnees, 'b1', ids), { name: 'Refus' });
});

test('La copie ajoutée au stockage est valide et devient le bloc en cours.', () => {
  const { f, donnees } = monde();
  f.faite(f.ligne(f.seance(), 'squat'));
  const d = verifier(ajouterCopie(donnees, 'b1', 'Suivant', ids));
  assert.deepEqual(d.blocs.map((b) => b.etat), ['passé', 'en cours']);
  assert.equal(d.lignes.length, 2);
  assert.equal(d.series.length, 3);
});

test('US-34 : sans saisie on supprime ; une seule saisie, même incomplète, garde la séance et le bloc.', () => {
  const { f, donnees } = monde();
  const vide = f.seance();
  f.ligne(vide, 'squat');
  const commencee = f.seance({ numero: 2 });
  f.noter(f.ligne(commencee, 'squat'), [null, 100]);
  assert.throws(() => supprimerSeance(donnees, commencee.id), { name: 'Refus' });
  assert.throws(() => supprimerBloc(donnees, 'b1'), { name: 'Refus' });
  const apres = verifier(supprimerSeance(donnees, vide.id));
  assert.deepEqual([apres.seances.length, apres.lignes.length, apres.seances[0].numero], [1, 1, 2]);

  const deux = creerBloc(monde().donnees, { nom: 'Erreur', semaines: 4 }, ids);
  const reste = verifier(supprimerBloc(deux, deux.blocs[1].id));
  assert.deepEqual(reste.blocs.map((b) => [b.id, b.etat]), [['b1', 'en cours']]);
  assert.deepEqual(reste.exercices, deux.exercices);
});

test('Le détail de la suggestion montre le calcul.', () => {
  const { donnees } = monde();
  const exercice = donnees.exercices.find((e) => e.id === 'squatPause');
  const detail = detailSuggestion({
    exercice, ligne: { repsMin: 4, repsMax: 4, rpe: 7 }, tableauRPE: tableauFactice(), unRM: { squat: 200 },
  });
  assert.deepEqual(detail, { pourcentage: 39, reference: 200, coefficient: 0.5, brut: 39, kg: 40 });
});

// Une ligne de squat dans la semaine 1, puis les semaines 2 à 4 créées d'après elle.
function bloc4(champs = {}) {
  const { f, donnees } = monde();
  const s1 = f.seance();
  const l1 = f.ligne(s1, 'squat', { repsMin: 4, repsMax: 4, rpe: 9, chargeCible: null, ...champs });
  return { donnees, s1, l1, genere: regenererDansBloc(donnees, 'b1', ids) };
}
const des = (d, semaine, champ) => d.lignes
  .filter((l) => d.seances.find((s) => s.id === l.seanceId).semaine === semaine).map((l) => l[champ]);

test('US-36 : une charge saisie à la main passe avant le tableau, avec sa hausse sur les deux bornes.', () => {
  const { genere } = bloc4({ chargeCible: 87.5, chargeCibleMax: 92.5, pasCharge: 2.5, chargeManuelle: true });
  assert.deepEqual([2, 3, 4].map((w) => [des(genere, w, 'chargeCible')[0], des(genere, w, 'chargeCibleMax')[0]]),
    [[90, 95], [92.5, 97.5], [95, 100]]);
  verifier(genere);
});

test('US-36 : une hausse de 0 fixe le poids ; un accessoire suit la même règle.', () => {
  const sans = bloc4({ chargeCible: 100, pasCharge: 0, chargeManuelle: true }).genere;
  assert.deepEqual([2, 3, 4].map((w) => des(sans, w, 'chargeCible')[0]), [100, 100, 100]);
  const { f, donnees } = monde();
  f.ligne(f.seance(), 'curl', { chargeCible: 20, pasCharge: 1.25, chargeManuelle: true });
  const d = regenererDansBloc(donnees, 'b1', ids);
  assert.deepEqual([2, 3, 4].map((w) => des(d, w, 'chargeCible')[0]), [21.25, 22.5, 23.75]);
});

test('US-36 : charge vide, ou venue de « Prendre » (non manuelle), reste calculée par le tableau.', () => {
  for (const champs of [{ chargeCible: null }, { chargeCible: 77.5, chargeManuelle: false }, { chargeCible: 77.5 },
    { chargeCible: 77.5, chargeManuelle: true }]) { // un poids seul tapé à la main suit aussi le tableau
    const { genere } = bloc4({ rpe: 7, ...champs });
    assert.deepEqual([2, 3, 4].map((w) => des(genere, w, 'chargeCible')[0]), [82.5, 87.5, 92.5]);
  }
});

test('US-36 : un poids seul, même tapé à la main, n\'est pas marqué manuel ; avec une hausse de 0 il l\'est.', () => {
  const d = ajouterSeance(monde().donnees, 'b1', 1, ids);
  const ligne = (champs) => enregistrerLigne(d, d.seances[0].id, null, { ...ligneSaisie, chargeManuelle: true, ...champs }, ids).lignes[0];
  assert.equal('chargeManuelle' in ligne({ chargeCible: 80 }), false);
  assert.equal(ligne({ chargeCible: 80, pasCharge: 0 }).chargeManuelle, true);
  assert.equal(ligne({ chargeCible: 80, chargeCibleMax: 85 }).chargeManuelle, true);
});

test('US-36 : la fourchette et la hausse sont vérifiées ; « Prendre » en fait un poids unique.', () => {
  let d = ajouterSeance(monde().donnees, 'b1', 1, ids);
  const seance = d.seances[0].id;
  const ligne = (champs) => enregistrerLigne(d, seance, null, { ...ligneSaisie, ...champs }, ids);
  d = verifier(ligne({ chargeCible: 87.5, chargeCibleMax: 92.5, pasCharge: 2.5, chargeManuelle: true }));
  assert.deepEqual(d.lignes[0], { ...d.lignes[0], chargeCible: 87.5, chargeCibleMax: 92.5, pasCharge: 2.5, chargeManuelle: true });
  for (const faux of [{ chargeCibleMax: 85 }, { chargeCible: null, chargeCibleMax: 90 }, { chargeCible: null, pasCharge: 2 }, { pasCharge: -1 }]) {
    assert.throws(() => ligne({ chargeCible: 87.5, ...faux }), { name: 'Refus' });
  }
  const prise = enregistrerLigne(d, seance, d.lignes[0].id,
    { ...ligneSaisie, chargeCible: 77.5, chargeCibleMax: null, pasCharge: null, chargeManuelle: false }, ids);
  assert.deepEqual([prise.lignes[0].chargeCibleMax, prise.lignes[0].pasCharge, 'chargeManuelle' in prise.lignes[0]], [null, null, false]);
});

test('US-36 : une base ou une sauvegarde sans les nouveaux champs se relit ; une fourchette à l\'envers est refusée.', () => {
  const { genere } = bloc4({ rpe: 7 });
  assert.ok(genere.lignes.every((l) => !('chargeCibleMax' in l) && !('pasCharge' in l)));
  verifier(genere);
  const faux = structuredClone(genere);
  Object.assign(faux.lignes[0], { chargeCible: 90, chargeCibleMax: 80 });
  assert.throws(() => verifier(faux), { name: 'Refus' });
  const seul = structuredClone(genere);
  Object.assign(seul.lignes[0], { chargeCible: null, pasCharge: 2.5 });
  assert.throws(() => verifier(seul), { name: 'Refus' });
});

test('US-35 : régénérer reprend le RPE corrigé de la semaine 1, sans doublon de séances ni de lignes.', () => {
  const { genere, s1, l1 } = bloc4(); // RPE 9 : 9,5 puis 10 puis 10
  assert.deepEqual([2, 3, 4].map((w) => des(genere, w, 'rpe')[0]), [9.5, 10, 10]);
  const corrige = enregistrerLigne(genere, s1.id, l1.id, { exerciceId: 'squat', seriesPrevues: 3, repsMin: 4, rpe: 7 }, ids);
  assert.deepEqual([2, 3, 4].map((w) => des(corrige, w, 'rpe')[0]), [9.5, 10, 10]); // les semaines n'ont pas bougé
  const neuf = verifier(regenererDansBloc(corrige, 'b1', ids));
  assert.deepEqual([2, 3, 4].map((w) => des(neuf, w, 'rpe')[0]), [7.5, 8, 8.5]);
  assert.deepEqual([2, 3, 4].map((w) => des(neuf, w, 'chargeCible')[0]), [82.5, 87.5, 92.5]);
  assert.deepEqual([neuf.seances.length, neuf.lignes.length], [4, 4]);
});

test('US-35 : une semaine avec une saisie, même incomplète, est gardée entière ; le décompte est annoncé.', () => {
  const { genere } = bloc4();
  const semaine3 = genere.lignes.find((l) => genere.seances.find((s) => s.id === l.seanceId).semaine === 3);
  const noté = { ...genere, series: [{ id: 'x1', ligneId: semaine3.id, rang: 1, reps: null, charge: 100 }] };
  const plan = planRegeneration(noté, 'b1', ids);
  assert.deepEqual([plan.semainesRemplacees, plan.semainesGardees, plan.lignesRemplacees, plan.lignesGardees],
    [[2, 4], [3], 2, 1]);
  const neuf = verifier(regenererDansBloc(noté, 'b1', ids));
  assert.ok(neuf.lignes.some((l) => l.id === semaine3.id), 'la ligne notée est toujours là');
  assert.deepEqual(neuf.series, noté.series);
  assert.equal(neuf.lignes.length, 4);
});

test('US-35 : une séance ajoutée à la main dans une semaine sans saisie est remplacée ; rien à faire si tout est noté.', () => {
  const { genere } = bloc4();
  const ajoute = ajouterSeance(genere, 'b1', 2, ids);
  assert.equal(ajoute.seances.length, 5);
  assert.equal(regenererDansBloc(ajoute, 'b1', ids).seances.length, 4);
  const toutes = { ...genere, series: genere.lignes.map((l, i) => ({ id: `y${i}`, ligneId: l.id, rang: 1, reps: 5, charge: 100 })) };
  const plan = planRegeneration(toutes, 'b1', ids);
  assert.deepEqual([plan.seances.length, plan.semainesGardees], [0, [2, 3, 4]]);
});
