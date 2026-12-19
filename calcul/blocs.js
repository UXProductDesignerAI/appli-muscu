// Construire un bloc : générer les semaines (§6.6), supprimer en étendant (§6.7), copier (US-15).
// Aucune de ces fonctions ne modifie les données reçues : elles rendent du neuf.
// nouvelId() fournit un identifiant jamais utilisé.
import { estForce, saisi, serieTouchee, exerciceDe, lignesDe, seriesDe, seancesDuBloc } from './commun.js';
import { suggestionPoids } from './charges.js';
import { Refus, unRMDe } from '../stockage/schema.js';

// Seul le programme est recopié : ni date, ni heure, ni note de séance, ni « sauté ».
const programmeSeance = ({ numero }) => ({ libre: false, numero });
const programmeLigne = ({ saute, ...ligne }) => ligne;
// Un poids seul, sans max ni hausse, suit le tableau RPE ; une hausse de 0 fixe le poids.
const chargeFixeAlaMain = (l) =>
  Boolean(l.chargeManuelle) && saisi(l.chargeCible) && (saisi(l.chargeCibleMax) || saisi(l.pasCharge));
const deuxDecimales = (n) => Math.round(n * 100) / 100;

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
        if (chargeFixeAlaMain(origine)) {
          // Fourchette ou hausse saisie à la main (US-36) : elle passe avant le tableau, plus la hausse par semaine.
          const hausse = (origine.pasCharge ?? 0) * (semaine - 1);
          ligne.chargeCible = deuxDecimales(origine.chargeCible + hausse);
          if (saisi(origine.chargeCibleMax)) ligne.chargeCibleMax = deuxDecimales(origine.chargeCibleMax + hausse);
        } else {
          delete ligne.chargeCibleMax;
          delete ligne.pasCharge;
          delete ligne.chargeManuelle;
          // Force : les kilos découlent du RPE. Calcul impossible = case laissée vide.
          if (estForce(exercice)) ligne.chargeCible = suggestionPoids({ exercice, ligne, tableauRPE, unRM });
        }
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

// Ce qui suit sert aux écrans : chaque fonction rend les données complètes, prêtes à enregistrer.

export const SEMAINES_MAX = 6;
export const SEANCES_MAX = 6;

function nomPropre(nom) {
  const propre = nom.replace(/\s+/g, ' ').trim();
  if (!propre) throw new Refus('nom-vide', 'Il faut un nom.');
  return propre;
}

// Un seul bloc « en cours » : le nouveau fait passer les autres à « passé ».
// On lit « passé » ou l'ancien « archivé » de la même façon : tout ce qui n'est pas « en cours ».
export const estEnCours = (bloc) => bloc.etat === 'en cours';
const passer = (blocs) => blocs.map((b) => (estEnCours(b) ? { ...b, etat: 'passé' } : b));

export function creerBloc(donnees, { nom, semaines }, { nouvelId }) {
  if (!Number.isInteger(semaines) || semaines < 1 || semaines > SEMAINES_MAX) {
    throw new Refus('semaines', `Un bloc dure de 1 à ${SEMAINES_MAX} semaines.`);
  }
  const bloc = { id: nouvelId(), nom: nomPropre(nom), semaines, etat: 'en cours' };
  return { ...donnees, blocs: [...passer(donnees.blocs), bloc] };
}

export function ajouterCopie(donnees, blocId, nom, { nouvelId }) {
  const neuf = copierBloc(donnees, blocId, nomPropre(nom), { nouvelId });
  return {
    ...donnees,
    blocs: [...passer(donnees.blocs), neuf.bloc],
    seances: [...donnees.seances, ...neuf.seances],
    lignes: [...donnees.lignes, ...neuf.lignes],
  };
}

export function ajouterSeance(donnees, blocId, semaine, { nouvelId }) {
  const pris = new Set(seancesDuBloc(donnees, blocId).filter((s) => s.semaine === semaine).map((s) => s.numero));
  let numero = 1;
  while (pris.has(numero)) numero += 1;
  if (numero > SEANCES_MAX) throw new Refus('seances', `${SEANCES_MAX} séances par semaine au plus.`);
  const seance = { id: nouvelId(), blocId, semaine, numero, libre: false };
  return { ...donnees, seances: [...donnees.seances, seance] };
}

const optionnel = (v) => (saisi(v) ? v : null);

