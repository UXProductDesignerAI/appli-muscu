// Construire un bloc : générer les semaines (§6.6), supprimer en étendant (§6.7), copier (US-15).
// Aucune de ces fonctions ne modifie les données reçues : elles rendent du neuf.
// nouvelId() fournit un identifiant jamais utilisé.
import { estForce, saisi, serieTouchee, exerciceDe, lignesDe, seriesDe, seancesDuBloc } from './commun.js';
import { suggestionPoids } from './charges.js';

// Seul le programme est recopié : ni date, ni heure, ni note de séance, ni « sauté ».
const programmeSeance = ({ numero }) => ({ libre: false, numero });
const programmeLigne = ({ saute, ...ligne }) => ligne;

export function genererSemaines(donnees, blocId, nombreSemaines, { tableauRPE, unRM, nouvelId }) {
  const existantes = seancesDuBloc(donnees, blocId);
  const modele = existantes.filter((s) => s.semaine === 1);
  const seances = [];
  const lignes = [];
  for (let semaine = 2; semaine <= nombreSemaines; semaine += 1) {
    if (existantes.some((s) => s.semaine === semaine)) continue; // jamais écrasée
    for (const source of modele) {
      const seance = { ...programmeSeance(source), id: nouvelId(), blocId, semaine };
      seances.push(seance);
      for (const origine of lignesDe(donnees, source.id)) {
        const exercice = exerciceDe(donnees, origine.exerciceId);
        const ligne = { ...programmeLigne(origine), id: nouvelId(), seanceId: seance.id };
        if (saisi(origine.rpe)) {
          ligne.rpe = Math.min(10, origine.rpe + (origine.pasRpe ?? 0.5) * (semaine - 1));
        }
        // Force : les kilos découlent du RPE. Calcul impossible = case laissée vide.
        if (estForce(exercice)) ligne.chargeCible = suggestionPoids({ exercice, ligne, tableauRPE, unRM });
        lignes.push(ligne);
      }
    }
  }
  return { seances, lignes };
}

// Dit ce qui sera retiré et ce qui sera gardé, AVANT de valider.
export function planSuppression(donnees, ligneId) {
  const ligne = donnees.lignes.find((l) => l.id === ligneId);
  const seance = donnees.seances.find((s) => s.id === ligne.seanceId);
  const memesExercices = (seanceId) => lignesDe(donnees, seanceId).filter((l) => l.exerciceId === ligne.exerciceId);
  const rang = memesExercices(seance.id).findIndex((l) => l.id === ligneId); // 1re avec 1re, 2e avec 2e

  const candidates = seance.libre
    ? [ligne]
    : seancesDuBloc(donnees, seance.blocId)
        .filter((s) => s.numero === seance.numero && s.semaine >= seance.semaine)
        .map((s) => memesExercices(s.id)[rang])
        .filter(Boolean);

  const notee = (l) => seriesDe(donnees, l.id).some(serieTouchee);
  const aRetirer = candidates.filter((l) => !notee(l)).map((l) => l.id);
  const gardees = candidates.filter(notee).map((l) => l.id);
  return { aRetirer, gardees };
}

export function appliquerSuppression(donnees, plan) {
  return {
    ...donnees,
    lignes: donnees.lignes.filter((l) => !plan.aRetirer.includes(l.id)),
    series: donnees.series.filter((s) => !plan.aRetirer.includes(s.ligneId)),
  };
}

export function copierBloc(donnees, blocId, nom, { nouvelId }) {
  const source = donnees.blocs.find((b) => b.id === blocId);
  const bloc = { id: nouvelId(), nom, semaines: source.semaines, etat: 'en cours' };
  const seances = [];
  const lignes = [];
  for (const origine of seancesDuBloc(donnees, blocId)) {
    const seance = { ...programmeSeance(origine), id: nouvelId(), blocId: bloc.id, semaine: origine.semaine };
    seances.push(seance);
    for (const ligne of lignesDe(donnees, origine.id)) {
      lignes.push({ ...programmeLigne(ligne), id: nouvelId(), seanceId: seance.id });
    }
  }
  return { bloc, seances, lignes, series: [] };
}
