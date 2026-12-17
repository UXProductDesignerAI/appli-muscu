// L'écran réel de l'iPhone : la marge du bas de la barre, et la ligne « Écran » des Réglages.

// Appli installée, l'iPhone peut arrêter la fenêtre avant le bas de l'écran. La barre d'accueil est
// alors sous la fenêtre : garder en plus une marge pour elle dans la barre serait la compter deux fois.
export function margeDuBasInutile({ installee, ecran, fenetre, largeur, zoneBas }) {
  const portrait = fenetre > largeur; // l'iPhone donne « ecran » en portrait, même couché
  return installee && portrait && zoneBas > 0 && ecran - fenetre >= zoneBas;
}

const zonesSures = () => {
  const sonde = getComputedStyle(document.getElementById('sonde'));
  return { haut: parseFloat(sonde.paddingTop), bas: parseFloat(sonde.paddingBottom) };
};
const installee = () => matchMedia('(display-mode: standalone)').matches;

function regler() {
  document.documentElement.toggleAttribute('data-sans-marge-bas', margeDuBasInutile({
    installee: installee(), ecran: screen.height, fenetre: innerHeight, largeur: innerWidth, zoneBas: zonesSures().bas,
  }));
}

// Hauteurs réelles sur l'appareil : une capture d'écran suffit pour régler la barre du bas.
export function mesurer() {
  const nav = document.querySelector('nav');
  const barre = nav.getBoundingClientRect();
  const zone = zonesSures();
  const retiree = document.documentElement.hasAttribute('data-sans-marge-bas');
  document.getElementById('mesures').textContent = [
    `hauteur ${screen.height}`, `fenêtre ${innerHeight}`,
    `haut de la barre ${Math.round(barre.top)}`, `hauteur de la barre ${Math.round(barre.height)}`,
    `bas de la barre ${Math.round(barre.bottom)}`,
    `zone sûre haut ${zone.haut}, bas ${zone.bas}`,
    `marge sous les onglets ${Math.round(parseFloat(getComputedStyle(nav).paddingBottom))}`,
    `marge retirée ${retiree ? 'oui' : 'non'}`,
    installee() ? 'appli installée' : 'navigateur',
  ].join(' · ');
}

export function suivreEcran() {
  regler();
  addEventListener('resize', () => {
    regler();
    mesurer();
  });
}
