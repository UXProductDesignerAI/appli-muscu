// Scénarios de stockage, joués deux fois : en mémoire (npm test)
// et sur la vraie base du navigateur (tests/navigateur.html). Données inventées.
// Chaque scénario reçoit ouvrir(), qui rouvre le même rangement.
import { fabrique, tableauFactice, unRMInventes } from './fabrique.js';
import { ouvrirDepot } from '../stockage/depot.js';
import { donneesVides, verifier, prDeDepart, VERSION_SCHEMA } from '../stockage/schema.js';
import { saisirSerie } from '../calcul/saisie.js';
import { tonnage } from '../calcul/tonnage.js';
import { tableauPR, estNouveauPR } from '../calcul/pr.js';

// Comparaison sans tenir compte de l'ordre des champs.
const trier = (v) => {
  if (Array.isArray(v)) return v.map(trier);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort().map((k) => [k, trier(v[k])]));
  return v;
};
export function egal(obtenu, attendu) {
  const a = JSON.stringify(trier(obtenu));
  const b = JSON.stringify(trier(attendu));
  if (a !== b) throw new Error(`différent\n obtenu : ${a}\n attendu : ${b}`);
}
async function refuse(promesse, code) {
  try {
    await promesse;
  } catch (e) {
    if (code) egal(e.code ?? e.message, code);
    return;
  }
  throw new Error('aurait dû être refusé');
}

const horloge = { maintenant: () => new Date('2030-03-04T18:00:00Z') };
const depot = (ouvrir) => ouvrirDepot(ouvrir(), horloge);

// Un petit jeu complet : une séance de squat notée, un PR de départ.
function jeu() {
  const f = fabrique();
  const seance = f.seance();
  const ligne = f.ligne(seance, 'squat');
  f.noter(ligne, [5, 100, '2030-03-04T17:00:00Z'], [5, 102.5, '2030-03-04T17:05:00Z']);
  const donnees = {
    ...donneesVides(),
    ...f.donnees,
    mouvements: Object.entries(unRMInventes).map(([id, unRM]) => ({ id, nom: id, unRM })),
    prDepart: [{ exerciceId: 'squat', reps: 5, charge: 130, date: '2029-11-20' }],
    reglages: { tableauRPE: tableauFactice(), derniereSauvegarde: null },
  };
  return { donnees: structuredClone(donnees), ligne, serie: donnees.series[0] };
}

const corriger = (serie, charge) => (d) =>
  saisirSerie(d, { ligneId: serie.ligneId, rang: serie.rang, charge }, { nouvelId: () => 'neuf', ...horloge });

async function rempli(ouvrir) {
  const d = depot(ouvrir);
  const j = jeu();
  await d.ecrire(() => j.donnees);
  return { d, ...j };
}

const fichier = (donnees, champs = {}) =>
  JSON.stringify({ appli: 'appli-muscu', versionSchema: VERSION_SCHEMA, donnees, ...champs });

