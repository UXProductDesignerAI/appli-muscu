import test from 'node:test';
import assert from 'node:assert/strict';
import { fabrique, tableauFactice, unRMInventes } from './fabrique.js';
import { genererSemaines, planSuppression, appliquerSuppression, copierBloc } from '../calcul/blocs.js';

const generer = (f, n = 4) =>
  genererSemaines(f.donnees, 'b1', n, { tableauRPE: tableauFactice(), unRM: unRMInventes, nouvelId: f.nouvelId });

test('Les semaines 2 à 4 montent le RPE de 0,5 par semaine et recalculent les kilos de force', () => {
  const f = fabrique();
  f.ligne(f.seance(), 'squat', { repsMin: 4, repsMax: 4 });
  const { seances, lignes } = generer(f);
  assert.deepEqual(seances.map((s) => s.semaine), [2, 3, 4]);
  assert.deepEqual(lignes.map((l) => l.rpe), [7.5, 8, 8.5]);
  assert.deepEqual(lignes.map((l) => l.chargeCible), [82.5, 87.5, 92.5]);
});

test('La hausse de RPE se règle ligne par ligne et le RPE s’arrête à 10, même sur 6 semaines', () => {
  const f = fabrique();
  f.ligne(f.seance(), 'squat', { pasRpe: 1 });
  assert.deepEqual(generer(f, 6).lignes.map((l) => l.rpe), [8, 9, 10, 10, 10]);
});

test('Un accessoire garde sa charge, seul son RPE monte', () => {
  const f = fabrique();
  f.ligne(f.seance(), 'curl', { chargeCible: null });
  const [ligne] = generer(f, 2).lignes;
  assert.equal(ligne.rpe, 7.5);
  assert.equal(ligne.chargeCible, null);
});

test('Une ligne de force à fourchette n’a pas de charge calculée les semaines suivantes', () => {
  const f = fabrique();
  f.ligne(f.seance(), 'squat', { repsMin: 4, repsMax: 6 });
  assert.equal(generer(f, 2).lignes[0].chargeCible, null);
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
  f.faite(f.ligne(s, 'squat', { saute: true, noteCoach: 'lent' }));
  const copie = copierBloc(f.donnees, 'b1', 'Bloc suivant', { nouvelId: f.nouvelId });
  assert.deepEqual(copie.series, []);
  assert.deepEqual(copie.seances, [
    { libre: false, numero: 1, id: copie.seances[0].id, blocId: copie.bloc.id, semaine: 1 },
  ]);
  const [l] = copie.lignes;
  assert.deepEqual(
    [l.repsMin, l.rpe, l.chargeCible, l.noteCoach, l.saute],
    [5, 7, 100, 'lent', undefined],
  );
  assert.notEqual(l.id, f.donnees.lignes[0].id);
});
