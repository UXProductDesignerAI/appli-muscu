// Écran Séance (US-37, US-39) : une carte par exercice, toutes les séries visibles, « Fait » et menu « ⋯ ».
// Les règles sont dans calcul/ ; ici on affiche et on enregistre.
// Une valeur proposée (contour pointillé) n'est jamais enregistrée toute seule (US-03).
import { depot, nouvelId, maintenant } from './donnees.js';
import { el, nombreFr, messageDe } from './dom.js';
import { icone } from './icones.js';
import { bouton, zoneErreur, avecConfirmation, suppressionLigne, resumeLigne, pluriel, ecrire } from './blocs.js';
import { lignesDe, exerciceDe, seriesDe, serieValide } from '../calcul/commun.js';
import { statutSeance, objectifs, dureeMinutes, tonnageSeance, ligneComplete } from '../calcul/seances.js';
import { deplacerLigne } from '../calcul/blocs.js';
import { saisirSerie, propositions, derniereFois, rangsDe, faitPossible, validerSerie, faitLigne, defaireLigne } from '../calcul/saisie.js';
import { lireNombre } from '../calcul/reglages.js';
import { formatTonnes } from '../calcul/tonnage.js';

const STATUTS = { 'à faire': 'À faire', 'en cours': 'En cours', 'non terminée': 'Non terminée',
  terminée: 'Terminée', 'terminée, accessoires incomplets': 'Terminée, accessoires incomplets' };
const contexte = { nouvelId, maintenant };

// Les écritures de cet écran passent une par une : un champ qu'on quitte et un bouton qu'on touche
// juste après ne doivent pas se marcher dessus.
let file = Promise.resolve();
const enfiler = (tache) => { file = file.then(tache, tache); return file; };

// ---------- Une série ----------

// Un champ de reps ou de charge. « propose » : valeur proposée ; « note » : valeur enregistrée (ou null).
// Style : pointillé = proposé, pas encore noté ; trait épais violet = différent de la proposition (« modifié »).
function champSerie({ libelle, entier, note, propose, quandChange }) {
  let stocke = note !== null;
  const input = el('input', { type: 'text', inputmode: entier ? 'numeric' : 'decimal', autocomplete: 'off',
    'aria-label': libelle, value: nombreFr(note ?? propose) });
  const style = () => {
    const texte = input.value.trim();
    let valeur = null;
    try { valeur = lireNombre(texte); } catch { /* texte illisible : signalé à l'enregistrement */ }
    const modifie = propose !== null && texte !== '' && valeur !== propose;
    input.classList.toggle('modifie', modifie);
    input.classList.toggle('propose', !modifie && !stocke && propose !== null);
    input.classList.remove('a-completer');
  };
  style();
  input.addEventListener('input', style);
  input.addEventListener('change', () => quandChange(input));
  return { input, style, fixer: (oui) => { stocke = oui; style(); } };
}

// ---------- Une carte d'exercice ----------

