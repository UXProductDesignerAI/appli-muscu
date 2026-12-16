// Rangement en mémoire, pour les tests. Même contrat que indexeddb.js.
// Passer le même « disque » à deux rangements simule une fermeture puis une réouverture.
export function rangementMemoire(disque = {}) {
  const lire = () => (disque.texte ? JSON.parse(disque.texte) : null);
  return {
    lire: async () => lire(),
    async transformer(transformation) {
      const suivant = transformation(lire());
      if (suivant !== undefined) disque.texte = JSON.stringify(suivant);
    },
  };
}
