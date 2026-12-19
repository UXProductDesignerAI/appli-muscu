// Jauge des zones travaillées (SPEC §6.9, US-30). Aucun écran, aucun stockage.
import { serieValide, seriesDe, lignesDe, exerciceDe, dateRealisee } from './commun.js';
import { semaineCalendaire } from './tonnage.js';

// Les six zones de la jauge ; « jambes » regroupe quadriceps et ischio-jambiers.
export const ZONES_JAUGE = [
  { id: 'dos', nom: 'Dos', zones: ['dos'] },
  { id: 'pectoraux', nom: 'Pectoraux', zones: ['pectoraux'] },
  { id: 'epaules', nom: 'Épaules', zones: ['épaules'] },
  { id: 'biceps', nom: 'Biceps', zones: ['biceps'] },
  { id: 'triceps', nom: 'Triceps', zones: ['triceps'] },
  { id: 'jambes', nom: 'Jambes', zones: ['quadriceps', 'ischio-jambiers'] },
];

// Objectif par zone et par semaine. Le réglage zone par zone viendra avec le jalon 8.
export const OBJECTIF_ZONE = 3;

// Un exercice compte une fois par séance quand une de ses séries est validée (reps et charge),
// et une seule fois pour « jambes » même s'il porte les deux zones de jambes.
export function zonesTravaillees(donnees, jour) {
  const { debut, fin } = semaineCalendaire(jour);
  const faits = Object.fromEntries(ZONES_JAUGE.map((z) => [z.id, 0]));
  for (const seance of donnees.seances) {
    const date = dateRealisee(donnees, seance);
    if (!date || date < debut || date > fin) continue;
    const exercices = new Set(
      lignesDe(donnees, seance.id)
        .filter((l) => seriesDe(donnees, l.id).some(serieValide))
        .map((l) => l.exerciceId),
    );
    for (const id of exercices) {
      const zones = exerciceDe(donnees, id)?.zones ?? [];
      for (const groupe of ZONES_JAUGE) if (groupe.zones.some((z) => zones.includes(z))) faits[groupe.id] += 1;
    }
  }
  return ZONES_JAUGE.map(({ id, nom }) => ({ id, nom, fait: faits[id], objectif: OBJECTIF_ZONE }));
}
