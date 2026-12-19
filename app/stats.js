// Écran Stats : pour l'instant, le tonnage de la semaine.
import { depot } from './donnees.js';
import { el } from './dom.js';
import { tonnageEtVariation, formatTonnes } from '../calcul/tonnage.js';
import { jourLocal } from '../calcul/commun.js';

export async function ecranStats() {
  const donnees = await depot.lire();
  const { courant, avant, variation } = tonnageEtVariation(donnees, jourLocal(new Date()));
  const compare = variation === null
    ? (avant === 0 && courant === 0 ? 'Aucune série validée pour le moment.' : 'Pas de semaine précédente à comparer.')
    : `${variation >= 0 ? '+' : '−'}${Math.abs(Math.round(variation * 100))} % par rapport à la semaine précédente`;
  return [
    el('section', { class: 'carte forte', 'aria-label': 'Tonnage de la semaine' },
      el('h2', {}, 'Tonnage de la semaine'),
      el('p', { class: 'chiffre' }, formatTonnes(courant)),
      el('p', {}, compare)),
  ];
}
