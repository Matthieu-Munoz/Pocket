// The app lock on this phone: its switch kept in SecureStore (read
// synchronously as the module loads, so the very first frame, the quick-add
// shortcut's included, is already behind the lock), expo-local-authentication's
// prompt (the fingerprint or the phone's PIN, pattern or password; its
// _Annuler_ is the system's), and FLAG_SECURE through the local
// `PocketSecure` module. The rule is lock-model.ts's.
import * as IntentLauncher from "expo-intent-launcher";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import { elapsedNow } from "../../modules/pocket-clock";
import { promptAnswer } from "./lock-auth";
import { createAppLock } from "./lock-model";
import { secureWindow } from "./secure-device";

export const LOCK_ITEM = "pocket.lock.v1";
const OPTIONS = { requireAuthentication: false };

/** `unread`: the keystore can't say. Pocket is then locked, with a way out (lock-model.ts). */
function readEnabled(): boolean | "unread" {
  try {
    return SecureStore.getItem(LOCK_ITEM, OPTIONS) === "on";
  } catch {
    return "unread";
  }
}

/**
 * Whether the phone has a screen lock (a PIN, pattern, password or
 * fingerprint). Only Android saying there is none counts as none: when it
 * can't answer, the prompt decides.
 */
export async function phoneHasScreenLock(): Promise<boolean> {
  try {
    return (
      (await LocalAuthentication.getEnrolledLevelAsync()) !==
      LocalAuthentication.SecurityLevel.NONE
    );
  } catch {
    return true;
  }
}

/** _Ouvrir les réglages_: Android's security settings. */
export async function openSecuritySettings(): Promise<void> {
  await IntentLauncher.startActivityAsync(
    IntentLauncher.ActivityAction.SECURITY_SETTINGS,
  );
}

export const appLock = createAppLock({
  enabled: readEnabled,
  saveEnabled: (on) =>
    on
      ? SecureStore.setItemAsync(LOCK_ITEM, "on", OPTIONS)
      : SecureStore.deleteItemAsync(LOCK_ITEM, OPTIONS),
  // The since-boot clock: setting the phone's clock back hides no time away (R7).
  now: elapsedNow,
  authenticate: async (title) => {
    if (!(await phoneHasScreenLock())) return "unavailable";
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: title,
      // The fingerprint, or the phone's own PIN, pattern or password.
      disableDeviceFallback: false,
      biometricsSecurityLevel: "weak",
      requireConfirmation: false,
    });
    return promptAnswer(result);
  },
  setSecure: (on) => void secureWindow.lock(on),
});
