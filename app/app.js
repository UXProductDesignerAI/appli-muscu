// Navigation entre les écrans. Seul branchement au stockage : la demande de stockage durable.
import { ECRANS, ecranDe } from './routes.js';
import { demanderDurable } from '../stockage/durable.js';

// Nombre d'écrans parcourus, pour que « Retour » revienne d'où l'on vient.
let profondeur = history.state?.profondeur ?? 0;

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
  if (deplacerFocus) document.getElementById(`t-${nom}`).focus();
}

addEventListener('hashchange', () => {
  if (history.state === null) history.replaceState({ profondeur: profondeur + 1 }, '');
  profondeur = history.state.profondeur;
  afficher(true);
});

for (const retour of document.querySelectorAll('.retour')) {
  retour.addEventListener('click', (evenement) => {
    if (profondeur === 0) return; // rien derrière : on suit le lien
    evenement.preventDefault();
    history.back();
  });
}

if (history.state === null) history.replaceState({ profondeur: 0 }, '');
afficher(false);
demanderDurable();
