// Écrans Blocs et Édition : liste et création de blocs, semaines, séances et lignes du programme.
// Les règles sont dans calcul/ ; ici on affiche et on enregistre.
import { depot, nouvelId } from './donnees.js';
import { el, champ, nombreFr, messageDe } from './dom.js';
import {
  creerBloc, ajouterCopie, ajouterSeance, enregistrerLigne, deplacerLigne, planSuppression, appliquerSuppression,
  planRegeneration, regenererDansBloc, raisonSeanceGardee, supprimerSeance, raisonBlocGarde, supprimerBloc,
  SEMAINES_MAX,
} from '../calcul/blocs.js';
import { detailSuggestion } from '../calcul/charges.js';
import { estimationBloc, formatTonnes } from '../calcul/tonnage.js';
import { lignesDe, exerciceDe, seancesDuBloc, saisi } from '../calcul/commun.js';
import { listeExercices } from '../calcul/exercices.js';
import { lireNombre } from '../calcul/reglages.js';
import { unRMDe } from '../stockage/schema.js';

const semaineVue = new Map(); // bloc -> semaine affichée
const adresseBloc = (id) => `#/blocs/${encodeURIComponent(id)}`;
const adresseSeance = (id) => `#/edition/${encodeURIComponent(id)}`;

const aller = (adresse) => { location.hash = adresse; };
// L'adresse prend la place de l'actuelle : « retour » ne revient ni sur un formulaire ni sur du supprimé.
function remplacer(adresse) {
  history.replaceState(history.state, '', adresse);
  dispatchEvent(new HashChangeEvent('hashchange'));
}

const bouton = (texte, onclick, classe = '') =>
  el('button', { type: 'button', class: `bouton ${classe}`.trim(), onclick }, texte);
const lien = (texte, href, classe = '') => el('a', { class: `bouton ${classe}`.trim(), href }, texte);
const zoneErreur = () => el('p', { class: 'erreur', role: 'alert' });
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

// Exécute une écriture puis la suite ; un refus s'affiche, rien n'est changé.
let occupe = false; // un double toucher ne doit pas créer deux lignes
async function ecrire(erreur, modification, suite) {
  if (occupe) return;
  occupe = true;
  erreur.textContent = '';
  try {
    await depot.ecrire(modification);
    await suite();
  } catch (e) {
    erreur.textContent = messageDe(e);
  } finally {
    occupe = false;
  }
}

// Un bouton qui demande confirmation dans la page. « preparer » rend le texte et les choix.
function avecConfirmation(libelle, preparer) {
  const zone = el('div');
  const erreur = zoneErreur();
  const proposer = () => {
    const b = bouton(libelle, confirmer);
    zone.replaceChildren(b, erreur);
    return b;
  };
  function confirmer() {
    erreur.textContent = '';
    try {
      const { texte, choix } = preparer(erreur);
      const renoncer = bouton('Ne rien faire', () => proposer().focus());
      zone.replaceChildren(el('div', { class: 'encadre' },
        texte.map((t) => el('p', {}, t)),
        choix.map(([nom, action]) => bouton(nom, action)),
        renoncer), erreur);
      renoncer.focus();
    } catch (e) {
      erreur.textContent = messageDe(e);
    }
  }
  proposer();
  return zone;
}

const repsTexte = (l) => (l.repsMin === l.repsMax ? `${l.repsMin}` : `${l.repsMin}-${l.repsMax}`);
const resumeLigne = (l) => [
  `${l.seriesPrevues} × ${repsTexte(l)}`,
  saisi(l.rpe) && `RPE ${nombreFr(l.rpe)}`,
  saisi(l.chargeCible)
    ? `${nombreFr(l.chargeCible)}${saisi(l.chargeCibleMax) ? `-${nombreFr(l.chargeCibleMax)}` : ''} kg` : 'sans charge',
].filter(Boolean).join(' · ');

