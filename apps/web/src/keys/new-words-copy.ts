// What is said of new words that don't replace the old ones yet, or do after
// all (09-content § Keys, proposed). Apart from key-errors.ts, which every
// page has.
export const NEW_WORDS = {
  /** /phrase, in place of its intro, until they are in place. */
  toNote:
    "Note ces nouveaux mots\u00a0: ils remplaceront les anciens. D’ici là, garde les deux.",
  mayBeOld:
    "Ces mots n’ouvrent peut-être plus ton budget. Change-les dans Réglages.",
  /** They aren't in place. Never that the older ones are: another device may change them meanwhile. */
  notYet:
    "Tes nouveaux mots n’ont pas encore remplacé les anciens. Garde les deux.",
  retry: "Réessaie.",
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
