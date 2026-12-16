// Petits outils partagés. Aucun écran, aucun stockage.
// Les données sont des listes simples : exercices, seances, lignes, series.

const CATEGORIES_FORCE = ['S', 'B', 'D'];

export const estForce = (exercice) => CATEGORIES_FORCE.includes(exercice.categorie);

export const saisi = (valeur) => valeur !== undefined && valeur !== null && valeur !== '';

// Une série n'est validée qu'avec des reps ET une charge (SPEC §6.1).
export const serieValide = (serie) => saisi(serie.reps) && saisi(serie.charge);

// Une série « touchée » : au moins un des deux champs rempli.
export const serieTouchee = (serie) => saisi(serie.reps) || saisi(serie.charge);

export const lignesDe = (donnees, seanceId) =>
  donnees.lignes.filter((l) => l.seanceId === seanceId).sort((a, b) => a.ordre - b.ordre);

export const seriesDe = (donnees, ligneId) =>
  donnees.series.filter((s) => s.ligneId === ligneId).sort((a, b) => a.rang - b.rang);

export const seriesDeSeance = (donnees, seanceId) =>
  lignesDe(donnees, seanceId).flatMap((l) => seriesDe(donnees, l.id));

export const exerciceDe = (donnees, exerciceId) => donnees.exercices.find((e) => e.id === exerciceId);

export const seanceCommencee = (donnees, seanceId) => seriesDeSeance(donnees, seanceId).some(serieTouchee);

// Séances d'un bloc dans l'ordre prévu : semaine, puis numéro.
export const seancesDuBloc = (donnees, blocId) =>
  donnees.seances
    .filter((s) => !s.libre && s.blocId === blocId)
    .sort((a, b) => a.semaine - b.semaine || a.numero - b.numero);

// « AAAA-MM-JJ » à l'heure du téléphone (pas à l'heure de Londres).
export function jourLocal(horodatage) {
  const d = new Date(horodatage);
  const deux = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
}

// Jour réalisé d'une séance : celui choisi à la main, sinon celui de la première série saisie.
export function dateRealisee(donnees, seance) {
  if (seance.date) return seance.date;
  const heures = seriesDeSeance(donnees, seance.id)
    .filter((s) => serieTouchee(s) && saisi(s.horodatage))
    .map((s) => new Date(s.horodatage).getTime());
  return heures.length ? jourLocal(Math.min(...heures)) : null;
}