function estimation(donnees, blocId, semaine, detaillee) {
  const e = estimationBloc(donnees, blocId);
  const parExercice = Object.entries(e.parExercice)
    .map(([id, kg]) => [exerciceDe(donnees, id).nom, kg])
    .sort((a, b) => b[1] - a[1]);
  return el('div', { class: 'carte estimation' },
    el('h2', {}, 'Tonnage estimé'),
    el('p', {}, `Semaine ${semaine} : ${formatTonnes(e.parSemaine[semaine] ?? 0)} (estimé)`),
    el('p', {}, `Bloc : ${formatTonnes(e.total)} (estimé)`),
    el('p', { class: 'discret secondaire' }, `${pluriel(e.lignesSansCharge, 'ligne')} sans charge cible, non comptée${e.lignesSansCharge > 1 ? 's' : ''}.`),
    detaillee && parExercice.length > 0 && el('dl', {}, parExercice.flatMap(([nom, kg]) =>
      [el('dt', {}, nom), el('dd', {}, `${formatTonnes(kg)} sur le bloc (estimé)`)])));
}

// ---------- Liste et création ----------

function listeBlocs(donnees) {
  const blocs = [...donnees.blocs].reverse(); // le plus récent d'abord
  return [
    !blocs.length && el('p', { class: 'carte discret' }, 'Aucun bloc. Touchez « + » pour en créer un.'),
    el('ul', { class: 'liste' }, blocs.map((b) => el('li', {}, el('a', { class: 'carte tuile', href: adresseBloc(b.id) },
      el('strong', {}, b.nom),
      el('span', { class: 'details' },
        el('span', { class: b.etat === 'en cours' ? 'badge force' : 'badge' }, b.etat ?? 'archivé'),
        el('span', { class: 'discret secondaire' }, pluriel(b.semaines, 'semaine'))))))),
    el('div', { class: 'actions' },
      el('a', { class: 'carte ligne-lien', href: '#/historique' }, 'Historique des séances')),
  ].filter(Boolean);
}

function formulaireBloc(donnees) {
  const nom = el('input', { type: 'text', autocomplete: 'off' });
  const semaines = el('select', {}, Array.from({ length: SEMAINES_MAX }, (_, i) =>
    el('option', { value: i + 1 }, pluriel(i + 1, 'semaine'))));
  semaines.value = '4';
  const erreur = zoneErreur();
  const envoyer = (evenement) => {
    evenement.preventDefault();
    const id = nouvelId();
    ecrire(erreur,
      (d) => creerBloc(d, { nom: nom.value, semaines: Number(semaines.value) }, { nouvelId: () => id }),
      () => remplacer(adresseBloc(id)));
  };
  const contenu = [
    !Object.keys(donnees.reglages.tableauRPE).length && el('p', { class: 'carte erreur' },
      'Votre fichier de départ n\'est pas chargé. Chargez-le d\'abord dans Réglages : une fois un bloc créé, il est refusé, et aucun poids n\'est suggéré.'),
    el('form', { class: 'carte', onsubmit: envoyer, novalidate: true },
      champ('Nom du bloc', nom),
      champ('Durée', semaines),
      el('p', { class: 'discret secondaire' }, 'Le nouveau bloc devient le bloc en cours.'),
      erreur,
      el('button', { type: 'submit', class: 'bouton principal' }, 'Créer le bloc')),
  ].filter(Boolean);
  contenu.titre = 'Nouveau bloc';
  contenu.sousTitre = 'Programmes';
  return contenu;
}

// ---------- Un bloc : une semaine à la fois ----------

function carteSeance(donnees, seance) {
  const lignes = lignesDe(donnees, seance.id);
  return el('li', {}, el('a', { class: 'carte tuile', href: adresseSeance(seance.id) },
    el('strong', {}, `Séance ${seance.numero}`),
    lignes.length
      ? lignes.map((l) => el('span', { class: 'secondaire' },
        `${exerciceDe(donnees, l.exerciceId).nom} : ${resumeLigne(l)}${l.note ? ` (${l.note})` : ''}`))
      : el('span', { class: 'discret secondaire' }, 'Aucune ligne')));
}

