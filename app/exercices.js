// Écran Exercices : liste filtrable, fiche (renommer, supprimer), ajout.
import { depot, nouvelId } from './donnees.js';
import { el, champ, nombreFr, messageDe } from './dom.js';
import { icone } from './icones.js';
import { titrer } from './entete.js';
import {
  listeExercices, ficheExercice, ajouterExercice, renommerExercice, raisonNonSupprimable, supprimerExercice,
} from '../calcul/exercices.js';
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

const BADGES = {
  S: 'Squat', B: 'Couché', D: 'Terre', AS: 'Acc. squat', AB: 'Acc. couché', AD: 'Acc. terre', A: 'Accessoire',
};

// mode : « az » (tout), « zone » ou « type ».
const filtres = { mode: 'az', zone: '', type: '' };
const adresse = (id) => `#/exercices/${encodeURIComponent(id)}`;

const choix = (valeur, options, surChoix) => {
  const select = el('select', { onchange: (e) => surChoix(e.target.value) },
    options.map(([v, texte]) => el('option', { value: v }, texte)));
  select.value = valeur;
  return select;
};

// Une rangée de puces dont une seule est choisie.
function puces(libelle, options, choisie, surChoix) {
  return el('div', { class: 'puces', role: 'group', 'aria-label': libelle }, options.map(([valeur, texte]) =>
    el('button', { type: 'button', class: 'puce', 'aria-pressed': String(valeur === choisie), onclick: () => surChoix(valeur) },
      valeur === choisie && icone('coche'), texte)));
}

const tuile = (e) => el('li', {}, el('a', { class: 'carte tuile', href: adresse(e.id) },
  el('strong', {}, e.nom),
  el('span', { class: 'details' },
    el('span', { class: estForce(e) ? 'badge force' : 'badge' }, BADGES[e.categorie]),
    el('span', { class: 'discret secondaire' }, e.zones.join(', ') || 'aucune zone'))));

function liste(donnees) {
  const zone = el('div');
  const remplir = () => {
    const { mode } = filtres;
    const trouves = listeExercices(donnees,
      mode === 'zone' ? { zone: filtres.zone } : mode === 'type' ? { type: filtres.type } : {});
    // Toucher la puce déjà choisie enlève le filtre.
    const basculer = (cle) => (valeur) => { filtres[cle] = filtres[cle] === valeur ? '' : valeur; remplir(); };
    const focus = document.activeElement?.closest('.puce')?.textContent;
    zone.replaceChildren(...[
      puces('Filtrer', [['zone', 'Par zone'], ['type', 'Par type'], ['az', 'A-Z']], mode,
        (valeur) => { filtres.mode = valeur; remplir(); }),
      mode === 'zone' && puces('Zone', ZONES.map((z) => [z, z]), filtres.zone, basculer('zone')),
      mode === 'type' && puces('Type', [['force', 'Force'], ['accessoire', 'Accessoire']], filtres.type, basculer('type')),
      el('p', { class: 'discret secondaire', role: 'status' }, `${trouves.length} exercice${trouves.length > 1 ? 's' : ''}`),
      el('ul', { class: 'liste' }, trouves.map(tuile)),
      el('a', { class: 'bouton principal', href: '#/exercices/nouveau' }, 'Nouvel exercice'),
      !donnees.exercices.length && el('p', { class: 'carte discret' },
        'Aucun exercice. Chargez votre fichier de départ dans Profil et réglages, ou touchez « Nouvel exercice ».'),
    ].filter(Boolean));
    if (focus) [...zone.querySelectorAll('.puce')].find((p) => p.textContent === focus)?.focus();
  };
  remplir();
  return [zone];
}

function formulaireAjout() {
  const nom = el('input', { type: 'text', autocomplete: 'off', required: true });
  const coefficient = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off' });
  const zones = ZONES.map((zone) => el('input', { type: 'checkbox', class: 'cache', value: zone }));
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
      // La fiche prend la place du formulaire : « retour » ne revient pas sur un formulaire rempli.
      history.replaceState(history.state, '', adresse(id));
      dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (e) {
      erreur.textContent = messageDe(e);
    }
  };

  return [
    el('form', { class: 'carte', onsubmit: envoyer, novalidate: true },
      champ('Nom', nom),
      champ('Catégorie', choix(categorie, CATEGORIES.map((c) => [c, LIBELLES[c]]),
        (v) => { categorie = v; ajuster(); })),
      el('fieldset', {}, el('legend', {}, 'Zones musculaires (aucune, une ou plusieurs)'),
        el('div', { class: 'puces' }, zones.map((z) => el('label', { class: 'puce' },
          z, el('span', { class: 'marque' }, icone('coche')), z.value)))),
      reference,
      blocCoefficient,
      erreur,
      el('div', { class: 'actions' },
        el('button', { type: 'submit', class: 'bouton principal' }, 'Ajouter'))),
  ];
}

