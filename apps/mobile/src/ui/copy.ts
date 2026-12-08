// UI copy used by the app shell and the login screen, word for word from
// docs/design/09-content.md (never invent a string: add it there first).
// Error messages shared with the server come from `@pocket/shared`.
export const COPY = {
  // § Navigation and titles
  tabs: {
    home: "Accueil",
    activity: "Activité",
    plan: "Plan",
    accounts: "Comptes",
  },
  // screens/login.md § Copy, 09-content § Screen copy
  login: {
    heading: "Connexion à Pocket",
    wordmark: "Pocket",
    password: "Mot de passe",
    submit: "Se connecter",
    retry: "Réessayer",
    showPassword: "Afficher le mot de passe",
    hidePassword: "Masquer le mot de passe",
  },
  // § Component copy
  loading: "Chargement…",
} as const;
