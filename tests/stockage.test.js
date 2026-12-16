import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scenarios } from './scenarios.js';
import { rangementMemoire } from '../stockage/memoire.js';
import { demanderDurable } from '../stockage/durable.js';

for (const [nom, scenario] of scenarios) {
  test(nom, async () => {
    const disque = {};
    await scenario(() => rangementMemoire(disque));
  });
}

test('Le stockage durable est demandé s\'il manque, et son absence ne bloque rien.', async () => {
  let demandes = 0;
  const appareil = (deja, reponse) => ({
    persisted: async () => deja,
    persist: async () => { demandes += 1; return reponse; },
  });
  assert.equal(await demanderDurable(appareil(true, true)), 'accordé');
  assert.equal(demandes, 0);
  assert.equal(await demanderDurable(appareil(false, true)), 'accordé');
  assert.equal(await demanderDurable(appareil(false, false)), 'refusé');
  assert.equal(demandes, 2);
  assert.equal(await demanderDurable(undefined), 'indisponible');
  assert.equal(await demanderDurable({ persist: async () => { throw new Error('non'); } }), 'indisponible');
});
