// Écran Exercices : liste filtrable, fiche (renommer), ajout.
import { depot, nouvelId } from './donnees.js';
import { el, champ, nombreFr, messageDe } from './dom.js';
import { listeExercices, ficheExercice, ajouterExercice, renommerExercice } from '../calcul/exercices.js';
import { lireNombre } from '../calcul/reglages.js';
import { estForce, jourLocal } from '../calcul/commun.js';
import { ZONES, CATEGORIES, MOUVEMENTS, mouvementDeCategorie } from '../stockage/schema.js';

const LIBELLES = {
  S: 'Squat ou variante (force)',
  B: 'Développé couché ou variante (force)',
  D: 'Soulevé de terre ou variante (force)',
  AS: 'Accessoire squat',
  AB: 'Accessoire développé couché',
  AD: 'Accessoire soulevé de terre',
  A: 'Autre accessoire',
};

const filtres = { zone: '', type: '' };
const adresse = (id) => `#/exercices/${encodeURIComponent(id)}`;

const choix = (valeur, options, surChoix) => {
  const select = el('select', { onchange: (e) => surChoix(e.target.value) },
    options.map(([v, texte]) => el('option', { value: v }, texte)));
  select.value = valeur;
  return select;
};

function liste(donnees) {
  const resultats = el('div');
  const remplir = () => {
    const trouves = listeExercices(donnees, filtres);
    resultats.replaceChildren(
      el('p', { class: 'discret', role: 'status' }, `${trouves.length} exercice${trouves.length > 1 ? 's' : ''}`),
      el('ul', { class: 'liste' }, trouves.map((e) => el('li', {}, el('a', { href: adresse(e.id) },
        el('span', {}, e.nom),
        el('span', { class: 'discret' }, estForce(e) ? 'force' : 'accessoire'))))),
    );
    if (!donnees.exercices.length) {
      resultats.append(el('p', { class: 'discret' },
        'Aucun exercice. Chargez votre fichier de départ dans Réglages, ou ajoutez un exercice.'));
    }
  };
  remplir();
  return [
    champ('Zone', choix(filtres.zone, [['', 'Toutes'], ...ZONES.map((z) => [z, z])],
      (v) => { filtres.zone = v; remplir(); })),
    champ('Type', choix(filtres.type, [['', 'Tous'], ['force', 'Force'], ['accessoire', 'Accessoire']],
      (v) => { filtres.type = v; remplir(); })),
    resultats,
    el('div', { class: 'actions' },
      el('a', { class: 'bouton principal', href: '#/exercices/nouveau' }, 'Ajouter un exercice'),
      el('a', { class: 'bouton', href: '#/reglages' }, 'Réglages')),
  ];
}

function formulaireAjout() {
  const nom = el('input', { type: 'text', autocomplete: 'off', required: true });
  const coefficient = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off' });
  const zones = ZONES.map((zone) => el('input', { type: 'checkbox', value: zone }));
  const reference = el('p');
  const blocCoefficient = champ('Coefficient (facultatif : sans lui, pas de suggestion de poids)', coefficient);
  const erreur = el('p', { class: 'erreur', role: 'alert' });
  let categorie = 'A';
  const ajuster = () => {
    const mouvement = MOUVEMENTS.find((m) => m.id === mouvementDeCategorie(categorie));
    reference.hidden = !mouvement;
    blocCoefficient.hidden = !mouvement;
    reference.textContent = mouvement ? `Mouvement de référence : ${mouvement.nom} (d'après la catégorie)` : '';
  };
  ajuster();

  const envoyer = async (evenement) => {
    evenement.preventDefault();
    erreur.textContent = '';
    try {
      const id = nouvelId();
      const saisie = {
        nom: nom.value,
        categorie,
        zones: zones.filter((z) => z.checked).map((z) => z.value),
        coefficient: mouvementDeCategorie(categorie) ? lireNombre(coefficient.value) : null,
      };
      await depot.ecrire((d) => ajouterExercice(d, saisie, { nouvelId: () => id }));
      location.hash = adresse(id);
    } catch (e) {
      erreur.textContent = messageDe(e);
    }
  };

  return [
    el('h2', {}, 'Nouvel exercice'),
    el('form', { onsubmit: envoyer, novalidate: true },
      champ('Nom', nom),
      champ('Catégorie', choix(categorie, CATEGORIES.map((c) => [c, LIBELLES[c]]),
        (v) => { categorie = v; ajuster(); })),
      el('fieldset', {}, el('legend', {}, 'Zones musculaires (aucune, une ou plusieurs)'),
        zones.map((z) => el('label', { class: 'case' }, z, z.value))),
      reference,
      blocCoefficient,
      erreur,
      el('div', { class: 'actions' },
        el('button', { type: 'submit', class: 'bouton principal' }, 'Ajouter'),
        el('a', { class: 'bouton', href: '#/exercices' }, 'Retour à la liste'))),
  ];
}

function fiche(donnees, id) {
  const { exercice, dansBlocEnCours, record, joursDepuis } = ficheExercice(donnees, id, jourLocal(new Date()));
  if (!exercice) {
    return [el('p', {}, 'Exercice introuvable.'), el('a', { class: 'bouton', href: '#/exercices' }, 'Retour à la liste')];
  }
  const ligne = (titre, valeur) => [el('dt', {}, titre), el('dd', {}, valeur)];
  const derniere = joursDepuis === null ? 'pas encore noté dans l\'appli'
    : joursDepuis === 0 ? 'aujourd\'hui'
      : `il y a ${joursDepuis} jour${joursDepuis > 1 ? 's' : ''}`;
  const titre = el('h2', {}, exercice.nom);
  const nom = el('input', { type: 'text', autocomplete: 'off', value: exercice.nom });
  const message = el('p', { role: 'status' });
  const renommer = async (evenement) => {
    evenement.preventDefault();
    try {
      await depot.ecrire((d) => renommerExercice(d, id, nom.value));
      nom.value = (await depot.lire()).exercices.find((e) => e.id === id).nom;
      titre.textContent = nom.value;
      message.className = '';
      message.textContent = 'Nom enregistré.';
    } catch (e) {
      message.className = 'erreur';
      message.textContent = messageDe(e);
    }
  };

  return [
    titre,
    el('dl', {},
      ligne('Catégorie', LIBELLES[exercice.categorie]),
      ligne('Zones', exercice.zones.join(', ') || 'aucune'),
      estForce(exercice) && !exercice.estCompetition
        && ligne('Coefficient', nombreFr(exercice.coefficient) || 'aucun'),
      ligne('Bloc en cours', dansBlocEnCours ? 'oui' : 'non'),
      ligne('Record', record ? `${nombreFr(record.charge)} kg × ${record.reps}` : 'pas encore fait'),
      !dansBlocEnCours && ligne('Dernière fois', derniere)),
    el('form', { onsubmit: renommer, novalidate: true },
      champ('Renommer', nom),
      el('button', { type: 'submit', class: 'bouton' }, 'Enregistrer le nom'),
      message),
    el('div', { class: 'actions' }, el('a', { class: 'bouton', href: '#/exercices' }, 'Retour à la liste')),
  ];
}

// sousPage : « » (liste), « nouveau » (ajout) ou l'identifiant d'un exercice.
export async function ecranExercices(sousPage) {
  if (sousPage === 'nouveau') return formulaireAjout();
  const donnees = await depot.lire();
  return sousPage ? fiche(donnees, sousPage) : liste(donnees);
}
