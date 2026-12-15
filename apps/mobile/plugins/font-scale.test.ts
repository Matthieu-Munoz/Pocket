import { describe, expect, it } from "vitest";
import plugin from "./font-scale.js";

const { addFontScale } = plugin;

/** SDK 58's main activity as prebuild writes it (the parts the plugin reads). */
function manifest(configChanges?: string) {
  return {
    manifest: {
      application: [
        {
          activity: [
            {
              $: {
                "android:name": ".MainActivity",
                ...(configChanges === undefined
                  ? {}
                  : { "android:configChanges": configChanges }),
              },
              "intent-filter": [
                {
                  action: [
                    { $: { "android:name": "android.intent.action.MAIN" } },
                  ],
                  category: [
                    {
                      $: {
                        "android:name": "android.intent.category.LAUNCHER",
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  };
}

const SDK58 =
  "keyboard|keyboardHidden|orientation|screenSize|screenLayout|uiMode|smallestScreenSize|assetsPaths";

function configChanges(m: ReturnType<typeof manifest>): string[] {
  const value =
    m.manifest.application[0]?.activity[0]?.$["android:configChanges"] ?? "";
  return value.split("|");
}

describe("font-scale config plugin (Phase 4, Task MA4)", () => {
  it("the main activity handles a font size change itself: no relaunch", () => {
    const out = configChanges(addFontScale(manifest(SDK58)));
    expect(out).toContain("fontScale");
    // What Expo already handles stays.
    for (const kept of SDK58.split("|")) expect(out).toContain(kept);
    // And a display size change (Phase 7, MK2): the emulator showed it
    // relaunched the activity, the open screen and a typed amount lost.
    expect(out).toContain("density");
  });

  it("adds it once", () => {
    const once = addFontScale(manifest(SDK58));
    const twice = addFontScale(structuredClone(once));
    expect(configChanges(twice).filter((c) => c === "fontScale")).toHaveLength(
      1,
    );
    expect(configChanges(twice).filter((c) => c === "density")).toHaveLength(1);
  });

  it("works when the activity declares no configChanges", () => {
    expect(configChanges(addFontScale(manifest()))).toEqual([
      "fontScale",
      "density",
    ]);
  });

  it("fails loudly without a launcher activity", () => {
    const m = manifest(SDK58);
    const activity = m.manifest.application[0]?.activity[0];
    if (activity) activity["intent-filter"] = [];
    expect(() => addFontScale(m)).toThrow(/launcher activity/);
  });
});

// Phase 7, MK2: rows restack in place after a font size change. With
// `fontScale` handled, the activity stays, but React Native re-lays its text
// out only once its root view measures again (the emulator: labels kept
// their 100 % size at 200 % until the keyboard resized the window). The
// main activity asks its React root views to measure again.
const { addRelayout } = plugin;

const MAIN_ACTIVITY = `package fr.matthieumnz.pocket
import expo.modules.splashscreen.SplashScreenManager

import android.os.Build
import android.os.Bundle

import com.facebook.react.ReactActivity

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(null)
  }

  override fun getMainComponentName(): String = "main"
}
`;

describe("font-scale config plugin: the root views measure again (Phase 7, MK2)", () => {
  it("overrides onConfigurationChanged to request a layout of every React root view", () => {
    const out = addRelayout(MAIN_ACTIVITY);
    expect(out).toContain(
      "override fun onConfigurationChanged(newConfig: android.content.res.Configuration)",
    );
    expect(out).toContain("super.onConfigurationChanged(newConfig)");
    expect(out).toContain("is com.facebook.react.ReactRootView");
    // A new size for a frame: the parent's padding, one pixel, then back.
    expect(out).toContain("bottom + 1");
    expect(out).toContain("parent.post");
    // Inside the class, before its closing brace.
    expect(out.trimEnd().endsWith("}")).toBe(true);
    expect(out.indexOf("onConfigurationChanged")).toBeGreaterThan(
      out.indexOf("class MainActivity"),
    );
  });

  it("nudges only when the font scale or the density changed (MK-P11), not on a theme or rotation change", () => {
    const out = addRelayout(MAIN_ACTIVITY);
    // The last scale and density seen, from the activity's start.
    expect(out).toContain(
      "override fun onPostCreate(savedInstanceState: android.os.Bundle?)",
    );
    expect(out).toContain(
      "pocketFontScale = resources.configuration.fontScale",
    );
    expect(out).toContain(
      "pocketDensityDpi = resources.configuration.densityDpi",
    );
    // The nudge sits behind the comparison.
    const check = out.indexOf(
      "if (newConfig.fontScale == pocketFontScale && newConfig.densityDpi == pocketDensityDpi) return",
    );
    expect(check).toBeGreaterThan(-1);
    expect(out.indexOf("window.decorView.post")).toBeGreaterThan(check);
  });

  it("hands JS the new scale at once, before the nudge (Phase 7, G-9)", () => {
    // React Native's DeviceInfo keeps the font scale it read at the last
    // resume: without this, `useWindowDimensions().fontScale` stays at 1 and
    // the text is drawn at 200 % in the 100 % layouts.
    const out = addRelayout(MAIN_ACTIVITY);
    const read = out.indexOf(
      "(deviceInfo as? com.facebook.react.bridge.LifecycleEventListener)?.onHostResume()",
    );
    expect(read).toBeGreaterThan(out.indexOf("densityDpi == pocketDensityDpi"));
    expect(out.indexOf("window.decorView.post")).toBeGreaterThan(read);
  });

  it("hands JS a new display size too (MK-P7): its resume only tells of a font scale", () => {
    // React Native's DeviceInfo sends new dimensions on a resume only when
    // the font scale changed: after a display size change JS kept the old
    // scale and width, and an amount field its old text box.
    const out = addRelayout(MAIN_ACTIVITY);
    const told = out.indexOf('getMethod("emitUpdateDimensionsEvent")');
    expect(told).toBeGreaterThan(out.indexOf("?.onHostResume()"));
    expect(out.indexOf("window.decorView.post")).toBeGreaterThan(told);
  });

  it("fails loudly when the activity already overrides onPostCreate", () => {
    const own = MAIN_ACTIVITY.replace(
      "override fun getMainComponentName",
      "override fun onPostCreate(savedInstanceState: Bundle?) {}\n  override fun getMainComponentName",
    );
    expect(() => addRelayout(own)).toThrow(/onPostCreate/);
  });

  it("adds it once", () => {
    const once = addRelayout(MAIN_ACTIVITY);
    expect(addRelayout(once)).toBe(once);
  });

  it("fails loudly when the activity already overrides onConfigurationChanged", () => {
    const own = MAIN_ACTIVITY.replace(
      "override fun getMainComponentName",
      "override fun onConfigurationChanged(newConfig: Configuration) {}\n  override fun getMainComponentName",
    );
    expect(() => addRelayout(own)).toThrow(/onConfigurationChanged/);
  });
});
