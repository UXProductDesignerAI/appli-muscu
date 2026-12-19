import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fabrique } from './fabrique.js';
import {
  saisirSerie, propositions, derniereFois, valeursNotees, semaineDerniere, faitLigne, defaireLigne, typeExercice,
} from '../calcul/saisie.js';
import { verifier, donneesVides } from '../stockage/schema.js';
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

test('Les reps fixes, la charge cible et le RPE prévu sont proposés, rien n\'est enregistré.', () => {
  const f = fabrique();
  const l = f.ligne(f.seance(), 'squat'); // 3 x 5 @ 7, charge cible 100
  assert.deepEqual(propositions(f.donnees, l), { reps: 5, charge: 100, rpe: 7 });
  assert.deepEqual(f.donnees.series, []);
});

test('Une fourchette de reps ne propose pas de reps ; une ancienne fourchette de charge se lit par sa borne basse.', () => {
  const f = fabrique();
  const s = f.seance();
  const reps = f.ligne(s, 'squat', { repsMin: 8, repsMax: 10, rpe: null });
  const ancienne = f.ligne(s, 'squat', { chargeCible: 87.5, chargeCibleMax: 92.5 });
  assert.deepEqual(propositions(f.donnees, reps), { reps: null, charge: 100, rpe: null });
  assert.deepEqual(propositions(f.donnees, ancienne), { reps: 5, charge: 87.5, rpe: 7 });
});

test('Sans charge cible, la charge proposée est la dernière charge saisie pour l\'exercice ; sinon rien.', () => {
  const f = fabrique();
  const avant = f.seance({ numero: 1 });
  const maintenant = f.seance({ numero: 2 });
  const cible = f.ligne(maintenant, 'curl', { chargeCible: undefined, repsMin: 10, repsMax: 10 });
  assert.deepEqual(propositions(f.donnees, cible), { reps: 10, charge: null, rpe: 7 });
  f.noter(f.ligne(avant, 'curl'), [10, 20, '2030-03-01T10:00:00Z'], [10, 22.5, '2030-03-01T10:05:00Z']);
  assert.deepEqual(propositions(f.donnees, cible), { reps: 10, charge: 22.5, rpe: 7 });
  assert.deepEqual(derniereFois(f.donnees, 'curl', maintenant.id), { reps: 10, charge: 22.5 });
  assert.equal(derniereFois(f.donnees, 'curl', avant.id), null); // la séance courante ne compte pas
});

test('« Fait » enregistre toutes les séries prévues avec les mêmes reps, charge et RPE réalisé ; la ligne est complète.', () => {
  const f = fabrique();
  const s = f.seance();
  const l = f.ligne(s, 'squat'); // 3 séries
  const d = faitLigne(f.donnees, l.id, { reps: 5, charge: 105, rpe: 7.5 }, ctx);
  assert.deepEqual(d.series.map((x) => [x.rang, x.reps, x.charge, x.rpe]), [[1, 5, 105, 7.5], [2, 5, 105, 7.5], [3, 5, 105, 7.5]]);
  assert.equal(ligneComplete(d, l), true);
  assert.equal(tonnageSeance(d, s.id), 1575);
  assert.deepEqual(f.donnees.series, []); // les données reçues ne changent pas
  verifier({ ...donneesVides(), ...d, blocs: [{ id: 'b1', nom: 'B', semaines: 4, etat: 'en cours' }],
    exercices: d.exercices.map((e) => ({ mouvement: null, ...e })) , mouvements: [{ id: 'squat' }, { id: 'couche' }, { id: 'terre' }] });
});

test('Le RPE réalisé est facultatif : sans RPE, la série n\'en porte pas ; refaire « Fait » le corrige.', () => {
  const f = fabrique();
  const l = f.ligne(f.seance(), 'squat');
  const sans = faitLigne(f.donnees, l.id, { reps: 5, charge: 100, rpe: null }, ctx);
  assert.ok(sans.series.every((x) => !('rpe' in x)));
  const avec = faitLigne(sans, l.id, { reps: 5, charge: 100, rpe: 8 }, ctx);
  assert.deepEqual(avec.series.map((x) => x.rpe), [8, 8, 8]);
  assert.equal(avec.series.length, 3);
  assert.deepEqual(valeursNotees(avec, l), { reps: 5, charge: 100, rpe: 8, uniformes: true, series: avec.series });
  assert.throws(() => faitLigne(f.donnees, l.id, { reps: 5, charge: 100, rpe: 7.3 }, ctx), { name: 'Refus', message: /RPE/ });
});

test('« Fait » refuse des reps ou une charge vides ou à zéro, et rien n\'est enregistré.', () => {
  const f = fabrique();
  const l = f.ligne(f.seance(), 'curl');
  for (const valeurs of [{ reps: null, charge: 100 }, { reps: 5, charge: null }, { reps: 5, charge: 0 }, { reps: 0, charge: 100 }, {}]) {
    assert.throws(() => faitLigne(f.donnees, l.id, valeurs, ctx), { name: 'Refus' });
  }
  assert.deepEqual(f.donnees.series, []);
});

