// Les huit écrans. « parent » : écran de détail (bouton retour) et onglet allumé.
// Trois onglets : Accueil, Stats, Profil et réglages. « plus » : le « + », seulement sur l'accueil.
// Sans « sousTitre », c'est la date du jour.
export const ECRANS = {
  accueil: { titre: 'Accueil', plus: true },
  seance: { titre: 'Séance', sousTitre: 'Saisie', parent: 'accueil' },
  historique: { titre: 'Historique', sousTitre: 'Séances passées', parent: 'accueil' },
  blocs: { titre: 'Bloc', sousTitre: 'Programme', parent: 'accueil' },
  edition: { titre: 'Édition', sousTitre: 'Programme', parent: 'accueil' },
  exercices: { titre: 'Mes exercices', sousTitre: 'Ma liste', parent: 'reglages' },
  stats: { titre: 'Stats', sousTitre: 'Suivi' },
  reglages: { titre: 'Profil et réglages', sousTitre: 'Données et appli' },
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
