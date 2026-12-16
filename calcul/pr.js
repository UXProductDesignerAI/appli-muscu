// PR par format de 1 à 10 reps (SPEC §6.4). Un tableau par exercice de force.
// Forme d'un tableau : { idExercice: { nombreDeReps: charge } }
import { estForce, serieValide, exerciceDe, seancesDuBloc, lignesDe, seriesDe } from './commun.js';

const compte = (serie) => serieValide(serie) && serie.reps >= 1 && serie.reps <= 10 && serie.charge > 0;

function retenir(tableau, exerciceId, serie) {
  const formats = (tableau[exerciceId] ??= {});
  if (!(formats[serie.reps] >= serie.charge)) formats[serie.reps] = serie.charge;
}

// Les PR, toutes séries confondues (séances libres incluses), à partir des données de départ.
export function tableauPR(donnees, depart = {}) {
  const tableau = structuredClone(depart);
  for (const ligne of donnees.lignes) {
    if (!estForce(exerciceDe(donnees, ligne.exerciceId))) continue;
    for (const serie of seriesDe(donnees, ligne.id).filter(compte)) retenir(tableau, ligne.exerciceId, serie);
  }
  return tableau;
}

// Badge : strictement plus lourd que le PR d'avant, ou format jamais fait.
export function estNouveauPR(tableauAvant, exercice, serie) {
  if (!estForce(exercice) || !compte(serie)) return false;
  const ancien = tableauAvant[exercice.id]?.[serie.reps];
  return ancien === undefined || serie.charge > ancien;
}

// Meilleur poids pour un format dans un bloc (courbe). null = pas fait dans ce bloc.
export function meilleurDuBloc(donnees, blocId, exerciceId, reps) {
  const charges = seancesDuBloc(donnees, blocId)
    .flatMap((s) => lignesDe(donnees, s.id))
    .filter((l) => l.exerciceId === exerciceId)
    .flatMap((l) => seriesDe(donnees, l.id))
    .filter((s) => compte(s) && s.reps === reps)
    .map((s) => s.charge);
  return charges.length ? Math.max(...charges) : null;
}

// Flèche : le bloc fait-il monter la valeur par rapport au bloc précédent ?
export function enHausse(donnees, blocPrecedentId, blocId, exerciceId, reps) {
  const avant = meilleurDuBloc(donnees, blocPrecedentId, exerciceId, reps);
  const apres = meilleurDuBloc(donnees, blocId, exerciceId, reps);
  return avant !== null && apres !== null && apres > avant;
}
