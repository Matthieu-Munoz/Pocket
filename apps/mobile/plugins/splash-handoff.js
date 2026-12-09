// The native splash's hand-over to the app (rebrand spec § The animated
// splash). expo-splash-screen keeps its splash up by cancelling every draw of
// the app's window until JavaScript calls `SplashScreen.hide()`. That window
// includes the splash view Android 12+ hands to the app: if the app can't draw
// it within 2 s (`Activity transferring splash screen timeout`), Android drops
// the splash and the still-empty window shows black until JavaScript is up,
// which a debug build loading its bundle from Metro always hits. So:
// - MainActivity lets the native splash go at once, before any JavaScript;
// - the app's window background is the native splash's exact picture (its
//   color and its 288 dp logo, light and dark), so until React draws the
//   animated splash over it there is nothing to see change.
// The root layout sets the window background back to the page color once the
// animated splash has left.
const fs = require("node:fs");
const path = require("node:path");
const {
  AndroidConfig,
  withAndroidStyles,
  withDangerousMod,
  withMainActivity,
} = require("expo/config-plugins");

/** The window background: expo-splash-screen's own color and logo resources. */
const WINDOW_BACKGROUND = `<?xml version="1.0" encoding="utf-8"?>
<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item android:drawable="@color/splashscreen_background" />
  <!-- Android 12+ draws an icon without a background at 288 dp, centred. -->
  <item
    android:width="288dp"
    android:height="288dp"
    android:gravity="center"
    android:drawable="@drawable/splashscreen_logo" />
</layer-list>
`;
const DRAWABLE = "splash_window";
const MARK = "// The window background is the splash: let the native one go.";

/** Hides expo's native splash before the activity's first frame (once). */
function addSplashHandoff(src) {
  if (src.includes(MARK)) return src;
  const out = AndroidConfig.CodeMod.addImports(
    src,
    ["expo.modules.splashscreen.SplashScreenManager"],
    false,
  );
  const anchor = /^([ \t]*)super\.onCreate\(/m;
  if (!anchor.test(out))
    throw new Error("splash-handoff: no super.onCreate( in MainActivity");
  return out.replace(
    anchor,
    (all, indent) =>
      `${indent}${MARK}\n${indent}SplashScreenManager.hide()\n${all}`,
  );
}

function withSplashHandoff(config) {
  config = withDangerousMod(config, [
    "android",
    (cfg) => {
      const dir = path.join(
        cfg.modRequest.platformProjectRoot,
        "app/src/main/res/drawable",
      );
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, `${DRAWABLE}.xml`), WINDOW_BACKGROUND);
      return cfg;
    },
  ]);
  config = withAndroidStyles(config, (cfg) => {
    cfg.modResults = AndroidConfig.Styles.assignStylesValue(cfg.modResults, {
      add: true,
      parent: AndroidConfig.Styles.getAppThemeGroup(),
      name: "android:windowBackground",
      value: `@drawable/${DRAWABLE}`,
    });
    return cfg;
  });
  config = withMainActivity(config, (cfg) => {
    if (cfg.modResults.language !== "kt")
      throw new Error("splash-handoff: MainActivity must be Kotlin");
    cfg.modResults.contents = addSplashHandoff(cfg.modResults.contents);
    return cfg;
  });
  return config;
}

module.exports = Object.assign(withSplashHandoff, {
  addSplashHandoff,
  WINDOW_BACKGROUND,
});
