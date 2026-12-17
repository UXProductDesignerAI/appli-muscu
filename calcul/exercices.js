// Liste, fiche, ajout, renommage et suppression d'exercices (US-10, 21, 28, 33). Aucun écran, aucun stockage.
// Un exercice est lié à ses lignes par son identifiant : son nom peut changer sans rien perdre.
import { estForce, saisi, serieValide, serieTouchee, exerciceDe, seriesDe, dateRealisee } from './commun.js';
import { Refus, MOUVEMENTS, mouvementDeCategorie, normaliserNom } from '../stockage/schema.js';

// Ajoute les mouvements de compétition qui manquent (appli encore vide).
export function avecMouvements(donnees) {
  const manquants = MOUVEMENTS.filter((m) => !donnees.mouvements.some((x) => x.id === m.id))
    .map(({ id, nom }) => ({ id, nom, unRM: null, modifieLe: null }));
  return manquants.length ? { ...donnees, mouvements: [...donnees.mouvements, ...manquants] } : donnees;
}

// Rend le nom nettoyé, ou refuse s'il est vide ou pris par un autre exercice.
function nomLibre(donnees, nom, saufId) {
  const propre = nom.replace(/\s+/g, ' ').trim();
  if (!normaliserNom(propre)) throw new Refus('nom-vide', 'Il faut un nom.');
  const pris = donnees.exercices.find((e) => e.id !== saufId && normaliserNom(e.nom) === normaliserNom(propre));
  if (pris) throw new Refus('nom-pris', `Ce nom est déjà pris par « ${pris.nom} ».`);
  return propre;
}

export function ajouterExercice(donnees, { nom, categorie, zones = [], coefficient = null }, { nouvelId }) {
  const mouvement = mouvementDeCategorie(categorie);
  const exercice = {
    id: nouvelId(),
    nom: nomLibre(donnees, nom),
    categorie,
    zones,
    mouvement,
    coefficient: mouvement ? coefficient : null,
    estCompetition: false,
  };
  if (saisi(exercice.coefficient) && !(exercice.coefficient > 0)) {
    throw new Refus('coefficient', 'Le coefficient doit être un nombre plus grand que zéro.');
  }
  const base = avecMouvements(donnees);
  return { ...base, exercices: [...base.exercices, exercice] };
}

export function renommerExercice(donnees, exerciceId, nom) {
  const propre = nomLibre(donnees, nom, exerciceId);
  return { ...donnees, exercices: donnees.exercices.map((e) => (e.id === exerciceId ? { ...e, nom: propre } : e)) };
}

// US-33 : pourquoi cet exercice ne se supprime pas, ou null s'il peut l'être.
// Un PR saisi vient d'une série, donc d'une ligne : seuls les PR de départ sont à regarder en plus.
export function raisonNonSupprimable(donnees, exerciceId) {
  if (exerciceDe(donnees, exerciceId)?.estCompetition) return 'Exercice de compétition : il ne se supprime jamais.';
  const seances = new Set(donnees.lignes.filter((l) => l.exerciceId === exerciceId).map((l) => l.seanceId));
  const raisons = [];
  if (donnees.seances.some((s) => seances.has(s.id) && s.blocId)) raisons.push('il sert dans un bloc');
  else if (seances.size) raisons.push('il sert dans une séance');
  if (donnees.prDepart.some((p) => p.exerciceId === exerciceId)) raisons.push('il a un PR de départ');
  return raisons.length ? `Impossible de le supprimer : ${raisons.join(' et ')}.` : null;
}

export function supprimerExercice(donnees, exerciceId) {
  const raison = raisonNonSupprimable(donnees, exerciceId);
  if (raison) throw new Refus('exercice-garde', raison);
  return { ...donnees, exercices: donnees.exercices.filter((e) => e.id !== exerciceId) };
}

// La liste des exercices, et le choix proposé dans un sélecteur. type : « force » ou « accessoire ».
export const listeExercices = (donnees, { zone, type } = {}) =>
  donnees.exercices
    .filter((e) => (!zone || e.zones.includes(zone)) && (!type || estForce(e) === (type === 'force')))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));

const enJours = (jour) => Date.parse(`${jour}T00:00:00Z`) / 86400000;

// aujourdHui : « AAAA-MM-JJ ».
export function ficheExercice(donnees, exerciceId, aujourdHui) {
  const lignes = donnees.lignes.filter((l) => l.exerciceId === exerciceId);
  const seanceDe = (ligne) => donnees.seances.find((s) => s.id === ligne.seanceId);
  const enCours = new Set(donnees.blocs.filter((b) => b.etat === 'en cours').map((b) => b.id));
  const dansBlocEnCours = lignes.some((l) => enCours.has(seanceDe(l).blocId));

  // Record : la plus grosse charge validée (PR de départ compris), puis le plus de reps.
  const record = [
    ...donnees.prDepart.filter((p) => p.exerciceId === exerciceId),
    ...lignes.flatMap((l) => seriesDe(donnees, l.id)).filter(serieValide),
  ]
    .filter((s) => s.reps >= 1 && s.charge > 0)
    .sort((a, b) => b.charge - a.charge || b.reps - a.reps)[0];

  const jours = lignes
    .filter((l) => seriesDe(donnees, l.id).some(serieTouchee))
    .map((l) => dateRealisee(donnees, seanceDe(l)))
    .filter(Boolean)
    .sort();
  const dernier = jours.at(-1);

  return {
    exercice: exerciceDe(donnees, exerciceId),
    dansBlocEnCours,
    record: record ? { charge: record.charge, reps: record.reps } : null,
    // null : dans le bloc en cours (rien à afficher) ou jamais noté dans l'appli.
    joursDepuis: !dansBlocEnCours && dernier ? enJours(aujourdHui) - enJours(dernier) : null,
  };
}
