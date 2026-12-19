// Écran Accueil : le bloc en cours, les zones travaillées, les blocs passés.
// Les règles sont dans calcul/ ; ici on affiche et on enregistre.
import { depot } from './donnees.js';
import { el, champ, messageDe } from './dom.js';
import { icone } from './icones.js';
import { statutSeance, seancesDeLaSemaine, semaineAAfficher, progressionBloc, progressionSemaine,
  restantesSemaine, tonnageSeance, blocEnCours, blocsPasses } from '../calcul/seances.js';
import { zonesTravaillees } from '../calcul/zones.js';
import { reprendreBloc, renommerBloc, raisonBlocGarde, supprimerBloc } from '../calcul/blocs.js';
import { formatTonnes } from '../calcul/tonnage.js';
import { jourLocal } from '../calcul/commun.js';

const semaineVue = new Map(); // bloc -> semaine affichée sur l'accueil
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const adresseBloc = (id) => `#/blocs/${encodeURIComponent(id)}`;
const adresseSeance = (id) => `#/seance/${encodeURIComponent(id)}`; // l'écran de saisie (US-39)

const barre = (valeur, max, libelle) =>
  el('progress', { value: valeur, max: Math.max(max, 1), 'aria-label': libelle });

const STATUTS = { 'à faire': 'À faire', 'en cours': 'En cours', 'non terminée': 'Non terminée',
  terminée: 'Terminée', 'terminée, accessoires incomplets': 'Terminée' };

function ligneSeance({ seance, statut, accessoires }, donnees) {
  const kg = tonnageSeance(donnees, seance.id);
  const fini = statut.startsWith('terminée');
  return el('a', { class: 'seance-ligne', href: adresseSeance(seance.id) },
    el('strong', {}, `Séance ${seance.numero}`),
    el('span', { class: 'details' },
      el('span', { class: fini ? 'badge force' : 'badge' }, STATUTS[statut]),
      accessoires && el('span', { class: 'secondaire' }, `accessoires ${accessoires.faits}/${accessoires.total}`),
      el('span', { class: 'secondaire' }, kg > 0 ? formatTonnes(kg) : '—')));
}

// Une écriture suivie d'un nouvel affichage ; un refus s'affiche dans « erreur ».
function enregistrer(erreur, modification, suite) {
  erreur.textContent = '';
  return depot.ecrire(modification).then(suite, (e) => { erreur.textContent = messageDe(e); });
}

// Le menu ⋯ d'un bloc : « Renommer » et « Supprimer », dans la page.
function menuBloc(donnees, bloc, rafraichir) {
  const zone = el('div', { class: 'menu-bloc' });
  const erreur = el('p', { class: 'erreur', role: 'alert' });
  const bouton = (texte, onclick) => el('button', { type: 'button', class: 'bouton', onclick }, texte);
  const ouvrir = el('button', { type: 'button', class: 'icone', 'aria-label': `Options de ${bloc.nom}`,
    'aria-expanded': 'false', onclick: () => (zone.hidden ? montrer() : cacher()) });
  ouvrir.append(icone('options'));
  const cacher = () => { zone.hidden = true; zone.replaceChildren(); ouvrir.setAttribute('aria-expanded', 'false'); };

  function renommer() {
    const nom = el('input', { type: 'text', autocomplete: 'off', value: bloc.nom });
    zone.replaceChildren(el('form', {
      onsubmit: (e) => {
        e.preventDefault();
        enregistrer(erreur, (d) => renommerBloc(d, bloc.id, nom.value), rafraichir);
      },
      novalidate: true,
    }, champ('Nouveau nom', nom),
    el('button', { type: 'submit', class: 'bouton principal' }, 'Enregistrer le nom'),
    bouton('Annuler', montrer)), erreur);
    nom.focus();
  }

  function supprimer() {
    const raison = raisonBlocGarde(donnees, bloc.id);
    if (raison) { zone.replaceChildren(el('p', { class: 'discret' }, raison), bouton('Fermer', cacher)); return; }
    zone.replaceChildren(el('div', { class: 'encadre' },
      el('p', {}, `Supprimer « ${bloc.nom} », ses séances et ses lignes ?`),
      bouton('Supprimer', () => enregistrer(erreur, (d) => supprimerBloc(d, bloc.id), rafraichir)),
      bouton('Ne rien faire', montrer)), erreur);
  }

  function montrer() {
    zone.hidden = false;
    ouvrir.setAttribute('aria-expanded', 'true');
    zone.replaceChildren(bouton('Renommer', renommer), bouton('Supprimer', supprimer), bouton('Fermer', cacher), erreur);
  }
  zone.hidden = true;
  return { ouvrir, zone };
}

