// Écran Séance (US-37, US-39) : séances de la semaine en onglets, une carte par exercice,
// une ligne d'écran par ligne du programme (3 × 5 identiques = une seule ligne).
// Les règles sont dans calcul/ ; ici on affiche et on enregistre.
// Une valeur proposée (pointillé) n'est jamais enregistrée toute seule (US-03) : seul « Fait » l'enregistre.
import { depot, nouvelId, maintenant } from './donnees.js';
import { el, nombreFr, messageDe } from './dom.js';
import { icone } from './icones.js';
import { bouton, zoneErreur, suppressionLigne, resumeLigne, ecrire } from './blocs.js';
import { lignesDe, exerciceDe } from '../calcul/commun.js';
import { ligneComplete, seancesDeLaSemaine } from '../calcul/seances.js';
import { deplacerLigne } from '../calcul/blocs.js';
import { propositions, valeursNotees, semaineDerniere, faitLigne, defaireLigne, typeExercice } from '../calcul/saisie.js';
import { lireNombre } from '../calcul/reglages.js';

const contexte = { nouvelId, maintenant };

// Les écritures de cet écran passent une par une : un champ qu'on quitte et un bouton qu'on touche
// juste après ne doivent pas se marcher dessus.
let file = Promise.resolve();
const enfiler = (tache) => { file = file.then(tache, tache); return file; };

const repsTexte = (l) => (l.repsMin === l.repsMax ? `${l.repsMin}` : `${l.repsMin}-${l.repsMax}`);
const libelleProgramme = (l) => [
  l.seriesPrevues ? `${l.seriesPrevues} × ${repsTexte(l)}` : `${repsTexte(l)} reps`,
  l.rpe !== null && l.rpe !== undefined && `@\u00a0${nombreFr(l.rpe)}`,
].filter(Boolean).join(' ');

// Lit un champ : un nombre, null s'il est vide, ou undefined s'il est illisible.
function lire(input) {
  try { return lireNombre(input.value); } catch { return undefined; }
}

// ---------- Une ligne d'écran ----------

