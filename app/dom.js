// Petits outils d'affichage. Les textes (noms d'exercices...) sont toujours posés comme du
// texte pur : ce qui vient d'un fichier n'est jamais interprété comme du code de page.
export function el(balise, attributs = {}, ...enfants) {
  const noeud = document.createElement(balise);
  for (const [nom, valeur] of Object.entries(attributs)) {
    if (nom.startsWith('on')) noeud.addEventListener(nom.slice(2), valeur);
    else if (valeur !== false && valeur !== null && valeur !== undefined) noeud.setAttribute(nom, valeur === true ? '' : valeur);
  }
  noeud.append(...enfants.flat().filter((e) => e !== false && e !== null && e !== undefined));
  return noeud;
}

export const champ = (libelle, controle) => el('label', { class: 'champ' }, el('span', {}, libelle), controle);

export const nombreFr = (n) => (n === null || n === undefined ? '' : String(n).replace('.', ','));

// Message en français, que l'erreur soit un refus prévu ou une panne.
export const messageDe = (erreur) =>
  (erreur?.name === 'Refus' ? erreur.message : `Une erreur est survenue : ${erreur?.message ?? erreur}`);
