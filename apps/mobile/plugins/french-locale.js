// Pocket's Android app is French whatever the device language
// (10-accessibility § Language: "the app's locale is French"), so TalkBack
// and the system pickers speak French too. Expo has no option that sets an
// app's locale (expo-localization's `supportedLocales` only offers the
// per-app language setting), so this plugin:
// - declares French as the only locale (`res/xml/locales_config.xml`,
//   `android:localeConfig`), which is what Android 13+ settings offer;
// - sets the per-app locale to French in `MainApplication.onCreate`, before
//   any screen, through AppCompat (Android 13+ stores it with LocaleManager;
//   older versions apply it to every activity of the run).
const fs = require("node:fs");
const path = require("node:path");
const {
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
} = require("expo/config-plugins");

const LOCALES_CONFIG = `<?xml version="1.0" encoding="utf-8"?>
<locale-config xmlns:android="http://schemas.android.com/apk/res/android">
  <locale android:name="fr"/>
</locale-config>
`;

const MARK = "// Pocket's UI is French whatever the device language.";
const IMPORTS = [
  "import androidx.appcompat.app.AppCompatDelegate",
  "import androidx.core.os.LocaleListCompat",
];

/** Adds the locale setup to MainApplication.kt (once). */
function addFrenchLocale(src) {
  if (src.includes(MARK)) return src;
  let out = src;
  for (const line of IMPORTS) {
    if (!out.includes(line))
      out = out.replace(/^(package [^\n]+\n)/, `$1\n${line}`);
  }
  return out.replace(
    /^(\s*)super\.onCreate\(\)\n/m,
    (_all, indent) =>
      `${indent}super.onCreate()\n` +
      `${indent}${MARK}\n` +
      `${indent}val french = LocaleListCompat.forLanguageTags("fr-FR")\n` +
      `${indent}if (AppCompatDelegate.getApplicationLocales() != french) {\n` +
      `${indent}  AppCompatDelegate.setApplicationLocales(french)\n` +
      `${indent}}\n`,
  );
}

function withFrenchLocale(config) {
  config = withDangerousMod(config, [
    "android",
    (cfg) => {
      const dir = path.join(
        cfg.modRequest.platformProjectRoot,
        "app/src/main/res/xml",
      );
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, "locales_config.xml"), LOCALES_CONFIG);
      return cfg;
    },
  ]);
  config = withAndroidManifest(config, (cfg) => {
    const app = cfg.modResults.manifest.application?.[0];
    if (app) app.$["android:localeConfig"] = "@xml/locales_config";
    return cfg;
  });
  config = withMainApplication(config, (cfg) => {
    if (cfg.modResults.language !== "kt")
      throw new Error("french-locale: MainApplication must be Kotlin");
    cfg.modResults.contents = addFrenchLocale(cfg.modResults.contents);
    return cfg;
  });
  return config;
}

module.exports = Object.assign(withFrenchLocale, {
  addFrenchLocale,
  LOCALES_CONFIG,
});
