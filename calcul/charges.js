// Suggestion de poids (SPEC §6.5). Le tableau RPE est toujours fourni de l'extérieur :
// { reps: { rpe: pourcentage } }, par exemple tableau[5][8] = 70 veut dire 70 %.
// unRM : { idMouvement: kg }
import { estForce, saisi } from './commun.js';

export const arrondi = (kg) => Math.round(kg / 2.5 + 1e-9) * 2.5;

// Le détail sert à montrer le calcul à l'écran. null = pas de suggestion.
export function detailSuggestion({ exercice, ligne, tableauRPE, unRM }) {
  const { repsMin, repsMax, rpe } = ligne;
  if (!estForce(exercice) || !saisi(exercice.coefficient) && !exercice.estCompetition) return null;
  if (!saisi(repsMin) || repsMin !== repsMax || !Number.isInteger(repsMin) || repsMin < 1 || repsMin > 10) return null;
  if (!saisi(rpe) || rpe < 4 || rpe > 10 || !Number.isInteger(rpe * 2)) return null;
  const pourcentage = tableauRPE[repsMin]?.[rpe];
  const reference = unRM[exercice.mouvement];
  if (!saisi(pourcentage) || !saisi(reference)) return null;
  const coefficient = exercice.estCompetition ? 1 : exercice.coefficient;
  const brut = (pourcentage / 100) * reference * coefficient;
  return { pourcentage, reference, coefficient, brut, kg: arrondi(brut) };
}

export const suggestionPoids = (contexte) => detailSuggestion(contexte)?.kg ?? null;

// Hausse de charge par semaine, pour toutes les lignes, tant que la ligne n'a pas la sienne (0 = poids fixe).
export const HAUSSE_PAR_DEFAUT = 2.5;
