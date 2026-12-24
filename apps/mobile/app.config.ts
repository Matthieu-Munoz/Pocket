// The Expo config: app.json, plus what depends on the build (Phase 6, K3).
// app.json stays the static part (tests read it); this file adds the version
// code, the install permission for the in-app update, notifications, the
// release signing, and local-first's native modules (no Android backup of the
// encrypted store, the camera for pairing, the app lock).
import type { ConfigContext, ExpoConfig } from "expo/config";

/** Android `versionCode`: `git rev-list --count HEAD` from publish-apk.sh, 1 in dev. */
function versionCode(): number {
  const raw = process.env.POCKET_VERSION_CODE;
  if (raw === undefined || raw === "") return 1;
  const code = Number(raw);
  if (!Number.isInteger(code) || code < 1) {
    throw new Error(`POCKET_VERSION_CODE must be a positive integer: ${raw}`);
  }
  return code;
}

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  android: {
    ...config.android,
    versionCode: versionCode(),
    // The data lives on the device, encrypted; Android's own backup would copy
    // the store without its key (design §16, allowBackup: false).
    allowBackup: false,
    // The in-app update hands the downloaded APK to Android's installer; the
    // camera scans a pairing QR code; the app lock asks for the fingerprint.
    permissions: [
      ...(config.android?.permissions ?? []),
      "android.permission.REQUEST_INSTALL_PACKAGES",
      "android.permission.CAMERA",
      "android.permission.USE_BIOMETRIC",
      // No other app over the dialog that adds a device (pocket-secure).
      "android.permission.HIDE_OVERLAY_WINDOWS",
    ],
    // Declared by the template or a library, used by nothing here: files go
    // through the system's pickers, and Pocket draws over no other app (a
    // debug build keeps its own).
    blockedPermissions: [
      "android.permission.SYSTEM_ALERT_WINDOW",
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.WRITE_EXTERNAL_STORAGE",
    ],
  },
  plugins: [
    ...(config.plugins ?? []),
    [
      "expo-notifications",
      {
        // The 96px white glyph (07-iconography.md), tinted with primary.
        icon: "./assets/images/notification-icon.png",
        color: "#3A47E7",
      },
    ],
    "./plugins/own-task",
    "./plugins/release-signing",
    "expo-secure-store",
    "react-native-quick-crypto",
    [
      "expo-camera",
      {
        // 09-content (local-first copy deck, Adding a device).
        cameraPermission:
          "Pocket a besoin de l’appareil photo pour scanner le code.",
        recordAudioAndroid: false,
      },
    ],
    "expo-local-authentication",
  ],
});