function generation(donnees, bloc, rafraichir) {
  const existe = seancesDuBloc(donnees, bloc.id).some((s) => s.semaine > 1);
  const verbe = existe ? 'Régénérer' : 'Créer';
  const lesSemaines = (liste) => `${liste.length > 1 ? 'semaines' : 'semaine'} ${liste.join(', ')}`;
  return avecConfirmation(`${verbe} les semaines 2 à ${bloc.semaines}`, (erreur) => {
    const plan = planRegeneration(donnees, bloc.id, { nouvelId });
    const gardees = plan.semainesGardees.length
      ? `Garde ${pluriel(plan.lignesGardees, 'ligne')} : ${lesSemaines(plan.semainesGardees)}, déjà notée.` : '';
    if (!plan.semaines.length) return { texte: ['Rien à faire.', gardees].filter(Boolean), choix: [] };
    return {
      texte: [
        existe
          ? `Remplace ${pluriel(plan.lignesRemplacees, 'ligne')} : ${lesSemaines(plan.semainesRemplacees)}, recréée${plan.semainesRemplacees.length > 1 ? 's' : ''} d'après la semaine 1.`
          : `Copier la semaine 1 vers la ${lesSemaines(plan.semaines)}, avec la hausse de RPE de chaque ligne.`,
        gardees,
        existe && 'Les corrections faites à la main dans les semaines remplacées sont perdues. Il n\'y a pas encore d\'annulation.',
        plan.sansCharge ? `${pluriel(plan.sansCharge, 'ligne')} de force sans charge calculable (fourchette de reps, RPE ou 1RM manquant).` : '',
      ].filter(Boolean),
      choix: [[verbe, () => ecrire(erreur,
        (d) => regenererDansBloc(d, bloc.id, { nouvelId }), () => rafraichir())]],
    };
  });
}

function copie(bloc) {
  const nom = el('input', { type: 'text', autocomplete: 'off', value: `${bloc.nom} (copie)` });
  const erreur = zoneErreur();
  const envoyer = (evenement) => {
    evenement.preventDefault();
    let nouveau;
    ecrire(erreur, (d) => {
      const apres = ajouterCopie(d, bloc.id, nom.value, { nouvelId });
      nouveau = apres.blocs.at(-1).id;
      return apres;
    }, () => { semaineVue.delete(nouveau); aller(adresseBloc(nouveau)); });
  };
  return el('form', { class: 'carte', onsubmit: envoyer, novalidate: true },
    champ('Nom de la copie', nom),
    el('p', { class: 'discret secondaire' }, 'Reprend séances, lignes et charges cibles, sans aucune saisie. La copie devient le bloc en cours.'),
    erreur,
    el('button', { type: 'submit', class: 'bouton' }, 'Copier ce bloc'));
}

function suppressionBloc(donnees, bloc) {
  const raison = raisonBlocGarde(donnees, bloc.id);
  if (raison) return el('p', { class: 'carte discret' }, raison);
  return el('div', { class: 'carte' }, avecConfirmation('Supprimer le bloc', (erreur) => ({
    texte: [`Supprimer « ${bloc.nom} », ses séances et ses lignes ?`],
    choix: [['Supprimer', () => ecrire(erreur, (d) => supprimerBloc(d, bloc.id), () => remplacer('#/blocs'))]],
  })));
}