function ligneEcran(ctx, ligne, premiere, erreur) {
  const exercice = exerciceDe(ctx.donnees, ligne.exerciceId);
  const prop = propositions(ctx.donnees, ligne);
  const dernier = semaineDerniere(ctx.donnees, ligne);
  const nom = `${exercice.nom}, ${libelleProgramme(ligne)}`;
  const etat = { fait: false, notees: null };
  const actualiserEtat = () => {
    etat.fait = ligneComplete(ctx.donnees, ligne);
    etat.notees = valeursNotees(ctx.donnees, ligne);
  };
  actualiserEtat();

  const depart = etat.notees ?? prop;
  const champs = [
    ['charge', 'kg', 'decimal', depart.charge],
    ['reps', 'reps', 'numeric', depart.reps],
    ['rpe', 'RPE', 'decimal', depart.rpe],
  ].map(([cle, libelle, mode, valeur]) => ({
    cle,
    input: el('input', { type: 'text', inputmode: mode, autocomplete: 'off', class: 'valeur',
      'aria-label': `${nom} : ${libelle}`, value: nombreFr(valeur) }),
  }));

  const bouton44 = el('button', { type: 'button', class: 'fait' });
  const note = el('p', { class: 'repere', hidden: true });

  // Pointillé = proposé ; plein framboise = enregistré ; contour foncé = valeur que j'ai changée.
  const style = () => {
    for (const { cle, input } of champs) {
      const texte = input.value.trim();
      const reference = etat.fait ? etat.notees?.[cle] ?? null : prop[cle];
      const modifie = texte !== '' && lire(input) !== reference;
      input.classList.toggle('modifie', modifie);
      input.classList.toggle('saisi', etat.fait && texte !== '' && !modifie);
      input.classList.remove('a-completer');
    }
    const [charge, reps] = champs.map((c) => lire(c.input));
    bouton44.textContent = etat.fait ? '✓' : 'Fait';
    bouton44.classList.toggle('fini', etat.fait);
    bouton44.setAttribute('aria-pressed', String(etat.fait));
    bouton44.setAttribute('aria-label', `${etat.fait ? 'Fait, toucher pour défaire' : 'Fait'} : ${nom}`);
    bouton44.disabled = !etat.fait && !(charge > 0 && reps > 0);
    // Des séries notées autrement (anciennes saisies) : la ligne montre la première, la note liste les autres.
    const notees = etat.notees;
    note.hidden = !notees || notees.uniformes;
    if (!note.hidden) {
      note.textContent = `Séries notées : ${notees.series.map((s) => `${nombreFr(s.charge)} kg × ${s.reps}`).join(' · ')}`;
    }
  };

  // Ce que l'écran affiche. Un texte illisible, des reps ou une charge vides ou à zéro : refusés, champ « à compléter ».
  const affichees = () => {
    const valeurs = {};
    for (const { cle, input } of champs) {
      try { valeurs[cle] = lireNombre(input.value); } catch (e) { signaler(e, [cle]); return null; }
    }
    return valeurs;
  };
  const marquer = (cles) => {
    for (const { cle, input } of champs) if (cles.includes(cle)) input.classList.add('a-completer');
  };
  const signaler = (e, cles) => { erreur.textContent = messageDe(e); marquer(cles); };
  const manquants = (valeurs) => ['charge', 'reps'].filter((c) => !(valeurs[c] > 0));

  const ecrireLigne = (modification) => enfiler(async () => {
    erreur.textContent = '';
    try {
      await depot.ecrire(modification);
      ctx.donnees = await depot.lire();
      actualiserEtat();
      style();
      ctx.majOnglets();
      return true;
    } catch (e) {
      erreur.textContent = messageDe(e);
      return false;
    }
  });

  bouton44.addEventListener('click', () => {
    if (etat.fait) {
      // Un second toucher défait la ligne ; les valeurs restent à l'écran, non enregistrées.
      ecrireLigne((d) => defaireLigne(d, ligne.id));
      return;
    }
    const valeurs = affichees();
    if (!valeurs) return;
    ecrireLigne((d) => faitLigne(d, ligne.id, valeurs, contexte)).then((ok) => { if (!ok) marquer(manquants(valeurs)); });
  });

  for (const { input } of champs) {
    input.addEventListener('input', () => { erreur.textContent = ''; style(); });
    // Sur une ligne déjà faite, un champ corrigé est enregistré en le quittant (toutes les séries de la ligne).
    input.addEventListener('change', () => {
      if (!etat.fait) return;
      const valeurs = affichees();
      if (!valeurs) return;
      const vides = manquants(valeurs);
      if (vides.length) {
        erreur.textContent = 'Indiquez les reps et une charge supérieure à 0.';
        marquer(vides);
        return;
      }
      ecrireLigne((d) => faitLigne(d, ligne.id, valeurs, contexte));
    });
  }
  style();

  const [charge, reps, rpe] = champs;
  return el('div', { class: `ligne-prog${premiere ? ' premiere' : ''}`, 'data-ligne': ligne.id },
    el('div', { class: 'rang' },
      el('div', {},
        el('div', { class: 'prevu' }, libelleProgramme(ligne), ligne.note && el('small', {}, ligne.note)),
        saisiePositive(ligne.chargeCible) && el('div', { class: 'cible' }, `${nombreFr(ligne.chargeCible)} kg`)),
      charge.input, reps.input, rpe.input, bouton44),
    dernier && el('p', { class: 'repere' }, 'Sem. dernière : ',
      el('b', {}, `${nombreFr(dernier.charge)} kg × ${dernier.reps}${dernier.rpe === null ? '' : ` @ ${nombreFr(dernier.rpe)}`}`)),
    note);
}

const saisiePositive = (v) => v !== null && v !== undefined && v > 0;

// ---------- Une carte d'exercice (une ou deux lignes du programme : top set puis back-off) ----------