// Ajoute une ligne (ligneId vide) ou remplace son programme. Les nombres arrivent déjà lus.
export function enregistrerLigne(donnees, seanceId, ligneId, saisie, { nouvelId }) {
  const { exerciceId, seriesPrevues, repsMin } = saisie;
  const repsMax = saisie.repsMax ?? repsMin;
  const rpe = optionnel(saisie.rpe);
  const charge = optionnel(saisie.chargeCible);
  const chargeMax = optionnel(saisie.chargeCibleMax);
  const pasCharge = optionnel(saisie.pasCharge);
  const pasRpe = saisie.pasRpe ?? 0.5;
  const refuser = (message) => { throw new Refus('ligne', message); };
  if (!exerciceDe(donnees, exerciceId)) refuser('Choisissez un exercice.');
  if (!Number.isInteger(seriesPrevues) || seriesPrevues < 1 || seriesPrevues > 20) refuser('Séries : un nombre de 1 à 20.');
  if (!Number.isInteger(repsMin) || repsMin < 1 || repsMin > 100) refuser('Reps : un nombre de 1 à 100.');
  if (!Number.isInteger(repsMax) || repsMax < repsMin || repsMax > 100) refuser('Reps max : au moins égal aux reps.');
  if (rpe !== null && !(rpe >= 1 && rpe <= 10 && Number.isInteger(rpe * 2))) refuser('RPE : de 1 à 10, par demi-points.');
  if (!(pasRpe >= 0 && pasRpe <= 5 && Number.isInteger(pasRpe * 2))) refuser('Hausse de RPE : par demi-points, 0 ou plus.');

  if (charge === null && (chargeMax !== null || pasCharge !== null)) {
    refuser('Charge max et hausse de charge : saisissez d\'abord la charge cible.');
  }
  if (chargeMax !== null && !(chargeMax >= charge)) refuser('Charge max : au moins égale à la charge cible.');
  if (pasCharge !== null && !(pasCharge >= 0)) refuser('Hausse de charge : 0 ou plus.');

  const autres = lignesDe(donnees, seanceId);
  const ancienne = autres.find((l) => l.id === ligneId);
  if (ligneId && !ancienne) refuser('Cette ligne n\'existe plus.');
  const ligne = {
    ...(ancienne ?? { id: nouvelId(), seanceId, ordre: (autres.at(-1)?.ordre ?? 0) + 1 }),
    exerciceId, seriesPrevues, repsMin, repsMax, rpe, pasRpe,
    chargeCible: charge,
    chargeCibleMax: chargeMax,
    pasCharge,
    note: (saisie.note ?? '').trim(),
  };
  // « À la main » (fourchette ou hausse) : la charge passe avant le tableau RPE à la génération (US-36).
  if (saisie.chargeManuelle && charge !== null && (chargeMax !== null || pasCharge !== null)) ligne.chargeManuelle = true;
  else delete ligne.chargeManuelle;
  const lignes = ancienne ? donnees.lignes.map((l) => (l.id === ligneId ? ligne : l)) : [...donnees.lignes, ligne];
  return { ...donnees, lignes };
}

// sens : -1 monte, +1 descend.
export function deplacerLigne(donnees, ligneId, sens) {
  const ligne = donnees.lignes.find((l) => l.id === ligneId);
  const ordre = lignesDe(donnees, ligne.seanceId).map((l) => l.id);
  const de = ordre.indexOf(ligneId);
  const vers = de + sens;
  if (vers < 0 || vers >= ordre.length) return donnees;
  [ordre[de], ordre[vers]] = [ordre[vers], ordre[de]];
  return {
    ...donnees,
    lignes: donnees.lignes.map((l) => (ordre.includes(l.id) ? { ...l, ordre: ordre.indexOf(l.id) + 1 } : l)),
  };
}

// Ce que « Créer les semaines 2 à N » ferait, pour le dire AVANT de valider.
export function planGeneration(donnees, blocId, { nouvelId }) {
  const bloc = donnees.blocs.find((b) => b.id === blocId);
  const seances = seancesDuBloc(donnees, blocId);
  const modele = seances.filter((s) => s.semaine === 1);
  if (!modele.length || modele.some((s) => !lignesDe(donnees, s.id).length)) {
    throw new Refus('semaine-1', 'Composez d\'abord la semaine 1 : chaque séance doit avoir au moins une ligne.');
  }
  const neuf = genererSemaines(donnees, blocId, bloc.semaines, {
    tableauRPE: donnees.reglages.tableauRPE, unRM: unRMDe(donnees), nouvelId,
  });
  const semaines = [...new Set(neuf.seances.map((s) => s.semaine))];
  const gardees = [...new Set(seances.filter((s) => s.semaine > 1).map((s) => s.semaine))].sort((a, b) => a - b);
  const sansCharge = neuf.lignes
    .filter((l) => estForce(exerciceDe(donnees, l.exerciceId)) && !saisi(l.chargeCible)).length;
  return { ...neuf, semaines, gardees, sansCharge };
}

