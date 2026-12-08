// The quick-add launcher shortcut (patterns § Quick-add shortcut, 09-content
// § Quick-add shortcut, 11-platforms § Android): one static shortcut, so it
// exists from install, before the app has ever run. Long-press the launcher
// icon: _Dépense_ (long label _Ajouter une dépense_), icon `add` on Encre,
// opening `pocket://ajouter` (R25), which the router sends to `/add`.
// Expo's app config can't declare static shortcuts, so this plugin writes
// `res/xml/shortcuts.xml`, the icon, the two labels, and the
// `android.app.shortcuts` meta-data on the launcher activity.
const fs = require("node:fs");
const path = require("node:path");
const {
  withAndroidManifest,
  withDangerousMod,
  withStringsXml,
} = require("expo/config-plugins");

/** Encre (`pocket.brand`, light) and its content (`onPrimary`); a test keeps them equal to the tokens. */
const ENCRE = "#3A47E7";
const ON_ENCRE = "#FFFFFF";
const SHORT_LABEL = "Dépense";
const LONG_LABEL = "Ajouter une dépense";
const LINK = "pocket://ajouter";

function shortcutsXml(pkg) {
  return `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
  <shortcut
    android:shortcutId="add_expense"
    android:enabled="true"
    android:icon="@drawable/shortcut_add"
    android:shortcutShortLabel="@string/shortcut_add_short"
    android:shortcutLongLabel="@string/shortcut_add_long">
    <intent
      android:action="android.intent.action.VIEW"
      android:data="${LINK}"
      android:targetPackage="${pkg}"
      android:targetClass="${pkg}.MainActivity" />
  </shortcut>
</shortcuts>
`;
}

/** Material Symbols `add` (rounded, 24dp grid) centered in a 108dp adaptive canvas. */
const ADD_PATH =
  "M440,520L240,520Q223,520 211.5,508.5Q200,497 200,480Q200,463 211.5,451.5Q223,440 240,440L440,440L440,240Q440,223 451.5,211.5Q463,200 480,200Q497,200 508.5,211.5Q520,223 520,240L520,440L720,440Q737,440 748.5,451.5Q760,463 760,480Q760,497 748.5,508.5Q737,520 720,520L520,520L520,720Q520,737 508.5,748.5Q497,760 480,760Q463,760 451.5,748.5Q440,737 440,720L440,520Z";

/** Before Android 8: a full circle of Encre with the glyph. */
function iconXml() {
  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
  android:width="48dp" android:height="48dp"
  android:viewportWidth="960" android:viewportHeight="960">
  <path android:fillColor="${ENCRE}" android:pathData="M480,0a480,480 0,1 1,0 960a480,480 0,1 1,0 -960Z" />
  <group android:scaleX="0.5" android:scaleY="0.5" android:pivotX="480" android:pivotY="480">
    <path android:fillColor="${ON_ENCRE}" android:pathData="${ADD_PATH}" />
  </group>
</vector>
`;
}

/** The glyph alone, for the adaptive icon's foreground (safe zone: the middle 66dp of 108dp). */
function foregroundXml() {
  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
  android:width="108dp" android:height="108dp"
  android:viewportWidth="960" android:viewportHeight="960">
  <group android:scaleX="0.4" android:scaleY="0.4" android:pivotX="480" android:pivotY="480">
    <path android:fillColor="${ON_ENCRE}" android:pathData="${ADD_PATH}" />
  </group>
</vector>
`;
}

/** Android 8+: the launcher masks it to its shortcut circle. */
function adaptiveIconXml() {
  return `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
  <background android:drawable="@color/shortcut_add_background" />
  <foreground android:drawable="@drawable/shortcut_add_foreground" />
</adaptive-icon>
`;
}

function colorsXml() {
  return `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <color name="shortcut_add_background">${ENCRE}</color>
</resources>
`;
}

/** Adds the two labels to `strings.xml` (once). */
function addShortcutStrings(xml) {
  const list = xml.resources.string ?? [];
  const set = (name, value) => {
    const found = list.find((s) => s.$ && s.$.name === name);
    if (found) found._ = value;
    else list.push({ $: { name }, _: value });
  };
  set("shortcut_add_short", SHORT_LABEL);
  set("shortcut_add_long", LONG_LABEL);
  xml.resources.string = list;
  return xml;
}

function isLauncher(activity) {
  return (activity["intent-filter"] ?? []).some((f) =>
    (f.category ?? []).some(
      (c) => c.$["android:name"] === "android.intent.category.LAUNCHER",
    ),
  );
}

/** Declares the shortcuts on the launcher activity (once). */
function addShortcutMetaData(manifest) {
  const app = manifest.manifest.application?.[0];
  const activity = (app?.activity ?? []).find(isLauncher);
  if (!activity) throw new Error("quick-add-shortcut: no launcher activity");
  const meta = activity["meta-data"] ?? [];
  if (!meta.some((m) => m.$["android:name"] === "android.app.shortcuts")) {
    meta.push({
      $: {
        "android:name": "android.app.shortcuts",
        "android:resource": "@xml/shortcuts",
      },
    });
  }
  activity["meta-data"] = meta;
  return manifest;
}

function write(file, contents) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents);
}

function withQuickAddShortcut(config) {
  const pkg = config.android?.package;
  if (!pkg) throw new Error("quick-add-shortcut: android.package is required");
  config = withDangerousMod(config, [
    "android",
    (cfg) => {
      const res = path.join(
        cfg.modRequest.platformProjectRoot,
        "app/src/main/res",
      );
      write(path.join(res, "xml/shortcuts.xml"), shortcutsXml(pkg));
      write(path.join(res, "drawable/shortcut_add.xml"), iconXml());
      write(
        path.join(res, "drawable/shortcut_add_foreground.xml"),
        foregroundXml(),
      );
      write(
        path.join(res, "drawable-anydpi-v26/shortcut_add.xml"),
        adaptiveIconXml(),
      );
      write(path.join(res, "values/shortcut_colors.xml"), colorsXml());
      return cfg;
    },
  ]);
  config = withStringsXml(config, (cfg) => {
    cfg.modResults = addShortcutStrings(cfg.modResults);
    return cfg;
  });
  config = withAndroidManifest(config, (cfg) => {
    cfg.modResults = addShortcutMetaData(cfg.modResults);
    return cfg;
  });
  return config;
}

module.exports = Object.assign(withQuickAddShortcut, {
  shortcutsXml,
  iconXml,
  adaptiveIconXml,
  addShortcutStrings,
  addShortcutMetaData,
  ENCRE,
  ON_ENCRE,
  SHORT_LABEL,
  LONG_LABEL,
});
