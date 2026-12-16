// Saisir ou corriger une série (US-02, US-20). Aucun écran, aucun stockage.
// Rend de nouvelles données sans modifier celles reçues.
// reps / charge : une valeur = la noter ; null = effacer ; absent = ne pas toucher.
// La charge cible n'est jamais recopiée (US-03).
import { saisi } from './commun.js';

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
