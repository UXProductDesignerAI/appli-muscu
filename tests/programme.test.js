import test from 'node:test';
import assert from 'node:assert/strict';
import { fabrique, tableauFactice } from './fabrique.js';
import {
  creerBloc, ajouterCopie, ajouterSeance, enregistrerLigne, deplacerLigne, planGeneration, genererDansBloc,
  supprimerSeance, supprimerBloc,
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

test('Créer un bloc : nom obligatoire, 1 à 6 semaines, le précédent est archivé.', () => {
  const { donnees } = monde();
  const d = verifier(creerBloc(donnees, { nom: '  Bloc  neuf ', semaines: 6 }, ids));
  assert.deepEqual(d.blocs.map((b) => [b.nom, b.etat]), [['Bloc test', 'archivé'], ['Bloc neuf', 'en cours']]);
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
  assert.deepEqual(d.blocs.map((b) => b.etat), ['archivé', 'en cours']);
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
