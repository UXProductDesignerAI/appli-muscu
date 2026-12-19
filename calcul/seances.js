// Statuts (SPEC §6.1), durée (§6.3), objectifs atteints (§6.8), bouton « comme prévu ».
import {
  estForce, saisi, serieValide, seriesDe, lignesDe, exerciceDe, seriesDeSeance,
  seanceCommencee, seancesDuBloc, dateRealisee, jourLocal,
} from './commun.js';
import { tonnageSeries } from './tonnage.js';

export function ligneComplete(donnees, ligne) {
  const series = seriesDe(donnees, ligne.id);
  const valides = series.filter(serieValide).length;
  if (saisi(ligne.seriesPrevues)) return valides >= ligne.seriesPrevues;
  return valides > 0 && valides === series.length;
}

// Une séance « plus tardive » du même bloc a-t-elle déjà une saisie ?
function suivieDUneSaisie(donnees, seance) {
  return seancesDuBloc(donnees, seance.blocId).some(
    (autre) =>
      (autre.semaine > seance.semaine ||
        (autre.semaine === seance.semaine && autre.numero > seance.numero)) &&
      seanceCommencee(donnees, autre.id),
  );
}

export function statutSeance(donnees, seance) {
  const commencee = seanceCommencee(donnees, seance.id);
  if (seance.libre) return { statut: commencee ? 'terminée' : 'à faire' };

  const lignes = lignesDe(donnees, seance.id);
  const force = lignes.filter((l) => estForce(exerciceDe(donnees, l.exerciceId)));
  const accessoires = lignes.filter((l) => !estForce(exerciceDe(donnees, l.exerciceId)));
  const forceComplete = force.every((l) => ligneComplete(donnees, l));

  // Rien de saisi : « à faire », même si une séance plus tardive est déjà saisie.
  if (!commencee) return { statut: 'à faire' };
  if (!forceComplete) return { statut: suivieDUneSaisie(donnees, seance) ? 'non terminée' : 'en cours' };

  const faits = accessoires.filter((l) => ligneComplete(donnees, l)).length;
  if (faits === accessoires.length) return { statut: 'terminée' };
  return {
    statut: 'terminée, accessoires incomplets',
    accessoires: { faits, total: accessoires.length },
  };
}

// Accueil (US-29) : les séances d'une semaine du bloc, dans l'ordre prévu, sans en suggérer aucune.
export function seancesDeLaSemaine(donnees, blocId, semaine) {
  return seancesDuBloc(donnees, blocId)
    .filter((s) => s.semaine === semaine)
    .map((seance) => ({ seance, ...statutSeance(donnees, seance), lignes: lignesDe(donnees, seance.id) }));
}

// Semaine montrée à l'ouverture : la plus avancée du programme qui a une saisie, sinon la 1.
export function semaineAAfficher(donnees, blocId) {
  const derniere = seancesDuBloc(donnees, blocId).findLast((s) => seanceCommencee(donnees, s.id));
  return derniere?.semaine ?? 1;
}

// Durée en minutes, seulement si toute la séance est saisie le jour même. Sinon null.
export function dureeMinutes(donnees, seance) {
  const heures = seriesDeSeance(donnees, seance.id)
    .filter((s) => saisi(s.horodatage))
    .map((s) => new Date(s.horodatage).getTime());
  if (heures.length < 2) return null;
  const jour = dateRealisee(donnees, seance);
  if (heures.some((h) => jourLocal(h) !== jour)) return null;
  return Math.round((Math.max(...heures) - Math.min(...heures)) / 60000);
}

// Reps seules, jamais la charge. Une série doit être validée pour être « saisie ».
export function ligneAtteinte(donnees, ligne) {
  const series = seriesDe(donnees, ligne.id);
  for (let rang = 1; rang <= ligne.seriesPrevues; rang += 1) {
    const serie = series.find((s) => s.rang === rang);
    if (!serie || !serieValide(serie) || serie.reps < ligne.repsMin) return false;
  }
  return true;
}

// null = rien à afficher (séance pas commencée, ou rien de demandé en force).
export function objectifs(donnees, seance) {
  if (!seanceCommencee(donnees, seance.id)) return null;
  const lignes = lignesDe(donnees, seance.id).filter(
    (l) => estForce(exerciceDe(donnees, l.exerciceId)) && saisi(l.repsMin) && saisi(l.seriesPrevues),
  );
  if (!lignes.length) return null;
  return { atteints: lignes.filter((l) => ligneAtteinte(donnees, l)).length, total: lignes.length };
}

// Reps que le bouton « comme prévu » recopie. null = pas de bouton (fourchette).
export const repsCommePrevu = (ligne) =>
  saisi(ligne.repsMin) && ligne.repsMin === ligne.repsMax ? ligne.repsMin : null;

// Accueil (jalon 6a). Une séance « terminée » : terminée, ou terminée avec accessoires incomplets.
// Les séances libres n'entrent jamais dans la progression d'un bloc.
const estTerminee = (donnees, seance) => statutSeance(donnees, seance).statut.startsWith('terminée');

export function progressionSemaine(donnees, blocId, semaine) {
  const seances = seancesDuBloc(donnees, blocId).filter((s) => s.semaine === semaine);
  return { terminees: seances.filter((s) => estTerminee(donnees, s)).length, prevues: seances.length };
}

export function progressionBloc(donnees, blocId) {
  const seances = seancesDuBloc(donnees, blocId);
  return { terminees: seances.filter((s) => estTerminee(donnees, s)).length, prevues: seances.length };
}

// « Séances restantes cette semaine : N » (US-01).
export function restantesSemaine(donnees, blocId, semaine) {
  const { terminees, prevues } = progressionSemaine(donnees, blocId, semaine);
  return prevues - terminees;
}

export const tonnageSeance = (donnees, seanceId) => tonnageSeries(seriesDeSeance(donnees, seanceId));

export const blocEnCours = (donnees) => donnees.blocs.find((b) => b.etat === 'en cours') ?? null;

// Tout ce qui n'est pas « en cours » (« passé », ou l'ancien « archivé »), le plus récent d'abord.
export const blocsPasses = (donnees) => donnees.blocs.filter((b) => b.etat !== 'en cours').reverse();