// Supprimer demande une confirmation dans la page ; sinon, on dit pourquoi c'est impossible.
function suppression(donnees, exercice) {
  const raison = raisonNonSupprimable(donnees, exercice.id);
  if (raison) return el('p', { class: 'carte discret' }, raison);
  const zone = el('div', { class: 'carte' });
  const erreur = el('p', { class: 'erreur', role: 'alert' });
  const proposer = () => {
    const bouton = el('button', { type: 'button', class: 'bouton', onclick: confirmer }, 'Supprimer l\'exercice');
    zone.replaceChildren(bouton);
    return bouton;
  };
  const supprimer = async () => {
    try {
      await depot.ecrire((d) => supprimerExercice(d, exercice.id));
      // La liste prend la place de la fiche : « retour » ne revient pas sur un exercice disparu.
      history.replaceState(history.state, '', '#/exercices');
      dispatchEvent(new HashChangeEvent('hashchange'));
    } catch (e) {
      erreur.textContent = messageDe(e);
    }
  };
  function confirmer() {
    const annuler = el('button', { type: 'button', class: 'bouton', onclick: () => proposer().focus() }, 'Ne rien faire');
    zone.replaceChildren(el('div', { class: 'encadre' },
      el('p', {}, `Supprimer « ${document.getElementById('titre').textContent} » ?`),
      el('button', { type: 'button', class: 'bouton', onclick: supprimer }, 'Supprimer'),
      annuler), erreur);
    annuler.focus();
  }
  proposer();
  return zone;
}

function fiche(donnees, id) {
  const { exercice, dansBlocEnCours, record, joursDepuis } = ficheExercice(donnees, id, jourLocal(new Date()));
  if (!exercice) {
    return [el('p', { class: 'carte' }, 'Exercice introuvable.')];
  }
  const ligne = (titre, valeur) => [el('dt', {}, titre), el('dd', {}, valeur)];
  const derniere = joursDepuis === null ? 'pas encore noté dans l\'appli'
    : joursDepuis === 0 ? 'aujourd\'hui'
      : `il y a ${joursDepuis} jour${joursDepuis > 1 ? 's' : ''}`;
  const nom = el('input', { type: 'text', autocomplete: 'off', value: exercice.nom });
  const message = el('p', { role: 'status' });
  const renommer = async (evenement) => {
    evenement.preventDefault();
    try {
      await depot.ecrire((d) => renommerExercice(d, id, nom.value));
      nom.value = (await depot.lire()).exercices.find((e) => e.id === id).nom;
      titrer(nom.value, 'Fiche exercice');
      message.className = '';
      message.textContent = 'Nom enregistré.';
    } catch (e) {
      message.className = 'erreur';
      message.textContent = messageDe(e);
    }
  };

  const contenu = [
    el('dl', { class: 'carte' },
      ligne('Catégorie', LIBELLES[exercice.categorie]),
      ligne('Zones', exercice.zones.join(', ') || 'aucune'),
      estForce(exercice) && !exercice.estCompetition
        && ligne('Coefficient', nombreFr(exercice.coefficient) || 'aucun'),
      ligne('Bloc en cours', dansBlocEnCours ? 'oui' : 'non'),
      ligne('Record', record ? `${nombreFr(record.charge)} kg × ${record.reps}` : 'pas encore fait'),
      !dansBlocEnCours && ligne('Dernière fois', derniere)),
    el('form', { class: 'carte', onsubmit: renommer, novalidate: true },
      champ('Renommer', nom),
      el('button', { type: 'submit', class: 'bouton' }, 'Enregistrer le nom'),
      message),
    suppression(donnees, exercice),
  ];
  contenu.titre = exercice.nom;
  return contenu;
}

// sousPage : « » (liste), « nouveau » (ajout) ou l'identifiant d'un exercice.
export async function ecranExercices(sousPage) {
  if (sousPage === 'nouveau') return formulaireAjout();
  const donnees = await depot.lire();
  return sousPage ? fiche(donnees, sousPage) : liste(donnees);
}
