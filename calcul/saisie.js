// Saisir ou corriger une série (US-02, US-20). Aucun écran, aucun stockage.
// Rend de nouvelles données sans modifier celles reçues.
// reps / charge / rpe : une valeur = la noter ; null = effacer ; absent = ne pas toucher.
// Le RPE réalisé est facultatif ; une série sans reps ni charge n'existe pas.
// La charge cible n'est jamais recopiée (US-03).
import { saisi, serieValide, seriesDe, lignesDe, seancesDuBloc, estForce, exerciceDe } from './commun.js';
import { Refus } from '../stockage/schema.js';

export function saisirSerie(donnees, { ligneId, rang, reps, charge, rpe }, { nouvelId, maintenant }) {
  const ancienne = donnees.series.find((s) => s.ligneId === ligneId && s.rang === rang);
  const serie = {
    id: ancienne?.id,
    ligneId,
    rang,
    reps: reps === undefined ? ancienne?.reps ?? null : reps,
    charge: charge === undefined ? ancienne?.charge ?? null : charge,
    rpe: rpe === undefined ? ancienne?.rpe ?? null : rpe,
    // L'heure de la première saisie reste, même après une correction.
    horodatage: ancienne?.horodatage ?? maintenant().toISOString(),
  };
  const autres = donnees.series.filter((s) => s !== ancienne);
  if (!saisi(serie.reps) && !saisi(serie.charge)) return { ...donnees, series: autres };
  if (!saisi(serie.rpe)) delete serie.rpe;
  serie.id ??= nouvelId();
  return {
    ...donnees,
    series: ancienne ? donnees.series.map((s) => (s === ancienne ? serie : s)) : [...autres, serie],
  };
}

// ---------- Écran de séance (US-37) ----------
// Une ligne d'écran = une ligne du programme : « Fait » note d'un geste toutes ses séries avec les mêmes valeurs.
// Une valeur « proposée » n'est jamais enregistrée toute seule (SPEC §6.1, US-03).

// Dernière fois qu'un exercice a été saisi, hors la séance « sauf » : la série la plus lourde
// de la séance qui a la série saisie la plus récente. null si jamais fait.
export function derniereFois(donnees, exerciceId, sauf) {
  const lignes = donnees.lignes.filter((l) => l.exerciceId === exerciceId && l.seanceId !== sauf);
  const seanceDe = (serie) => lignes.find((l) => l.id === serie.ligneId).seanceId;
  const valides = donnees.series.filter((s) => lignes.some((l) => l.id === s.ligneId) && serieValide(s));
  if (!valides.length) return null;
  const recente = valides.reduce((a, b) => ((b.horodatage ?? '') > (a.horodatage ?? '') ? b : a));
  const memes = valides.filter((s) => seanceDe(s) === seanceDe(recente));
  const lourde = memes.reduce((a, b) => (b.charge > a.charge || (b.charge === a.charge && b.reps > a.reps) ? b : a));
  return { reps: lourde.reps, charge: lourde.charge };
}

const laPlusLourde = (series) =>
  series.reduce((a, b) => (b.charge > a.charge || (b.charge === a.charge && b.reps > a.reps) ? b : a));

// Repère « Sem. dernière » : la même ligne (même séance, même exercice) la semaine d'avant.
// null s'il n'y en a pas ou si rien n'y est noté.
export function semaineDerniere(donnees, ligne) {
  const seance = donnees.seances.find((s) => s.id === ligne.seanceId);
  if (!seance || seance.libre || !(seance.semaine > 1)) return null;
  const avant = seancesDuBloc(donnees, seance.blocId)
    .find((s) => s.numero === seance.numero && s.semaine === seance.semaine - 1);
  if (!avant) return null;
  const memes = (seanceId) => lignesDe(donnees, seanceId).filter((l) => l.exerciceId === ligne.exerciceId);
  const source = memes(avant.id)[memes(seance.id).findIndex((l) => l.id === ligne.id)];
  const valides = source ? seriesDe(donnees, source.id).filter(serieValide) : [];
  if (!valides.length) return null;
  const { reps, charge, rpe } = laPlusLourde(valides);
  return { reps, charge, rpe: rpe ?? null };
}

// Valeurs proposées pour la ligne (null = rien à proposer).
// Reps : seulement si elles sont fixes. Charge : la charge cible, sinon la dernière charge saisie pour l'exercice.
// RPE : le RPE prévu.
export function propositions(donnees, ligne) {
  const reps = saisi(ligne.repsMin) && ligne.repsMin === ligne.repsMax ? ligne.repsMin : null;
  const charge = saisi(ligne.chargeCible) ? ligne.chargeCible
    : derniereFois(donnees, ligne.exerciceId, ligne.seanceId)?.charge ?? null;
  return { reps, charge, rpe: saisi(ligne.rpe) ? ligne.rpe : null };
}

// Ce qui est noté sur la ligne : les valeurs de sa première série, et « uniformes » si les autres séries
// sont identiques. null si aucune série n'est validée.
export function valeursNotees(donnees, ligne) {
  const series = seriesDe(donnees, ligne.id).filter(serieValide);
  if (!series.length) return null;
  const [premiere] = series;
  const rpeDe = (s) => (saisi(s.rpe) ? s.rpe : null);
  return {
    reps: premiere.reps, charge: premiere.charge, rpe: rpeDe(premiere),
    uniformes: series.every((s) => s.reps === premiere.reps && s.charge === premiere.charge && rpeDe(s) === rpeDe(premiere)),
    series,
  };
}

const positif = (v) => saisi(v) && v > 0;
export const rpeValide = (v) => Number.isFinite(v) && v >= 1 && v <= 10 && Number.isInteger(v * 2);

// « Fait » : toutes les séries prévues de la ligne, d'un geste. « valeurs » : ce que l'écran affiche.
// Reps et charge sont obligatoires (jamais l'un sans l'autre, jamais 0) ; le RPE est facultatif.
export function faitLigne(donnees, ligneId, { reps, charge, rpe }, contexte) {
  const ligne = donnees.lignes.find((l) => l.id === ligneId);
  if (!positif(reps)) throw new Refus('reps', 'Indiquez les reps.');
  if (!positif(charge)) throw new Refus('charge', 'Indiquez une charge supérieure à 0.');
  if (saisi(rpe) && !rpeValide(rpe)) throw new Refus('rpe', 'RPE : de 1 à 10, par demi-points.');
  let suite = donnees;
  for (let rang = 1; rang <= Math.max(1, ligne.seriesPrevues ?? 1); rang += 1) {
    suite = saisirSerie(suite, { ligneId, rang, reps, charge, rpe: saisi(rpe) ? rpe : null }, contexte);
  }
  return suite;
}

// « Défaire » : efface toutes les séries notées d'une ligne.
export const defaireLigne = (donnees, ligneId) =>
  ({ ...donnees, series: donnees.series.filter((s) => s.ligneId !== ligneId) });

// Type d'exercice affiché en pastille : compétition, variante (force qui n'est pas la compétition) ou accessoire.
export function typeExercice(donnees, exerciceId) {
  const exercice = exerciceDe(donnees, exerciceId);
  if (exercice.estCompetition) return 'Compétition';
  return estForce(exercice) ? 'Variante' : 'Accessoire';
}
