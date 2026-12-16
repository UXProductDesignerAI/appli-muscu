// Le fichier privé de départ : 1RM, exercices, PR de départ, tableau RPE.
// Il n'est jamais dans le dépôt. Format distinct d'une sauvegarde.
// Tout est vérifié avant d'écrire : un fichier refusé ne change rien.
import { Refus, MOUVEMENTS, donneesVides, verifier, normaliserNom } from './schema.js';

export const MARQUE_DEPART = 'appli-muscu-depart';
export const VERSION_DEPART = 1;

const objet = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const refuser = (quoi) => { throw new Refus('depart-invalide', `Fichier de départ refusé : ${quoi}.`); };

// Un champ inconnu est presque toujours une faute de frappe : on refuse plutôt que d'ignorer.
function champsConnus(element, connus, quoi) {
  if (!objet(element)) refuser(`${quoi} illisible`);
  const inconnu = Object.keys(element).find((c) => !connus.includes(c));
  if (inconnu) refuser(`${quoi}, champ inconnu « ${inconnu} »`);
}

export function lireDepart(texte) {
  let fichier;
  try {
    fichier = JSON.parse(texte);
  } catch {
    throw new Refus('illisible', 'Ce fichier est illisible.');
  }
  if (fichier?.appli === 'appli-muscu') {
    throw new Refus('pas-un-depart', 'Ce fichier est une sauvegarde, pas un fichier de départ.');
  }
  if (fichier?.appli !== MARQUE_DEPART) {
    throw new Refus('pas-un-depart', 'Ce fichier n\'est pas un fichier de départ de l\'appli.');
  }
  if (fichier.versionDepart !== VERSION_DEPART) refuser('version du format inconnue');
  champsConnus(fichier, ['appli', 'versionDepart', 'avertissement', 'mouvements', 'exercices', 'prDepart', 'tableauRPE'],
    'fichier');
  for (const liste of ['mouvements', 'exercices', 'prDepart']) {
    if (!Array.isArray(fichier[liste])) refuser(`partie « ${liste} » absente`);
  }
  if (!objet(fichier.tableauRPE)) refuser('partie « tableauRPE » absente');

  fichier.mouvements.forEach((m) => champsConnus(m, ['id', 'unRM', 'modifieLe'], 'mouvement'));
  fichier.exercices.forEach((e) => champsConnus(e,
    ['id', 'nom', 'categorie', 'zones', 'mouvement', 'coefficient', 'estCompetition'], 'exercice'));
  fichier.prDepart.forEach((p) => champsConnus(p, ['exerciceId', 'reps', 'charge', 'date'], 'PR de départ'));

  const donnees = {
    ...donneesVides(),
    // Les trois mouvements existent toujours, même si le fichier n'en donne pas le 1RM.
    mouvements: [
      ...MOUVEMENTS.map(({ id, nom }) => ({
        id, nom, unRM: null, modifieLe: null, ...fichier.mouvements.find((m) => m.id === id),
      })),
      ...fichier.mouvements.filter((m) => !MOUVEMENTS.some((x) => x.id === m.id)), // refusés par verifier
    ],
    exercices: fichier.exercices,
    prDepart: fichier.prDepart,
    reglages: { tableauRPE: fichier.tableauRPE, derniereSauvegarde: null },
  };
  if (new Set(fichier.mouvements.map((m) => m.id)).size !== fichier.mouvements.length) refuser('mouvement en double');
  verifier(donnees);
  return { avertissement: typeof fichier.avertissement === 'string' ? fichier.avertissement : '', donnees };
}

function exigerAucuneSeance(donnees) {
  if (donnees.seances.length || donnees.blocs.length) {
    throw new Refus('seances-presentes',
      'Chargement refusé : l\'appli contient déjà des séances ou des blocs. Corrigez dans Réglages.');
  }
}

// Ce que le chargement va faire, pour le dire AVANT de confirmer.
export function planDepart(donnees, depart) {
  exigerAucuneSeance(donnees);
  const nouveaux = depart.donnees.exercices;
  const absents = donnees.exercices.filter((e) => !nouveaux.some((n) => n.id === e.id));
  const memeNom = (e) => nouveaux.some((n) => normaliserNom(n.nom) === normaliserNom(e.nom));
  return {
    exercices: nouveaux.length,
    prDepart: depart.donnees.prDepart.length,
    remplaces: absents.filter(memeNom).map((e) => e.nom),
    disparaissent: absents.filter((e) => !memeNom(e)).map((e) => e.nom),
  };
}

export function appliquerDepart(donnees, depart, { maintenant }) {
  exigerAucuneSeance(donnees);
  const { mouvements, exercices, prDepart, reglages } = depart.donnees;
  // La date d'un 1RM est celle du fichier ; sinon l'ancienne si la valeur ne change pas ; sinon maintenant.
  const dater = (m) => {
    if (m.unRM === null || m.modifieLe) return m;
    const ancien = donnees.mouvements.find((x) => x.id === m.id);
    const inchange = ancien?.unRM === m.unRM && ancien.modifieLe;
    return { ...m, modifieLe: inchange ? ancien.modifieLe : maintenant().toISOString() };
  };
  return {
    ...donnees,
    mouvements: mouvements.map(dater),
    exercices,
    prDepart,
    reglages: { ...donnees.reglages, tableauRPE: reglages.tableauRPE },
  };
}
