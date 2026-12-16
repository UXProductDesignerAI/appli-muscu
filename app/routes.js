// Les huit écrans. « parent » : écran de détail (bouton retour) et onglet allumé.
// « profil » : icône de profil en haut à droite. « plus » : le « + », seulement là où l'on crée
// quelque chose (Blocs et la liste des exercices, jamais sur leurs écrans de détail).
// Sans « sousTitre », c'est la date du jour.
export const ECRANS = {
  accueil: { titre: 'Accueil', profil: true },
  seance: { titre: 'Séance', sousTitre: 'Saisie', parent: 'accueil' },
  historique: { titre: 'Historique', sousTitre: 'Séances passées', parent: 'blocs' },
  blocs: { titre: 'Blocs', sousTitre: 'Programmes', plus: true },
  edition: { titre: 'Édition', sousTitre: 'Programme', parent: 'blocs' },
  exercices: { titre: 'Exercices', sousTitre: 'Ma liste', plus: true },
  stats: { titre: 'Stats', sousTitre: 'Suivi' },
  reglages: { titre: 'Réglages', sousTitre: 'Données et appli', parent: 'accueil' },
};

// « #/seance » donne « seance » ; « #/exercices/abc » reste sur « exercices » ;
// une adresse inconnue ramène à l'accueil.
export function ecranDe(adresse) {
  const [nom] = adresse.replace(/^#\/?/, '').split('/');
  return Object.hasOwn(ECRANS, nom) ? nom : 'accueil';
}

// Ce qui suit le nom de l'écran : « #/exercices/abc » donne « abc ».
export function sousPageDe(adresse) {
  const suite = adresse.replace(/^#\/?/, '').split('/').slice(1).join('/');
  try {
    return decodeURIComponent(suite);
  } catch {
    return '';
  }
}
