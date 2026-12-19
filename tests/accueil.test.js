// Calculs de l'accueil (jalon 6a) : progression du bloc, zones travaillées, blocs passés. Données inventées.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fabrique } from './fabrique.js';
import {
  progressionBloc, progressionSemaine, restantesSemaine, tonnageSeance, blocEnCours, blocsPasses,
} from '../calcul/seances.js';
import { zonesTravaillees, ZONES_JAUGE, OBJECTIF_ZONE } from '../calcul/zones.js';
import { tonnageEtVariation } from '../calcul/tonnage.js';
import { reprendreBloc, renommerBloc, supprimerBloc, creerBloc, estEnCours } from '../calcul/blocs.js';

// Six séances : deux terminées (une avec accessoire vide), une en cours, une à faire,
// une « non terminée » (une plus tardive est saisie), une terminée. Plus une séance libre saisie.
function bloc() {
  const f = fabrique();
  const faire = (champs, accessoire) => {
    const s = f.seance(champs);
    f.faite(f.ligne(s, 'squat'));
    if (accessoire === 'vide') f.ligne(s, 'curl');
    return s;
  };
  faire({ semaine: 1, numero: 1 });
  faire({ semaine: 1, numero: 2 }, 'vide');
  f.noter(f.ligne(f.seance({ semaine: 2, numero: 1 }), 'squat'), [5, 100]); // en cours
  f.ligne(f.seance({ semaine: 2, numero: 2 }), 'squat'); // à faire
  f.noter(f.ligne(f.seance({ semaine: 3, numero: 1 }), 'squat'), [5, 100]); // non terminée
  faire({ semaine: 3, numero: 2 });
  f.faite(f.ligne(f.seance({ libre: true }), 'squat')); // jamais comptée dans le bloc
  return f;
}

test('Progression du bloc : « terminée » et « terminée avec accessoires incomplets » comptent, pas les autres ni les libres.', () => {
  const { donnees } = bloc();
  assert.deepEqual(progressionBloc(donnees, 'b1'), { terminees: 3, prevues: 6 });
  assert.deepEqual(progressionSemaine(donnees, 'b1', 1), { terminees: 2, prevues: 2 });
  assert.deepEqual(progressionSemaine(donnees, 'b1', 2), { terminees: 0, prevues: 2 });
  assert.deepEqual(progressionSemaine(donnees, 'b1', 3), { terminees: 1, prevues: 2 });
  assert.deepEqual([1, 2, 3, 4].map((w) => restantesSemaine(donnees, 'b1', w)), [0, 2, 1, 0]);
});

test('Tonnage d\'une séance : séries validées seulement.', () => {
  const f = fabrique();
  const s = f.seance();
  f.noter(f.ligne(s, 'squat'), [5, 100], [3, 110], [5, null]);
  assert.equal(tonnageSeance(f.donnees, s.id), 830);
  assert.equal(tonnageSeance(f.donnees, f.seance({ numero: 2 }).id), 0);
});

// Mercredi 4 mars 2026 : la semaine calendaire va du lundi 2 au dimanche 8.
const JOUR = '2026-03-04';
const fait = (donnees) => Object.fromEntries(zonesTravaillees(donnees, JOUR).map((z) => [z.id, z.fait]));

test('Zones : six zones, objectif 3, « jambes » regroupe quadriceps et ischio-jambiers.', () => {
  const f = fabrique();
  const zones = zonesTravaillees(f.donnees, JOUR);
  assert.deepEqual(zones.map((z) => z.id), ['dos', 'pectoraux', 'epaules', 'biceps', 'triceps', 'jambes']);
  assert.ok(zones.every((z) => z.fait === 0 && z.objectif === OBJECTIF_ZONE && OBJECTIF_ZONE === 3));
  assert.equal(ZONES_JAUGE.length, 6);
  const s = f.seance({ date: JOUR });
  f.faite(f.ligne(s, 'squat')); // quadriceps
  f.faite(f.ligne(s, 'terre')); // ischio-jambiers et dos
  assert.deepEqual(fait(f.donnees), { dos: 1, pectoraux: 0, epaules: 0, biceps: 0, triceps: 0, jambes: 2 });
});

