// Les huit écrans. « parent » : l'onglet allumé quand l'écran n'est pas dans la barre du bas.
export const ECRANS = {
  accueil: { titre: 'Accueil' },
  seance: { titre: 'Séance', parent: 'accueil' },
  historique: { titre: 'Historique' },
  blocs: { titre: 'Blocs' },
  edition: { titre: 'Édition', parent: 'blocs' },
  exercices: { titre: 'Exercices' },
  dashboard: { titre: 'Dashboard' },
  reglages: { titre: 'Réglages', parent: 'accueil' },
};

// « #/seance » donne « seance » ; une adresse inconnue ramène à l'accueil.
export function ecranDe(adresse) {
  const nom = adresse.replace(/^#\/?/, '');
  return Object.hasOwn(ECRANS, nom) ? nom : 'accueil';
}