export function genererDansBloc(donnees, blocId, { nouvelId }) {
  const { seances, lignes } = planGeneration(donnees, blocId, { nouvelId });
  return { ...donnees, seances: [...donnees.seances, ...seances], lignes: [...donnees.lignes, ...lignes] };
}

// Supprimer un bloc ou une séance : seulement sans aucune saisie (US-34).
const notee = (donnees, seanceId) => lignesDe(donnees, seanceId)
  .some((l) => seriesDe(donnees, l.id).some(serieTouchee));

export const raisonSeanceGardee = (donnees, seanceId) =>
  (notee(donnees, seanceId) ? 'Impossible de supprimer cette séance : elle a une saisie.' : null);

export const raisonBlocGarde = (donnees, blocId) =>
  (seancesDuBloc(donnees, blocId).some((s) => notee(donnees, s.id))
    ? 'Impossible de supprimer ce bloc : il contient une saisie.' : null);

function sansSeances(donnees, ids) {
  const lignes = new Set(donnees.lignes.filter((l) => ids.has(l.seanceId)).map((l) => l.id));
  return {
    ...donnees,
    seances: donnees.seances.filter((s) => !ids.has(s.id)),
    lignes: donnees.lignes.filter((l) => !lignes.has(l.id)),
    series: donnees.series.filter((s) => !lignes.has(s.ligneId)),
  };
}

export function supprimerSeance(donnees, seanceId) {
  const raison = raisonSeanceGardee(donnees, seanceId);
  if (raison) throw new Refus('seance-gardee', raison);
  return sansSeances(donnees, new Set([seanceId]));
}

export function supprimerBloc(donnees, blocId) {
  const raison = raisonBlocGarde(donnees, blocId);
  if (raison) throw new Refus('bloc-garde', raison);
  const bloc = donnees.blocs.find((b) => b.id === blocId);
  let blocs = donnees.blocs.filter((b) => b.id !== blocId);
  // Le bloc en cours supprimé (créé par erreur) : le précédent reprend sa place.
  if (bloc.etat === 'en cours' && blocs.length) {
    blocs = blocs.map((b, i) => (i === blocs.length - 1 ? { ...b, etat: 'en cours' } : b));
  }
  return { ...sansSeances(donnees, new Set(seancesDuBloc(donnees, blocId).map((s) => s.id))), blocs };
}

// Régénérer (US-35) : les semaines 2 à N sans aucune saisie sont retirées puis recréées d'après la semaine 1.
// Une semaine où une séance a une saisie est gardée entière.
export function planRegeneration(donnees, blocId, { nouvelId }) {
  const seances = seancesDuBloc(donnees, blocId);
  const semaines = [...new Set(seances.filter((s) => s.semaine > 1).map((s) => s.semaine))].sort((a, b) => a - b);
  const avecSaisie = semaines.filter((w) => seances.some((s) => s.semaine === w && notee(donnees, s.id)));
  const aRemplacer = seances.filter((s) => s.semaine > 1 && !avecSaisie.includes(s.semaine));
  const retirees = new Set(aRemplacer.map((s) => s.id));
  const compter = (ids) => donnees.lignes.filter((l) => ids.has(l.seanceId)).length;
  const gardees = new Set(seances.filter((s) => avecSaisie.includes(s.semaine)).map((s) => s.id));
  const neuf = planGeneration(sansSeances(donnees, retirees), blocId, { nouvelId });
  return {
    ...neuf,
    retirerSeances: [...retirees],
    lignesRemplacees: compter(retirees),
    lignesGardees: compter(gardees),
    semainesRemplacees: semaines.filter((w) => !avecSaisie.includes(w)),
    semainesGardees: avecSaisie,
  };
}

export function regenererDansBloc(donnees, blocId, { nouvelId }) {
  const plan = planRegeneration(donnees, blocId, { nouvelId });
  const base = sansSeances(donnees, new Set(plan.retirerSeances));
  return { ...base, seances: [...base.seances, ...plan.seances], lignes: [...base.lignes, ...plan.lignes] };
}

// US-38 : un bloc passé redevient « en cours », l'autre passe à « passé ».
export function reprendreBloc(donnees, blocId) {
  if (!donnees.blocs.some((b) => b.id === blocId)) throw new Refus('bloc', 'Ce bloc n\'existe plus.');
  const blocs = passer(donnees.blocs).map((b) => (b.id === blocId ? { ...b, etat: 'en cours' } : b));
  return { ...donnees, blocs };
}

export function renommerBloc(donnees, blocId, nom) {
  const propre = nomPropre(nom);
  if (!donnees.blocs.some((b) => b.id === blocId)) throw new Refus('bloc', 'Ce bloc n\'existe plus.');
  return { ...donnees, blocs: donnees.blocs.map((b) => (b.id === blocId ? { ...b, nom: propre } : b)) };
}
