// Empreinte des fichiers de l'appli : elle change dès qu'un fichier change.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

export const racine = new URL('../', import.meta.url);
export const LIGNE_VERSION = /^const VERSION = '([^']*)';$/m;

export function listeFichiers(source) {
  const bloc = source.match(/const FICHIERS = \[([\s\S]*?)\];/)[1];
  return [...bloc.matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

export function empreinte(source) {
  const h = createHash('sha256').update(source.replace(LIGNE_VERSION, ''));
  for (const fichier of listeFichiers(source).filter((f) => f !== './')) {
    h.update(fichier).update(readFileSync(new URL(fichier, racine)));
  }
  return h.digest('hex').slice(0, 8);
}
