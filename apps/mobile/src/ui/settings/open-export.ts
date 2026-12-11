// _Export prêt_'s _Ouvrir_ (settings.md § Export): the saved file handed to
// Android with `ACTION_VIEW` and read permission on its content URI, so the
// system offers the apps that open it. Nothing can open it: nothing happens.
import * as IntentLauncher from "expo-intent-launcher";

/** `Intent.FLAG_GRANT_READ_URI_PERMISSION`. */
const GRANT_READ_URI = 1;

export async function openExportFile(
  uri: string,
  mimeType: string,
): Promise<void> {
  try {
    await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
      data: uri,
      type: mimeType,
      flags: GRANT_READ_URI,
    });
  } catch {}
}
