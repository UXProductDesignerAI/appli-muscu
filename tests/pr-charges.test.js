import test from 'node:test';
import assert from 'node:assert/strict';
import { fabrique, tableauFactice, unRMInventes } from './fabrique.js';
import { tableauPR, estNouveauPR, enHausse } from '../calcul/pr.js';
import { suggestionPoids, arrondi } from '../calcul/charges.js';

const depart = { squat: { 4: 100 } };

test('100 kg x 4 avec un PR à 100 ne change rien et ne donne pas de badge', () => {
  const f = fabrique();
  const squat = f.donnees.exercices[0];
  assert.equal(estNouveauPR(depart, squat, { reps: 4, charge: 100 }), false);
  f.noter(f.ligne(f.seance(), 'squat'), [4, 100]);
  assert.equal(tableauPR(f.donnees, depart).squat[4], 100);
});

test('102,5 kg x 4 donne le badge « nouveau PR » et le tableau affiche 102,5', () => {
  const f = fabrique();
  assert.equal(estNouveauPR(depart, f.donnees.exercices[0], { reps: 4, charge: 102.5 }), true);
  f.noter(f.ligne(f.seance({ libre: true }), 'squat'), [4, 102.5]);
  assert.equal(tableauPR(f.donnees, depart).squat[4], 102.5);
});

test('Un format jamais fait donne le badge, et reste absent du tableau tant qu’il n’est pas fait', () => {
  const f = fabrique();
  assert.equal(tableauPR(f.donnees, depart).squat[3], undefined);
  assert.equal(estNouveauPR(depart, f.donnees.exercices[0], { reps: 3, charge: 50 }), true);
});

test('Une variante a son propre tableau ; accessoires, 11 reps et séries incomplètes ne font pas de PR', () => {
  const f = fabrique();
  const s = f.seance();
  f.noter(f.ligne(s, 'squatPause'), [4, 130]);
  f.noter(f.ligne(s, 'curl'), [4, 30]);
  f.noter(f.ligne(s, 'squat'), [11, 140], [null, 200]);
  assert.deepEqual(tableauPR(f.donnees, depart), { squat: { 4: 100 }, squatPause: { 4: 130 } });
});

test('La flèche apparaît quand un bloc fait monter le meilleur poids d’un format', () => {
  const f = fabrique();
  f.noter(f.ligne(f.seance({ blocId: 'b0' }), 'squat'), [4, 100]);
  f.noter(f.ligne(f.seance({ blocId: 'b1' }), 'squat'), [4, 105]);
  assert.equal(enHausse(f.donnees, 'b0', 'b1', 'squat', 4), true);
  assert.equal(enHausse(f.donnees, 'b0', 'b1', 'squat', 5), false);
});

const suggere = (exerciceId, champs, table = tableauFactice()) =>
  suggestionPoids({
    exercice: fabrique().donnees.exercices.find((e) => e.id === exerciceId),
    ligne: { repsMin: 4, repsMax: 4, rpe: 7, ...champs },
    tableauRPE: table,
    unRM: unRMInventes,
  });

test('La suggestion applique le pourcentage du tableau factice au 1RM et arrondit à 2,5 kg', () => {
  assert.equal(suggere('squat', {}), 77.5); // 39 % de 200 = 78
});

test('La suggestion d’une variante tient compte de son coefficient', () => {
  assert.equal(suggere('squatPause', {}), 40); // 78 x 0,5 = 39
});

test('L’arrondi va au multiple de 2,5 kg le plus proche, vers le haut à égalité', () => {
  assert.equal(arrondi(101.2), 100);
  assert.equal(arrondi(101.25), 102.5);
});

test('Pas de suggestion pour un accessoire ni pour une fourchette de reps', () => {
  assert.equal(suggere('curl', {}), null);
  assert.equal(suggere('squat', { repsMax: 6 }), null);
});

test('Pas de suggestion hors des limites : RPE 3,5, RPE 7,2, 11 reps', () => {
  assert.equal(suggere('squat', { rpe: 3.5 }), null);
  assert.equal(suggere('squat', { rpe: 7.2 }), null);
  assert.equal(suggere('squat', { repsMin: 11, repsMax: 11 }), null);
});

test('Une case manquante du tableau RPE ne donne aucune suggestion', () => {
  const table = tableauFactice();
  delete table[4][7];
  assert.equal(suggere('squat', {}, table), null);
});
