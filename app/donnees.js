// L'unique porte vers le stockage pour les écrans.
import { ouvrirDepot } from '../stockage/depot.js';
import { rangementIndexedDB } from '../stockage/indexeddb.js';

export const depot = ouvrirDepot(rangementIndexedDB());

export const nouvelId = () => crypto.randomUUID();
export const maintenant = () => new Date();
