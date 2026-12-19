// Navigation entre les écrans.
import { ECRANS, ecranDe, sousPageDe } from './routes.js';
import { el, messageDe } from './dom.js';
import { ecranExercices } from './exercices.js';
import { ecranBlocs, ecranEdition } from './blocs.js';
import { ecranAccueil } from './accueil.js';
import { ecranSeance } from './seance.js';
import { ecranStats } from './stats.js';
import { ecranReglages } from './reglages.js';
import { afficherEntete, installerEntete, titrer } from './entete.js';
import { demanderDurable } from '../stockage/durable.js';

// Nombre d'écrans parcourus, pour que « Retour » revienne d'où l'on vient.
let profondeur = history.state?.profondeur ?? 0;

// Les écrans construits à partir des données. Les autres sont encore « À venir ».
const CONTENUS = {
  accueil: () => ecranAccueil(() => remplir('accueil', '')),
  seance: (sousPage) => ecranSeance(sousPage, () => remplir('seance', sousPage)),
  stats: () => ecranStats(),
  exercices: (sousPage) => ecranExercices(sousPage),
  blocs: (sousPage) => ecranBlocs(sousPage, () => remplir('blocs', sousPage)),
  edition: (sousPage) => ecranEdition(sousPage, () => remplir('edition', sousPage)),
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
  if (noeuds.titre) titrer(noeuds.titre, noeuds.sousTitre ?? 'Fiche exercice');
  if (noeuds.onglets) {
    const zone = document.getElementById('onglets');
    zone.replaceChildren(...noeuds.onglets);
    zone.hidden = noeuds.onglets.length === 0;
  }
}

// Hauteurs réelles sur l'appareil : une capture d'écran suffit pour vérifier la barre du bas.
function mesurer() {
  const nav = document.querySelector('nav');
  const barre = nav.getBoundingClientRect();
  const installee = matchMedia('(display-mode: standalone)').matches;
  document.getElementById('mesures').textContent = [
    `hauteur ${screen.height}`, `fenêtre ${innerHeight}`,
    `haut de la barre ${Math.round(barre.top)}`, `hauteur de la barre ${Math.round(barre.height)}`,
    `bas de la barre ${Math.round(barre.bottom)}`,
    `marge sous les onglets ${Math.round(parseFloat(getComputedStyle(nav).paddingBottom))}`,
    installee ? 'appli installée' : 'navigateur',
  ].join(' · ');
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

addEventListener('resize', mesurer);

installerEntete((evenement) => {
  if (profondeur === 0) return; // rien derrière : on suit le lien
  evenement.preventDefault();
  history.back();
});

if (history.state === null) history.replaceState({ profondeur: 0 }, '');
afficher(false);
demanderDurable();