function carteExercice(ctx, groupe, tous) {
  const { donnees, seance } = ctx;
  const exercice = exerciceDe(donnees, groupe[0].exerciceId);
  const erreur = zoneErreur();

  // Menu « ⋯ » : par ligne, Modifier le prévu, Descendre, Supprimer (US-39).
  const menu = el('div', { class: 'menu-ligne', hidden: true });
  const ouvrir = el('button', { type: 'button', class: 'icone', 'aria-label': `Options de ${exercice.nom}`,
    'aria-expanded': 'false', onclick: () => {
      menu.hidden = !menu.hidden;
      ouvrir.setAttribute('aria-expanded', String(!menu.hidden));
    } });
  ouvrir.append(icone('options'));
  for (const ligne of groupe) {
    menu.append(
      groupe.length > 1 && el('p', { class: 'secondaire discret' }, resumeLigne(ligne)),
      el('a', { class: 'bouton', href: `#/edition/${encodeURIComponent(seance.id)}/${encodeURIComponent(ligne.id)}` }, 'Modifier le prévu'),
      tous.indexOf(ligne) < tous.length - 1 && bouton('Descendre', () => ecrire(erreur, (d) => deplacerLigne(d, ligne.id, 1), ctx.rafraichir)),
      suppressionLigne(donnees, ligne, ctx.rafraichir));
  }

  return el('li', { class: 'carte exercice', 'data-lignes': groupe.map((l) => l.id).join(' ') },
    el('div', { class: 'titre-exo' },
      el('h2', {}, exercice.nom), el('span', { class: 'pastille' }, typeExercice(donnees, exercice.id)),
      el('span', { class: 'espace' }), ouvrir),
    menu,
    el('div', { class: 'colonnes', 'aria-hidden': 'true' },
      el('span'), el('span', {}, 'kg'), el('span', {}, 'reps'), el('span', {}, 'RPE'), el('span')),
    groupe.map((l, i) => ligneEcran(ctx, l, i === 0, erreur)),
    erreur);
}

// Lignes qui se suivent sur le même exercice : une seule carte.
function grouper(lignes) {
  const groupes = [];
  for (const l of lignes) {
    const dernier = groupes.at(-1);
    if (dernier && dernier[0].exerciceId === l.exerciceId) dernier.push(l);
    else groupes.push([l]);
  }
  return groupes;
}

// ---------- Les onglets et l'écran ----------

// Les séances de la semaine, en haut de l'écran. Un changement d'onglet remplace l'adresse (le retour ramène à l'accueil).
function onglets(donnees, seance) {
  return seancesDeLaSemaine(donnees, seance.blocId, seance.semaine).map((s) => {
    const adresse = `#/seance/${encodeURIComponent(s.seance.id)}`;
    const lien = el('a', {
      href: adresse,
      class: s.statut.startsWith('terminée') ? 'termine' : false,
      'aria-current': s.seance.id === seance.id ? 'page' : false,
      'aria-label': `Séance ${s.seance.numero}${s.statut.startsWith('terminée') ? ', terminée' : ''}`,
    }, el('span', { class: 'long' }, 'Séance\u00a0'), String(s.seance.numero));
    lien.addEventListener('click', (evenement) => {
      evenement.preventDefault();
      if (s.seance.id === seance.id) return;
      history.replaceState(history.state, '', adresse);
      dispatchEvent(new HashChangeEvent('hashchange'));
    });
    return lien;
  });
}

function vueSeance(donneesDepart, seance, rafraichir) {
  const ctx = { donnees: donneesDepart, seance, rafraichir };
  ctx.majOnglets = () => {
    const zone = document.getElementById('onglets');
    if (zone && !seance.libre) zone.replaceChildren(...onglets(ctx.donnees, seance));
  };
  const lignes = lignesDe(ctx.donnees, seance.id);
  const bloc = ctx.donnees.blocs.find((b) => b.id === seance.blocId);
  const contenu = [
    !lignes.length && el('p', { class: 'carte discret' }, 'Aucun exercice dans cette séance.'),
    el('ul', { class: 'liste' }, grouper(lignes).map((g) => carteExercice(ctx, g, lignes))),
  ].filter(Boolean);
  contenu.titre = seance.libre ? 'Séance libre' : `${bloc?.nom ?? 'Bloc'} · Semaine\u00a0${seance.semaine}`;
  contenu.sousTitre = seance.libre ? 'Saisie' : `Séance ${seance.numero}`;
  contenu.onglets = seance.libre ? [] : onglets(ctx.donnees, seance);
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
