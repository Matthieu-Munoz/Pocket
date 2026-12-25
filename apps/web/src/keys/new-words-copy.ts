// What is said of new words that don't replace the old ones yet, or do after
// all (09-content § Keys, proposed). Apart from key-errors.ts, which every
// page has.
export const NEW_WORDS = {
  /** They didn't go up, for sure. */
  unchanged:
    "Tes mots n’ont pas changé\u00a0: les anciens ouvrent toujours ton budget.",
  retry: "Réessaie.",
  /** No answer says which words open the budget. */
  unsure:
    "Pocket ne sait pas encore si tes mots ont changé. Garde les anciens et les nouveaux, puis réessaie.",
  /** Words whose answer was lost are in place after all. */
  changed: "Tes nouveaux mots remplacent les anciens.",
} as const;
