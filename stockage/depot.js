// La petite interface de stockage : lire, écrire, tout exporter, tout remplacer, annuler.
// Elle s'appuie sur un « rangement » (mémoire ou IndexedDB) qui sait :
//   lire()          -> l'enveloppe rangée, ou null
//   transformer(f)  -> lit, applique f, range le résultat, en une seule opération.
//                      Si f lève une erreur ou rend undefined, rien n'est écrit.
// Enveloppe : { versionSchema, donnees, precedent } (precedent = avant la dernière modification).
import { VERSION_SCHEMA, Refus, donneesVides, migrer, verifier } from './schema.js';

const MARQUE = 'appli-muscu';

const copie = (valeur) => JSON.parse(JSON.stringify(valeur));
const identiques = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Refuse tout ce qui vient d'une version plus récente, avant de lire ou d'écrire.
function ouvrirEnveloppe(enveloppe) {
  if (!enveloppe) return { donnees: donneesVides(), precedent: null };
  const { versionSchema, donnees, precedent } = enveloppe;
  return {
    donnees: migrer(versionSchema, donnees),
    precedent: precedent ? migrer(versionSchema, precedent) : null,
  };
}

const emballer = (donnees, precedent) => ({ versionSchema: VERSION_SCHEMA, donnees, precedent });

// Vérifie un fichier de sauvegarde sans rien écrire. Sert aussi à l'annoncer avant de confirmer.
export function lireSauvegarde(texte) {
  let fichier;
  try {
    fichier = JSON.parse(texte);
  } catch {
    throw new Refus('illisible', 'Ce fichier est illisible.');
  }
  if (fichier?.appli !== MARQUE) throw new Refus('pas-une-sauvegarde', 'Ce fichier n\'est pas une sauvegarde de l\'appli.');
  const donnees = verifier(migrer(fichier.versionSchema, fichier.donnees));
  return { exporteLe: fichier.exporteLe, donnees };
}

export function ouvrirDepot(rangement, { maintenant = () => new Date() } = {}) {
  // Toute modification passe par ici : vérifiée, puis rangée avec l'état d'avant.
  const modifier = (fabriquer) =>
    rangement.transformer((enveloppe) => {
      const courant = ouvrirEnveloppe(enveloppe);
      const nouvelles = fabriquer(copie(courant.donnees));
      verifier(nouvelles); // avant copie() : JSON changerait un NaN en champ vide
      // Ne rien changer ne doit pas faire perdre le « annuler ».
      if (identiques(nouvelles, courant.donnees)) return undefined;
      return emballer(copie(nouvelles), courant.donnees);
    });

  const lire = async () => ouvrirEnveloppe(await rangement.lire()).donnees;

  return {
    lire,

    // modification(données actuelles) -> nouvelles données. Elle doit répondre tout de suite (pas d'attente).
    ecrire: (modification) => modifier(modification),

    async toutExporter() {
      const date = maintenant().toISOString();
      const fichier = { appli: MARQUE, versionSchema: VERSION_SCHEMA, exporteLe: date, donnees: await lire() };
      return { nomFichier: `${MARQUE}-sauvegarde-${date.slice(0, 10)}.json`, texte: JSON.stringify(fichier, null, 1) };
    },

    async toutRemplacer(texte) {
      const { donnees } = lireSauvegarde(texte); // tout est vérifié avant de toucher à quoi que ce soit
      await modifier(() => donnees);
    },

    // Défait la dernière modification. Rend false s'il n'y a rien à défaire.
    async annuler() {
      let fait = false;
      await rangement.transformer((enveloppe) => {
        const courant = ouvrirEnveloppe(enveloppe);
        if (!courant.precedent) return undefined;
        fait = true;
        return emballer(courant.precedent, null);
      });
      return fait;
    },

    // À appeler une fois le fichier réellement enregistré. N'occupe pas la place du « annuler ».
    noterSauvegarde(date = maintenant().toISOString()) {
      const dater = (d) => d && { ...d, reglages: { ...d.reglages, derniereSauvegarde: date } };
      return rangement.transformer((enveloppe) => {
        const courant = ouvrirEnveloppe(enveloppe);
        return emballer(verifier(dater(courant.donnees)), dater(courant.precedent));
      });
    },
  };
}
