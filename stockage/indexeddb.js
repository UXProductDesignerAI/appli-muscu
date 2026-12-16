// Rangement dans la base du navigateur. Toutes les données tiennent dans une seule case :
// une écriture passe en entier ou pas du tout.
// Nom propre à l'appli : l'adresse du site est partagée avec d'autres pages.
import { Refus } from './schema.js';

export const NOM_BASE = 'appli-muscu';
const MAGASIN = 'donnees';
const CLE = 'principal';

export function rangementIndexedDB({ nom = NOM_BASE, base = globalThis.indexedDB } = {}) {
  const ouvrir = () =>
    new Promise((resoudre, rejeter) => {
      const demande = base.open(nom, 1);
      demande.onupgradeneeded = () => demande.result.createObjectStore(MAGASIN);
      demande.onsuccess = () => resoudre(demande.result);
      demande.onerror = () =>
        rejeter(demande.error?.name === 'VersionError'
          ? new Refus('version-plus-recente', 'La base vient d\'une version plus récente de l\'appli.')
          : demande.error);
    });

  async function operation(mode, travail) {
    const bd = await ouvrir();
    try {
      return await new Promise((resoudre, rejeter) => {
        const transaction = bd.transaction(MAGASIN, mode, { durability: 'strict' });
        const magasin = transaction.objectStore(MAGASIN);
        const lecture = magasin.get(CLE);
        let resultat;
        let erreur;
        lecture.onsuccess = () => {
          try {
            resultat = travail(lecture.result ?? null, magasin);
          } catch (e) {
            erreur = e;
            transaction.abort();
          }
        };
        // On ne répond qu'une fois l'écriture réellement terminée.
        transaction.oncomplete = () => resoudre(resultat);
        transaction.onabort = () => rejeter(erreur ?? transaction.error);
      });
    } finally {
      bd.close();
    }
  }

  return {
    lire: () => operation('readonly', (enveloppe) => enveloppe),
    transformer: (transformation) =>
      operation('readwrite', (enveloppe, magasin) => {
        const suivant = transformation(enveloppe);
        if (suivant !== undefined) magasin.put(suivant, CLE);
      }),
  };
}
