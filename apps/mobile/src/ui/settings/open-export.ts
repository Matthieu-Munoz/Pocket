// _Export prêt_'s _Ouvrir_ (settings.md § Export): the saved file handed to
// Android with `ACTION_VIEW` and read permission on its content URI, so the
// system offers the apps that open it. A phone with no JSON viewer still has
// text viewers: the JSON is offered to them next. Nothing can open it:
// nothing happens (expo-intent-launcher can't wrap the intent in the
// system's chooser, which would say so).
import * as IntentLauncher from "expo-intent-launcher";

/** `Intent.FLAG_GRANT_READ_URI_PERMISSION`. */
const GRANT_READ_URI = 1;

/** The types to try, in order, for a saved export. */
export function openTypes(mimeType: string): string[] {
  return mimeType === "application/json"
    ? [mimeType, "text/plain"]
    : [mimeType];
}

export async function openExportFile(
  uri: string,
  mimeType: string,
): Promise<void> {
  for (const type of openTypes(mimeType)) {
    try {
      await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
        data: uri,
        type,
        flags: GRANT_READ_URI,
      });
      return;
    } catch {}
  }
}
