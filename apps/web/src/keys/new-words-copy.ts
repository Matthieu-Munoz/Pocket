// What is said of new words that don't replace the old ones yet, or do after
// all (09-content § Keys, proposed). Apart from key-errors.ts, which every
// page has.
export const NEW_WORDS = {
  /** /phrase, in place of its intro, until they are in place. */
  toNote:
    "Note ces nouveaux mots\u00a0: ils remplaceront les anciens. D’ici là, garde les deux.",
  mayBeOld:
    "Ces mots n’ouvrent peut-être plus ton budget. Change-les dans Réglages.",
  /** They didn't go up, for sure. */
  unchanged:
    "Tes mots n’ont pas changé\u00a0: les anciens ouvrent toujours ton budget.",
  retry: "Réessaie.",
  /** A change of key's: it goes on by itself. */
  later: "Pocket réessaiera\u00a0: garde aussi les nouveaux.",
  /** No answer says which words open the budget. */
  unsure:
    "Pocket ne sait pas encore si tes mots ont changé. Garde les anciens et les nouveaux.",
  /** The kit of new words: printing it doesn't put them in place. */
  printed:
    "Ces mots ne remplacent pas encore les anciens. Reviens en arrière, puis choisis «\u00a0C’est noté\u00a0».",
  /** Another device's change of key took the place of the one that made them. */
  replaced:
    "Ces mots ne remplacent pas les anciens\u00a0: un autre appareil change aussi la clé. Garde les anciens, et les mots que l’autre appareil te montre.",
  /** This browser's key isn't the Pocket's any more: nothing goes up from here. */
  addAgain:
    "La clé de ton budget a changé sur un autre appareil. Ajoute à nouveau ce navigateur.",
  /** Words whose answer was lost are in place after all. */
  changed: "Tes nouveaux mots remplacent les anciens.",
} as const;
