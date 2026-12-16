// Mise à jour de l'appli. Volontairement séparé des écrans : un bug dans un écran
// ne doit pas empêcher d'installer la version corrigée.
const sw = navigator.serviceWorker;
const element = (id) => document.getElementById(id);
const dire = (texte) => { element('etat-maj').textContent = texte; };

async function demarrer() {
  let inscription;
  try {
    inscription = await sw.register('sw.js', { updateViaCache: 'none' });
  } catch {
    inscription = await sw.getRegistration();
  }
  if (!inscription) return dire('Mise à jour indisponible.');

  let enAttente = null;
  const proposer = (nouveau) => {
    enAttente = nouveau;
    element('nouvelle-version').hidden = false;
  };
  const suivre = (nouveau) => {
    const verifier = () => {
      // sw.controller vide : toute première installation, il n'y a rien à remplacer.
      if (nouveau.state === 'installed' && sw.controller) proposer(nouveau);
    };
    nouveau.addEventListener('statechange', verifier);
    verifier();
  };
  if (inscription.waiting) suivre(inscription.waiting);
  if (inscription.installing) suivre(inscription.installing);
  inscription.addEventListener('updatefound', () => suivre(inscription.installing));

  element('mettre-a-jour').addEventListener('click', () => {
    // La page ne se recharge qu'après ce clic.
    enAttente.addEventListener('statechange', () => {
      if (enAttente.state === 'activated') location.reload();
    });
    enAttente.postMessage('activer');
  });

  const chercher = () => inscription.update();
  element('chercher-maj').addEventListener('click', async () => {
    dire('Recherche…');
    try {
      await chercher();
      dire(inscription.installing || inscription.waiting
        ? 'Nouvelle version trouvée : le bouton « Mettre à jour » apparaît en haut.'
        : 'Vous avez la dernière version.');
    } catch {
      dire('Impossible de chercher : pas de réseau.');
    }
  });
  // Sur iPhone, l'appli reprend souvent sans redémarrer : on cherche aussi à chaque retour.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') chercher().catch(() => {});
  });
  chercher().catch(() => {});

  const actif = (await sw.ready).active;
  const canal = new MessageChannel();
  canal.port1.onmessage = (message) => { element('version').textContent = message.data; };
  actif.postMessage('version', [canal.port2]);
}

if (sw) demarrer();
else dire('Cet appareil ne permet pas d\'utiliser l\'appli sans réseau.');
