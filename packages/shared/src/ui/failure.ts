// What a screen says when it can't show itself (RC21, RW15, RA-02): a local
// store that didn't open or a render that failed is not the server's fault,
// so the sentence doesn't name it. The server's sentence is only for a real
// network failure (09-content § Errors).
export const FAILURE_COPY = {
  /** The screen didn't open: the store, a read or a render failed. */
  sentence: "Cette page n’a pas pu s’afficher. Réessaie.",
  retry: "Réessayer",
  /** Only when a request reached no server. */
  server: "Le serveur ne répond pas. Réessaie dans un moment.",
} as const;