function vueBloc(donnees, bloc, rafraichir) {
  const semaine = Math.min(semaineVue.get(bloc.id) ?? 1, bloc.semaines);
  const seances = seancesDuBloc(donnees, bloc.id).filter((s) => s.semaine === semaine);
  const erreur = zoneErreur();
  const ajouter = () => {
    let id;
    ecrire(erreur, (d) => {
      const apres = ajouterSeance(d, bloc.id, semaine, { nouvelId });
      id = apres.seances.at(-1).id;
      return apres;
    }, () => aller(adresseSeance(id)));
  };
  const semaines = el('div', { class: 'puces', role: 'group', 'aria-label': 'Semaine' },
    Array.from({ length: bloc.semaines }, (_, i) => i + 1).map((s) => el('button', {
      type: 'button',
      class: 'puce',
      'aria-pressed': String(s === semaine),
      onclick: () => { semaineVue.set(bloc.id, s); rafraichir(); },
    }, `S${s}`)));

  const contenu = [
    semaines,
    !seances.length && el('p', { class: 'carte discret' }, `Aucune séance en semaine ${semaine}.`),
    el('ul', { class: 'liste' }, seances.map((s) => carteSeance(donnees, s))),
    el('div', { class: 'carte' },
      bouton('Ajouter une séance', ajouter, 'principal'),
      erreur),
    bloc.semaines > 1 && semaine === 1 && el('div', { class: 'carte' }, generation(donnees, bloc, rafraichir)),
    estimation(donnees, bloc.id, semaine, true),
    copie(bloc),
    suppressionBloc(donnees, bloc),
  ].filter(Boolean);
  contenu.titre = bloc.nom;
  contenu.sousTitre = `Semaine ${semaine} sur ${bloc.semaines}`;
  return contenu;
}

// ---------- Une séance : ses lignes ----------

function carteLigne(donnees, seance, ligne, rang, total, rafraichir) {
  const exercice = exerciceDe(donnees, ligne.exerciceId);
  const erreur = zoneErreur();
  const deplacer = (sens) => ecrire(erreur, (d) => deplacerLigne(d, ligne.id, sens), () => rafraichir());

  const suppression = avecConfirmation('Supprimer', (err) => {
    const plan = planSuppression(donnees, ligne.id);
    const appliquer = (p) => () => ecrire(err, (d) => appliquerSuppression(d, p), () => rafraichir());
    const ici = plan.aRetirer.includes(ligne.id);
    const suivantes = plan.aRetirer.length + plan.gardees.length > 1;
    return {
      texte: [
        `Supprimer « ${exercice.nom} » ?`,
        suivantes ? `Avec les semaines suivantes : ${pluriel(plan.aRetirer.length, 'ligne')} à retirer, ${plan.gardees.length} gardée${plan.gardees.length > 1 ? 's' : ''} (déjà notée${plan.gardees.length > 1 ? 's' : ''}).` : '',
      ].filter(Boolean),
      choix: [
        ici && [suivantes ? 'Cette semaine seulement' : 'Supprimer la ligne', appliquer({ aRetirer: [ligne.id], gardees: [] })],
        suivantes && ['Cette semaine et les suivantes', appliquer(plan)],
      ].filter(Boolean),
    };
  });

  return el('li', { class: 'carte' },
    el('h2', {}, exercice.nom),
    el('p', {}, resumeLigne(ligne)),
    ligne.note && el('p', { class: 'discret secondaire' }, ligne.note),
    el('div', { class: 'rangee' },
      lien('Modifier', `${adresseSeance(seance.id)}/${encodeURIComponent(ligne.id)}`),
      rang > 0 && bouton('Monter', () => deplacer(-1)),
      rang < total - 1 && bouton('Descendre', () => deplacer(1))),
    suppression,
    erreur);
}

function vueSeance(donnees, seance, rafraichir) {
  const bloc = donnees.blocs.find((b) => b.id === seance.blocId);
  const lignes = lignesDe(donnees, seance.id);
  semaineVue.set(bloc.id, seance.semaine);
  const raison = raisonSeanceGardee(donnees, seance.id);
  const contenu = [
    !lignes.length && el('p', { class: 'carte discret' }, 'Aucune ligne. Ajoutez le premier exercice.'),
    el('ul', { class: 'liste' }, lignes.map((l, i) => carteLigne(donnees, seance, l, i, lignes.length, rafraichir))),
    el('div', { class: 'carte' }, lien('Ajouter une ligne', `${adresseSeance(seance.id)}/nouvelle`, 'principal')),
    estimation(donnees, bloc.id, seance.semaine, false),
    raison ? el('p', { class: 'carte discret' }, raison)
      : el('div', { class: 'carte' }, avecConfirmation('Supprimer la séance', (erreur) => ({
        texte: [`Supprimer la séance ${seance.numero} de la semaine ${seance.semaine} et ses lignes ?`],
        choix: [['Supprimer', () => ecrire(erreur, (d) => supprimerSeance(d, seance.id),
          () => remplacer(adresseBloc(bloc.id)))]],
      }))),
  ].filter(Boolean);
  contenu.titre = `Séance ${seance.numero}`;
  contenu.sousTitre = `${bloc.nom} · semaine ${seance.semaine}`;
  return contenu;
}

