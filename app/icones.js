// Les icônes, dessinées ici : aucune ressource extérieure. Elles prennent la couleur du texte.
const TRACES = {
  accueil: 'M3 11l9-8 9 8M5 9.5V21h5v-6h4v6h5V9.5',
  couches: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17l9 5 9-5',
  haltere: 'M2 12h2M20 12h2M4 8v8M7 5v14M17 5v14M20 8v8M7 12h10',
  barres: 'M5 21V11M12 21V4M19 21v-7',
  plus: 'M12 5v14M5 12h14',
  retour: 'M15 5l-7 7 7 7',
  profil: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  coche: 'M5 13l5 5 9-11',
  suivant: 'M9 5l7 7-7 7',
  precedent: 'M15 5l-7 7 7 7',
  options: 'M5 12h.01M12 12h.01M19 12h.01',
};

export function icone(nom) {
  const NS = 'http://www.w3.org/2000/svg'; // un nom de format, rien n'est téléchargé
  const svg = document.createElementNS(NS, 'svg');
  const attributs = {
    viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2',
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false',
  };
  for (const [a, v] of Object.entries(attributs)) svg.setAttribute(a, v);
  const trace = document.createElementNS(NS, 'path');
  trace.setAttribute('d', TRACES[nom]);
  svg.append(trace);
  return svg;
}
