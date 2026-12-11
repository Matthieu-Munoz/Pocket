// The month close's strings only Android says (09-content § Month close,
// § Screen copy; month-close.md § Copy). Every other close label is
// `@pocket/shared`'s `CLOSE_COPY`, the one both apps read (wave 5d,
// decision 7).
export const CLOSE_ANDROID_COPY = {
  close: "Clôture",
  online: "Disponible en ligne",
  offline: "Pas de connexion. La clôture se fera en ligne.",
} as const;