// ---------- Une ligne ----------

const decimal = (valeur) => el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: nombreFr(valeur) });
const entier = (valeur) => el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', value: nombreFr(valeur) });

function formulaireLigne(donnees, seance, ligne) {
  const exercices = listeExercices(donnees);
  const exercice = el('select', {}, el('option', { value: '' }, 'Choisir…'),
    exercices.map((e) => el('option', { value: e.id }, e.nom)));
  exercice.value = ligne?.exerciceId ?? '';
  const series = entier(ligne?.seriesPrevues);
  const repsMin = entier(ligne?.repsMin);
  const repsMax = entier(ligne && ligne.repsMax !== ligne.repsMin ? ligne.repsMax : null);
  const rpe = decimal(ligne?.rpe);
  const pasRpe = decimal(ligne?.pasRpe ?? 0.5);
  const charge = decimal(ligne?.chargeCible);
  const chargeMax = decimal(ligne?.chargeCibleMax);
  const pasCharge = decimal(ligne?.pasCharge);
  // Vrai dès que la charge, sa borne haute ou sa hausse sont touchées à la main ; « Prendre » le remet à faux.
  let manuelle = ligne?.chargeManuelle ?? false;
  for (const c of [charge, chargeMax, pasCharge]) c.addEventListener('input', () => { manuelle = true; });
  const note = el('input', { type: 'text', autocomplete: 'off', value: ligne?.note ?? '' });
  const suggestion = el('div', { class: 'suggestion', 'aria-live': 'polite' });
  const erreur = zoneErreur();

  // Une case illisible ne bloque pas la frappe : la suggestion attend.
  const essayer = (saisie) => {
    try { return lireNombre(saisie.value); } catch { return null; }
  };
  const proposer = () => {
    const choisi = exerciceDe(donnees, exercice.value);
    const min = essayer(repsMin);
    const detail = choisi && detailSuggestion({
      exercice: choisi,
      ligne: { repsMin: min, repsMax: essayer(repsMax) ?? min, rpe: essayer(rpe) },
      tableauRPE: donnees.reglages.tableauRPE,
      unRM: unRMDe(donnees),
    });
    if (!detail) { suggestion.replaceChildren(); return; }
    const rond = (n) => nombreFr(Math.round(n * 100) / 100);
    const calcul = `${nombreFr(detail.pourcentage)} % × ${nombreFr(detail.reference)}`
      + `${detail.coefficient === 1 ? '' : ` × ${nombreFr(detail.coefficient)}`} = ${rond(detail.brut)}`;
    suggestion.replaceChildren(el('div', { class: 'encadre' },
      el('p', {}, `Suggestion : ${nombreFr(detail.kg)} kg`),
      el('p', { class: 'discret secondaire' }, `${calcul}, arrondi à ${nombreFr(detail.kg)}`),
      bouton(`Prendre ${nombreFr(detail.kg)} kg`, () => {
        charge.value = nombreFr(detail.kg);
        chargeMax.value = '';
        pasCharge.value = '';
        manuelle = false;
      })));
  };
  for (const c of [exercice, repsMin, repsMax, rpe]) c.addEventListener('input', proposer);
  proposer();

  const envoyer = (evenement) => {
    evenement.preventDefault();
    let saisie;
    try {
      saisie = {
        exerciceId: exercice.value,
        seriesPrevues: lireNombre(series.value),
        repsMin: lireNombre(repsMin.value),
        repsMax: lireNombre(repsMax.value),
        rpe: lireNombre(rpe.value),
        pasRpe: lireNombre(pasRpe.value),
        chargeCible: lireNombre(charge.value),
        chargeCibleMax: lireNombre(chargeMax.value),
        pasCharge: lireNombre(pasCharge.value),
        chargeManuelle: manuelle,
        note: note.value,
      };
    } catch (e) {
      erreur.textContent = messageDe(e);
      return;
    }
    ecrire(erreur, (d) => enregistrerLigne(d, seance.id, ligne?.id, saisie, { nouvelId }),
      // Retour à la séance, sans laisser le formulaire derrière.
      () => (history.state?.profondeur ? history.back() : remplacer(adresseSeance(seance.id))));
  };

  const contenu = [
    !exercices.length && el('p', { class: 'carte discret' }, 'Aucun exercice. Chargez votre fichier de départ dans Réglages.'),
    el('form', { class: 'carte', onsubmit: envoyer, novalidate: true },
      champ('Exercice', exercice),
      champ('Nombre de séries', series),
      champ('Reps', repsMin),
      champ('Reps max (seulement pour une fourchette)', repsMax),
      champ('RPE cible', rpe),
      champ('Hausse de RPE par semaine', pasRpe),
      suggestion,
      champ('Charge cible en kg (facultatif)', charge),
      champ('Charge max en kg (seulement pour une fourchette)', chargeMax),
      champ('Hausse de charge par semaine en kg (facultatif)', pasCharge),
      el('p', { class: 'discret secondaire' },
        'Un poids seul suit le tableau RPE aux semaines suivantes. Pour le fixer, ou le faire monter de x kg par semaine, saisissez une hausse (0 = même poids) ou une charge max.'),
      champ('Note du coach', note),
      seance.semaine === 1 && el('p', { class: 'discret secondaire' },
        'Les semaines déjà créées ne changent pas quand vous modifiez la semaine 1.'),
      erreur,
      el('button', { type: 'submit', class: 'bouton principal' }, 'Enregistrer la ligne')),
  ].filter(Boolean);
  contenu.titre = ligne ? 'Modifier la ligne' : 'Nouvelle ligne';
  contenu.sousTitre = `Séance ${seance.numero} · semaine ${seance.semaine}`;
  return contenu;
}

