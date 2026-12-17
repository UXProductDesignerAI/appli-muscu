// L'en-tête : retour, titre, sous-titre, « + » ou profil. Le « + » dépend de l'écran (US-32) :
// sur Exercices il ouvre le formulaire, sur Blocs la feuille d'actions.
import { ECRANS, ecranDe } from './routes.js';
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
  if (nom === 'edition' && sousPage) parent = sousPage.includes('/') ? `edition/${sousPage.split('/')[0]}` : 'blocs';
  const retour = element('retour');
  retour.hidden = !parent;
  if (parent) retour.setAttribute('href', `#/${parent}`);
  element('profil').hidden = !ecran.profil;
  const plus = element('plus');
  plus.hidden = !(ecran.plus && sousPage === ''); // ni fiche, ni formulaire
  plus.setAttribute('aria-label', nom === 'exercices' ? 'Nouvel exercice' : 'Ajouter');
  if (nom === 'exercices') plus.removeAttribute('aria-haspopup');
  else plus.setAttribute('aria-haspopup', 'dialog');

  const jour = () => new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  if (nom === 'exercices' && sousPage === 'nouveau') titrer('Nouvel exercice', 'Exercices');
  else if (fiche) titrer('Exercice', 'Fiche exercice'); // le nom arrive avec les données
  else titrer(ecran.titre, ecran.sousTitre ?? jour());
}

export function installerEntete(revenir) {
  for (const place of document.querySelectorAll('[data-icone]')) place.prepend(icone(place.dataset.icone));
  element('retour').addEventListener('click', revenir);
  const feuille = element('feuille');
  element('plus').addEventListener('click', () => {
    if (ecranDe(location.hash) === 'exercices') location.hash = '#/exercices/nouveau';
    else feuille.showModal();
  });
  // Toucher le fond, un lien ou « Fermer » referme la feuille.
  feuille.addEventListener('click', (e) => {
    if (e.target === feuille || e.target.closest('a, [data-fermer]')) feuille.close();
  });
  addEventListener('hashchange', () => feuille.close());
}
