// Écran Réglages : 1RM, coefficients, tableau RPE, fichier de départ.
// La version et la mise à jour restent dans la page et dans maj.js.
import { depot, maintenant } from './donnees.js';
import { el, champ, nombreFr, messageDe } from './dom.js';
import { changer1RM, changerCoefficient, changerCaseRPE, lireNombre } from '../calcul/reglages.js';
import { listeExercices } from '../calcul/exercices.js';
import { estForce } from '../calcul/commun.js';
import { MOUVEMENTS, REPS_RPE, VALEURS_RPE } from '../stockage/schema.js';
import { lireDepart, planDepart, appliquerDepart } from '../stockage/depart.js';

let repsAffichees = 5;

const dateFr = (iso) => new Date(iso).toLocaleDateString('fr-FR');

// Une case qui s'enregistre dès qu'on la quitte. En cas de refus, l'ancienne valeur revient.
function caseNombre(valeur, modification, message, apres = () => {}) {
  let actuelle = nombreFr(valeur);
  const saisie = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: actuelle });
  saisie.addEventListener('change', async () => {
    const dire = (texte, erreur) => message(texte, erreur, saisie);
    try {
      const nombre = lireNombre(saisie.value);
      await depot.ecrire((d) => modification(d, nombre));
      actuelle = nombreFr(nombre);
      dire('Enregistré.');
      apres(await depot.lire());
    } catch (e) {
      dire(messageDe(e), true);
    }
    saisie.value = actuelle;
  });
  return saisie;
}

// « rafraichir » redessine l'écran après un chargement ou son annulation.
export async function ecranReglages(rafraichir, annonce = {}) {
  const donnees = await depot.lire();
  const etat = el('p', { role: 'status', class: 'etat' });
  // Toute autre modification fait disparaître « Annuler ce chargement » : il défait la dernière.
  let annulation = null;
  const message = (texte, erreur, saisie) => {
    // Le message se place près de la case modifiée, pour être vu sur un petit écran.
    (saisie.closest('.grille') ?? saisie.closest('label')).after(etat);
    etat.textContent = texte;
    etat.classList.toggle('erreur', erreur);
    if (!erreur) annulation?.remove();
  };

  const unRM = MOUVEMENTS.map(({ id, nom }) => {
    const date = el('p', { class: 'discret secondaire date' });
    const dater = (d) => {
      const m = d.mouvements.find((x) => x.id === id);
      date.textContent = m?.modifieLe ? `modifié le ${dateFr(m.modifieLe)}` : 'jamais renseigné';
    };
    dater(donnees);
    return el('div', {},
      champ(`${nom} (kg)`, caseNombre(donnees.mouvements.find((m) => m.id === id)?.unRM,
        (d, n) => changer1RM(d, id, n, { maintenant }), message, dater)),
      date);
  });

  const variantes = listeExercices(donnees, { type: 'force' }).filter((e) => estForce(e) && !e.estCompetition);
  const coefficients = variantes.map((e) =>
    champ(e.nom, caseNombre(e.coefficient, (d, n) => changerCoefficient(d, e.id, n), message)));

  const grille = el('div', { class: 'grille' });
  const remplirGrille = (d) => grille.replaceChildren(...VALEURS_RPE.map((rpe) =>
    champ(`RPE ${nombreFr(rpe)}`, caseNombre(d.reglages.tableauRPE[repsAffichees]?.[rpe],
      (x, n) => changerCaseRPE(x, repsAffichees, rpe, n), message))));
  remplirGrille(donnees);
  const choixReps = el('select', {
    onchange: async (e) => {
      repsAffichees = Number(e.target.value);
      remplirGrille(await depot.lire());
    },
  }, REPS_RPE.map((r) => el('option', { value: r }, `${r} rep${r > 1 ? 's' : ''}`)));
  choixReps.value = String(repsAffichees);

  // Fichier de départ : choisir, lire ce qui va se passer, confirmer.
  const confirmation = el('div');
  const resultat = el('p', { role: 'status', class: annonce.erreur ? 'erreur' : '' }, annonce.texte ?? '');
  const refus = (e) => {
    confirmation.replaceChildren();
    resultat.className = 'erreur';
    resultat.textContent = messageDe(e);
  };
  const fichier = el('input', { type: 'file', accept: '.json,application/json' });
  fichier.addEventListener('change', async () => {
    const choisi = fichier.files[0];
    if (!choisi) return;
    resultat.textContent = '';
    try {
      const depart = lireDepart(await choisi.text());
      const plan = planDepart(await depot.lire(), depart);
      confirmation.replaceChildren(el('div', { class: 'encadre' },
        depart.avertissement && el('p', { class: 'erreur' }, depart.avertissement),
        el('p', {}, `${plan.exercices} exercices et ${plan.prDepart} PR de départ. Les exercices, 1RM, PR de départ et le tableau RPE actuels seront remplacés.`),
        plan.remplaces.length > 0 && el('p', {}, `Remplacés par ceux du fichier (même nom) : ${plan.remplaces.join(', ')}.`),
        plan.disparaissent.length > 0 && el('p', { class: 'erreur' }, `Vont disparaître : ${plan.disparaissent.join(', ')}.`),
        el('button', { type: 'button', class: 'bouton principal', onclick: () => charger(depart) }, 'Remplacer'),
        el('button', { type: 'button', class: 'bouton', onclick: () => confirmation.replaceChildren() }, 'Ne rien faire')));
    } catch (e) {
      refus(e);
    }
    fichier.value = ''; // pour pouvoir rechoisir le même fichier
  });
  async function charger(depart) {
    try {
      const avant = JSON.stringify(await depot.lire());
      await depot.ecrire((d) => appliquerDepart(d, depart, { maintenant }));
      const change = JSON.stringify(await depot.lire()) !== avant;
      rafraichir({ texte: change ? 'Fichier chargé.' : 'Ces données étaient déjà chargées.', annulable: change });
    } catch (e) {
      refus(e);
    }
  }
  if (annonce.annulable) {
    annulation = el('button', {
      type: 'button',
      class: 'bouton',
      onclick: async () => {
        try {
          await depot.annuler();
          rafraichir({ texte: 'Chargement annulé.' });
        } catch (e) {
          refus(e);
        }
      },
    }, 'Annuler ce chargement');
  }

  const carte = (titre, ...contenu) =>
    el('div', { class: 'carte' }, el('h2', {}, titre), contenu.flat().filter(Boolean));
  return [
    carte('1RM de travail', unRM),
    carte('Coefficients des variantes',
      coefficients.length ? coefficients : el('p', { class: 'discret' }, 'Aucune variante pour l\'instant.')),
    carte('Tableau RPE (en %)', champ('Nombre de reps', choixReps), grille),
    carte('Fichier de départ', champ('Choisir le fichier', fichier), confirmation, resultat, annulation),
  ];
}