// ---------- Entrées ----------

const introuvable = (quoi) => [el('p', { class: 'carte' }, `${quoi} introuvable.`)];

// sousPage : « » (liste), « nouveau » ou l'identifiant d'un bloc.
export async function ecranBlocs(sousPage, rafraichir) {
  const donnees = await depot.lire();
  if (sousPage === 'nouveau') return formulaireBloc(donnees);
  if (!sousPage) return listeBlocs(donnees);
  const bloc = donnees.blocs.find((b) => b.id === sousPage);
  return bloc ? vueBloc(donnees, bloc, rafraichir) : introuvable('Bloc');
}

// sousPage : « séance », « séance/nouvelle » ou « séance/ligne ».
export async function ecranEdition(sousPage, rafraichir) {
  if (!sousPage) {
    return [el('p', { class: 'carte discret' }, 'Choisissez une séance dans un bloc.'),
      el('a', { class: 'carte ligne-lien', href: '#/blocs' }, 'Voir les blocs')];
  }
  const donnees = await depot.lire();
  const [seanceId, ligneId] = sousPage.split('/');
  const seance = donnees.seances.find((s) => s.id === seanceId && !s.libre);
  if (!seance) return introuvable('Séance');
  if (!ligneId) return vueSeance(donnees, seance, rafraichir);
  const ligne = lignesDe(donnees, seance.id).find((l) => l.id === ligneId);
  return ligne || ligneId === 'nouvelle' ? formulaireLigne(donnees, seance, ligne) : introuvable('Ligne');
}
