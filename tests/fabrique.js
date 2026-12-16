// Données 100 % inventées pour les tests. Le tableau RPE est volontairement absurde :
// pourcentage = 5 x RPE + reps, donc plus il y a de reps, plus la charge monte.
// Aucun tableau d'entraînement réel ne ressemble à ça.

export const tableauFactice = () =>
  Object.fromEntries(
    Array.from({ length: 10 }, (_, i) => i + 1).map((reps) => [
      reps,
      Object.fromEntries(
        Array.from({ length: 13 }, (_, j) => 4 + j / 2).map((rpe) => [rpe, 5 * rpe + reps]),
      ),
    ]),
  );

export const unRMInventes = { squat: 200, couche: 120, terre: 240 };

const exercices = [
  { id: 'squat', nom: 'Squat', categorie: 'S', zones: ['quadriceps'], mouvement: 'squat', estCompetition: true },
  { id: 'squatPause', nom: 'Squat pause', categorie: 'S', zones: ['quadriceps'], mouvement: 'squat', coefficient: 0.5 },
  { id: 'couche', nom: 'Développé couché', categorie: 'B', zones: ['pectoraux'], mouvement: 'couche', estCompetition: true },
  { id: 'terre', nom: 'Soulevé de terre', categorie: 'D', zones: ['ischio-jambiers', 'dos'], mouvement: 'terre', estCompetition: true },
  { id: 'curl', nom: 'Curl', categorie: 'A', zones: ['biceps'] },
  { id: 'rowing', nom: 'Rowing', categorie: 'A', zones: ['dos'] },
  { id: 'gainage', nom: 'Gainage', categorie: 'A', zones: [] },
];

// Fabrique un petit jeu de données, séance par séance.
export function fabrique() {
  let n = 0;
  const nouvelId = () => `id${(n += 1)}`;
  const donnees = { exercices, blocs: [{ id: 'b1', nom: 'Bloc test', semaines: 4 }], seances: [], lignes: [], series: [] };

  const seance = (champs = {}) => {
    const s = { id: nouvelId(), blocId: 'b1', semaine: 1, numero: 1, libre: false, ...champs };
    if (s.libre) Object.assign(s, { blocId: null, semaine: null });
    donnees.seances.push(s);
    return s;
  };

  const ligne = (s, exerciceId, champs = {}) => {
    const ordre = donnees.lignes.filter((l) => l.seanceId === s.id).length + 1;
    const l = {
      id: nouvelId(), seanceId: s.id, exerciceId, ordre,
      seriesPrevues: 3, repsMin: 5, repsMax: 5, rpe: 7, chargeCible: 100, ...champs,
    };
    donnees.lignes.push(l);
    return l;
  };

  // noter(ligne, [reps, charge], [reps, charge]...) ; null = champ laissé vide.
  const noter = (l, ...valeurs) => {
    for (const [reps, charge, horodatage] of valeurs) {
      const rang = donnees.series.filter((s) => s.ligneId === l.id).length + 1;
      donnees.series.push({ id: nouvelId(), ligneId: l.id, rang, reps, charge, horodatage });
    }
  };

  const faite = (l) => noter(l, ...Array(l.seriesPrevues).fill([l.repsMin, 100]));

  return { donnees, nouvelId, seance, ligne, noter, faite };
}
