import test from 'node:test';
import assert from 'node:assert/strict';
import { fabrique } from './fabrique.js';
import { dateRealisee } from '../calcul/commun.js';
import { tonnageLigne, tonnageSerie, tonnageSemaine, tonnage, formatTonnes, estimationBloc } from '../calcul/tonnage.js';

test('3 séries de 5 x 100 kg donnent 1,5 tonne', () => {
  const f = fabrique();
  const l = f.ligne(f.seance(), 'squat');
  f.noter(l, [5, 100], [5, 100], [5, 100]);
  assert.equal(tonnageLigne(f.donnees, l.id), 1500);
  assert.equal(formatTonnes(1500), '1,50 t');
});

test('Une série sans charge, ou sans reps, ne compte pas', () => {
  assert.equal(tonnageSerie({ reps: 5, charge: null }), 0);
  assert.equal(tonnageSerie({ reps: null, charge: 100 }), 0);
});

test('Une séance libre le même jour s’ajoute au total de la semaine', () => {
  const f = fabrique();
  f.noter(f.ligne(f.seance({ date: '2026-03-04' }), 'squat'), [5, 100]);
  f.noter(f.ligne(f.seance({ libre: true, date: '2026-03-04' }), 'curl'), [10, 20]);
  assert.equal(tonnageSemaine(f.donnees, '2026-03-04'), 700);
});

test('Une séance libre du dimanche soir compte dans sa semaine, pas dans celle du lundi matin', () => {
  const f = fabrique();
  const dimanche = f.seance({ libre: true });
  f.noter(f.ligne(dimanche, 'squat'), [1, 100, new Date(2026, 2, 8, 23, 30)]);
  const lundi = f.seance({ libre: true });
  f.noter(f.ligne(lundi, 'squat'), [1, 60, new Date(2026, 2, 9, 0, 30)]);
  assert.equal(dateRealisee(f.donnees, dimanche), '2026-03-08');
  assert.equal(tonnageSemaine(f.donnees, '2026-03-02'), 100);
  assert.equal(tonnageSemaine(f.donnees, '2026-03-09'), 60);
});

test('Une date corrigée à la main déplace le tonnage dans la bonne semaine', () => {
  const f = fabrique();
  const s = f.seance({ date: '2026-03-01' });
  f.noter(f.ligne(s, 'squat'), [1, 100, new Date(2026, 2, 3, 12)]);
  assert.equal(tonnageSemaine(f.donnees, '2026-03-03'), 0);
  assert.equal(tonnageSemaine(f.donnees, '2026-02-26'), 100);
});

test('On peut filtrer le tonnage par exercice et par dates', () => {
  const f = fabrique();
  const s = f.seance({ date: '2026-03-04' });
  f.noter(f.ligne(s, 'squat'), [5, 100]);
  f.noter(f.ligne(s, 'couche'), [5, 60]);
  assert.equal(tonnage(f.donnees, { exerciceId: 'couche' }), 300);
  assert.equal(tonnage(f.donnees, { debut: '2026-03-05' }), 0);
});

test('Un exercice à deux zones compte entièrement dans chacune', () => {
  const f = fabrique();
  f.noter(f.ligne(f.seance(), 'terre'), [5, 100]);
  assert.equal(tonnage(f.donnees, { zone: 'ischio-jambiers' }), 500);
  assert.equal(tonnage(f.donnees, { zone: 'dos' }), 500);
  assert.equal(tonnage(f.donnees), 500);
});

test('L’estimation d’un programme donne le total, par semaine et par exercice, et compte les lignes sans charge', () => {
  const f = fabrique();
  f.ligne(f.seance({ semaine: 1 }), 'squat', { repsMin: 4, repsMax: 6 });
  const s2 = f.seance({ semaine: 2 });
  f.ligne(s2, 'couche', { chargeCible: 60 });
  f.ligne(s2, 'curl', { chargeCible: null });
  assert.deepEqual(estimationBloc(f.donnees, 'b1'), {
    estime: true,
    total: 2100,
    parSemaine: { 1: 1200, 2: 900 },
    parExercice: { squat: 1200, couche: 900 },
    lignesSansCharge: 1,
  });
});
