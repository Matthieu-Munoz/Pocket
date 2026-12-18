// Comptes' Android-only strings, until the shared copy holds them (audit
// RC14: screen-only strings go to the folder's copy module). Both are the
// ledger's wording (AUDIT/findings.md AM9, AM19); 09-content gets them
// through the orchestrator.
export const COMPTES_SCREEN_COPY = {
  /** The archive once nothing is archived (AM9, `EmptyState` section). */
  noneArchived: "Aucun compte archivé.",
  /** Under the checked, disabled _Compte par défaut_ switch (AM19). */
  defaultAccountReason:
    "C’est ton compte par défaut. Choisis-en un autre pour le changer.",
} as const;
