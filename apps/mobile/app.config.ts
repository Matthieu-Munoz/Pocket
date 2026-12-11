// The Expo config: app.json, plus what depends on the build (Phase 6, K3).
// app.json stays the static part (tests read it); this file adds the version
// code, the install permission for the in-app update, notifications and the
// release signing.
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
    // The in-app update hands the downloaded APK to Android's installer.
    permissions: [
      ...(config.android?.permissions ?? []),
      "android.permission.REQUEST_INSTALL_PACKAGES",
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
    "./plugins/release-signing",
  ],
});
