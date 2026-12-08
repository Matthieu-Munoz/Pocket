import { describe, expect, it } from "vitest";
import plugin from "./french-locale.js";

const { addFrenchLocale, LOCALES_CONFIG } = plugin;

/** The shape of SDK 58's generated MainApplication.kt (the parts the plugin touches). */
const MAIN_APPLICATION = `package fr.matthieumnz.pocket

import android.app.Application
import android.content.res.Configuration

class MainApplication : Application(), ReactApplication {
  override fun onCreate() {
    super.onCreate()
    DefaultNewArchitectureEntryPoint.releaseLevel = ReleaseLevel.STABLE
    loadReactNative(this)
    ApplicationLifecycleDispatcher.onApplicationCreate(this)
  }
}
`;

describe("french-locale config plugin (10-accessibility § Language)", () => {
  it("declares French as the app's only locale", () => {
    expect(LOCALES_CONFIG).toContain('<locale android:name="fr"/>');
    expect(LOCALES_CONFIG.match(/<locale /g)).toHaveLength(1);
  });

  it("sets the app's locale to French at startup, before any screen", () => {
    const out = addFrenchLocale(MAIN_APPLICATION);
    for (const name of [
      "android.app.LocaleManager",
      "android.os.Build",
      "android.os.LocaleList",
      "androidx.appcompat.app.AppCompatDelegate",
      "androidx.core.os.LocaleListCompat",
    ])
      expect(out).toContain(`import ${name}\n`);
    const setup = out.slice(out.indexOf("super.onCreate()"));
    // Android 13+: the system's per-app language (AppCompat can't reach the
    // LocaleManager before an activity exists).
    expect(setup).toContain("Build.VERSION.SDK_INT >= 33");
    expect(setup).toContain("getSystemService(LocaleManager::class.java)");
    expect(setup).toContain('LocaleList.forLanguageTags("fr-FR")');
    // Older versions: AppCompat applies it to every activity of the run.
    expect(setup).toContain(
      'AppCompatDelegate.setApplicationLocales(LocaleListCompat.forLanguageTags("fr-FR"))',
    );
    expect(setup.indexOf("fr-FR")).toBeLessThan(
      setup.indexOf("loadReactNative"),
    );
  });

  it("changes nothing the second time", () => {
    const once = addFrenchLocale(MAIN_APPLICATION);
    expect(addFrenchLocale(once)).toBe(once);
  });
});