function carteBlocEnCours(donnees, bloc, rafraichir) {
  const semaine = Math.min(semaineVue.get(bloc.id) ?? semaineAAfficher(donnees, bloc.id), bloc.semaines);
  const total = progressionBloc(donnees, bloc.id);
  const sem = progressionSemaine(donnees, bloc.id, semaine);
  const restantes = restantesSemaine(donnees, bloc.id, semaine);
  const aller = (s) => () => { semaineVue.set(bloc.id, s); rafraichir(); };
  const fleche = (libelle, cible, sens) => {
    const b = el('button', { type: 'button', class: 'icone', 'aria-label': libelle,
      disabled: cible < 1 || cible > bloc.semaines, onclick: aller(cible) });
    b.append(icone(sens));
    return b;
  };
  const menu = menuBloc(donnees, bloc, rafraichir);
  const seances = seancesDeLaSemaine(donnees, bloc.id, semaine);

  return el('section', { class: 'carte', 'aria-label': 'Bloc en cours' },
    el('div', { class: 'tete-carte' },
      el('h2', {}, bloc.nom),
      el('span', { class: 'badge force' }, 'En cours'),
      menu.ouvrir),
    menu.zone,
    el('p', { class: 'secondaire' }, `${total.terminees}/${total.prevues} ${total.prevues > 1 ? 'séances terminées' : 'séance terminée'}`),
    barre(total.terminees, total.prevues, 'Séances terminées du bloc'),
    el('div', { class: 'semaine-nav' },
      fleche('Semaine précédente', semaine - 1, 'precedent'),
      el('strong', {}, `Semaine ${semaine} · ${sem.terminees}/${sem.prevues} terminée${sem.terminees > 1 ? 's' : ''}`),
      fleche('Semaine suivante', semaine + 1, 'suivant')),
    !seances.length && el('p', { class: 'discret' }, `Aucune séance en semaine ${semaine}.`),
    seances.map((s) => ligneSeance(s, donnees)),
    sem.prevues > 0 && (restantes > 0
      ? el('p', { class: 'secondaire', role: 'status' }, `${pluriel(restantes, 'séance')} restante${restantes > 1 ? 's' : ''} cette semaine`)
      : el('div', {},
        el('p', { class: 'secondaire', role: 'status' }, 'Semaine terminée'),
        semaine < bloc.semaines && el('button', { type: 'button', class: 'bouton', onclick: aller(semaine + 1) },
          'Afficher la semaine suivante'))),
    el('a', { class: 'ligne-lien', href: '#/historique' }, 'Historique des séances'),
    el('a', { class: 'ligne-lien', href: adresseBloc(bloc.id) }, 'Modifier le bloc'));
}

function carteZones(donnees) {
  const zones = zonesTravaillees(donnees, jourLocal(new Date()));
  return el('section', { class: 'carte', 'aria-label': 'Zones travaillées' },
    el('h2', {}, 'Zones travaillées'),
    el('ul', { class: 'zones' }, zones.map((z) => el('li', {},
      el('span', {}, z.nom),
      el('span', { class: 'segments', 'aria-hidden': 'true' },
        Array.from({ length: z.objectif }, (_, i) => el('span', { class: i < z.fait ? 'segment plein' : 'segment' }))),
      el('span', { class: 'secondaire' }, `${z.fait}/${z.objectif}`)))));
}

function blocPasse(donnees, bloc, rafraichir) {
  const { terminees, prevues } = progressionBloc(donnees, bloc.id);
  const erreur = el('p', { class: 'erreur', role: 'alert' });
  const menu = menuBloc(donnees, bloc, rafraichir);
  return el('div', { class: 'bloc-passe' },
    el('div', { class: 'tete-carte' },
      el('h3', {}, el('a', { href: adresseBloc(bloc.id) }, bloc.nom)),
      menu.ouvrir),
    menu.zone,
    el('p', { class: 'secondaire' }, prevues ? `${terminees}/${prevues} ${prevues > 1 ? 'séances' : 'séance'}` : 'Aucune séance'),
    barre(terminees, prevues, `Séances terminées de ${bloc.nom}`),
    el('button', { type: 'button', class: 'bouton',
      onclick: () => enregistrer(erreur, (d) => reprendreBloc(d, bloc.id), rafraichir) }, 'Reprendre ce bloc'),
    erreur);
}

function cartePasses(donnees, rafraichir) {
  const passes = blocsPasses(donnees);
  if (!passes.length) return null;
  return el('section', { class: 'carte', 'aria-label': 'Blocs passés' },
    el('h2', {}, 'Blocs passés'),
    passes.map((b) => blocPasse(donnees, b, rafraichir)));
}

export async function ecranAccueil(rafraichir) {
  const donnees = await depot.lire();
  const bloc = blocEnCours(donnees);
  return [
    bloc ? carteBlocEnCours(donnees, bloc, rafraichir)
      : el('p', { class: 'carte discret' }, 'Aucun bloc en cours. Touchez + pour en créer un.'),
    carteZones(donnees),
    cartePasses(donnees, rafraichir),
  ].filter(Boolean);
}
