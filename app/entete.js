// L'en-tête : retour, titre, sous-titre, « + » ou profil, et la feuille d'actions du « + ».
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
  const parent = sousPage ? nom : ecran.parent;
  const retour = element('retour');
  retour.hidden = !parent;
  if (parent) retour.setAttribute('href', `#/${parent}`);
  element('profil').hidden = !ecran.profil;
  element('plus').hidden = !(ecran.plus && sousPage === ''); // ni fiche, ni formulaire

  const jour = () => new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  if (sousPage === 'nouveau') titrer('Nouvel exercice', 'Exercices');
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
