// « npm run version » : écrit dans sw.js un numéro de version neuf si l'appli a changé.
import { readFileSync, writeFileSync } from 'node:fs';
import { racine, LIGNE_VERSION, empreinte } from './empreinte.js';

const chemin = new URL('sw.js', racine);
const source = readFileSync(chemin, 'utf8');
const actuelle = source.match(LIGNE_VERSION)[1];
const marque = empreinte(source);
if (actuelle.endsWith(marque)) {
  console.log(`Version inchangée : ${actuelle}`);
} else {
  const neuve = `${new Date().toLocaleDateString('sv-SE')}-${marque}`;
  writeFileSync(chemin, source.replace(LIGNE_VERSION, `const VERSION = '${neuve}';`));
  console.log(`Nouvelle version : ${neuve}`);
}
