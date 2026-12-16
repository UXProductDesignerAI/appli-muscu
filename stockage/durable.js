// Demande au système de ne pas effacer les données tout seul (SPEC §7).
// Ce n'est qu'une demande : l'appareil peut refuser. Rien ne doit en dépendre.
export async function demanderDurable(stockage = globalThis.navigator?.storage) {
  if (!stockage?.persist) return 'indisponible';
  try {
    if (await stockage.persisted?.()) return 'accordé';
    return (await stockage.persist()) ? 'accordé' : 'refusé';
  } catch {
    return 'indisponible';
  }
}
