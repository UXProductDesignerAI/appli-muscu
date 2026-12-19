// Ouvre chaque écran dans Chrome sans fenêtre et mesure ce qui est réellement affiché :
// zones tactiles d'au moins 44 x 44, textes d'au moins 13 px, rien qui dépasse en largeur,
// « + » seulement sur l'accueil. Sauté sur une machine sans Chrome.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { racine } from '../outils/empreinte.js';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

// Mesure exécutée dans la page.
const MESURE = `(() => {
  const vu = (e) => e.checkVisibility() && e.getClientRects().length > 0;
  const racine = document.querySelector('dialog[open]') ?? document.body;
  const defauts = [];
  for (const e of racine.querySelectorAll('a, button, input, select, textarea')) {
    if (!vu(e)) continue;
    const zone = e.type === 'checkbox' ? e.closest('label') : e;
    const r = zone.getBoundingClientRect();
    if (r.width < 43.5 || r.height < 43.5) {
      defauts.push('zone ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' : ' + e.outerHTML.slice(0, 80));
    }
  }
  const parcours = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
  while (parcours.nextNode()) {
    const parent = parcours.currentNode.parentElement;
    if (!parcours.currentNode.textContent.trim() || parent.closest('script') || !vu(parent)) continue;
    const taille = parseFloat(getComputedStyle(parent).fontSize);
    if (taille < 13) defauts.push('texte ' + taille + ' px : ' + parcours.currentNode.textContent.trim());
  }
  const main = document.querySelector('main');
  if (main.scrollWidth > main.clientWidth || document.body.scrollWidth > innerWidth) defauts.push('dépasse en largeur');
  return { defauts, plus: vu(document.getElementById('plus')), retour: vu(document.getElementById('retour')) };
})()`;

