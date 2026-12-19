// Saisir ou corriger une série (US-02, US-20). Aucun écran, aucun stockage.
// Rend de nouvelles données sans modifier celles reçues.
// reps / charge : une valeur = la noter ; null = effacer ; absent = ne pas toucher.
// La charge cible n'est jamais recopiée (US-03).
import { saisi, serieValide, seriesDe } from './commun.js';
import { Refus } from '../stockage/schema.js';

export function saisirSerie(donnees, { ligneId, rang, reps, charge }, { nouvelId, maintenant }) {
  const ancienne = donnees.series.find((s) => s.ligneId === ligneId && s.rang === rang);
  const serie = {
    id: ancienne?.id,
    ligneId,
    rang,
    reps: reps === undefined ? ancienne?.reps ?? null : reps,
    charge: charge === undefined ? ancienne?.charge ?? null : charge,
    // L'heure de la première saisie reste, même après une correction.
    horodatage: ancienne?.horodatage ?? maintenant().toISOString(),
  };
  const autres = donnees.series.filter((s) => s !== ancienne);
  if (!saisi(serie.reps) && !saisi(serie.charge)) return { ...donnees, series: autres };
  serie.id ??= nouvelId();
  return {
    ...donnees,
    series: ancienne ? donnees.series.map((s) => (s === ancienne ? serie : s)) : [...autres, serie],
  };
}

// ---------- Écran de séance (US-37) ----------
// Une valeur « proposée » n'est jamais enregistrée toute seule : elle ne compte qu'une fois validée
// par la coche d'une série ou par « Fait » (SPEC §6.1, US-03).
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

// Valeurs proposées pour toutes les séries d'une ligne (null = rien à proposer).
// Reps : seulement si elles sont fixes. Charge : le poids fixe de la ligne ; rien pour une fourchette
// (la fenêtre de « Fait » vient au jalon 6b-2) ; sans charge cible, la dernière charge saisie.
export function propositions(donnees, ligne) {
  const reps = saisi(ligne.repsMin) && ligne.repsMin === ligne.repsMax ? ligne.repsMin : null;
  let charge = null;
  if (saisi(ligne.chargeCibleMax)) charge = null;
  else if (saisi(ligne.chargeCible)) charge = ligne.chargeCible;
  else charge = derniereFois(donnees, ligne.exerciceId, ligne.seanceId)?.charge ?? null;
  return { reps, charge };
}

// Nombre de séries à afficher : celles prévues, et celles déjà saisies au-delà.
export function rangsDe(donnees, ligne) {
  const dernier = Math.max(ligne.seriesPrevues ?? 0, ...seriesDe(donnees, ligne.id).map((s) => s.rang));
  return Array.from({ length: dernier }, (_, i) => i + 1);
}

// « Fait » existe-t-il sur cette ligne ? Pas sur une séance libre, ni sur une fourchette de reps,
// ni sur une fourchette de charge (6b-2).
export function faitPossible(donnees, ligne) {
  const seance = donnees.seances.find((s) => s.id === ligne.seanceId);
  return !seance?.libre && propositions(donnees, ligne).reps !== null && !saisi(ligne.chargeCibleMax);
}

const positif = (v) => saisi(v) && v > 0;

// Valide une série : reps et charge saisies, sinon proposées. Jamais l'un sans l'autre, jamais 0.
export function validerSerie(donnees, { ligneId, rang, reps, charge }, contexte) {
  const ligne = donnees.lignes.find((l) => l.id === ligneId);
  const prop = propositions(donnees, ligne);
  const ancienne = donnees.series.find((s) => s.ligneId === ligneId && s.rang === rang);
  // undefined = pas précisé (déjà noté, sinon proposé) ; null = champ vide à l'écran : refusé.
  const retenues = {
    reps: reps !== undefined ? reps : ancienne?.reps ?? prop.reps,
    charge: charge !== undefined ? charge : ancienne?.charge ?? prop.charge,
  };
  if (!positif(retenues.reps)) throw new Refus('reps', `Série ${rang} : indiquez les reps.`);
  if (!positif(retenues.charge)) throw new Refus('charge', `Série ${rang} : indiquez une charge supérieure à 0.`);
  return saisirSerie(donnees, { ligneId, rang, ...retenues }, contexte);
}

// « Fait » : toutes les séries de la ligne, d'un geste. « valeurs » : ce que l'écran affiche, par rang.
export function faitLigne(donnees, ligneId, valeurs, contexte) {
  const ligne = donnees.lignes.find((l) => l.id === ligneId);
  if (!faitPossible(donnees, ligne)) throw new Refus('pas-de-fait', 'Pas de « Fait » sur cette ligne : notez les séries une à une.');
  let suite = donnees;
  for (const rang of rangsDe(donnees, ligne).filter((r) => r <= ligne.seriesPrevues)) {
    suite = validerSerie(suite, { ligneId, rang, ...valeurs?.[rang] }, contexte);
  }
  return suite;
}

// « Défaire » : efface toutes les séries notées d'une ligne.
export const defaireLigne = (donnees, ligneId) =>
  ({ ...donnees, series: donnees.series.filter((s) => s.ligneId !== ligneId) });