export const scenarios = [
  ['Ce que j\'écris, je le relis à l\'identique, même après réouverture.', async (ouvrir) => {
    const { donnees } = await rempli(ouvrir);
    egal(await depot(ouvrir).lire(), donnees);
  }],

  ['Au tout premier lancement, l\'appli trouve des données vides et valides.', async (ouvrir) => {
    const lues = await depot(ouvrir).lire();
    egal(lues, donneesVides());
    verifier(lues);
  }],

  ['J\'exporte tout, je vide, je restaure : tout revient à l\'identique.', async (ouvrir) => {
    const { d, donnees } = await rempli(ouvrir);
    const { texte, nomFichier } = await d.toutExporter();
    egal(nomFichier, 'appli-muscu-sauvegarde-2030-03-04.json');
    await d.ecrire(() => donneesVides());
    egal(await d.lire(), donneesVides());
    await d.toutRemplacer(texte);
    egal(await depot(ouvrir).lire(), donnees);
  }],

  ['Un fichier illisible, ou qui ne vient pas de l\'appli, est refusé sans toucher aux données.', async (ouvrir) => {
    const { d, donnees } = await rempli(ouvrir);
    await refuse(d.toutRemplacer('pas du JSON {'), 'illisible');
    await refuse(d.toutRemplacer('null'), 'pas-une-sauvegarde');
    await refuse(d.toutRemplacer('{"autre":1}'), 'pas-une-sauvegarde');
    await refuse(d.toutRemplacer(fichier(donneesVides(), { versionSchema: 'un' })), 'version-inconnue');
    egal(await d.lire(), donnees);
  }],

  ['Un fichier abîmé (lien cassé, charge en texte, reps à virgule) est refusé sans toucher aux données.', async (ouvrir) => {
    const { d, donnees } = await rempli(ouvrir);
    const abimes = [
      (x) => { x.series[0].ligneId = 'disparue'; },
      (x) => { x.series[0].charge = '102,5'; },
      (x) => { x.series[0].reps = 4.5; },
      (x) => { x.series[1].id = x.series[0].id; },
      (x) => { delete x.lignes; },
    ];
    for (const abimer of abimes) {
      const copie = structuredClone(donnees);
      abimer(copie);
      await refuse(d.toutRemplacer(fichier(copie)), 'donnees-invalides');
    }
    egal(await d.lire(), donnees);
  }],

  ['Une sauvegarde d\'une version plus récente est refusée sans rien écraser.', async (ouvrir) => {
    const { d, donnees } = await rempli(ouvrir);
    await refuse(d.toutRemplacer(fichier(donneesVides(), { versionSchema: VERSION_SCHEMA + 1 })), 'version-plus-recente');
    egal(await d.lire(), donnees);
  }],

  ['Des données plus récentes déjà dans le téléphone ne sont jamais réécrites.', async (ouvrir) => {
    const futur = { versionSchema: VERSION_SCHEMA + 1, donnees: { nouveauté: true }, precedent: null };
    await ouvrir().transformer(() => futur);
    const d = depot(ouvrir);
    for (const essai of [
      () => d.lire(), () => d.ecrire(() => donneesVides()), () => d.toutRemplacer(fichier(donneesVides())),
      () => d.annuler(), () => d.noterSauvegarde(), () => d.toutExporter(),
    ]) await refuse(essai(), 'version-plus-recente');
    egal(await ouvrir().lire(), futur);
  }],

  ['Une écriture invalide ou interrompue ne change rien.', async (ouvrir) => {
    const { d, donnees, serie } = await rempli(ouvrir);
    await refuse(d.ecrire(corriger(serie, NaN)), 'donnees-invalides');
    await refuse(d.ecrire(corriger(serie, -5)), 'donnees-invalides');
    await refuse(d.ecrire((x) => { x.series = []; throw new Error('coupure'); }), 'coupure');
    egal(await d.lire(), donnees);
  }],

  ['« Annuler » défait exactement la dernière modification, une seule fois.', async (ouvrir) => {
    const { d, serie } = await rempli(ouvrir);
    await d.ecrire(corriger(serie, 105));
    const avantDerniere = await d.lire();
    await d.ecrire(corriger(serie, 107.5));
    await d.ecrire((x) => x); // ne rien changer ne fait pas perdre le « annuler »
    egal(await depot(ouvrir).annuler(), true); // même après réouverture
    egal(await d.lire(), avantDerniere);
    egal(await d.annuler(), false);
    egal(await d.lire(), avantDerniere);
  }],

  ['Une restauration peut être annulée.', async (ouvrir) => {
    const { d, donnees } = await rempli(ouvrir);
    await d.toutRemplacer(fichier(donneesVides()));
    egal(await d.lire(), donneesVides());
    egal(await d.annuler(), true);
    egal(await d.lire(), donnees);
  }],

  ['Noter la date de sauvegarde ne fait pas perdre le « annuler ».', async (ouvrir) => {
    const { d, serie } = await rempli(ouvrir);
    await d.ecrire(corriger(serie, 105));
    await d.noterSauvegarde();
    await d.annuler();
    const lues = await d.lire();
    egal(lues.series[0].charge, 100);
    egal(lues.reglages.derniereSauvegarde, '2030-03-04T18:00:00.000Z');
  }],

  ['Corriger une charge passée recalcule le tonnage et les PR ; annuler les remet.', async (ouvrir) => {
    const { d, serie } = await rempli(ouvrir);
    const chiffres = async () => {
      const x = await d.lire();
      return [tonnage(x), tableauPR(x, prDeDepart(x)).squat[5]];
    };
    egal(await chiffres(), [1012.5, 130]);
    await d.ecrire(corriger(serie, 140));
    egal(await chiffres(), [1212.5, 140]);
    await d.annuler();
    egal(await chiffres(), [1012.5, 130]);
  }],

  ['Les PR de départ survivent à la sauvegarde et comptent pour le badge « nouveau PR ».', async (ouvrir) => {
    const { d } = await rempli(ouvrir);
    const { texte } = await d.toutExporter();
    await d.ecrire(() => donneesVides());
    await d.toutRemplacer(texte);
    const x = await d.lire();
    const avant = tableauPR(x, prDeDepart(x));
    const squat = x.exercices.find((e) => e.id === 'squat');
    egal(estNouveauPR(avant, squat, { reps: 5, charge: 130 }), false);
    egal(estNouveauPR(avant, squat, { reps: 5, charge: 132.5 }), true);
  }],
];
