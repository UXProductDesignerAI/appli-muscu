// Format des données (SPEC §8) et vérification. Aucun écran.
// La même vérification sert à l'écriture et à la restauration :
// tout ce que l'appli exporte est donc restaurable.

export const VERSION_SCHEMA = 1;

export class Refus extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'Refus';
    this.code = code;
  }
}

export const donneesVides = () => ({
  mouvements: [], // { id, nom, unRM, modifieLe }
  exercices: [], // { id, nom, categorie, zones, mouvement, coefficient, estCompetition }
  blocs: [], // { id, nom, semaines, debut, etat }
  seances: [], // { id, blocId, semaine, numero, libre, date, note }
  lignes: [], // { id, seanceId, exerciceId, ordre, seriesPrevues, repsMin, repsMax, rpe, pasRpe, chargeCible, note, saute }
  series: [], // { id, ligneId, rang, reps, charge, horodatage }
  prDepart: [], // { exerciceId, reps, charge, date }
  reglages: { tableauRPE: {}, derniereSauvegarde: null },
});

// Passage d'une version à la suivante : MIGRATIONS[1] transformera du 1 vers le 2.
const MIGRATIONS = {};

export function migrer(version, donnees) {
  if (!Number.isInteger(version) || version < 1) {
    throw new Refus('version-inconnue', 'Numéro de version des données absent ou illisible.');
  }
  if (version > VERSION_SCHEMA) {
    throw new Refus('version-plus-recente', 'Ces données viennent d\'une version plus récente de l\'appli.');
  }
  let resultat = donnees;
  for (let v = version; v < VERSION_SCHEMA; v += 1) resultat = MIGRATIONS[v](resultat);
  return resultat;
}

const CATEGORIES = ['S', 'B', 'D', 'AS', 'AB', 'AD', 'A'];

const absent = (v) => v === undefined || v === null;
const objet = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const texte = (v) => typeof v === 'string' && v !== '';
const nombre = (v) => Number.isFinite(v);
const positif = (v) => nombre(v) && v >= 0;
const entier = (v) => Number.isInteger(v) && v >= 0;
const rangValide = (v) => Number.isInteger(v) && v >= 1;
const moment = (v) => (typeof v === 'string' || nombre(v)) && !Number.isNaN(new Date(v).getTime());
const jour = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && moment(v);
const facultatif = (test) => (v) => absent(v) || test(v);

function exiger(condition, quoi) {
  if (!condition) throw new Refus('donnees-invalides', `Données refusées : ${quoi}.`);
}

function verifierChamps(element, champs, quoi) {
  for (const [champ, test] of Object.entries(champs)) exiger(test(element[champ]), `${quoi}, champ « ${champ} »`);
}

function verifierListe(donnees, liste, champs) {
  const ids = new Set();
  for (const element of donnees[liste]) {
    exiger(objet(element) && texte(element.id), `${liste}, élément sans identifiant`);
    exiger(!ids.has(element.id), `${liste}, identifiant en double (${element.id})`);
    ids.add(element.id);
    verifierChamps(element, champs, `${liste} (${element.id})`);
  }
  return ids;
}

// Rend les données telles quelles, ou lève un Refus.
export function verifier(donnees) {
  exiger(objet(donnees), 'contenu absent');
  for (const [champ, vide] of Object.entries(donneesVides())) {
    exiger(Array.isArray(vide) ? Array.isArray(donnees[champ]) : objet(donnees[champ]), `partie « ${champ} » absente`);
  }
  const lien = (ids) => (v) => ids.has(v);

  const mouvements = verifierListe(donnees, 'mouvements', { unRM: facultatif(positif) });
  const exercices = verifierListe(donnees, 'exercices', {
    nom: facultatif(texte),
    categorie: (v) => CATEGORIES.includes(v),
    zones: (v) => Array.isArray(v) && v.every(texte),
    mouvement: facultatif(lien(mouvements)),
    coefficient: facultatif(positif),
  });
  const blocs = verifierListe(donnees, 'blocs', {
    semaines: (v) => rangValide(v) && v <= 6,
    debut: facultatif(jour),
  });
  const seances = verifierListe(donnees, 'seances', {
    libre: (v) => typeof v === 'boolean',
    date: facultatif(jour),
    numero: facultatif(rangValide),
  });
  for (const s of donnees.seances.filter((x) => !x.libre)) {
    verifierChamps(s, { blocId: lien(blocs), semaine: rangValide, numero: rangValide }, `seances (${s.id})`);
  }
  const lignes = verifierListe(donnees, 'lignes', {
    seanceId: lien(seances),
    exerciceId: lien(exercices),
    ordre: nombre,
    seriesPrevues: facultatif(entier),
    repsMin: facultatif(entier),
    repsMax: facultatif(entier),
    rpe: facultatif(positif),
    pasRpe: facultatif(nombre),
    chargeCible: facultatif(positif),
  });
  verifierListe(donnees, 'series', {
    ligneId: lien(lignes),
    rang: rangValide,
    reps: facultatif(entier),
    charge: facultatif(positif),
    horodatage: facultatif(moment),
  });

  const formats = new Set();
  for (const pr of donnees.prDepart) {
    exiger(objet(pr), 'prDepart, élément illisible');
    verifierChamps(pr, {
      exerciceId: lien(exercices),
      reps: (v) => rangValide(v) && v <= 10,
      charge: (v) => positif(v) && v > 0,
      date: facultatif(jour),
    }, 'prDepart');
    const cle = `${pr.exerciceId}|${pr.reps}`;
    exiger(!formats.has(cle), 'prDepart, format en double');
    formats.add(cle);
  }

  const { tableauRPE, derniereSauvegarde } = donnees.reglages;
  exiger(objet(tableauRPE) && Object.values(tableauRPE).every((l) => objet(l) && Object.values(l).every(positif)),
    'tableau RPE illisible');
  exiger(facultatif(moment)(derniereSauvegarde), 'date de dernière sauvegarde illisible');
  return donnees;
}

// Les PR de départ sous la forme attendue par calcul/pr.js.
export function prDeDepart(donnees) {
  const tableau = {};
  for (const { exerciceId, reps, charge } of donnees.prDepart) (tableau[exerciceId] ??= {})[reps] = charge;
  return tableau;
}

// Les 1RM sous la forme attendue par calcul/charges.js.
export const unRMDe = (donnees) => Object.fromEntries(donnees.mouvements.map((m) => [m.id, m.unRM]));