test('Zones : un exercice compte une fois par séance, deux fois dans deux séances, une fois pour « jambes » même à deux zones de jambes.', () => {
  const f = fabrique();
  const mixte = { id: 'presse', nom: 'Presse', categorie: 'AS', zones: ['quadriceps', 'ischio-jambiers'] };
  const donnees = { ...f.donnees, exercices: [...f.donnees.exercices, mixte] };
  const a = f.seance({ date: JOUR });
  f.faite(f.ligne(a, 'squat'));
  f.faite(f.ligne(a, 'squat')); // même exercice deux fois dans la séance : une fois
  f.faite(f.ligne(a, 'presse'));
  assert.equal(fait(donnees).jambes, 2);
  const b = f.seance({ date: '2026-03-06', numero: 2 });
  f.faite(f.ligne(b, 'squat')); // une autre séance : on recompte
  assert.equal(fait(donnees).jambes, 3);
});

test('Zones : semaine calendaire, séances libres comprises, séries validées seulement.', () => {
  const f = fabrique();
  f.faite(f.ligne(f.seance({ date: '2026-03-01' }), 'squat')); // dimanche d'avant
  f.faite(f.ligne(f.seance({ date: '2026-03-09', numero: 2 }), 'squat')); // lundi d'après
  f.noter(f.ligne(f.seance({ date: JOUR, numero: 3 }), 'squat'), [5, null]); // reps sans charge
  f.noter(f.ligne(f.seance({ date: JOUR, numero: 4 }), 'curl'), [null, 20]); // charge sans reps
  assert.equal(Object.values(fait(f.donnees)).reduce((a, b) => a + b, 0), 0);
  f.faite(f.ligne(f.seance({ libre: true, date: JOUR }), 'curl'));
  assert.equal(fait(f.donnees).biceps, 1);
});

test('Reprendre, renommer et supprimer un bloc passé ; l\'ancien « archivé » se lit comme « passé ».', () => {
  const donnees = {
    blocs: [
      { id: 'a', nom: 'Ancien', semaines: 4, etat: 'archivé' },
      { id: 'p', nom: 'Passé', semaines: 4, etat: 'passé' },
      { id: 'c', nom: 'Courant', semaines: 4, etat: 'en cours' },
    ],
    seances: [], lignes: [], series: [],
  };
  assert.equal(blocEnCours(donnees).id, 'c');
  assert.deepEqual(blocsPasses(donnees).map((b) => b.id), ['p', 'a']);
  const repris = reprendreBloc(donnees, 'a');
  assert.deepEqual(repris.blocs.map((b) => [b.id, b.etat]), [['a', 'en cours'], ['p', 'passé'], ['c', 'passé']]);
  assert.equal(repris.blocs.filter(estEnCours).length, 1);
  assert.equal(renommerBloc(donnees, 'p', '  Bloc  17 ').blocs[1].nom, 'Bloc 17');
  assert.throws(() => renommerBloc(donnees, 'p', ' '), { name: 'Refus' });
  assert.throws(() => reprendreBloc(donnees, 'x'), { name: 'Refus' });
  // Créer un bloc écrit « passé » (jamais « archivé ») sur l'ancien bloc en cours.
  const neuf = creerBloc(donnees, { nom: 'Neuf', semaines: 4 }, { nouvelId: () => 'n' });
  assert.deepEqual(neuf.blocs.map((b) => b.etat), ['archivé', 'passé', 'passé', 'en cours']);
  // Supprimer un bloc passé sans saisie ne change pas le bloc en cours.
  assert.deepEqual(supprimerBloc(donnees, 'p').blocs.map((b) => [b.id, b.etat]), [['a', 'archivé'], ['c', 'en cours']]);
});

test('Tonnage de la semaine et variation par rapport à la précédente.', () => {
  const f = fabrique();
  f.faite(f.ligne(f.seance({ date: '2026-02-25' }), 'squat', { seriesPrevues: 2 })); // 2 x 5 x 100 = 1000
  f.faite(f.ligne(f.seance({ date: JOUR, numero: 2 }), 'squat', { seriesPrevues: 3 })); // 1500
  const r = tonnageEtVariation(f.donnees, JOUR);
  assert.deepEqual([r.courant, r.avant, r.variation], [1500, 1000, 0.5]);
  assert.equal(tonnageEtVariation(f.donnees, '2026-02-25').variation, null); // pas de semaine d'avant
});
