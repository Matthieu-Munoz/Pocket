// A font size change in the system settings no longer relaunches the app
// (Phase 4, Task MA4): Android restarts an activity on any configuration
// change it doesn't declare, and Expo's template leaves out `fontScale`, so
// going 100 % → 200 % tore down the screen (an open sheet and a typed amount
// with it) and React mounted everything twice. With `fontScale` in the main
// activity's `android:configChanges`, the activity stays and React Native
// gets the new scale through its configuration callback: text and
// `useWindowDimensions().fontScale` follow in place. `density` (display
// size) too since Phase 7 (MK2): the emulator showed a display size change
// relaunching the activity, the open screen and a typed amount lost.
//
// The activity staying isn't enough for the text (Phase 7, MK2): React
// Native lays its text out at a new scale only once its root view measures
// again, and a font size change leaves the window's size alone, so labels
// kept their old size until something resized the window (the keyboard).
// The main activity has every React root view measure at a new size for a
// frame (only new constraints re-run React Native's layout), which lays the
// whole tree out at the new scale; the root layout's nudge
// (`ui/font-scale-relayout.ts`) is a second commit after it.
//
// Nor for the layouts that depend on the scale (Phase 7, G-9): React Native
// 0.88's DeviceInfo keeps the font scale it read at the last resume, so
// `useWindowDimensions().fontScale` kept the old one until the app was left
// and reopened. The main activity has it read the scale again first, and
// tell JS of a new display size (MK-P7), which it only does on a rotation.
const {
  withAndroidManifest,
  withMainActivity,
} = require("expo/config-plugins");

/** What the main activity handles itself, beside Expo's own list. */
const HANDLED = ["fontScale", "density"];

function isLauncher(activity) {
  return (activity["intent-filter"] ?? []).some((f) =>
    (f.category ?? []).some(
      (c) => c.$["android:name"] === "android.intent.category.LAUNCHER",
    ),
  );
}

/** Adds `fontScale` and `density` to the launcher activity's `android:configChanges` (once). */
function addFontScale(manifest) {
  const app = manifest.manifest.application?.[0];
  const activity = (app?.activity ?? []).find(isLauncher);
  if (!activity) throw new Error("font-scale: no launcher activity");
  const current = activity.$["android:configChanges"] ?? "";
  const changes = current.split("|").filter((c) => c !== "");
  for (const change of HANDLED)
    if (!changes.includes(change)) changes.push(change);
  activity.$["android:configChanges"] = changes.join("|");
  return manifest;
}

const MARKER = "// pocket-font-scale-relayout";

const RELAYOUT = `
  ${MARKER}: a font size change re-lays the text out in place.
  // Only a font or display size change (MK-P11): a theme, rotation or
  // keyboard change lays itself out already.
  private var pocketFontScale = 0f
  private var pocketDensityDpi = 0

  override fun onPostCreate(savedInstanceState: android.os.Bundle?) {
    super.onPostCreate(savedInstanceState)
    pocketFontScale = resources.configuration.fontScale
    pocketDensityDpi = resources.configuration.densityDpi
  }

  override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
    super.onConfigurationChanged(newConfig)
    if (newConfig.fontScale == pocketFontScale && newConfig.densityDpi == pocketDensityDpi) return
    pocketFontScale = newConfig.fontScale
    pocketDensityDpi = newConfig.densityDpi
    // React Native's DeviceInfo reads the font scale again only on resume:
    // read it now, so useWindowDimensions().fontScale follows in place and
    // the rows stack at 130 %+ while the app stays in front.
    val deviceInfo = reactHost?.currentReactContext?.getNativeModule("DeviceInfo")
    (deviceInfo as? com.facebook.react.bridge.LifecycleEventListener)?.onHostResume()
    // On a resume it tells JS of a new font scale only: a new display size
    // (MK-P7) is told by hand, through the method React Native's root view
    // calls on a rotation (its class is internal, hence the reflection).
    runCatching {
      deviceInfo?.javaClass?.getMethod("emitUpdateDimensionsEvent")?.invoke(deviceInfo)
    }
    window.decorView.post { relayoutReactRoots(window.decorView) }
  }

  // A measure with the same size leaves React Native's layout alone (only
  // new constraints dirty its root), so the root view's parent gives it one
  // pixel less for a frame: two measures, two layouts, the second at the
  // full size, each at the new font scale.
  private fun relayoutReactRoots(view: android.view.View) {
    if (view is com.facebook.react.ReactRootView) {
      val parent = view.parent as? android.view.ViewGroup ?: return
      val bottom = parent.paddingBottom
      parent.setPadding(parent.paddingLeft, parent.paddingTop, parent.paddingRight, bottom + 1)
      parent.post {
        parent.setPadding(parent.paddingLeft, parent.paddingTop, parent.paddingRight, bottom)
      }
      return
    }
    if (view is android.view.ViewGroup) {
      for (i in 0 until view.childCount) relayoutReactRoots(view.getChildAt(i))
    }
  }
`;

/** Adds the relayout to MainActivity.kt's class, before its closing brace (once). */
function addRelayout(source) {
  if (source.includes(MARKER)) return source;
  for (const fn of ["onConfigurationChanged", "onPostCreate"]) {
    if (source.includes(`fun ${fn}(`)) {
      throw new Error(`font-scale: MainActivity already overrides ${fn}`);
    }
  }
  const end = source.lastIndexOf("}");
  if (end < 0) throw new Error("font-scale: no class in MainActivity");
  return `${source.slice(0, end).trimEnd()}\n${RELAYOUT}}\n`;
}

function withFontScale(config) {
  const withManifest = withAndroidManifest(config, (cfg) => {
    cfg.modResults = addFontScale(cfg.modResults);
    return cfg;
  });
  return withMainActivity(withManifest, (cfg) => {
    if (cfg.modResults.language !== "kt") {
      throw new Error("font-scale: MainActivity is not Kotlin");
    }
    cfg.modResults.contents = addRelayout(cfg.modResults.contents);
    return cfg;
  });
}

module.exports = Object.assign(withFontScale, { addFontScale, addRelayout });
