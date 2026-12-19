// Lit theme.css et rend les couleurs du thème clair et du thème sombre (le sombre redéfinit une partie du clair).
import { readFileSync } from 'node:fs';
import { racine } from '../outils/empreinte.js';

export function couleursDesThemes() {
  const css = readFileSync(new URL('app/theme.css', racine), 'utf8');
  const coupure = css.indexOf('@media (prefers-color-scheme: dark)');
  if (coupure < 0) throw new Error('theme.css : thème sombre absent');
  const lire = (texte) => Object.fromEntries([...texte.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]));
  const clair = lire(css.slice(0, coupure));
  const sombre = { ...clair, ...lire(css.slice(coupure)) };
  return { clair, sombre, surchargeSombre: Object.keys(lire(css.slice(coupure))) };
}

const clarte = (hex) => {
  const [r, v, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * v + 0.0722 * b;
};
export function contraste(a, b) {
  const [haut, bas] = [clarte(a), clarte(b)].sort((x, y) => y - x);
  return (haut + 0.05) / (bas + 0.05);
}
