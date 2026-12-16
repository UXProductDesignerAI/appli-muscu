import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fabrique } from './fabrique.js';
import { saisirSerie } from '../calcul/saisie.js';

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
