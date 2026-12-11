// The wording of the in-app update (Phase 6, lane apk-update), once for the
// app: the launch dialog, _Réglages_' version row and its states. Every
// string comes from docs/design/09-content.md § App update (Android), in
// French typography. Pure: no clock, no React. The web has no update.
import { NARROW_NBSP } from "../format/money";

export const UPDATE_COPY = {
  dialogTitle: "Nouvelle version de Pocket",
  dialogBody:
    "Elle s’installe par-dessus l’actuelle. Tes données sont conservées.",
  install: "Installer",
  later: "Plus tard",
  upToDate: "À jour",
  available: "Nouvelle version disponible",
  check: "Rechercher une mise à jour",
  upToDateSnackbar: "Pocket est à jour.",
  downloadFailed: "Le téléchargement n’a pas abouti.",
  checkFailed:
    "Le fichier reçu ne correspond pas à la version publiée. Rien n’a été installé.",
  retry: "Réessayer",
  permissionNeeded:
    "Autorise Pocket à installer des applis pour finir la mise à jour.",
  openSettings: "Ouvrir les réglages",
  installerFailed: "L’installation n’a pas pu s’ouvrir. Rien n’a été installé.",
  onlineOnly: "Disponible en ligne",
} as const;

/** _Pocket 0.1.0 (1234)_: the `versionName` and the `versionCode`. */
export function appVersionLabel(versionName: string, build: number): string {
  return `Pocket ${versionName} (${build})`;
}

/** _Téléchargement… 42 %_ (a narrow no-break space before `%`). */
export function downloadProgressLabel(percent: number): string {
  return `Téléchargement… ${percent}${NARROW_NBSP}%`;
}

/** The whole percent of `written` over `total` bytes, 0 to 100; 0 when the size is unknown. */
export function downloadPercent(written: number, total: number): number {
  if (!(total > 0)) return 0;
  return Math.min(100, Math.floor((written / total) * 100));
}
