// Réglages : 1RM, coefficients des variantes, tableau RPE (US-22).
// Ces changements ne touchent jamais aux lignes ni aux séries déjà saisies.
import { avecMouvements } from './exercices.js';
import { estForce, saisi } from './commun.js';
import { Refus } from '../stockage/schema.js';

// « 102,5 » donne 102.5 ; une case vide donne null ; le reste est refusé.
export function lireNombre(texte) {
  const propre = texte.trim().replace(',', '.');
  if (propre === '') return null;
  if (!/^\d+(\.\d+)?$/.test(propre)) throw new Refus('nombre', `« ${texte} » n'est pas un nombre.`);
  return Number(propre);
}

function positifOuVide(valeur, quoi) {
  if (valeur !== null && !(valeur > 0)) throw new Refus('nombre', `${quoi} doit être plus grand que zéro.`);
}

export function changer1RM(donnees, mouvementId, unRM, { maintenant }) {
  positifOuVide(unRM, 'Le 1RM');
  const base = avecMouvements(donnees);
  const actuel = base.mouvements.find((m) => m.id === mouvementId);
  if ((actuel.unRM ?? null) === unRM) return donnees; // rien ne change : la date reste
  const modifieLe = maintenant().toISOString();
  return { ...base, mouvements: base.mouvements.map((m) => (m === actuel ? { ...m, unRM, modifieLe } : m)) };
}

export function changerCoefficient(donnees, exerciceId, coefficient) {
  positifOuVide(coefficient, 'Le coefficient');
  const exercice = donnees.exercices.find((e) => e.id === exerciceId);
  if (!estForce(exercice) || exercice.estCompetition) {
    throw new Refus('coefficient', 'Seule une variante a un coefficient.');
  }
  return { ...donnees, exercices: donnees.exercices.map((e) => (e === exercice ? { ...e, coefficient } : e)) };
}

// pourcentage null : la case est effacée (plus de suggestion pour ce couple).
export function changerCaseRPE(donnees, reps, rpe, pourcentage) {
  if (saisi(pourcentage) && !(pourcentage > 0 && pourcentage <= 100)) {
    throw new Refus('pourcentage', 'Le pourcentage doit être compris entre 0 (exclu) et 100.');
  }
  const tableauRPE = structuredClone(donnees.reglages.tableauRPE);
  const ligne = { ...tableauRPE[reps] };
  if (saisi(pourcentage)) ligne[rpe] = pourcentage;
  else delete ligne[rpe];
  if (Object.keys(ligne).length) tableauRPE[reps] = ligne;
  else delete tableauRPE[reps];
  return { ...donnees, reglages: { ...donnees.reglages, tableauRPE } };
}
