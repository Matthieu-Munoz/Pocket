import { describe, expect, it } from "vitest";
import plugin from "./splash-handoff.js";

const { addSplashHandoff, WINDOW_BACKGROUND } = plugin;

/** The shape of SDK 58's generated MainActivity.kt, with expo-splash-screen's block. */
const MAIN_ACTIVITY = `package fr.matthieumnz.pocket
import expo.modules.splashscreen.SplashScreenManager

import android.os.Bundle

class MainActivity : ReactActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // @generated begin expo-splashscreen - expo prebuild (DO NOT MODIFY) sync-f3ff59a738c56c9a6119210cb55f0b613eb8b6af
    SplashScreenManager.registerOnActivity(this)
    // @generated end expo-splashscreen
    super.onCreate(null)
  }
}
`;

describe("splash-handoff config plugin (rebrand spec § The animated splash)", () => {
  it("lets the native splash go before the activity's first frame", () => {
    const out = addSplashHandoff(MAIN_ACTIVITY);
    const hide = out.indexOf("SplashScreenManager.hide()");
    expect(hide).toBeGreaterThan(-1);
    expect(hide).toBeLessThan(out.indexOf("super.onCreate(null)"));
    expect(out).toContain("    SplashScreenManager.hide()\n");
  });

  it("imports SplashScreenManager when expo-splash-screen's block isn't there yet", () => {
    const bare = MAIN_ACTIVITY.replace(
      "import expo.modules.splashscreen.SplashScreenManager\n",
      "",
    ).replace(
      / {4}\/\/ @generated[\s\S]*?@generated end expo-splashscreen\n/,
      "",
    );
    const out = addSplashHandoff(bare);
    expect(out).toContain(
      "import expo.modules.splashscreen.SplashScreenManager\n",
    );
    expect(
      out.match(/import expo\.modules\.splashscreen\.SplashScreenManager/g),
    ).toHaveLength(1);
    expect(out.indexOf("SplashScreenManager.hide()")).toBeLessThan(
      out.indexOf("super.onCreate(null)"),
    );
  });

  it("changes nothing the second time", () => {
    const once = addSplashHandoff(MAIN_ACTIVITY);
    expect(addSplashHandoff(once)).toBe(once);
    expect(once.match(/SplashScreenManager\.hide\(\)/g)).toHaveLength(1);
  });

  it("fails the build rather than leave the splash up for ever", () => {
    expect(() => addSplashHandoff("class MainActivity {}")).toThrow(
      /super\.onCreate/,
    );
  });

  it("draws the native splash's picture: its color, its logo at 288 dp, centred", () => {
    expect(WINDOW_BACKGROUND).toContain("@color/splashscreen_background");
    expect(WINDOW_BACKGROUND).toContain("@drawable/splashscreen_logo");
    expect(WINDOW_BACKGROUND).toContain('android:width="288dp"');
    expect(WINDOW_BACKGROUND).toContain('android:height="288dp"');
    expect(WINDOW_BACKGROUND).toContain('android:gravity="center"');
  });
});
