// _Réglages_' strings on Android (09-content § Settings, § Confirmations;
// patterns.md § Export). The reminders' strings are the notifications
// lane's, the version row's apk-update's (09-content § App update).

const NBSP = " ";
const NNBSP = " ";

export const SETTINGS_COPY = {
  title: "Réglages",
  // sections
  budget: "Budget",
  data: "Mes données",
  // start day
  startDay: "Début du mois",
  firstOfMonth: "Le 1er du mois",
  fifth: "Le 5",
  otherDay: "Un autre jour",
  save: "Enregistrer",
  startDayTitle: `Changer le début du mois${NNBSP}?`,
  change: "Changer",
  cancel: "Annuler",
  // default account
  defaultAccount: "Compte par défaut",
  // export
  exportCsv: "Exporter en CSV",
  exportJson: "Exporter en JSON",
  preparing: "Préparation de l’export…",
  exportReady: "Export prêt",
  open: "Ouvrir",
  exportFailed: "L’export n’a pas abouti.",
  retry: "Réessayer",
  // offline
  onlineOnly: "Disponible en ligne",
  // footer
  serverPrefix: `Serveur${NBSP}: `,
  syncedPrefix: "Synchronisé à ",
} as const;
