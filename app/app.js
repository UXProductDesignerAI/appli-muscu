// Navigation entre les écrans.
import { ECRANS, ecranDe, sousPageDe } from './routes.js';
import { el, messageDe } from './dom.js';
import { ecranExercices } from './exercices.js';
import { ecranReglages } from './reglages.js';
import { afficherEntete, installerEntete, titrer } from './entete.js';
import { demanderDurable } from '../stockage/durable.js';
import { mesurer, suivreEcran } from './ecran.js';

// Nombre d'écrans parcourus, pour que « Retour » revienne d'où l'on vient.
let profondeur = history.state?.profondeur ?? 0;

// Les écrans construits à partir des données. Les autres sont encore « À venir ».
const CONTENUS = {
  exercices: (sousPage) => ecranExercices(sousPage),
  reglages: (sousPage, annonce) => ecranReglages((suite) => remplir('reglages', '', suite), annonce),
};
let demande = 0; // un affichage lent ne doit pas écraser le suivant

async function remplir(nom, sousPage, annonce) {
  const numero = ++demande;
  let noeuds;
  try {
    noeuds = await CONTENUS[nom](sousPage, annonce);
  } catch (e) {
    noeuds = [el('p', { class: 'erreur', role: 'alert' }, messageDe(e))];
  }
  if (numero !== demande) return;
  document.getElementById(`contenu-${nom}`).replaceChildren(...noeuds);
  if (noeuds.titre) titrer(noeuds.titre, 'Fiche exercice');
}

function afficher(deplacerFocus) {
  const nom = ecranDe(location.hash);
  for (const section of document.querySelectorAll('[data-ecran]')) {
    section.hidden = section.dataset.ecran !== nom;
  }
  for (const onglet of document.querySelectorAll('nav a')) {
    const cible = ecranDe(onglet.hash);
    if (cible === nom) onglet.setAttribute('aria-current', 'page');
    else if (cible === ECRANS[nom].parent) onglet.setAttribute('aria-current', 'true');
    else onglet.removeAttribute('aria-current');
  }
  document.title = `${ECRANS[nom].titre} · Muscu`;
  document.querySelector('main').scrollTop = 0;
  const sousPage = sousPageDe(location.hash);
  afficherEntete(nom, sousPage);
  if (nom === 'reglages') mesurer();
  if (Object.hasOwn(CONTENUS, nom)) remplir(nom, sousPage);
  if (deplacerFocus) document.getElementById('titre').focus();
}

addEventListener('hashchange', () => {
  if (history.state === null) history.replaceState({ profondeur: profondeur + 1 }, '');
  profondeur = history.state.profondeur;
  afficher(true);
});

installerEntete((evenement) => {
  if (profondeur === 0) return; // rien derrière : on suit le lien
  evenement.preventDefault();
  history.back();
});

if (history.state === null) history.replaceState({ profondeur: 0 }, '');
suivreEcran();
afficher(false);
demanderDurable();
