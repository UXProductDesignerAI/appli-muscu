// L'en-tête : retour, titre, sous-titre et « + ». Le « + » n'existe que sur l'accueil : il ouvre la feuille
// « Nouveau bloc » / « Nouvelle séance libre ».
import { ECRANS } from './routes.js';
import { icone } from './icones.js';

const element = (id) => document.getElementById(id);

export function titrer(titre, sousTitre) {
  element('titre').textContent = titre;
  element('sous-titre').textContent = sousTitre;
}

// sousPage : « » pour l'écran principal. Une sous-page est un écran de détail.
export function afficherEntete(nom, sousPage) {
  const ecran = ECRANS[nom];
  const fiche = nom === 'exercices' && sousPage !== '' && sousPage !== 'nouveau';
  // Adresse de repli du retour, quand il n'y a pas d'écran précédent.
  let parent = sousPage ? nom : ecran.parent;
  if (nom === 'blocs' || nom === 'seance') parent = ecran.parent;
  if (nom === 'edition' && sousPage) parent = sousPage.includes('/') ? `edition/${sousPage.split('/')[0]}` : ecran.parent;
  const retour = element('retour');
  retour.hidden = !parent;
  if (parent) retour.setAttribute('href', `#/${parent}`);
  // Sur l'écran de séance, le « + » (ajouter un exercice) viendra au jalon 6b-2 : il est là, grisé.
  const surSeance = nom === 'seance';
  element('plus').hidden = !(surSeance || (ecran.plus && sousPage === ''));
  element('plus').disabled = surSeance;
  element('plus').setAttribute('aria-label', surSeance ? 'Ajouter un exercice (bientôt)' : 'Ajouter');
  // Les onglets des séances n'existent que sur l'écran de séance.
  if (!surSeance) element('onglets').hidden = true;

  const jour = () => new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  if (nom === 'exercices' && sousPage === 'nouveau') titrer('Nouvel exercice', ecran.titre);
  else if (fiche) titrer('Exercice', 'Fiche exercice'); // le nom arrive avec les données
  else titrer(ecran.titre, ecran.sousTitre ?? jour());
}

export function installerEntete(revenir) {
  for (const place of document.querySelectorAll('[data-icone]')) place.prepend(icone(place.dataset.icone));
  element('retour').addEventListener('click', revenir);
  const feuille = element('feuille');
  element('plus').addEventListener('click', () => feuille.showModal());
  // Toucher le fond, un lien ou « Fermer » referme la feuille.
  feuille.addEventListener('click', (e) => {
    if (e.target === feuille || e.target.closest('a, [data-fermer]')) feuille.close();
  });
  addEventListener('hashchange', () => feuille.close());
}
