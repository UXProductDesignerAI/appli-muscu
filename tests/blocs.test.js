import test from 'node:test';
import assert from 'node:assert/strict';
import { fabrique } from './fabrique.js';
import { genererSemaines, planSuppression, appliquerSuppression, copierBloc } from '../calcul/blocs.js';

const generer = (f, n = 4) =>
  genererSemaines(f.donnees, 'b1', n, { nouvelId: f.nouvelId });

test('Les semaines 2 à 4 montent le RPE de 0,5 par semaine et la charge de 2,5 kg par semaine', () => {
  const f = fabrique();
  f.ligne(f.seance(), 'squat', { repsMin: 4, repsMax: 4, chargeCible: 80 });
  const { seances, lignes } = generer(f);
  assert.deepEqual(seances.map((s) => s.semaine), [2, 3, 4]);
  assert.deepEqual(lignes.map((l) => l.rpe), [7.5, 8, 8.5]);
  assert.deepEqual(lignes.map((l) => l.chargeCible), [82.5, 85, 87.5]);
});

test('La hausse de 2,5 kg vaut pour tous les exercices, accessoires compris ; elle se règle par ligne (0 = poids fixe)', () => {
  const f = fabrique();
  const s = f.seance();
  f.ligne(s, 'curl', { chargeCible: 20 });
  f.ligne(s, 'couche', { chargeCible: 90, pasCharge: 1.25 });
  f.ligne(s, 'terre', { chargeCible: 140, pasCharge: 0 });
  const { lignes } = generer(f, 3);
  const de = (id) => lignes.filter((l) => l.exerciceId === id).map((l) => l.chargeCible);
  assert.deepEqual([de('curl'), de('couche'), de('terre')], [[22.5, 25], [91.25, 92.5], [140, 140]]);
});

test('La hausse de RPE se règle ligne par ligne et le RPE s’arrête à 10, même sur 6 semaines', () => {
  const f = fabrique();
  f.ligne(f.seance(), 'squat', { pasRpe: 1 });
  assert.deepEqual(generer(f, 6).lignes.map((l) => l.rpe), [8, 9, 10, 10, 10]);
});

test('Sans charge en semaine 1, rien à faire monter : seul le RPE monte', () => {
  const f = fabrique();
  f.ligne(f.seance(), 'curl', { chargeCible: null });
  const [ligne] = generer(f, 2).lignes;
  assert.equal(ligne.rpe, 7.5);
  assert.equal(ligne.chargeCible, null);
});

test('Un ancien bloc à fourchette de charge : seule la charge basse monte, la borne haute n\'est pas recopiée', () => {
  const f = fabrique();
  f.ligne(f.seance(), 'squat', { chargeCible: 87.5, chargeCibleMax: 92.5, pasCharge: 2.5, chargeManuelle: true });
  const { lignes } = generer(f, 3);
  assert.deepEqual(lignes.map((l) => l.chargeCible), [90, 92.5]);
  assert.ok(lignes.every((l) => !('chargeCibleMax' in l) && !('chargeManuelle' in l)));
});

test('La génération n’écrase pas une semaine existante et ne touche jamais une saisie', () => {
  const f = fabrique();
  const s1 = f.seance({ date: '2026-03-02', note: 'ok' });
  f.faite(f.ligne(s1, 'squat'));
  f.faite(f.ligne(f.seance({ semaine: 3 }), 'squat'));
  const avant = structuredClone(f.donnees);
  const neuf = generer(f);
  assert.deepEqual(neuf.seances.map((s) => s.semaine), [2, 4]);
  assert.deepEqual(f.donnees, avant);
  assert.ok(neuf.seances.every((s) => !s.date && !s.note));
  assert.equal(neuf.series, undefined);
});

test('La suppression étendue garde les semaines déjà notées et annonce le décompte', () => {
  const f = fabrique();
  const lignes = [1, 2, 3, 4].map((semaine) => f.ligne(f.seance({ semaine }), 'squat'));
  f.noter(lignes[2], [null, 100]);
  const plan = planSuppression(f.donnees, lignes[1].id);
  assert.deepEqual(plan, { aRetirer: [lignes[1].id, lignes[3].id], gardees: [lignes[2].id] });
  const apres = appliquerSuppression(f.donnees, plan);
  assert.deepEqual(apres.lignes.map((l) => l.id), [lignes[0].id, lignes[2].id]);
  assert.equal(apres.series.length, 1);
});

test('La suppression étendue ne touche pas les autres numéros de séance', () => {
  const f = fabrique();
  const a = f.ligne(f.seance({ numero: 1 }), 'squat');
  f.ligne(f.seance({ numero: 2, semaine: 2 }), 'squat');
  assert.deepEqual(planSuppression(f.donnees, a.id).aRetirer, [a.id]);
});

test('Même exercice deux fois : la 2e ligne ne retire que les 2es lignes', () => {
  const f = fabrique();
  const [s1, s2] = [1, 2].map((semaine) => f.seance({ semaine }));
  f.ligne(s1, 'squat');
  const b1 = f.ligne(s1, 'squat');
  f.ligne(s2, 'squat');
  const b2 = f.ligne(s2, 'squat');
  assert.deepEqual(planSuppression(f.donnees, b1.id).aRetirer, [b1.id, b2.id]);
});

test('La copie d’un bloc reprend le programme et aucune saisie', () => {
  const f = fabrique();
  const s = f.seance({ date: '2026-03-02', note: 'dur' });
  f.faite(f.ligne(s, 'squat', { saute: true, note: 'lent' }));
  const copie = copierBloc(f.donnees, 'b1', 'Bloc suivant', { nouvelId: f.nouvelId });
  assert.deepEqual(copie.series, []);
  assert.deepEqual(copie.seances, [
    { libre: false, numero: 1, id: copie.seances[0].id, blocId: copie.bloc.id, semaine: 1 },
  ]);
  const [l] = copie.lignes;
  assert.deepEqual(
    [l.repsMin, l.rpe, l.chargeCible, l.note, l.saute],
    [5, 7, 100, 'lent', undefined],
  );
  assert.notEqual(l.id, f.donnees.lignes[0].id);
});