test('Sur chaque écran : zones tactiles de 44 px, textes de 13 px, rien ne dépasse.',
  { skip: !existsSync(CHROME) && 'Chrome absent', timeout: 90000 }, async (t) => {
    const serveur = createServer(async (demande, reponse) => {
      let chemin = new URL(demande.url, 'http://x').pathname;
      if (chemin.endsWith('/')) chemin += 'index.html';
      try {
        const contenu = await readFile(new URL(`.${chemin}`, racine));
        reponse.writeHead(200, { 'content-type': TYPES[extname(chemin)] ?? 'application/octet-stream' });
        reponse.end(contenu);
      } catch {
        reponse.writeHead(404).end();
      }
    });
    await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
    const profil = mkdtempSync(join(tmpdir(), 'muscu-ecrans-'));
    // Pilotage par « tuyau » : aucun port ouvert.
    const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${profil}`, '--no-first-run'],
      { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
    const fini = new Promise((ok) => chrome.once('exit', ok));
    t.after(async () => {
      chrome.kill();
      await fini;
      serveur.closeAllConnections();
      serveur.close();
      // Des processus de Chrome peuvent encore écrire : un reste dans le dossier temporaire n'est pas un échec.
      try {
        rmSync(profil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      } catch { /* le système videra son dossier temporaire */ }
    });

    let numero = 0;
    let reste = '';
    const attentes = new Map();
    chrome.stdio[4].setEncoding('utf8').on('data', (bout) => {
      const messages = (reste + bout).split('\0');
      reste = messages.pop();
      for (const m of messages.map(JSON.parse)) attentes.get(m.id)?.(m);
    });
    const envoyer = (method, params = {}, sessionId) => new Promise((ok, ko) => {
      const id = ++numero;
      attentes.set(id, (m) => (m.error ? ko(new Error(m.error.message)) : ok(m.result)));
      chrome.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
    });
    const { targetId } = await envoyer('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await envoyer('Target.attachToTarget', { targetId, flatten: true });
    const cdp = (method, params) => envoyer(method, params, sessionId);
    const js = async (expression) => {
      const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception.description);
      return r.result.value;
    };
    const attendre = async (condition) => {
      for (let i = 0; i < 100; i += 1) {
        if (await js(condition).catch(() => false)) return;
        await new Promise((ok) => setTimeout(ok, 50));
      }
      throw new Error(`jamais vrai : ${condition}`);
    };
    const taille = (width) => cdp('Emulation.setDeviceMetricsOverride',
      { width, height: 700, deviceScaleFactor: 1, mobile: true });

    await taille(375);
    await cdp('Page.navigate', { url: `http://127.0.0.1:${serveur.address().port}/` });
    await attendre('document.readyState === "complete" && !!document.querySelector("nav svg")');
    // Des données inventées, pour que les écrans soient pleins.
    await js(`(async () => {
      const { lireDepart, appliquerDepart } = await import('./stockage/depart.js');
      const { depot, maintenant } = await import('./app/donnees.js');
      const depart = lireDepart(await (await fetch('exemples/depart-exemple-invente.json')).text());
      await depot.ecrire((d) => appliquerDepart(d, depart, { maintenant }));
    })()`);

    const puce = (texte) => `[...document.querySelectorAll('.puce')].find((p) => p.textContent === '${texte}').click()`;
    const liste = 'document.querySelectorAll(".tuile").length > 0';
    const reglages = 'document.querySelectorAll("#contenu-reglages input").length > 10';
    // [adresse, écran prêt quand, geste, « + », retour]
    const ECRANS_A_VOIR = [
      ['#/accueil', 'true', '', true, false],
      ['#/blocs/nouveau', '!!document.querySelector("#contenu-blocs form")', '', false, true],
      ['#/historique', 'true', '', false, true],
      ['#/seance', 'true', '', false, true],
      ['#/edition', 'true', '', false, true],
      ['#/stats', 'true', '', false, false],
      ['#/exercices', liste, '', false, true],
      ['#/exercices', liste, puce('Par zone'), false, true],
      ['#/exercices', liste, puce('Par type'), false, true],
      ['#/exercices/squat-pause', '!!document.querySelector("#contenu-exercices dl")', '', false, true],
      ['#/exercices/nouveau', '!!document.querySelector("#contenu-exercices fieldset")',
        'const s = document.querySelector("form select"); s.value = "S"; s.dispatchEvent(new Event("change"))', false, true],
      ['#/reglages', reglages, '', false, false],
      ['#/accueil', 'true', 'document.getElementById("plus").click()', true, false],
      ['#/stats', 'true', 'document.getElementById("nouvelle-version").hidden = false', false, false],
    ];
    for (const largeur of [375, 320]) {
      await taille(largeur);
      for (const [adresse, pret, geste, plus, retour] of ECRANS_A_VOIR) {
        const nom = `${adresse} ${geste.slice(0, 40)} (${largeur})`;
        await js('document.getElementById("feuille").close()');
        await js(`location.hash = '${adresse}'`);
        await attendre(pret);
        await js(geste ? `{ ${geste} }` : "true");
        const vu = await js(MESURE);
        assert.deepEqual(vu.defauts, [], nom);
        assert.equal(vu.plus, plus, `« + » sur ${nom}`);
        assert.equal(vu.retour, retour, `retour sur ${nom}`);
        assert.ok(await js('Math.abs(document.querySelector("nav").getBoundingClientRect().bottom - innerHeight) < 1'),
          `barre collée en bas sur ${nom}`);
      }
    }

    // Bas de la barre = hauteur de la fenêtre, à plusieurs hauteurs ; l'en-tête reste, le milieu défile.
    await js('document.getElementById("nouvelle-version").hidden = true'); // laissé ouvert juste avant
    for (const hauteur of [568, 728, 762]) {
      await cdp('Emulation.setDeviceMetricsOverride', { width: 375, height: hauteur, deviceScaleFactor: 1, mobile: true });
      await js('location.hash = "#/reglages"');
      await attendre(reglages);
      await attendre(`innerHeight === ${hauteur}`);
      const vu = await js(`(() => {
        const main = document.querySelector('main');
        main.scrollTop = 1e6;
        const barre = document.querySelector('nav').getBoundingClientRect();
        return { bas: barre.bottom, hauteur: barre.height, defile: main.scrollTop > 0,
          entete: document.getElementById('entete').getBoundingClientRect().top,
          page: scrollY + document.body.scrollTop,
          libelles: [...document.querySelectorAll('nav a')].every((a) => a.scrollHeight <= a.clientHeight) };
      })()`);
      assert.deepEqual(vu, { bas: hauteur, hauteur: 80, defile: true, entete: 0, page: 0, libelles: true }, `hauteur ${hauteur}`);
    }
    // La ligne « Écran » donne de quoi vérifier sur une capture.
    await attendre('document.getElementById("mesures").textContent.includes("fenêtre 762")');
    const ligne = await js('document.getElementById("mesures").textContent');
    for (const mot of ['hauteur 762', 'haut de la barre 682', 'hauteur de la barre 80', 'bas de la barre 762',
      'marge sous les onglets 19']) assert.ok(ligne.includes(mot), `${mot} : ${ligne}`);

    // « + » (US-32) : deux entrées sur l'accueil ; « Nouvel exercice » est un bouton de « Mes exercices ».
    await js('location.hash = "#/accueil"');
    await attendre('!document.getElementById("plus").hidden && location.hash === "#/accueil"');
    await js('document.getElementById("plus").click()');
    assert.deepEqual(await js(`[...document.querySelectorAll('#feuille[open] a, #feuille[open] button')]
      .map((e) => [e.textContent, e.disabled])`),
    [['Nouveau bloc', null], ['Nouvelle séance libre · bientôt', true], ['Fermer', false]]);
    await js('document.getElementById("feuille").close(); location.hash = "#/reglages"');
    await attendre('document.querySelector("[data-ecran=reglages] a.ligne-lien")?.textContent === "Mes exercices"');
    await js('document.querySelector("[data-ecran=reglages] a.ligne-lien").click()');
    await attendre(liste);
    assert.equal(await js('document.getElementById("plus").hidden'), true);
    assert.equal(await js('document.querySelector("nav a[aria-current]").textContent'), 'Profil et réglages');
    const nombreAvant = await js('document.querySelectorAll(".tuile").length');
    await js('[...document.querySelectorAll("#contenu-exercices a")].find((a) => a.textContent === "Nouvel exercice").click()');
    await attendre('location.hash === "#/exercices/nouveau" && !!document.querySelector("#contenu-exercices form input")');

    // Suppression (US-33) : ajouter, renoncer, puis supprimer ; un exercice gardé dit pourquoi.
    await js(`document.querySelector('#contenu-exercices form input').value = 'Essai inventé';
      document.querySelector('#contenu-exercices form').requestSubmit()`);
    const bouton = (texte) => `[...document.querySelectorAll('#contenu-exercices button')].find((b) => b.textContent === ${JSON.stringify(texte)})`;
    await attendre(`!!(${bouton("Supprimer l'exercice")})`);
    await js(`${bouton("Supprimer l'exercice")}.click()`);
    assert.equal(await js('document.querySelector("#contenu-exercices .encadre p").textContent'), 'Supprimer « Essai inventé » ?');
    assert.deepEqual((await js(MESURE)).defauts, []);
    await js(`${bouton('Ne rien faire')}.click()`);
    assert.equal(await js('!!document.querySelector("#contenu-exercices .encadre")'), false);
    await js(`${bouton("Supprimer l'exercice")}.click()`);
    await js(`${bouton('Supprimer')}.click()`);
    await attendre(`location.hash === "#/exercices" && document.querySelectorAll(".tuile").length === ${nombreAvant}`);
    await js('location.hash = "#/exercices/squat"');
    await attendre('document.querySelector("#contenu-exercices")?.textContent.includes("il ne se supprime jamais")');
    assert.equal(await js(`!!(${bouton("Supprimer l'exercice")})`), false);

    // Le programme, de bout en bout : bloc, séance, ligne avec suggestion, semaines 2 à 4, copie, suppressions.
    const dans = (ecran, texte) => `[...document.querySelectorAll('#contenu-${ecran} button, #contenu-${ecran} a')]
      .find((b) => b.textContent === ${JSON.stringify(texte)})`;
    const toucher = async (ecran, texte) => {
      await attendre(`!!(${dans(ecran, texte)})`);
      await js(`${dans(ecran, texte)}.click()`);
    };
    const verifierEcran = async (nom) => {
      for (const largeur of [375, 320]) {
        await taille(largeur);
        assert.deepEqual((await js(MESURE)).defauts, [], `${nom} (${largeur})`);
        // CAPTURES=/un/dossier : une image par écran vérifié, pour les regarder à la main.
        if (process.env.CAPTURES) {
          const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
          writeFileSync(join(process.env.CAPTURES, `${nom.replace(/[^\wé]+/g, '-')}-${largeur}.png`), Buffer.from(data, 'base64'));
        }
      }
    };
    const titre = (texte) => attendre(`document.getElementById('titre').textContent === ${JSON.stringify(texte)}`);

    await js('location.hash = "#/accueil"');
    await attendre('location.hash === "#/accueil" && !document.getElementById("plus").hidden');
    await js('document.getElementById("plus").click()');
    await js(`document.querySelector('#feuille a').click()`);
    await titre('Nouveau bloc');
    await attendre('!!document.querySelector("#contenu-blocs form")');
    await verifierEcran('nouveau bloc');
    await js(`document.querySelector('#contenu-blocs input').value = 'Bloc inventé';
      document.querySelector('#contenu-blocs form').requestSubmit()`);
    await titre('Bloc inventé');
    await toucher('blocs', 'Ajouter une séance');
    await titre('Séance 1');
    await toucher('edition', 'Ajouter une ligne');
    await attendre('!!document.querySelector("#contenu-edition form")');
    // Squat, 3 x 4 à RPE 7 : tableau et 1RM de l'exemple inventé.
    await js(`{
      const [exercice] = document.querySelectorAll('#contenu-edition select');
      exercice.value = 'squat'; exercice.dispatchEvent(new Event('input'));
      const [series, reps, , rpe] = document.querySelectorAll('#contenu-edition form input');
      for (const [c, v] of [[series, '3'], [reps, '4'], [rpe, '7']]) { c.value = v; c.dispatchEvent(new Event('input')); }
    }`);
    assert.equal(await js('document.querySelector(".suggestion p").textContent'), 'Suggestion : 77,5 kg'.replace('77,5', await js(`
      import('./calcul/charges.js').then((m) => String(m.arrondi(0.39 * 200)).replace('.', ','))`)));
    await verifierEcran('nouvelle ligne');
    await js('document.querySelector(".suggestion button").click()');
    await js('document.querySelector("#contenu-edition form").requestSubmit()');
    await titre('Séance 1');
    await attendre('document.querySelector("#contenu-edition")?.textContent.includes("3 × 4 · RPE 7 · 77,5 kg")');

    // Écran de séance (US-37, US-39) : proposé, « Fait », « Défaire », champ modifié, « Rétablir », coche.
    const adresseEdition = await js('location.hash');
    const idSeance = adresseEdition.split('/').pop();
    const series = () => js("import('./app/donnees.js').then(async (m) => (await m.depot.lire()).series.map((x) => [x.rang, x.reps, x.charge]))");
    const dansSeance = (texte) => `[...document.querySelectorAll('#contenu-seance button, #contenu-seance a')]
      .find((b) => b.textContent === ${JSON.stringify(texte)} || b.getAttribute('aria-label') === ${JSON.stringify(texte)})`;
    const champSeance = (aria) => `document.querySelector('#contenu-seance input[aria-label="${aria}"]')`;
    await js(`location.hash = '#/seance/${idSeance}'`);
    await titre('Séance 1');
    await attendre('document.querySelectorAll("#contenu-seance .serie input").length === 6');
    assert.ok(await js(`${champSeance('Série 1, reps')}.classList.contains('propose')`));
    assert.equal(await js(`${champSeance('Série 2, charge en kg')}.value`), '77,5');
    assert.deepEqual(await series(), []); // rien n'est enregistré à l'ouverture
    assert.equal(await js('document.querySelector("nav a[aria-current]").textContent'), 'Accueil');
    await verifierEcran('écran de séance');
    await js(`${dansSeance('Fait')}.click()`);
    await attendre('!!document.querySelector("#contenu-seance .fait .badge")');
    assert.deepEqual(await series(), [[1, 4, 77.5], [2, 4, 77.5], [3, 4, 77.5]]);
    await attendre('document.querySelector("#contenu-seance").textContent.includes("0,93 t")');
    await verifierEcran('écran de séance, fait');
    await js(`${dansSeance('Défaire')}.click()`);
    await js(`${dansSeance('Défaire')}.click()`);
    await attendre('!document.querySelector("#contenu-seance .fait")');
    assert.deepEqual(await series(), []);
    // Un champ modifié : contour plein, rappel du prévu avec « Rétablir » ; la valeur est enregistrée seule.
    await js(`{ const c = ${champSeance('Série 1, reps')}; c.value = '3'; c.dispatchEvent(new Event('input')); c.dispatchEvent(new Event('change')); }`);
    assert.ok(await js(`${champSeance('Série 1, reps')}.classList.contains('modifie')`));
    await attendre('document.querySelectorAll("#contenu-seance .rappel:not([hidden])").length === 1');
    await attendre('(async () => (await import("./app/donnees.js").then((m) => m.depot.lire())).series.length === 1)()');
    assert.deepEqual(await series(), [[1, 3, null]]);
    await verifierEcran('écran de séance, champ modifié');
    await js(`${dansSeance('Rétablir')}.click()`);
    await attendre(`${champSeance('Série 1, reps')}.value === '4' && ${champSeance('Série 1, reps')}.classList.contains('propose')`);
    assert.deepEqual(await series(), []);
    // La coche d'une série, puis une seconde fois pour l'effacer.
    await js(`${dansSeance('Valider la série 1')}.click()`);
    await attendre(`!!(${dansSeance('Série 1 faite : toucher pour effacer')})`);
    assert.deepEqual(await series(), [[1, 4, 77.5]]);
    await js(`${dansSeance('Série 1 faite : toucher pour effacer')}.click()`);
    await attendre(`!!(${dansSeance('Valider la série 1')})`);
    assert.deepEqual(await series(), []);
    // Un champ vidé : la coche est refusée, le champ passe en « à compléter ».
    await js(`{ const c = ${champSeance('Série 2, charge en kg')}; c.value = ''; c.dispatchEvent(new Event('input')); }`);
    await js(`${dansSeance('Valider la série 2')}.click()`);
    await attendre('[...document.querySelectorAll("#contenu-seance .erreur")].some((e) => e.textContent.includes("Série 2"))');
    assert.ok(await js(`${champSeance('Série 2, charge en kg')}.classList.contains('a-completer')`));
    assert.deepEqual(await series(), []);
    // Le menu « ⋯ » : Modifier le prévu, Supprimer (Descendre seulement s'il y a un exercice dessous).
    await js(`document.querySelector('#contenu-seance .tete-carte .icone').click()`);
    assert.deepEqual(await js(`[...document.querySelectorAll('#contenu-seance .menu-ligne > *')].map((e) => e.textContent.split('Supprimer')[0] || 'Supprimer')`),
      ['Modifier le prévu', 'Supprimer']);
    await verifierEcran('écran de séance, menu');
    // Retour à l'édition par l'historique, pour que la suite du parcours retrouve ses pas.
    await js('history.back()');
    await attendre(`location.hash === ${JSON.stringify(adresseEdition)}`);
    await titre('Séance 1');
    await toucher('edition', 'Supprimer');
    await verifierEcran('séance');
    await toucher('edition', 'Ne rien faire');
    await js('history.back()');
    await titre('Bloc inventé');
    await toucher('blocs', 'Créer les semaines 2 à 4');
    await toucher('blocs', 'Créer');
    await attendre('document.querySelector("#contenu-blocs").textContent.includes("Bloc : 4,08 t")');
    await toucher('blocs', 'S4');
    await attendre('document.querySelector("#contenu-blocs").textContent.includes("RPE 8,5")');
    // Régénérer (US-35) : seulement depuis la semaine 1, avec le décompte annoncé avant de valider.
    assert.equal(await js(`!!(${dans('blocs', 'Régénérer les semaines 2 à 4')})`), false);
    await toucher('blocs', 'S1');
    await toucher('blocs', 'Régénérer les semaines 2 à 4');
    await attendre('document.querySelector("#contenu-blocs .encadre")?.textContent.includes("Remplace 3 lignes")');
    assert.ok(await js('document.querySelector("#contenu-blocs .encadre").textContent.includes("perdues")'));
    await verifierEcran('régénérer');
    await toucher('blocs', 'Régénérer');
    await attendre('!document.querySelector("#contenu-blocs .encadre")');
    await attendre('document.querySelector("#contenu-blocs").textContent.includes("Bloc : 4,08 t")');
    await toucher('blocs', 'Supprimer le bloc');
    await verifierEcran('bloc');
    await toucher('blocs', 'Ne rien faire');
    await toucher('blocs', 'Copier ce bloc');
    await titre('Bloc inventé (copie)');
    await toucher('blocs', 'Supprimer le bloc');
    await toucher('blocs', 'Supprimer');
    // Le bloc supprimé était « en cours » : le précédent reprend sa place sur l'accueil.
    const carte = (texte) => `[...document.querySelectorAll('#contenu-accueil section')].find((c) => c.getAttribute('aria-label') === ${JSON.stringify(texte)})`;
    await attendre(`location.hash === "#/accueil" && ${carte('Bloc en cours')}?.querySelector('h2')?.textContent === 'Bloc inventé'`);
    assert.ok(await js(`${carte('Bloc en cours')}.textContent.includes('0/4 séances terminées')`));
    assert.ok(await js(`${carte('Bloc en cours')}.textContent.includes('1 séance restante cette semaine')`));
    assert.equal(await js(`${carte('Blocs passés')} === undefined`), true);
    assert.equal(await js(`${carte('Zones travaillées')}.querySelectorAll('li').length`), 6);
    await verifierEcran('accueil, un bloc');
    // Un second bloc : le premier devient « passé ». On le renomme, puis on le reprend.
    await js('document.getElementById("plus").click()');
    await js(`document.querySelector('#feuille a').click()`);
    await attendre('!!document.querySelector("#contenu-blocs form")');
    await js(`document.querySelector('#contenu-blocs input').value = 'Bloc deux';
      document.querySelector('#contenu-blocs form').requestSubmit()`);
    await titre('Bloc deux');
    await js('location.hash = "#/accueil"');
    await attendre(`${carte('Blocs passés')}?.textContent.includes('Bloc inventé')`);
    await verifierEcran('accueil, un bloc passé');
    const passe = (texte) => `[...${carte('Blocs passés')}.querySelectorAll('button')].find((b) => b.textContent === ${JSON.stringify(texte)})`;
    await js(`${carte('Blocs passés')}.querySelector('.icone').click()`);
    await js(`${passe('Renommer')}.click()`);
    await js(`${carte('Blocs passés')}.querySelector('input').value = 'Ancien bloc'`);
    await js(`${carte('Blocs passés')}.querySelector('form').requestSubmit()`);
    await attendre(`${carte('Blocs passés')}?.textContent.includes('Ancien bloc')`);
    await js(`${passe('Reprendre ce bloc')}.click()`);
    await attendre(`${carte('Bloc en cours')}?.querySelector('h2')?.textContent === 'Ancien bloc'`);
    assert.ok(await js(`${carte('Blocs passés')}.textContent.includes('Bloc deux')`));
    // Stats : la carte du tonnage de la semaine.
    await js('location.hash = "#/stats"');
    await attendre('document.querySelector("#contenu-stats .carte.forte")?.textContent.includes("Tonnage de la semaine")');
    await verifierEcran('stats');

    // Puces de zones : de vraies cases cachées, au moins 44 px, l'état choisi visible sans la couleur.
    await js('location.hash = "#/exercices"');
    await attendre(liste);
    await js('location.hash = "#/exercices/nouveau"');
    await attendre('!!document.querySelector("#contenu-exercices fieldset")');
    const etatPuces = `[...document.querySelectorAll('fieldset .puce')].map((p) => {
      const r = p.getBoundingClientRect();
      const coche = p.querySelector('.marque').checkVisibility();
      return { type: p.querySelector('input').type, assez: r.width >= 44 && r.height >= 44,
        cochee: p.querySelector('input').checked, coche, gras: getComputedStyle(p).fontWeight };
    })`;
    const avant = await js(etatPuces);
    assert.equal(avant.length, 7);
    assert.ok(avant.every((p) => p.type === 'checkbox' && p.assez && !p.cochee && !p.coche));
    await js('document.querySelector("fieldset .puce").click()'); // un toucher sur la puce
    const [choisie, autre] = await js(etatPuces);
    assert.deepEqual([choisie.cochee, choisie.coche, choisie.gras], [true, true, '700']);
    assert.equal(autre.cochee, false);
    assert.ok(await js('(() => { const c = document.querySelector("fieldset input"); c.focus(); return document.activeElement === c; })()'),
      'la case reste accessible au clavier');

    // Le titre reçoit le focus après une navigation, sans aucun contour.
    await js('location.hash = "#/stats"');
    await attendre('document.activeElement?.id === "titre"');
    assert.equal(await js(`(() => { const t = document.getElementById('titre'); t.blur(); t.focus({ focusVisible: true });
      return getComputedStyle(t).outlineStyle; })()`), 'none');
  });
