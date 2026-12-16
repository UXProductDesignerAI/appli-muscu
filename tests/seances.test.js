import test from 'node:test';
import assert from 'node:assert/strict';
import { fabrique } from './fabrique.js';
import {
  statutSeance, seancesDeLaSemaine, semaineAAfficher, dureeMinutes, objectifs, repsCommePrevu,
} from '../calcul/seances.js';

const statut = (f, s) => statutSeance(f.donnees, s).statut;

test('Une séance sans aucune saisie est « à faire »', () => {
  const f = fabrique();
  const s = f.seance();
  f.ligne(s, 'squat');
  assert.equal(statut(f, s), 'à faire');
});

test('Une série avec une charge mais sans reps laisse la ligne incomplète : séance « en cours »', () => {
  const f = fabrique();
  const s = f.seance();
  f.noter(f.ligne(s, 'squat'), [5, 100], [5, 100], [null, 100]);
  assert.equal(statut(f, s), 'en cours');
});

test('Toutes les lignes remplies : séance « terminée »', () => {
  const f = fabrique();
  const s = f.seance();
  f.faite(f.ligne(s, 'squat'));
  f.faite(f.ligne(s, 'curl'));
  assert.equal(statut(f, s), 'terminée');
});

test('Force complète et un accessoire vide : « terminée, accessoires 2/3 », même si l’exercice est marqué sauté', () => {
  const f = fabrique();
  const s = f.seance();
  f.faite(f.ligne(s, 'squat'));
  f.faite(f.ligne(s, 'curl'));
  f.faite(f.ligne(s, 'rowing'));
  f.ligne(s, 'gainage', { saute: true });
  assert.deepEqual(statutSeance(f.donnees, s), {
    statut: 'terminée, accessoires incomplets',
    accessoires: { faits: 2, total: 3 },
  });
});

test('Une séance sans aucune saisie reste « à faire », même si une séance plus tardive est saisie', () => {
  const f = fabrique();
  const sautee = f.seance({ numero: 1 });
  f.ligne(sautee, 'squat');
  f.noter(f.ligne(f.seance({ numero: 2 }), 'squat'), [5, 100]);
  f.noter(f.ligne(f.seance({ semaine: 2 }), 'squat'), [5, 100]);
  assert.equal(statut(f, sautee), 'à faire');
});

test('Une séance commencée avec la force incomplète devient « non terminée » dès qu’une plus tardive est saisie', () => {
  const f = fabrique();
  const commencee = f.seance({ numero: 1 });
  f.noter(f.ligne(commencee, 'squat'), [5, 100]);
  assert.equal(statut(f, commencee), 'en cours');
  f.noter(f.ligne(f.seance({ semaine: 2 }), 'squat'), [5, 100]);
  assert.equal(statut(f, commencee), 'non terminée');
});

test('Une séance libre est « à faire », puis « terminée » dès la première série', () => {
  const f = fabrique();
  const s = f.seance({ libre: true });
  const l = f.ligne(s, 'curl');
  assert.equal(statut(f, s), 'à faire');
  f.noter(l, [10, 20]);
  assert.equal(statut(f, s), 'terminée');
});

test('La liste d’une semaine donne ses séances dans l’ordre prévu, avec statut et lignes', () => {
  const f = fabrique();
  const s2 = f.seance({ numero: 2 });
  const s1 = f.seance({ numero: 1 });
  f.ligne(s1, 'squat', { seriesPrevues: 4, repsMin: 3, repsMax: 3, rpe: 8, chargeCible: 60 });
  f.faite(f.ligne(s2, 'squat'));
  f.ligne(s2, 'curl');
  f.seance({ semaine: 2 });
  f.seance({ libre: true });
  const liste = seancesDeLaSemaine(f.donnees, 'b1', 1);
  assert.deepEqual(liste.map((e) => [e.seance.id, e.statut]), [
    [s1.id, 'à faire'],
    [s2.id, 'terminée, accessoires incomplets'],
  ]);
  assert.deepEqual(liste[1].accessoires, { faits: 0, total: 1 });
  const { seriesPrevues, repsMin, repsMax, rpe, chargeCible } = liste[0].lignes[0];
  assert.deepEqual([seriesPrevues, repsMin, repsMax, rpe, chargeCible], [4, 3, 3, 8, 60]);
});

