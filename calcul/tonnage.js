// Tonnage réalisé et tonnage estimé (SPEC §6.2). Tout est en kg.
import { serieValide, seriesDe, lignesDe, exerciceDe, dateRealisee, saisi } from './commun.js';

export const tonnageSerie = (serie) => (serieValide(serie) ? serie.reps * serie.charge : 0);

export const tonnageSeries = (series) => series.reduce((total, s) => total + tonnageSerie(s), 0);

export const tonnageLigne = (donnees, ligneId) => tonnageSeries(seriesDe(donnees, ligneId));

export const formatTonnes = (kg) => `${(kg / 1000).toFixed(2).replace('.', ',')} t`;

// Lundi et dimanche de la semaine qui contient le jour « AAAA-MM-JJ ».
export function semaineCalendaire(jour) {
  const d = new Date(`${jour}T00:00:00Z`);
  const depuisLundi = (d.getUTCDay() + 6) % 7;
  const decale = (n) => new Date(d.getTime() + n * 86400000).toISOString().slice(0, 10);
  return { debut: decale(-depuisLundi), fin: decale(6 - depuisLundi) };
}

// Filtres facultatifs et cumulables : debut, fin, exerciceId, zone, blocId.
export function tonnage(donnees, filtres = {}) {
  const { debut, fin, exerciceId, zone, blocId } = filtres;
  let total = 0;
  for (const seance of donnees.seances) {
    if (blocId && seance.blocId !== blocId) continue;
    if (debut || fin) {
      const jour = dateRealisee(donnees, seance);
      if (!jour || (debut && jour < debut) || (fin && jour > fin)) continue;
    }
    for (const ligne of lignesDe(donnees, seance.id)) {
      if (exerciceId && ligne.exerciceId !== exerciceId) continue;
      // Un exercice à deux zones compte entièrement dans chacune.
      if (zone && !exerciceDe(donnees, ligne.exerciceId).zones.includes(zone)) continue;
      total += tonnageLigne(donnees, ligne.id);
    }
  }
  return total;
}

export const tonnageSemaine = (donnees, jour, filtres = {}) =>
  tonnage(donnees, { ...filtres, ...semaineCalendaire(jour) });

// Estimation d'un programme : séries prévues x bas de la fourchette x charge cible.
export function estimationBloc(donnees, blocId) {
  const resultat = { estime: true, total: 0, parSemaine: {}, parExercice: {}, lignesSansCharge: 0 };
  for (const seance of donnees.seances.filter((s) => !s.libre && s.blocId === blocId)) {
    for (const ligne of lignesDe(donnees, seance.id)) {
      if (!saisi(ligne.chargeCible) || !saisi(ligne.repsMin)) {
        resultat.lignesSansCharge += 1;
        continue;
      }
      const kg = ligne.seriesPrevues * ligne.repsMin * ligne.chargeCible;
      resultat.total += kg;
      resultat.parSemaine[seance.semaine] = (resultat.parSemaine[seance.semaine] ?? 0) + kg;
      resultat.parExercice[ligne.exerciceId] = (resultat.parExercice[ligne.exerciceId] ?? 0) + kg;
    }
  }
  return resultat;
}

// Tonnage de la semaine qui contient « jour » et de la précédente (carte de Stats).
export function tonnageEtVariation(donnees, jour) {
  const { debut } = semaineCalendaire(jour);
  const precedente = new Date(new Date(`${debut}T00:00:00Z`).getTime() - 7 * 86400000).toISOString().slice(0, 10);
  const courant = tonnageSemaine(donnees, jour);
  const avant = tonnageSemaine(donnees, precedente);
  return { courant, avant, variation: avant > 0 ? (courant - avant) / avant : null };
}
