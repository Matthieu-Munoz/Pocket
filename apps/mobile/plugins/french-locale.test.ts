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
    expect(out).toContain("import androidx.appcompat.app.AppCompatDelegate");
    expect(out).toContain("import androidx.core.os.LocaleListCompat");
    expect(out).toMatch(
      /super\.onCreate\(\)\n\s+\/\/ Pocket.*\n\s+val french = LocaleListCompat\.forLanguageTags\("fr-FR"\)\n\s+if \(AppCompatDelegate\.getApplicationLocales\(\) != french\) \{\n\s+AppCompatDelegate\.setApplicationLocales\(french\)\n\s+\}/,
    );
  });

  it("changes nothing the second time", () => {
    const once = addFrenchLocale(MAIN_APPLICATION);
    expect(addFrenchLocale(once)).toBe(once);
  });
});
