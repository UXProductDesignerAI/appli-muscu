import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fabrique } from './fabrique.js';
import {
  saisirSerie, propositions, derniereFois, faitPossible, validerSerie, faitLigne, defaireLigne, rangsDe,
} from '../calcul/saisie.js';
import { ligneComplete } from '../calcul/seances.js';
import { tonnageSeance } from '../calcul/seances.js';

const a = (heure) => ({ nouvelId: () => 'neuf', maintenant: () => new Date(`2030-03-04T${heure}:00Z`) });

function uneLigne() {
  const f = fabrique();
  return { donnees: f.donnees, ligneId: f.ligne(f.seance(), 'squat').id };
}

test('Une série saisie garde son heure d\'origine quand je la corrige.', () => {
  const { donnees, ligneId } = uneLigne();
  const une = saisirSerie(donnees, { ligneId, rang: 1, reps: 5, charge: 100 }, a('17:00'));
  const deux = saisirSerie(une, { ligneId, rang: 1, charge: 102.5 }, a('19:00'));
  assert.deepEqual(deux.series, [
    { id: 'neuf', ligneId, rang: 1, reps: 5, charge: 102.5, horodatage: '2030-03-04T17:00:00.000Z' },
  ]);
  assert.equal(une.series[0].charge, 100); // les données reçues ne sont pas modifiées
});

test('Une série sans charge saisie reste sans charge.', () => {
  const { donnees, ligneId } = uneLigne(); // la ligne a une charge cible de 100
  const une = saisirSerie(donnees, { ligneId, rang: 1, reps: 5 }, a('17:00'));
  assert.equal(une.series[0].charge, null);
  assert.deepEqual(saisirSerie(donnees, { ligneId, rang: 1 }, a('17:00')).series, []);
  assert.deepEqual(saisirSerie(une, { ligneId, rang: 1, reps: null }, a('17:01')).series, []);
});

// ---------- Écran de séance (US-37) ----------

const ctx = { nouvelId: (() => { let n = 0; return () => `s${(n += 1)}`; })(), maintenant: () => new Date('2030-03-04T17:00:00Z') };

test('Les reps fixes et la charge fixe sont proposées, rien n\'est enregistré.', () => {
  const f = fabrique();
  const l = f.ligne(f.seance(), 'squat'); // 3 x 5, charge cible 100
  assert.deepEqual(propositions(f.donnees, l), { reps: 5, charge: 100 });
  assert.deepEqual(f.donnees.series, []);
});

test('Une fourchette de reps ne propose pas de reps ; une fourchette de charge ne propose pas de charge, ni de « Fait ».', () => {
  const f = fabrique();
  const s = f.seance();
  const reps = f.ligne(s, 'squat', { repsMin: 8, repsMax: 10 });
  const charge = f.ligne(s, 'squat', { chargeCible: 87.5, chargeCibleMax: 92.5 });
  assert.deepEqual(propositions(f.donnees, reps), { reps: null, charge: 100 });
  assert.deepEqual(propositions(f.donnees, charge), { reps: 5, charge: null });
  assert.equal(faitPossible(f.donnees, reps), false);
  assert.equal(faitPossible(f.donnees, charge), false);
});

test('Sans charge cible, la charge proposée est la dernière charge saisie pour l\'exercice ; sinon rien.', () => {
  const f = fabrique();
  const avant = f.seance({ numero: 1 });
  const maintenant = f.seance({ numero: 2 });
  const cible = f.ligne(maintenant, 'curl', { chargeCible: undefined, repsMin: 10, repsMax: 10 });
  assert.deepEqual(propositions(f.donnees, cible), { reps: 10, charge: null });
  f.noter(f.ligne(avant, 'curl'), [10, 20, '2030-03-01T10:00:00Z'], [10, 22.5, '2030-03-01T10:05:00Z']);
  assert.deepEqual(propositions(f.donnees, cible), { reps: 10, charge: 22.5 });
  assert.deepEqual(derniereFois(f.donnees, 'curl', maintenant.id), { reps: 10, charge: 22.5 });
  assert.equal(derniereFois(f.donnees, 'curl', avant.id), null); // la séance courante ne compte pas
});