test('Les semaines à venir se consultent comme les autres', () => {
  const f = fabrique();
  f.faite(f.ligne(f.seance({ semaine: 1 }), 'squat'));
  const future = f.seance({ semaine: 4 });
  f.ligne(future, 'squat', { rpe: 8.5, chargeCible: 120 });
  const [entree] = seancesDeLaSemaine(f.donnees, 'b1', 4);
  assert.equal(entree.seance.id, future.id);
  assert.equal(entree.statut, 'à faire');
  assert.equal(entree.lignes[0].chargeCible, 120);
  assert.deepEqual(seancesDeLaSemaine(f.donnees, 'b1', 3), []);
});

test('Un bloc sans aucune saisie s’ouvre sur la semaine 1', () => {
  const f = fabrique();
  f.ligne(f.seance({ semaine: 1 }), 'squat');
  f.ligne(f.seance({ semaine: 2 }), 'squat');
  assert.equal(semaineAAfficher(f.donnees, 'b1'), 1);
});

test('L’accueil s’ouvre sur la semaine la plus avancée saisie, même après un rattrapage ou une séance libre', () => {
  const f = fabrique();
  f.noter(f.ligne(f.seance({ semaine: 2 }), 'squat'), [5, 100, new Date(2026, 2, 9, 18, 0)]);
  f.noter(f.ligne(f.seance({ semaine: 1 }), 'squat'), [5, 100, new Date(2026, 2, 11, 18, 0)]);
  f.noter(f.ligne(f.seance({ libre: true }), 'curl'), [10, 20]);
  f.ligne(f.seance({ semaine: 3 }), 'squat');
  assert.equal(semaineAAfficher(f.donnees, 'b1'), 2);
});

test('La durée va de la première à la dernière série quand la séance est saisie le jour même', () => {
  const f = fabrique();
  const s = f.seance();
  f.noter(f.ligne(s, 'squat'), [5, 100, new Date(2026, 2, 4, 18, 0)], [5, 100, new Date(2026, 2, 4, 19, 15)]);
  assert.equal(dureeMinutes(f.donnees, s), 75);
});

test('Une séance saisie après coup n’affiche pas de durée', () => {
  const f = fabrique();
  const s = f.seance({ date: '2026-03-02' });
  f.noter(f.ligne(s, 'squat'), [5, 100, new Date(2026, 2, 4, 18, 0)], [5, 100, new Date(2026, 2, 4, 18, 5)]);
  assert.equal(dureeMinutes(f.donnees, s), null);
});

test('Une rep de moins sur une ligne donne « objectifs 3/4 atteints », sans compter les accessoires', () => {
  const f = fabrique();
  const s = f.seance();
  f.faite(f.ligne(s, 'squat'));
  f.faite(f.ligne(s, 'couche'));
  f.faite(f.ligne(s, 'terre'));
  f.noter(f.ligne(s, 'squatPause'), [5, 100], [5, 100], [4, 100]);
  f.ligne(s, 'curl');
  assert.deepEqual(objectifs(f.donnees, s), { atteints: 3, total: 4 });
});

test('Une charge baissée (95 au lieu de 100) avec toutes les reps compte comme atteinte', () => {
  const f = fabrique();
  const s = f.seance();
  f.noter(f.ligne(s, 'squat'), [5, 95], [5, 95], [5, 95]);
  assert.deepEqual(objectifs(f.donnees, s), { atteints: 1, total: 1 });
});

test('Avec une fourchette de reps, atteindre le bas de la fourchette suffit', () => {
  const f = fabrique();
  const s = f.seance();
  f.noter(f.ligne(s, 'squat', { repsMin: 8, repsMax: 10, seriesPrevues: 1 }), [8, 50]);
  assert.deepEqual(objectifs(f.donnees, s), { atteints: 1, total: 1 });
});

test('Une séance pas commencée n’affiche aucun compteur d’objectifs', () => {
  const f = fabrique();
  const s = f.seance();
  f.ligne(s, 'squat');
  assert.equal(objectifs(f.donnees, s), null);
});

test('« Comme prévu » donne les reps pour un nombre fixe, et n’existe pas pour une fourchette', () => {
  assert.equal(repsCommePrevu({ repsMin: 5, repsMax: 5 }), 5);
  assert.equal(repsCommePrevu({ repsMin: 8, repsMax: 10 }), null);
});