function carteExercice(ctx, ligne, rang, total) {
  const { donnees, seance } = ctx;
  const exercice = exerciceDe(donnees, ligne.exerciceId);
  const prop = propositions(donnees, ligne);
  const dernier = derniereFois(donnees, ligne.exerciceId, seance.id);
  const series = seriesDe(donnees, ligne.id);
  const erreur = zoneErreur();
  const champs = new Map(); // rang -> { reps, charge }
  const coches = new Map(); // rang -> (valide) => met la coche à jour

  // Une écriture, puis la carte et le résumé sont refaits d'après les données relues.
  // Rend { ok, e } : un refus s'affiche sur la carte, rien n'est changé.
  const ecrireCarte = (modification) => enfiler(async () => {
    erreur.textContent = '';
    try {
      await depot.ecrire(modification);
      await ctx.actualiser(ligne.id);
      return { ok: true };
    } catch (e) {
      erreur.textContent = messageDe(e);
      return { ok: false, e };
    }
  });

  // Ce que l'écran affiche, rang par rang (null = champ vide). Un texte illisible lève un refus.
  const affichees = (rangs) => Object.fromEntries(rangs.map((r) => {
    const f = champs.get(r);
    return [r, { reps: lireNombre(f.reps.input.value), charge: lireNombre(f.charge.input.value) }];
  }));
  // Les champs vides ou à zéro de ces séries passent en « à compléter ».
  const signaler = (e, rangs) => {
    erreur.textContent = messageDe(e);
    for (const r of rangs) {
      for (const f of [champs.get(r).reps, champs.get(r).charge]) {
        if (!(Number(f.input.value.trim().replace(',', '.')) > 0)) f.input.classList.add('a-completer');
      }
    }
  };

  // Un champ quitté : sa valeur est enregistrée seule, sans valider la série. Vide : retour à la proposition.
  const noterChamp = (rangSerie, nom) => (input) => enfiler(async () => {
    erreur.textContent = '';
    try {
      const valeur = lireNombre(input.value);
      await depot.ecrire((d) => saisirSerie(d, { ligneId: ligne.id, rang: rangSerie, [nom]: valeur }, contexte));
      const champ = champs.get(rangSerie)[nom];
      if (valeur === null) input.value = nombreFr(prop[nom]);
      champ.fixer(valeur !== null);
      ctx.donnees = await depot.lire();
      const s = seriesDe(ctx.donnees, ligne.id).find((x) => x.rang === rangSerie);
      coches.get(rangSerie)(s !== undefined && serieValide(s));
      ctx.actualiserResume();
    } catch (e) {
      erreur.textContent = messageDe(e);
    }
  });

  const retablir = (rangSerie, nom) => () => ecrireCarte(
    (d) => saisirSerie(d, { ligneId: ligne.id, rang: rangSerie, [nom]: null }, contexte));

  const rangs = rangsDe(donnees, ligne);
  const prevus = rangs.filter((r) => r <= ligne.seriesPrevues);
  const lignesSeries = rangs.map((r) => {
    const s = series.find((x) => x.rang === r);
    let valide = s !== undefined && serieValide(s);
    const reps = champSerie({ libelle: `Série ${r}, reps`, entier: true, note: s?.reps ?? null, propose: prop.reps,
      quandChange: noterChamp(r, 'reps') });
    const charge = champSerie({ libelle: `Série ${r}, charge en kg`, entier: false, note: s?.charge ?? null,
      propose: prop.charge, quandChange: noterChamp(r, 'charge') });
    champs.set(r, { reps, charge });

    const coche = el('button', { type: 'button', class: 'coche', onclick: () => {
      if (valide) {
        ecrireCarte((d) => saisirSerie(d, { ligneId: ligne.id, rang: r, reps: null, charge: null }, contexte));
        return;
      }
      let valeurs;
      try { valeurs = affichees([r]); } catch (e) { signaler(e, [r]); return; }
      ecrireCarte((d) => validerSerie(d, { ligneId: ligne.id, rang: r, ...valeurs[r] }, contexte))
        .then(({ ok, e }) => { if (!ok) signaler(e, [r]); });
    } });
    coche.append(icone('coche'));
    const majCoche = (oui) => {
      valide = oui;
      coche.classList.toggle('faite', oui);
      coche.setAttribute('aria-pressed', String(oui));
      coche.setAttribute('aria-label', oui ? `Série ${r} faite : toucher pour effacer` : `Valider la série ${r}`);
    };
    coches.set(r, majCoche);
    majCoche(valide);

    // Une ligne de rappel par champ modifié, avec « Rétablir » (la valeur prévue revient, non enregistrée).
    const rappels = [['reps', reps, 'reps', prop.reps], ['charge', charge, 'kg', prop.charge]]
      .filter(([, , , prevu]) => prevu !== null)
      .map(([nom, champ, unite, prevu]) => {
        const rappel = el('div', { class: 'rappel', hidden: true },
          el('span', { class: 'secondaire' }, `Série ${r}, prévu : ${nombreFr(prevu)} ${unite}`),
          bouton('Rétablir', retablir(r, nom), 'petit'));
        const maj = () => { rappel.hidden = !champ.input.classList.contains('modifie'); };
        champ.input.addEventListener('input', maj);
        champ.input.addEventListener('change', maj);
        maj();
        return rappel;
      });
    return el('li', { class: 'serie' },
      el('span', { class: 'rang', 'aria-hidden': 'true' }, String(r)),
      reps.input, charge.input, coche, rappels);
  });

  // « Fait » : actif quand toutes les séries prévues ont des reps et une charge à l'écran.
  // Une fois la ligne complète : « Fait » et « Défaire ». Absent sur une fourchette et sur une séance libre.
  let zoneFait = null;
  if (faitPossible(donnees, ligne)) {
    if (ligneComplete(donnees, ligne)) {
      zoneFait = el('div', { class: 'fait' }, el('span', { class: 'badge force' }, 'Fait'),
        avecConfirmation('Défaire', () => ({
          texte: [`Effacer les séries notées de « ${exercice.nom} » ?`],
          choix: [['Défaire', () => ecrireCarte((d) => defaireLigne(d, ligne.id))]],
        })));
    } else {
      zoneFait = bouton('Fait', () => {
        let valeurs;
        try { valeurs = affichees(prevus); } catch (e) { signaler(e, prevus); return; }
        ecrireCarte((d) => faitLigne(d, ligne.id, valeurs, contexte))
          .then(({ ok, e }) => { if (!ok) signaler(e, prevus); });
      }, 'principal');
      const verifier = () => {
        zoneFait.disabled = !prevus.every((r) => {
          try {
            return lireNombre(champs.get(r).reps.input.value) > 0 && lireNombre(champs.get(r).charge.input.value) > 0;
          } catch { return false; }
        });
      };
      for (const f of champs.values()) for (const c of [f.reps, f.charge]) c.input.addEventListener('input', verifier);
      verifier();
    }
  }

  // Menu « ⋯ » : Modifier le prévu, Descendre, Supprimer (US-39).
  const menu = el('div', { class: 'menu-ligne', hidden: true });
  const ouvrir = el('button', { type: 'button', class: 'icone', 'aria-label': `Options de ${exercice.nom}`,
    'aria-expanded': 'false', onclick: () => {
      menu.hidden = !menu.hidden;
      ouvrir.setAttribute('aria-expanded', String(!menu.hidden));
    } });
  ouvrir.append(icone('options'));
  menu.append(
    el('a', { class: 'bouton', href: `#/edition/${encodeURIComponent(seance.id)}/${encodeURIComponent(ligne.id)}` }, 'Modifier le prévu'),
    rang < total - 1 && bouton('Descendre', () => ecrire(erreur, (d) => deplacerLigne(d, ligne.id, 1), ctx.rafraichir)),
    suppressionLigne(donnees, ligne, ctx.rafraichir));

  return el('li', { class: 'carte exercice', 'data-ligne': ligne.id },
    el('div', { class: 'tete-carte' }, el('h2', {}, exercice.nom), ouvrir),
    menu,
    el('p', { class: 'secondaire' }, resumeLigne(ligne)),
    ligne.note && el('p', { class: 'discret secondaire' }, ligne.note),
    dernier && el('p', { class: 'discret secondaire' }, `Dernière fois : ${nombreFr(dernier.charge)} kg × ${dernier.reps}`),
    rangs.length > 0 && el('div', { class: 'serie tete-serie', 'aria-hidden': 'true' },
      el('span', {}, 'N°'), el('span', {}, 'Reps'), el('span', {}, 'Charge (kg)'), el('span', {})),
    el('ul', { class: 'liste series' }, lignesSeries),
    zoneFait,
    erreur);
}

