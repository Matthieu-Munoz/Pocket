// A font size change in the system settings no longer relaunches the app
// (Phase 4, Task MA4): Android restarts an activity on any configuration
// change it doesn't declare, and Expo's template leaves out `fontScale`, so
// going 100 % → 200 % tore down the screen (an open sheet and a typed amount
// with it) and React mounted everything twice. With `fontScale` in the main
// activity's `android:configChanges`, the activity stays and React Native
// gets the new scale through its configuration callback: text and
// `useWindowDimensions().fontScale` follow in place. `density` (display
// size) is not added: the emulator showed it isn't needed.
const { withAndroidManifest } = require("expo/config-plugins");

const FONT_SCALE = "fontScale";

function isLauncher(activity) {
  return (activity["intent-filter"] ?? []).some((f) =>
    (f.category ?? []).some(
      (c) => c.$["android:name"] === "android.intent.category.LAUNCHER",
    ),
  );
}

/** Adds `fontScale` to the launcher activity's `android:configChanges` (once). */
function addFontScale(manifest) {
  const app = manifest.manifest.application?.[0];
  const activity = (app?.activity ?? []).find(isLauncher);
  if (!activity) throw new Error("font-scale: no launcher activity");
  const current = activity.$["android:configChanges"] ?? "";
  const changes = current.split("|").filter((c) => c !== "");
  if (!changes.includes(FONT_SCALE)) changes.push(FONT_SCALE);
  activity.$["android:configChanges"] = changes.join("|");
  return manifest;
}

function withFontScale(config) {
  return withAndroidManifest(config, (cfg) => {
    cfg.modResults = addFontScale(cfg.modResults);
    return cfg;
  });
}

module.exports = Object.assign(withFontScale, { addFontScale });