test('Une ligne à fourchette de reps se note comme une autre dès que les reps sont tapées.', () => {
  const f = fabrique();
  const l = f.ligne(f.seance(), 'squat', { repsMin: 8, repsMax: 10 });
  assert.equal(faitLigne(f.donnees, l.id, { reps: 9, charge: 100, rpe: null }, ctx).series.length, 3);
});

test('« Défaire » n\'efface que cette ligne.', () => {
  const f = fabrique();
  const s = f.seance();
  const a = f.ligne(s, 'squat');
  const b = f.ligne(s, 'couche');
  f.faite(b);
  const d = faitLigne(f.donnees, a.id, { reps: 5, charge: 100, rpe: null }, ctx);
  const apres = defaireLigne(d, a.id);
  assert.equal(apres.series.filter((x) => x.ligneId === a.id).length, 0);
  assert.equal(apres.series.filter((x) => x.ligneId === b.id).length, 3);
});

test('Des séries notées différemment (anciennes saisies) : la première est montrée, « uniformes » est faux.', () => {
  const f = fabrique();
  const l = f.ligne(f.seance(), 'squat', { seriesPrevues: 2 });
  f.noter(l, [5, 100], [5, 102.5], [5, 105]);
  const notees = valeursNotees(f.donnees, l);
  assert.deepEqual([notees.reps, notees.charge, notees.uniformes, notees.series.length], [5, 100, false, 3]);
  assert.equal(valeursNotees(fabrique().donnees, l), null);
});

test('Repère « Sem. dernière » : la même ligne de la même séance, une semaine avant.', () => {
  const f = fabrique();
  const s1 = f.seance({ semaine: 1, numero: 2 });
  const s2 = f.seance({ semaine: 2, numero: 2 });
  const autre = f.seance({ semaine: 1, numero: 1 });
  const haut = f.ligne(s1, 'squat'); // top set puis back-off : deux lignes du même exercice
  const bas = f.ligne(s1, 'squat');
  f.noter(haut, [3, 125, '2030-03-01T10:00:00Z']);
  f.noter(bas, [5, 107.5, '2030-03-01T10:05:00Z']);
  f.donnees.series.find((x) => x.ligneId === bas.id).rpe = 6.5;
  f.noter(f.ligne(autre, 'squat'), [5, 200, '2030-03-01T09:00:00Z']);
  const haut2 = f.ligne(s2, 'squat');
  const bas2 = f.ligne(s2, 'squat');
  assert.deepEqual(semaineDerniere(f.donnees, haut2), { reps: 3, charge: 125, rpe: null });
  assert.deepEqual(semaineDerniere(f.donnees, bas2), { reps: 5, charge: 107.5, rpe: 6.5 });
  assert.equal(semaineDerniere(f.donnees, haut), null); // semaine 1 : rien avant
});

test('Repère « Sem. dernière » : caché sans saisie la semaine d\'avant et sur une séance libre.', () => {
  const f = fabrique();
  f.ligne(f.seance({ semaine: 1 }), 'squat');
  const l2 = f.ligne(f.seance({ semaine: 2 }), 'squat');
  assert.equal(semaineDerniere(f.donnees, l2), null);
  assert.equal(semaineDerniere(f.donnees, f.ligne(f.seance({ libre: true }), 'squat')), null);
});

test('Type d\'exercice : compétition, variante (force qui n\'est pas la compétition) ou accessoire.', () => {
  const f = fabrique();
  assert.deepEqual(['squat', 'squatPause', 'curl'].map((id) => typeExercice(f.donnees, id)), ['Compétition', 'Variante', 'Accessoire']);
});

test('Le RPE réalisé d\'une série est vérifié par le stockage ; une série d\'avant, sans RPE, se relit.', () => {
  const f = fabrique();
  const l = f.ligne(f.seance(), 'squat');
  const base = () => ({ ...donneesVides(), ...structuredClone(f.donnees),
    blocs: [{ id: 'b1', nom: 'B', semaines: 4, etat: 'en cours' }],
    exercices: f.donnees.exercices.map((e) => ({ mouvement: null, ...e })), mouvements: [{ id: 'squat' }, { id: 'couche' }, { id: 'terre' }] });
  const avec = (rpe) => ({ ...base(), series: [{ id: 'x', ligneId: l.id, rang: 1, reps: 5, charge: 100, ...rpe }] });
  verifier(avec({}));
  verifier(avec({ rpe: 8.5 }));
  for (const faux of [0, 10.5, 7.3, '8']) assert.throws(() => verifier(avec({ rpe: faux })), { name: 'Refus' });
});