// ---------- L'écran ----------

function resume(donnees, seance) {
  const { statut, accessoires } = statutSeance(donnees, seance);
  const obj = objectifs(donnees, seance);
  const kg = tonnageSeance(donnees, seance.id);
  const duree = dureeMinutes(donnees, seance);
  return el('div', { class: 'carte', role: 'status' },
    el('p', {}, el('span', { class: statut.startsWith('terminée') ? 'badge force' : 'badge' }, STATUTS[statut]),
      accessoires && ` accessoires ${accessoires.faits}/${accessoires.total}`),
    obj && el('p', { class: 'secondaire' }, `Objectifs ${obj.atteints}/${obj.total} atteints`),
    el('p', { class: 'secondaire' }, `Tonnage : ${kg > 0 ? formatTonnes(kg) : '—'}`),
    duree > 0 && el('p', { class: 'secondaire' }, `Durée : ${pluriel(duree, 'minute')}`));
}

function vueSeance(donneesDepart, seance, rafraichir) {
  const ctx = { donnees: donneesDepart, seance, rafraichir };
  const zoneResume = el('div');
  const liste = el('ul', { class: 'liste' });
  const construire = () => {
    const lignes = lignesDe(ctx.donnees, seance.id);
    zoneResume.replaceChildren(resume(ctx.donnees, seance));
    return lignes;
  };
  ctx.actualiserResume = async () => {
    ctx.donnees = await depot.lire();
    zoneResume.replaceChildren(resume(ctx.donnees, seance));
  };
  // Une seule carte est refaite : les champs des autres gardent ce qu'on y tape.
  ctx.actualiser = async (ligneId) => {
    ctx.donnees = await depot.lire();
    const lignes = lignesDe(ctx.donnees, seance.id);
    const ligne = lignes.find((l) => l.id === ligneId);
    const ancienne = liste.querySelector(`[data-ligne="${CSS.escape(ligneId)}"]`);
    if (ligne && ancienne) ancienne.replaceWith(carteExercice(ctx, ligne, lignes.indexOf(ligne), lignes.length));
    zoneResume.replaceChildren(resume(ctx.donnees, seance));
  };
  const lignes = construire();
  liste.append(...lignes.map((l, i) => carteExercice(ctx, l, i, lignes.length)));
  const bloc = ctx.donnees.blocs.find((b) => b.id === seance.blocId);
  const contenu = [
    zoneResume,
    !lignes.length && el('p', { class: 'carte discret' }, 'Aucun exercice dans cette séance.'),
    liste,
  ].filter(Boolean);
  contenu.titre = seance.libre ? 'Séance libre' : `Séance ${seance.numero}`;
  contenu.sousTitre = seance.libre ? 'Saisie' : `${bloc?.nom ?? ''} · semaine ${seance.semaine}`;
  return contenu;
}

// sousPage : l'identifiant d'une séance.
export async function ecranSeance(sousPage, rafraichir) {
  if (!sousPage) {
    return [el('p', { class: 'carte discret' }, 'Choisissez une séance sur l\'accueil.'),
      el('a', { class: 'carte ligne-lien', href: '#/accueil' }, 'Retour à l\'accueil')];
  }
  const donnees = await depot.lire();
  const seance = donnees.seances.find((s) => s.id === sousPage);
  if (!seance) return [el('p', { class: 'carte' }, 'Séance introuvable.')];
  return vueSeance(donnees, seance, rafraichir);
}