test('« Dernière fois » prend la séance la plus récente, pas la plus lourde.', () => {
  const f = fabrique();
  const vieille = f.seance({ numero: 1 });
  const recente = f.seance({ numero: 2 });
  const courante = f.seance({ numero: 3 });
  f.noter(f.ligne(vieille, 'squat'), [5, 140, '2030-03-01T10:00:00Z']);
  f.noter(f.ligne(recente, 'squat'), [5, 120, '2030-03-02T10:00:00Z']);
  assert.deepEqual(derniereFois(f.donnees, 'squat', courante.id), { reps: 5, charge: 120 });
});

test('La coche d\'une série enregistre ce qui est affiché, rien de plus.', () => {
  const f = fabrique();
  const l = f.ligne(f.seance(), 'squat');
  const d = validerSerie(f.donnees, { ligneId: l.id, rang: 2, reps: 5, charge: 100 }, ctx);
  assert.deepEqual(d.series.map((s) => [s.rang, s.reps, s.charge]), [[2, 5, 100]]);
  assert.deepEqual(f.donnees.series, []); // les données reçues ne changent pas
});

test('Une coche sans reps ou sans charge (vide ou 0) est refusée en français.', () => {
  const f = fabrique();
  const l = f.ligne(f.seance(), 'squat');
  for (const valeurs of [{ reps: null, charge: 100 }, { reps: 5, charge: null }, { reps: 5, charge: 0 }, { reps: 0, charge: 100 }]) {
    assert.throws(() => validerSerie(f.donnees, { ligneId: l.id, rang: 1, ...valeurs }, ctx), { name: 'Refus', message: /Série 1/ });
  }
});

test('« Fait » enregistre toutes les séries prévues avec les valeurs affichées ; la ligne est complète.', () => {
  const f = fabrique();
  const s = f.seance();
  const l = f.ligne(s, 'squat');
  const valeurs = { 1: { reps: 5, charge: 100 }, 2: { reps: 5, charge: 100 }, 3: { reps: 4, charge: 100 } };
  const d = faitLigne(f.donnees, l.id, valeurs, ctx);
  assert.equal(d.series.length, 3);
  assert.equal(ligneComplete(d, l), true);
  assert.equal(tonnageSeance(d, s.id), 1400);
});

test('« Fait » refuse une ligne dont une série n\'a pas de charge, et rien n\'est enregistré.', () => {
  const f = fabrique();
  const l = f.ligne(f.seance(), 'curl', { chargeCible: undefined, repsMin: 10, repsMax: 10 });
  assert.throws(() => faitLigne(f.donnees, l.id, {}, ctx), { name: 'Refus', message: /charge/ });
  assert.deepEqual(f.donnees.series, []);
});

test('« Fait » n\'existe pas sur une séance libre ni sur une fourchette.', () => {
  const f = fabrique();
  const libre = f.ligne(f.seance({ libre: true }), 'squat');
  const fourchette = f.ligne(f.seance({ numero: 2 }), 'squat', { repsMin: 8, repsMax: 10 });
  for (const l of [libre, fourchette]) {
    assert.equal(faitPossible(f.donnees, l), false);
    assert.throws(() => faitLigne(f.donnees, l.id, {}, ctx), { name: 'Refus' });
  }
});

test('« Fait » ne touche pas à ce que j\'ai déjà noté ailleurs, et « Défaire » n\'efface que cette ligne.', () => {
  const f = fabrique();
  const s = f.seance();
  const a = f.ligne(s, 'squat');
  const b = f.ligne(s, 'couche');
  f.faite(b);
  const d = faitLigne(f.donnees, a.id, { 1: { reps: 5, charge: 100 }, 2: { reps: 5, charge: 100 }, 3: { reps: 5, charge: 100 } }, ctx);
  const apres = defaireLigne(d, a.id);
  assert.equal(apres.series.filter((x) => x.ligneId === a.id).length, 0);
  assert.equal(apres.series.filter((x) => x.ligneId === b.id).length, 3);
});

test('Les séries déjà notées au-delà du prévu restent affichées.', () => {
  const f = fabrique();
  const l = f.ligne(f.seance(), 'squat', { seriesPrevues: 2 });
  f.noter(l, [5, 100], [5, 100], [5, 100]);
  assert.deepEqual(rangsDe(f.donnees, l), [1, 2, 3]);
});
